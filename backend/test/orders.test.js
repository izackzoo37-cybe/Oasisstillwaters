"use strict";
const { test, describe, before } = require("node:test");
const assert = require("node:assert/strict");
const { makeApp, login, orderPayload, request } = require("./helpers");

describe("products & ordering", () => {
  let app, db;
  before(() => ({ app, db } = makeApp()));

  test("product browsing: lists active products seeded from config.js, hides inactive", async () => {
    const res = await request(app).get("/api/products").expect(200);
    assert.ok(res.body.products.length >= 5);
    const p = res.body.products.find((x) => x.slug === "20l");
    assert.equal(p.name, "20 Litre PET Bottle");
    assert.equal(p.price, null, "no invented prices — seeded as price on request");
    db.prepare("UPDATE products SET status = 'inactive' WHERE slug = 'pump'").run();
    const res2 = await request(app).get("/api/products").expect(200);
    assert.ok(!res2.body.products.some((x) => x.slug === "pump"));
    await request(app).get("/api/products/pump").expect(404);
    await request(app).get("/api/products/20l").expect(200);
  });

  test("checkout validation: rejects bad input with field messages", async () => {
    const res = await request(app).post("/api/orders").send({
      customer_name: "J", customer_phone: "12345", delivery_method: "delivery", items: [],
    }).expect(400);
    assert.ok(res.body.fields.customer_name);
    assert.ok(res.body.fields.customer_phone);
    assert.ok(res.body.fields.items);
    assert.ok(res.body.fields.delivery_location);
    assert.ok(res.body.fields.delivery_address);

    const col = await request(app).post("/api/orders").send(orderPayload({
      delivery_method: "collection", delivery_location: undefined, delivery_address: undefined,
    })).expect(400);
    assert.ok(col.body.fields.preferred_branch, "collection needs a branch");

    await request(app).post("/api/orders").send(orderPayload({ preferred_branch: "nairobi" })).expect(400);
    await request(app).post("/api/orders").send(orderPayload({ items: [{ product: "20l", quantity: 0 }] })).expect(400);
    await request(app).post("/api/orders").send(orderPayload({ items: [{ product: "20l", quantity: 2.5 }] })).expect(400);
    await request(app).post("/api/orders").send(orderPayload({ customer_email: "not-an-email" })).expect(400);
    await request(app).post("/api/orders").send(orderPayload({ items: [{ product: "does-not-exist", quantity: 1 }] })).expect(409);
    // unknown fields are refused (no smuggling of totals/status)
    await request(app).post("/api/orders").send(orderPayload({ total: 1 })).expect(400);
    await request(app).post("/api/orders").set("Content-Type", "application/json").send("{bad json").expect(400);
  });

  test("order creation: server prices, PENDING status, snapshots, history", async () => {
    db.prepare("UPDATE products SET price = 450 WHERE slug = '20l'").run();
    db.prepare("UPDATE products SET price = 30 WHERE slug = '500ml'").run();
    db.prepare("UPDATE settings SET value = '100' WHERE key = 'delivery_fee'").run();
    const res = await request(app).post("/api/orders").send(orderPayload({
      customer_email: "Jane@Example.com", preferred_branch: "kadongo",
    })).expect(201);
    const o = res.body.order;
    assert.match(o.reference, /^OSW-\d{6}-[A-Z0-9]{5}$/);
    assert.equal(o.status, "pending");
    assert.equal(o.subtotal, 2 * 450 + 3 * 30);
    assert.equal(o.delivery_fee, 100);
    assert.equal(o.total, 1090);
    assert.equal(o.price_pending, false);

    const row = db.prepare("SELECT * FROM orders WHERE order_reference = ?").get(o.reference);
    assert.equal(row.customer_phone, "254712345678", "phone normalised");
    assert.equal(row.customer_email, "jane@example.com");
    assert.equal(row.preferred_branch, "Kadongo Main Depot");
    assert.equal(row.status, "pending");
    const items = db.prepare("SELECT * FROM order_items WHERE order_id = ?").all(row.id);
    assert.equal(items.length, 2);
    // price snapshot survives later price changes
    db.prepare("UPDATE products SET price = 999 WHERE slug = '20l'").run();
    const snap = db.prepare("SELECT unit_price FROM order_items WHERE order_id = ? AND product_name LIKE '20%'").get(row.id);
    assert.equal(snap.unit_price, 450);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM order_status_history WHERE order_id = ?").get(row.id).n, 1);
    db.prepare("UPDATE products SET price = 450 WHERE slug = '20l'").run();
    db.prepare("UPDATE settings SET value = '0' WHERE key = 'delivery_fee'").run();
  });

  test("collection orders carry no delivery fee; unpriced items flag price_pending", async () => {
    db.prepare("UPDATE settings SET value = '150' WHERE key = 'delivery_fee'").run();
    const res = await request(app).post("/api/orders").send(orderPayload({
      customer_phone: "+254 798 765 432",
      delivery_method: "collection", delivery_location: undefined, delivery_address: undefined, preferred_branch: "oyugis",
      items: [{ product: "20l", quantity: 1 }, { product: "bulk-raw-water", quantity: 1 }],
    })).expect(201);
    assert.equal(res.body.order.delivery_fee, 0);
    assert.equal(res.body.order.subtotal, 450);
    assert.equal(res.body.order.price_pending, true);
    db.prepare("UPDATE settings SET value = '0' WHERE key = 'delivery_fee'").run();
  });

  test("never trusts browser prices: client-sent price fields are rejected", async () => {
    await request(app).post("/api/orders").send(orderPayload({ items: [{ product: "20l", quantity: 1, price: 1 }] })).expect(400);
  });

  test("out-of-stock products can't be ordered", async () => {
    db.prepare("UPDATE products SET availability = 'out_of_stock' WHERE slug = '10l'").run();
    const res = await request(app).post("/api/orders").send(orderPayload({ items: [{ product: "10l", quantity: 1 }] })).expect(409);
    assert.match(res.body.error, /out of stock/i);
    db.prepare("UPDATE products SET availability = 'in_stock' WHERE slug = '10l'").run();
  });

  test("duplicate prevention: same idempotency key returns the same order", async () => {
    const payload = orderPayload({ customer_phone: "0711000111" });
    const a = await request(app).post("/api/orders").send(payload).expect(201);
    const b = await request(app).post("/api/orders").send(payload).expect(200);
    assert.equal(a.body.order.reference, b.body.order.reference);
    assert.equal(b.body.duplicate, true);
    // Same basket + phone resubmitted with a new key inside 2 minutes is also caught.
    const c = await request(app).post("/api/orders").send({ ...payload, idempotency_key: "anotherkey1234567890" }).expect(200);
    assert.equal(c.body.order.reference, a.body.order.reference);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM orders WHERE customer_phone = '254711000111'").get().n, 1);
  });

  test("honeypot: bot submissions are accepted silently but not stored", async () => {
    const before = db.prepare("SELECT COUNT(*) n FROM orders").get().n;
    await request(app).post("/api/orders").send(orderPayload({ website: "http://spam", customer_phone: "0722000000" })).expect(201);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM orders").get().n, before);
  });

  test("order lookup needs reference AND matching phone, and hides internal data", async () => {
    const res = await request(app).post("/api/orders").send(orderPayload({ customer_phone: "0733444555" })).expect(201);
    const ref = res.body.order.reference;
    await request(app).post("/api/orders/lookup").send({ reference: ref, phone: "0700000000" }).expect(404);
    const ok = await request(app).post("/api/orders/lookup").send({ reference: ref.toLowerCase(), phone: "254733444555" }).expect(200);
    assert.equal(ok.body.order.reference, ref);
    assert.equal(ok.body.order.status_label, "Pending");
    const json = JSON.stringify(ok.body);
    assert.ok(!json.includes("delivery_address") && !json.includes("admin_notes") && !json.includes("customer_phone"));
    // No public GET by reference or id exists
    await request(app).get(`/api/orders/${ref}`).expect(404);
    await request(app).get("/api/orders/1").expect(404);
  });
});

