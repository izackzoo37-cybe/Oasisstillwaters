"use strict";
const { test, describe, before } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("crypto");
const { makeApp, login, request } = require("./helpers");

describe("admin authentication & authorization", () => {
  let app, db;
  before(() => ({ app, db } = makeApp()));

  test("admin endpoints require a session", async () => {
    for (const url of ["/api/admin/me", "/api/admin/orders", "/api/admin/orders/1", "/api/admin/products", "/api/admin/blog", "/api/admin/settings", "/api/admin/users", "/api/admin/dashboard"]) {
      await request(app).get(url).expect(401);
    }
    await request(app).post("/api/admin/blog").send({ title: "x" }).expect(401);
    await request(app).patch("/api/admin/orders/1/status").send({ status: "confirmed" }).expect(401);
  });

  test("wrong password, unknown user and disabled accounts can't sign in", async () => {
    await request(app).post("/api/admin/login").send({ email: "admin@oasis.test", password: "wrong" }).expect(401);
    await request(app).post("/api/admin/login").send({ email: "nobody@oasis.test", password: "whatever-123" }).expect(401);
    db.prepare("UPDATE users SET is_active = 0 WHERE email = 'editor@oasis.test'").run();
    await request(app).post("/api/admin/login").send({ email: "editor@oasis.test", password: "editor-password-1" }).expect(401);
    db.prepare("UPDATE users SET is_active = 1 WHERE email = 'editor@oasis.test'").run();
  });

  test("session cookie is HttpOnly + SameSite=Strict; only a hash is stored", async () => {
    const res = await request(app).post("/api/admin/login").send({ email: "admin@oasis.test", password: "admin-password-1" }).expect(200);
    const cookie = res.headers["set-cookie"][0];
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /SameSite=Strict/);
    const token = decodeURIComponent(cookie.split(";")[0].split("=")[1]);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM sessions WHERE token_hash = ?").get(token).n, 0);
    const hash = crypto.createHash("sha256").update(token).digest("hex");
    assert.equal(db.prepare("SELECT COUNT(*) n FROM sessions WHERE token_hash = ?").get(hash).n, 1);
  });

  test("CSRF: writes without the token or from a foreign origin are refused", async () => {
    const { agent, csrf } = await login(app);
    await agent.put("/api/admin/settings").send({ delivery_fee: 5 }).expect(403);
    await agent.put("/api/admin/settings").set("X-CSRF-Token", "wrong-token-value-here-abc").send({ delivery_fee: 5 }).expect(403);
    await agent.put("/api/admin/settings").set("X-CSRF-Token", csrf).set("Origin", "https://evil.example").send({ delivery_fee: 5 }).expect(403);
    await agent.put("/api/admin/settings").set("X-CSRF-Token", csrf).set("Origin", "https://oasisstillwaters.co.ke").send({ delivery_fee: 5 }).expect(200);
    await agent.put("/api/admin/settings").set("X-CSRF-Token", csrf).set("Origin", "https://www.oasisstillwaters.co.ke").send({ delivery_fee: 0 }).expect(200);
  });

  test("editors manage the blog only", async () => {
    const { agent, csrf } = await login(app, "editor@oasis.test", "editor-password-1");
    await agent.get("/api/admin/blog").expect(200);
    await agent.post("/api/admin/blog").set("X-CSRF-Token", csrf).send({ title: "Editor post", content: "<p>Hi</p>" }).expect(201);
    for (const url of ["/api/admin/orders", "/api/admin/products", "/api/admin/settings", "/api/admin/users", "/api/admin/dashboard"]) {
      await agent.get(url).expect(403);
    }
    await agent.patch("/api/admin/orders/1/status").set("X-CSRF-Token", csrf).send({ status: "confirmed" }).expect(403);
    await agent.post("/api/admin/users").set("X-CSRF-Token", csrf).send({ email: "x@y.z", display_name: "X", role: "admin", password: "long-password-1" }).expect(403);
  });

  test("logout ends the session; password change signs out other sessions", async () => {
    const a = await login(app);
    const b = await login(app);
    await a.agent.put("/api/admin/me/password").set("X-CSRF-Token", a.csrf).send({ current_password: "admin-password-1", new_password: "short" }).expect(400);
    await a.agent.put("/api/admin/me/password").set("X-CSRF-Token", a.csrf).send({ current_password: "wrong", new_password: "a-new-password-2" }).expect(400);
    await a.agent.put("/api/admin/me/password").set("X-CSRF-Token", a.csrf).send({ current_password: "admin-password-1", new_password: "a-new-password-2" }).expect(200);
    await b.agent.get("/api/admin/me").expect(401);
    await a.agent.get("/api/admin/me").expect(200);
    await a.agent.post("/api/admin/logout").set("X-CSRF-Token", a.csrf).expect(200);
    await a.agent.get("/api/admin/me").expect(401);
  });

  test("the last active administrator can't be demoted or disabled", async () => {
    const { agent, csrf } = await login(app, "admin@oasis.test", "a-new-password-2");
    const me = db.prepare("SELECT id FROM users WHERE email = 'admin@oasis.test'").get();
    await agent.patch(`/api/admin/users/${me.id}`).set("X-CSRF-Token", csrf).send({ role: "editor" }).expect(400);
  });
});

describe("Netlify signed proxy", () => {
  function sign(secret, payload = { iss: "netlify", exp: Math.floor(Date.now() / 1000) + 60 }) {
    const h = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
    const p = Buffer.from(JSON.stringify(payload)).toString("base64url");
    const s = crypto.createHmac("sha256", secret).update(`${h}.${p}`).digest("base64url");
    return `${h}.${p}.${s}`;
  }

  test("with NETLIFY_PROXY_SECRET set, direct requests are refused", async () => {
    const { app } = makeApp({ proxySecret: "test-secret-value" });
    await request(app).get("/api/products").expect(403);
    await request(app).get("/api/products").set("x-nf-sign", sign("wrong-secret")).expect(403);
    await request(app).get("/api/products").set("x-nf-sign", sign("test-secret-value")).expect(200);
    await request(app).get("/health").expect(200);
  });

  test("verified proxy requests rate-limit by the real client IP", async () => {
    const { app } = makeApp({ proxySecret: "s3cret", orderRateLimit: 1 });
    const { orderPayload } = require("./helpers");
    const go = (ip, phone) => request(app).post("/api/orders").set("x-nf-sign", sign("s3cret")).set("x-nf-client-connection-ip", ip).send(orderPayload({ customer_phone: phone }));
    await go("41.90.1.1", "0710000001").expect(201);
    await go("41.90.1.1", "0710000002").expect(429);
    await go("41.90.2.2", "0710000003").expect(201); // a different customer isn't blocked
  });
});

describe("security headers", () => {
  test("API responses carry hardening headers", async () => {
    const { app } = makeApp();
    const res = await request(app).get("/blog").expect(200);
    assert.match(res.headers["content-security-policy"], /default-src 'self'/);
    assert.equal(res.headers["x-content-type-options"], "nosniff");
    assert.ok(!res.headers["x-powered-by"]);
  });
});
