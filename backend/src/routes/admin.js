"use strict";
/**
 * Admin API (/api/admin/*). Every route below the login handler requires a
 * valid session; every write also passes the CSRF check. Roles:
 *   admin  — everything
 *   editor — blog + image uploads only
 */
const express = require("express");
const rateLimit = require("express-rate-limit");
const { z, validate, text, reqText } = require("../lib/validate");
const { clientIp } = require("../lib/proxy");
const auth = require("../lib/auth");
const { now } = require("../db");
const { STATUSES, STATUS_LABELS, getOrder, updateStatus } = require("../services/orders");
const { imageUploadHandler } = require("../lib/uploads");
const { safeImagePath } = require("../lib/sanitize");
const { slugify } = require("../lib/text");
const { displayPhone } = require("../lib/phone");
const blogAdmin = require("./admin-blog");

const ADMIN = auth.requireRole("admin");
const ANY_STAFF = auth.requireRole("admin", "editor");

module.exports = function adminRoutes(ctx) {
  const { db, cfg } = ctx;
  const r = express.Router();

  // Admin responses are never cached by browsers or proxies.
  r.use((_req, res, next) => { res.set("Cache-Control", "no-store"); next(); });

  /* ---------------- authentication ---------------- */

  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: cfg.loginRateLimit,
    keyGenerator: (req) => clientIp(req),
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: "Too many sign-in attempts. Please wait 15 minutes and try again." },
  });

  r.post(
    "/login",
    loginLimiter,
    (req, res, next) => (auth.originAllowed(cfg, req.get("origin")) ? next() : res.status(403).json({ error: "Request origin not allowed." })),
    validate(z.object({ email: z.string().trim().toLowerCase().email().max(160), password: z.string().min(1).max(200) }).strict()),
    (req, res) => {
      const { email, password } = req.valid;
      const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
      const ok = auth.verifyPassword(password, user ? user.password_hash : auth.DUMMY_HASH);
      if (!user || !ok || !user.is_active) {
        return res.status(401).json({ error: "Email or password is incorrect." });
      }
      const s = auth.createSession(db, user.id, cfg.sessionDays);
      db.prepare("UPDATE users SET last_login_at = ? WHERE id = ?").run(now(), user.id);
      res.cookie(auth.COOKIE, s.token, auth.cookieOptions(cfg, s.expires));
      res.json({ user: { id: user.id, email: user.email, display_name: user.display_name, role: user.role }, csrf: s.csrf });
    }
  );

  r.use(auth.requireAuth, auth.csrfProtect(cfg));

  r.get("/me", (req, res) => res.json({ user: req.user, csrf: req.session.csrf }));

  r.post("/logout", (req, res) => {
    db.prepare("DELETE FROM sessions WHERE id = ?").run(req.session.id);
    res.clearCookie(auth.COOKIE, auth.cookieOptions(cfg));
    res.json({ ok: true });
  });

  r.put(
    "/me/password",
    validate(z.object({ current_password: z.string().min(1).max(200), new_password: z.string().min(10, "Use at least 10 characters.").max(200) }).strict()),
    (req, res) => {
      const u = db.prepare("SELECT password_hash FROM users WHERE id = ?").get(req.user.id);
      if (!auth.verifyPassword(req.valid.current_password, u.password_hash)) {
        return res.status(400).json({ error: "Your current password is incorrect.", fields: { current_password: "Incorrect password." } });
      }
      db.transaction(() => {
        db.prepare("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?").run(auth.hashPassword(req.valid.new_password), now(), req.user.id);
        // Sign out every other device.
        db.prepare("DELETE FROM sessions WHERE user_id = ? AND id != ?").run(req.user.id, req.session.id);
      })();
      res.json({ ok: true });
    }
  );

  /* ---------------- dashboard ---------------- */

  r.get("/dashboard", ADMIN, (_req, res) => {
    const o = db.prepare(`SELECT COUNT(*) AS total,
        SUM(status = 'pending') AS pending,
        SUM(status IN ('confirmed','processing','ready_for_dispatch','out_for_delivery')) AS in_progress,
        SUM(status = 'confirmed') AS confirmed,
        SUM(status = 'delivered') AS completed,
        SUM(status = 'cancelled') AS cancelled,
        SUM(status = 'rejected') AS rejected,
        SUM(CASE WHEN status NOT IN ('cancelled','rejected') THEN total ELSE 0 END) AS order_value,
        SUM(CASE WHEN status NOT IN ('cancelled','rejected') AND price_pending = 1 THEN 1 ELSE 0 END) AS price_pending
      FROM orders`).get();
    const recent = db.prepare("SELECT id, order_reference, customer_name, status, total, price_pending, created_at FROM orders ORDER BY id DESC LIMIT 6").all()
      .map((x) => ({ ...x, status_label: STATUS_LABELS[x.status] }));
    const blogStats = require("../services/blog").stats(db);
    res.json({
      orders: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v || 0])),
      recent_orders: recent,
      blog: blogStats,
    });
  });

  /* ---------------- orders ---------------- */

  r.get("/orders", ADMIN, (req, res) => {
    const where = [];
    const params = {};
    const q = String(req.query.q || "").trim().slice(0, 80);
    if (q) {
      const digits = q.replace(/\D/g, "");
      const like = `%${q.replace(/[\\%_]/g, (c) => "\\" + c)}%`;
      const parts = ["order_reference LIKE @q ESCAPE '\\'", "customer_name LIKE @q ESCAPE '\\'"];
      params.q = like;
      if (digits.length >= 3) {
        // match 0712… and 254712… alike
        params.digits = `%${digits.replace(/^0/, "").replace(/^254/, "")}%`;
        parts.push("customer_phone LIKE @digits");
      }
      where.push(`(${parts.join(" OR ")})`);
    }
    if (STATUSES.includes(req.query.status)) { where.push("status = @status"); params.status = req.query.status; }
    if (/^\d{4}-\d{2}-\d{2}$/.test(req.query.from || "")) { where.push("created_at >= @from"); params.from = `${req.query.from}T00:00:00.000Z`; }
    if (/^\d{4}-\d{2}-\d{2}$/.test(req.query.to || "")) { where.push("created_at <= @to"); params.to = `${req.query.to}T23:59:59.999Z`; }
    const w = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const perPage = Math.min(100, Math.max(5, parseInt(req.query.limit, 10) || 25));
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const total = db.prepare(`SELECT COUNT(*) AS n FROM orders ${w}`).get(params).n;
    const rows = db.prepare(`SELECT o.id, o.order_reference, o.customer_name, o.customer_phone, o.delivery_method,
        o.preferred_branch, o.delivery_location, o.total, o.price_pending, o.status, o.created_at,
        (SELECT SUM(quantity) FROM order_items WHERE order_id = o.id) AS item_count
      FROM orders o ${w} ORDER BY o.id DESC LIMIT @limit OFFSET @offset`).all({ ...params, limit: perPage, offset: (page - 1) * perPage });
    res.json({
      orders: rows.map((x) => ({ ...x, customer_phone_display: displayPhone(x.customer_phone), status_label: STATUS_LABELS[x.status] })),
      total, page, pages: Math.ceil(total / perPage),
      statuses: STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] })),
    });
  });

  const orderId = (req, res, next) => {
    const id = parseInt(req.params.id, 10);
    if (!id || !db.prepare("SELECT 1 FROM orders WHERE id = ?").get(id)) return res.status(404).json({ error: "Order not found." });
    req.orderId = id;
    next();
  };

  function orderDetail(id) {
    const order = getOrder(db, id);
    order.customer_phone_display = displayPhone(order.customer_phone);
    order.history = db.prepare(`SELECT h.from_status, h.to_status, h.note, h.created_at, u.display_name AS changed_by
      FROM order_status_history h LEFT JOIN users u ON u.id = h.changed_by WHERE h.order_id = ? ORDER BY h.id`).all(id)
      .map((h) => ({ ...h, to_label: STATUS_LABELS[h.to_status], from_label: h.from_status ? STATUS_LABELS[h.from_status] : null }));
    delete order.idempotency_key;
    return order;
  }

  r.get("/orders/:id", ADMIN, orderId, (req, res) => res.json({ order: orderDetail(req.orderId), statuses: STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] })) }));

  r.patch(
    "/orders/:id/status",
    ADMIN,
    orderId,
    validate(z.object({ status: z.enum(STATUSES), note: text(500).optional() }).strict()),
    (req, res) => {
      updateStatus(db, req.orderId, req.valid.status, req.user.id, req.valid.note);
      res.json({ order: orderDetail(req.orderId) });
    }
  );

  r.patch(
    "/orders/:id/notes",
    ADMIN,
    orderId,
    validate(z.object({ admin_notes: z.string().max(4000) }).strict()),
    (req, res) => {
      db.prepare("UPDATE orders SET admin_notes = ?, updated_at = ? WHERE id = ?").run(req.valid.admin_notes.trim() || null, now(), req.orderId);
      res.json({ order: orderDetail(req.orderId) });
    }
  );

  /* ---------------- products ---------------- */

  const productSchema = z.object({
    name: reqText(80, "Enter a product name.", 2),
    slug: z.string().max(80).optional(),
    category: text(80).optional(),
    size: text(40).optional(),
    description: text(600).optional(),
    image: z.string().max(300).optional(),
    price: z.union([z.number().int("Prices are whole shillings.").min(0).max(10000000), z.null()]).optional(),
    availability: z.enum(["in_stock", "limited", "out_of_stock"]).optional(),
    status: z.enum(["active", "inactive"]).optional(),
    sort_order: z.number().int().min(0).max(100000).optional(),
  }).strict();

  r.get("/products", ADMIN, (_req, res) => {
    res.json({ products: db.prepare("SELECT * FROM products ORDER BY sort_order, id").all() });
  });

  function saveProduct(id, v, res) {
    const image = v.image === undefined ? undefined : v.image === "" ? "" : safeImagePath(v.image);
    if (v.image && image === null) return res.status(400).json({ error: "Invalid image path.", fields: { image: "Upload an image instead." } });
    const current = id ? db.prepare("SELECT slug FROM products WHERE id = ?").get(id) : null;
    // Keep an existing product's URL name unless staff explicitly change it
    // (carts saved in customers' browsers refer to products by it).
    const slugWanted = v.slug ? slugify(v.slug) : current ? current.slug : slugify(v.name);
    if (!slugWanted) return res.status(400).json({ error: "Invalid product name." });
    const clash = db.prepare("SELECT id FROM products WHERE slug = ? AND id != ?").get(slugWanted, id || -1);
    if (clash) return res.status(409).json({ error: "Another product already uses that URL name.", fields: { slug: "Already used." } });
    const row = {
      name: v.name, slug: slugWanted, category: v.category || "", size: v.size || "", description: v.description || "",
      image: image === undefined ? null : image, price: v.price === undefined ? null : v.price,
      availability: v.availability || "in_stock", status: v.status || "active", sort_order: v.sort_order ?? 0,
    };
    if (id) {
      const cur = db.prepare("SELECT * FROM products WHERE id = ?").get(id);
      if (!cur) return res.status(404).json({ error: "Product not found." });
      if (image === undefined) row.image = cur.image;
      if (v.price === undefined) row.price = cur.price;
      if (v.sort_order === undefined) row.sort_order = cur.sort_order;
      db.prepare(`UPDATE products SET name=@name, slug=@slug, category=@category, size=@size, description=@description,
        image=@image, price=@price, availability=@availability, status=@status, sort_order=@sort_order, updated_at=@now WHERE id=@id`)
        .run({ ...row, now: now(), id });
      return res.json({ product: db.prepare("SELECT * FROM products WHERE id = ?").get(id) });
    }
    if (row.image === null) row.image = "";
    if (v.sort_order === undefined) row.sort_order = (db.prepare("SELECT MAX(sort_order) AS m FROM products").get().m || 0) + 10;
    const info = db.prepare(`INSERT INTO products (name, slug, category, size, description, image, price, availability, status, sort_order)
      VALUES (@name, @slug, @category, @size, @description, @image, @price, @availability, @status, @sort_order)`).run(row);
    res.status(201).json({ product: db.prepare("SELECT * FROM products WHERE id = ?").get(info.lastInsertRowid) });
  }

  r.post("/products", ADMIN, validate(productSchema), (req, res) => saveProduct(null, req.valid, res));
  r.put("/products/:id", ADMIN, validate(productSchema), (req, res) => saveProduct(parseInt(req.params.id, 10) || -1, req.valid, res));

  /* ---------------- uploads ---------------- */

  r.post("/uploads", ANY_STAFF, ...imageUploadHandler(cfg));

  /* ---------------- settings ---------------- */

  r.get("/settings", ADMIN, (_req, res) => {
    res.json({ settings: Object.fromEntries(db.prepare("SELECT key, value FROM settings").all().map((x) => [x.key, x.value])) });
  });

  r.put(
    "/settings",
    ADMIN,
    validate(z.object({
      delivery_fee: z.number().int().min(0).max(100000).optional(),
      delivery_enabled: z.boolean().optional(),
      collection_enabled: z.boolean().optional(),
    }).strict()),
    (req, res) => {
      const v = req.valid;
      const cur = Object.fromEntries(db.prepare("SELECT key, value FROM settings").all().map((x) => [x.key, x.value]));
      const delivery = v.delivery_enabled ?? cur.delivery_enabled !== "0";
      const collection = v.collection_enabled ?? cur.collection_enabled !== "0";
      if (!delivery && !collection) return res.status(400).json({ error: "Keep at least one of delivery or collection switched on." });
      const up = db.prepare("INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at");
      db.transaction(() => {
        if (v.delivery_fee !== undefined) up.run("delivery_fee", String(v.delivery_fee), now());
        up.run("delivery_enabled", delivery ? "1" : "0", now());
        up.run("collection_enabled", collection ? "1" : "0", now());
      })();
      res.json({ settings: Object.fromEntries(db.prepare("SELECT key, value FROM settings").all().map((x) => [x.key, x.value])) });
    }
  );

  /* ---------------- users ---------------- */

  r.get("/users", ADMIN, (_req, res) => {
    res.json({ users: db.prepare("SELECT id, email, display_name, role, is_active, last_login_at, created_at FROM users ORDER BY id").all() });
  });

  r.post(
    "/users",
    ADMIN,
    validate(z.object({
      email: z.string().trim().toLowerCase().email().max(160),
      display_name: reqText(80, "Enter a name.", 2),
      role: z.enum(["admin", "editor"]),
      password: z.string().min(10, "Use at least 10 characters.").max(200),
    }).strict()),
    (req, res) => {
      const v = req.valid;
      if (db.prepare("SELECT 1 FROM users WHERE email = ?").get(v.email)) return res.status(409).json({ error: "That email already has an account." });
      const info = db.prepare("INSERT INTO users (email, display_name, password_hash, role) VALUES (?, ?, ?, ?)")
        .run(v.email, v.display_name, auth.hashPassword(v.password), v.role);
      res.status(201).json({ user: db.prepare("SELECT id, email, display_name, role, is_active FROM users WHERE id = ?").get(info.lastInsertRowid) });
    }
  );

  r.patch(
    "/users/:id",
    ADMIN,
    validate(z.object({
      role: z.enum(["admin", "editor"]).optional(),
      is_active: z.boolean().optional(),
      password: z.string().min(10, "Use at least 10 characters.").max(200).optional(),
      display_name: text(80).optional(),
    }).strict()),
    (req, res) => {
      const id = parseInt(req.params.id, 10);
      const u = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
      if (!u) return res.status(404).json({ error: "User not found." });
      const v = req.valid;
      const losesAdmin = (v.role && v.role !== "admin") || v.is_active === false;
      if (u.role === "admin" && losesAdmin) {
        const others = db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND is_active = 1 AND id != ?").get(id).n;
        if (!others) return res.status(400).json({ error: "Keep at least one active administrator." });
      }
      db.transaction(() => {
        db.prepare(`UPDATE users SET role = COALESCE(?, role), is_active = COALESCE(?, is_active),
          display_name = COALESCE(?, display_name), updated_at = ? WHERE id = ?`)
          .run(v.role || null, v.is_active === undefined ? null : v.is_active ? 1 : 0, v.display_name || null, now(), id);
        if (v.password) db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(auth.hashPassword(v.password), id);
        if (v.password || v.is_active === false || v.role) db.prepare("DELETE FROM sessions WHERE user_id = ? AND id != ?").run(id, req.session.id);
      })();
      res.json({ user: db.prepare("SELECT id, email, display_name, role, is_active FROM users WHERE id = ?").get(id) });
    }
  );

  /* ---------------- blog ---------------- */

  r.use("/blog", ANY_STAFF, blogAdmin(ctx));

  return r;
};
