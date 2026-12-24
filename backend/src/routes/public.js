"use strict";
/** Public (customer-facing) API: products, checkout settings, orders, blog. */
const express = require("express");
const rateLimit = require("express-rate-limit");
const { validate, orderSchema, lookupSchema } = require("../lib/validate");
const { clientIp } = require("../lib/proxy");
const { createOrder, getOrder, publicOrderView, getSettings } = require("../services/orders");
const blog = require("../services/blog");
const { notifyNewOrder } = require("../lib/mail");

function productView(p) {
  return {
    id: p.slug,
    slug: p.slug,
    name: p.name,
    category: p.category,
    size: p.size,
    description: p.description,
    image: p.image,
    price: p.price,
    availability: p.availability,
  };
}

module.exports = function publicRoutes(ctx) {
  const { db, cfg, site } = ctx;
  const r = express.Router();

  const limiter = (windowMs, max, message) =>
    rateLimit({
      windowMs,
      limit: max,
      standardHeaders: "draft-7",
      legacyHeaders: false,
      keyGenerator: (req) => clientIp(req),
      message: { error: message },
    });

  r.get("/products", (_req, res) => {
    const rows = db.prepare("SELECT * FROM products WHERE status = 'active' ORDER BY sort_order, id").all();
    res.set("Cache-Control", "public, no-cache");
    res.json({ products: rows.map(productView) });
  });

  r.get("/products/:slug", (req, res) => {
    const p = db.prepare("SELECT * FROM products WHERE slug = ? AND status = 'active'").get(req.params.slug);
    if (!p) return res.status(404).json({ error: "Product not found." });
    res.json({ product: productView(p) });
  });

  // Everything the checkout page needs besides products.
  r.get("/checkout-settings", (_req, res) => {
    const s = getSettings(db);
    res.json({
      delivery_fee: s.delivery_fee,
      delivery_enabled: s.delivery_enabled,
      collection_enabled: s.collection_enabled,
      branches: (site().branches || []).map((b) => ({ id: b.id, name: b.name, address: b.address })),
    });
  });

  r.post(
    "/orders",
    limiter(10 * 60 * 1000, cfg.orderRateLimit, "Too many orders from this connection. Please wait a few minutes or call us."),
    validate(orderSchema),
    (req, res, next) => {
      try {
        if (req.valid.website) {
          // Honeypot filled: a bot. Pretend success, store nothing.
          return res.status(201).json({ order: { reference: "OSW-000000-RECVD", status: "pending" } });
        }
        const { order, duplicate } = createOrder(db, req.valid, site().branches || []);
        if (!duplicate) notifyNewOrder(cfg, order).catch(() => {});
        res.status(duplicate ? 200 : 201).json({ order: publicOrderView(order), duplicate });
      } catch (err) {
        next(err);
      }
    }
  );

  // Order tracking: needs BOTH the reference and the phone number used.
  r.post(
    "/orders/lookup",
    limiter(15 * 60 * 1000, 10, "Too many lookups. Please wait a few minutes and try again."),
    validate(lookupSchema),
    (req, res) => {
      const row = db.prepare("SELECT id FROM orders WHERE order_reference = ? AND customer_phone = ?")
        .get(req.valid.reference, req.valid.phone);
      if (!row) return res.status(404).json({ error: "We couldn't find an order with that reference and phone number." });
      res.json({ order: publicOrderView(getOrder(db, row.id)) });
    }
  );

  r.get("/blog", (req, res) => {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const result = blog.listPublished(db, { page, category: req.query.category, perPage: 9 });
    res.set("Cache-Control", "public, no-cache");
    res.json(result);
  });

  // The whole public blog in one response, read by the Netlify build that
  // makes the static copy of /blog (so the blog stays up when this server is down).
  r.get("/blog-export", (_req, res) => {
    res.set("Cache-Control", "no-store");
    res.json(blog.exportPublished(db));
  });

  r.get("/blog/:slug", (req, res) => {
    const post = blog.getPublishedBySlug(db, req.params.slug);
    if (!post) return res.status(404).json({ error: "Article not found." });
    res.json({ post });
  });

  return r;
};