describe("rate limiting", () => {
  test("order submissions are rate limited per client", async () => {
    const { app } = makeApp({ orderRateLimit: 2 });
    await request(app).post("/api/orders").send(orderPayload({ customer_phone: "0711111111" })).expect(201);
    await request(app).post("/api/orders").send(orderPayload({ customer_phone: "0711111112" })).expect(201);
    const res = await request(app).post("/api/orders").send(orderPayload({ customer_phone: "0711111113" })).expect(429);
    assert.match(res.body.error, /too many/i);
  });

  test("login attempts are rate limited", async () => {
    const { app } = makeApp({ loginRateLimit: 3 });
    for (let i = 0; i < 3; i++) await request(app).post("/api/admin/login").send({ email: "admin@oasis.test", password: "nope" }).expect(401);
    await request(app).post("/api/admin/login").send({ email: "admin@oasis.test", password: "admin-password-1" }).expect(429);
  });
});

describe("admin order management", () => {
  let app, db, ref, id;
  before(async () => {
    ({ app, db } = makeApp());
    const res = await request(app).post("/api/orders").send(orderPayload({ customer_name: "Mary Wanjiru", customer_phone: "0745 111 222" })).expect(201);
    ref = res.body.order.reference;
    id = db.prepare("SELECT id FROM orders WHERE order_reference = ?").get(ref).id;
  });

  test("order appears in the dashboard list, search and filters", async () => {
    const { agent } = await login(app);
    const all = await agent.get("/api/admin/orders").expect(200);
    assert.ok(all.body.orders.some((o) => o.order_reference === ref));
    assert.equal((await agent.get(`/api/admin/orders?q=${ref}`).expect(200)).body.total, 1);
    assert.equal((await agent.get("/api/admin/orders?q=wanjiru").expect(200)).body.total, 1);
    assert.equal((await agent.get("/api/admin/orders?q=0745111").expect(200)).body.total, 1);
    assert.equal((await agent.get("/api/admin/orders?status=pending").expect(200)).body.total, 1);
    assert.equal((await agent.get("/api/admin/orders?status=delivered").expect(200)).body.total, 0);
    const today = new Date().toISOString().slice(0, 10);
    assert.equal((await agent.get(`/api/admin/orders?from=${today}&to=${today}`).expect(200)).body.total, 1);
    assert.equal((await agent.get("/api/admin/orders?to=2020-01-01").expect(200)).body.total, 0);
    // SQL injection attempts are just text
    assert.equal((await agent.get("/api/admin/orders?q=" + encodeURIComponent("' OR 1=1 --")).expect(200)).body.total, 0);
    const detail = await agent.get(`/api/admin/orders/${id}`).expect(200);
    assert.equal(detail.body.order.items.length, 2);
    assert.equal(detail.body.order.customer_phone_display, "0745 111 222");
  });

  test("status updates and notes are saved with history; dashboard stats count them", async () => {
    const { agent, csrf } = await login(app);
    const r1 = await agent.patch(`/api/admin/orders/${id}/status`).set("X-CSRF-Token", csrf).send({ status: "confirmed", note: "Called" }).expect(200);
    assert.equal(r1.body.order.status, "confirmed");
    await agent.patch(`/api/admin/orders/${id}/status`).set("X-CSRF-Token", csrf).send({ status: "paid" }).expect(400);
    await agent.patch(`/api/admin/orders/${id}/notes`).set("X-CSRF-Token", csrf).send({ admin_notes: "Gate is blue" }).expect(200);
    const r2 = await agent.patch(`/api/admin/orders/${id}/status`).set("X-CSRF-Token", csrf).send({ status: "delivered" }).expect(200);
    assert.equal(r2.body.order.admin_notes, "Gate is blue");
    assert.equal(r2.body.order.history.length, 3);
    assert.equal(r2.body.order.history[1].changed_by, "Ada Admin");
    const dash = await agent.get("/api/admin/dashboard").expect(200);
    assert.equal(dash.body.orders.completed, 1);
    assert.equal(dash.body.orders.total, 1);
    // Customer tracking sees the new status
    const track = await request(app).post("/api/orders/lookup").send({ reference: ref, phone: "0745111222" }).expect(200);
    assert.equal(track.body.order.status, "delivered");
  });

  test("admin can set prices and availability; customers see them", async () => {
    const { agent, csrf } = await login(app);
    const p = db.prepare("SELECT id FROM products WHERE slug = '1l'").get();
    const res = await agent.put(`/api/admin/products/${p.id}`).set("X-CSRF-Token", csrf)
      .send({ name: "1 Litre Bottle", price: 60, availability: "limited", status: "active" }).expect(200);
    assert.equal(res.body.product.price, 60);
    const pub = await request(app).get("/api/products/1l").expect(200);
    assert.equal(pub.body.product.price, 60);
    assert.equal(pub.body.product.availability, "limited");
    await agent.put(`/api/admin/products/${p.id}`).set("X-CSRF-Token", csrf).send({ name: "1 Litre Bottle", price: -5 }).expect(400);
    await agent.put(`/api/admin/products/${p.id}`).set("X-CSRF-Token", csrf).send({ name: "1 Litre Bottle", image: "javascript:alert(1)" }).expect(400);
    const created = await agent.post("/api/admin/products").set("X-CSRF-Token", csrf).send({ name: "Dispenser Stand", category: "Water Dispenser/Pumps", price: 1500 }).expect(201);
    assert.equal(created.body.product.slug, "dispenser-stand");
  });

  test("settings: delivery fee and options", async () => {
    const { agent, csrf } = await login(app);
    await agent.put("/api/admin/settings").set("X-CSRF-Token", csrf).send({ delivery_enabled: false, collection_enabled: false }).expect(400);
    await agent.put("/api/admin/settings").set("X-CSRF-Token", csrf).send({ delivery_fee: 200, delivery_enabled: true, collection_enabled: true }).expect(200);
    const s = await request(app).get("/api/checkout-settings").expect(200);
    assert.equal(s.body.delivery_fee, 200);
    assert.equal(s.body.branches.length, 4);
  });
});
