"use strict";
const { test, describe, before } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");
const { makeApp, login, request } = require("./helpers");

describe("blog CMS", () => {
  let app, db, cfg, admin, editor, postId;
  before(async () => {
    ({ app, db, cfg } = makeApp());
    admin = await login(app);
    editor = await login(app, "editor@oasis.test", "editor-password-1");
  });

  test("existing articles from blog.html are seeded and public", async () => {
    const res = await request(app).get("/api/blog").expect(200);
    assert.equal(res.body.total, 4);
    assert.ok(res.body.posts.some((p) => p.slug === "rusinga-cycling-competition-2026"));
    const page = await request(app).get("/blog/rusinga-cycling-competition-2026").expect(200);
    assert.match(page.text, /Rusinga Cycling Competition/);
  });

  test("create: saves a draft that is NOT public", async () => {
    const res = await editor.agent.post("/api/admin/blog").set("X-CSRF-Token", editor.csrf).send({
      title: "Holiday Delivery Times",
      content: "<p>We deliver <strong>every day</strong> this season.</p>",
      category_id: 1,
      tags: ["Holidays", "delivery", "holidays"],
      status: "draft",
    }).expect(201);
    const p = res.body.post;
    postId = p.id;
    assert.equal(p.slug, "holiday-delivery-times");
    assert.equal(p.status, "draft");
    assert.deepEqual(p.tags, ["holidays", "delivery"]);
    assert.match(p.excerpt, /We deliver every day/);
    assert.equal(p.author_name, "Eddie Editor");
    await request(app).get("/blog/holiday-delivery-times").expect(404);
    await request(app).get("/api/blog/holiday-delivery-times").expect(404);
    const list = await request(app).get("/api/blog").expect(200);
    assert.ok(!list.body.posts.some((x) => x.id === postId));
  });

  test("XSS: dangerous HTML is stripped server-side", async () => {
    const res = await editor.agent.put(`/api/admin/blog/${postId}`).set("X-CSRF-Token", editor.csrf).send({
      title: "Holiday Delivery Times",
      content: '<p onclick="alert(1)">Hi<script>alert(1)</script><img src="x" onerror="alert(2)"><a href="javascript:alert(3)">x</a><iframe src="https://evil"></iframe></p>',
    }).expect(200);
    const c = res.body.post.content;
    assert.ok(!/script|onerror|onclick|javascript:|iframe/i.test(c), c);
  });

  test("edit + slug change + duplicate slug handling", async () => {
    const res = await editor.agent.put(`/api/admin/blog/${postId}`).set("X-CSRF-Token", editor.csrf).send({
      title: "Holiday Delivery Times 2026",
      slug: "our-story", // already taken by a seeded post
      content: "<h2>Schedule</h2><p>Open every day.</p><ul><li>Christmas</li></ul>",
      meta_title: "Holiday delivery",
      meta_description: "When we deliver over the holidays.",
    }).expect(200);
    assert.equal(res.body.post.slug, "our-story-2");
    assert.equal(res.body.post.title, "Holiday Delivery Times 2026");
  });

  test("publish → public with SEO tags, related articles and share links", async () => {
    await editor.agent.patch(`/api/admin/blog/${postId}/publish`).set("X-CSRF-Token", editor.csrf).send({ published: true }).expect(200);
    const page = await request(app).get("/blog/our-story-2").expect(200);
    assert.match(page.text, /<title>Holiday delivery \| Oasis Still Waters Ltd<\/title>/);
    assert.match(page.text, /<meta name="description" content="When we deliver over the holidays.">/);
    assert.match(page.text, /<link rel="canonical" href="https:\/\/oasisstillwaters.co.ke\/blog\/our-story-2">/);
    assert.match(page.text, /application\/ld\+json/);
    assert.match(page.text, /Related articles/);
    assert.match(page.text, /wa\.me\/\?text=/);
    assert.match(page.text, /facebook\.com\/sharer/);
    assert.match(page.text, /Eddie Editor/);
    const sm = await request(app).get("/blog/sitemap.xml").expect(200);
    assert.match(sm.text, /\/blog\/our-story-2/);
  });

  test("listing: pagination and category filter", async () => {
    for (let i = 0; i < 8; i++) {
      await admin.agent.post("/api/admin/blog").set("X-CSRF-Token", admin.csrf).send({ title: `Bulk post ${i}`, content: "<p>x</p>", status: "published" }).expect(201);
    }
    const p1 = await request(app).get("/api/blog").expect(200);
    assert.equal(p1.body.posts.length, 9);
    assert.equal(p1.body.pages, 2);
    const p2 = await request(app).get("/api/blog?page=2").expect(200);
    assert.equal(p2.body.posts.length, 4);
    const html = await request(app).get("/blog?page=2").expect(200);
    assert.match(html.text, /aria-current="page">2</);
    const cat = await request(app).get("/blog/category/company-news").expect(200);
    assert.match(cat.text, /Our Story/);
    assert.doesNotMatch(cat.text, /Rusinga Cycling/);
    await request(app).get("/blog/category/nope").expect(404);
  });

  test("unpublish hides it again; scheduled posts stay hidden until their date", async () => {
    await editor.agent.patch(`/api/admin/blog/${postId}/publish`).set("X-CSRF-Token", editor.csrf).send({ published: false }).expect(200);
    await request(app).get("/blog/our-story-2").expect(404);
    const future = new Date(Date.now() + 7 * 86400000).toISOString();
    const res = await admin.agent.post("/api/admin/blog").set("X-CSRF-Token", admin.csrf)
      .send({ title: "Coming soon", content: "<p>soon</p>", status: "published", published_at: future }).expect(201);
    await request(app).get(`/blog/${res.body.post.slug}`).expect(404);
  });

  test("soft delete hides everywhere; only admins can restore (as a draft)", async () => {
    await editor.agent.patch(`/api/admin/blog/${postId}/publish`).set("X-CSRF-Token", editor.csrf).send({ published: true }).expect(200);
    await editor.agent.delete(`/api/admin/blog/${postId}`).set("X-CSRF-Token", editor.csrf).expect(200);
    await request(app).get("/blog/our-story-2").expect(404);
    assert.ok(db.prepare("SELECT deleted_at FROM blog_posts WHERE id = ?").get(postId).deleted_at, "row kept (soft delete)");
    const del = await editor.agent.get("/api/admin/blog?deleted=1").expect(200);
    assert.ok(del.body.posts.some((p) => p.id === postId));
    await editor.agent.put(`/api/admin/blog/${postId}`).set("X-CSRF-Token", editor.csrf).send({ title: "x y z" }).expect(409);
    await editor.agent.patch(`/api/admin/blog/${postId}/restore`).set("X-CSRF-Token", editor.csrf).expect(403);
    const r = await admin.agent.patch(`/api/admin/blog/${postId}/restore`).set("X-CSRF-Token", admin.csrf).expect(200);
    assert.equal(r.body.post.status, "draft");
    assert.equal(r.body.post.deleted_at, null);
    await request(app).get("/blog/our-story-2").expect(404);
  });

  test("preview renders drafts for staff only, marked noindex", async () => {
    await request(app).get(`/api/admin/blog/${postId}/preview`).expect(401);
    const res = await editor.agent.get(`/api/admin/blog/${postId}/preview`).expect(200);
    assert.match(res.text, /Preview — draft/);
    assert.match(res.text, /noindex/);
  });

  test("admin search and filters", async () => {
    const s = await admin.agent.get("/api/admin/blog?q=Rusinga").expect(200);
    assert.equal(s.body.total, 1);
    const drafts = await admin.agent.get("/api/admin/blog?status=draft").expect(200);
    assert.ok(drafts.body.posts.every((p) => p.status === "draft"));
    const stats = await admin.agent.get("/api/admin/blog/stats").expect(200);
    assert.ok(stats.body.total >= 13 && stats.body.drafts >= 1 && stats.body.recent.length === 5);
  });

  test("categories: create, rename, delete leaves articles uncategorised", async () => {
    const c = await editor.agent.post("/api/admin/blog/categories").set("X-CSRF-Token", editor.csrf).send({ name: "Health Tips", description: "Hydration advice" }).expect(201);
    await editor.agent.post("/api/admin/blog/categories").set("X-CSRF-Token", editor.csrf).send({ name: "health tips" }).expect(409);
    await editor.agent.put(`/api/admin/blog/categories/${c.body.category.id}`).set("X-CSRF-Token", editor.csrf).send({ name: "Health & Hydration" }).expect(200);
    const post = await editor.agent.post("/api/admin/blog").set("X-CSRF-Token", editor.csrf).send({ title: "Drink more water", content: "<p>x</p>", category_id: c.body.category.id }).expect(201);
    await editor.agent.delete(`/api/admin/blog/categories/${c.body.category.id}`).set("X-CSRF-Token", editor.csrf).expect(200);
    const after = await editor.agent.get(`/api/admin/blog/${post.body.post.id}`).expect(200);
    assert.equal(after.body.post.category_id, null);
  });

  test("image uploads: real images are re-encoded; fakes and oversize files are rejected", async () => {
    const png = await sharp({ create: { width: 2400, height: 1200, channels: 3, background: "#1B3B8C" } }).png().toBuffer();
    const ok = await editor.agent.post("/api/admin/uploads").set("X-CSRF-Token", editor.csrf).attach("image", png, "photo.png").expect(201);
    assert.match(ok.body.url, /^\/uploads\/\d{4}-\d{2}-[a-f0-9]{18}\.webp$/);
    assert.equal(ok.body.width, 1600, "resized to max 1600px");
    const file = path.join(cfg.uploadDir, path.basename(ok.body.url));
    assert.ok(fs.existsSync(file));
    const served = await request(app).get(ok.body.url).expect(200);
    assert.equal(served.headers["content-type"], "image/webp");
    assert.equal(served.headers["x-content-type-options"], "nosniff");

    await editor.agent.post("/api/admin/uploads").set("X-CSRF-Token", editor.csrf)
      .attach("image", Buffer.from("<script>alert(1)</script>"), { filename: "evil.png", contentType: "image/png" }).expect(400);
    await editor.agent.post("/api/admin/uploads").set("X-CSRF-Token", editor.csrf)
      .attach("image", Buffer.alloc(6 * 1024 * 1024, 1), { filename: "big.jpg", contentType: "image/jpeg" }).expect(400);
    await request(app).post("/api/admin/uploads").attach("image", png, "photo.png").expect(401);
    const trav = await request(app).get("/uploads/..%2f..%2fpackage.json");
    assert.ok([400, 403, 404].includes(trav.status), "path traversal refused");
    assert.doesNotMatch(trav.text || "", /oasis-still-waters-api/);
  });

  test("featured image must be an uploaded/site image, not an arbitrary URL scheme", async () => {
    await editor.agent.post("/api/admin/blog").set("X-CSRF-Token", editor.csrf)
      .send({ title: "Bad image", featured_image: "javascript:alert(1)" }).expect(400);
    await editor.agent.post("/api/admin/blog").set("X-CSRF-Token", editor.csrf)
      .send({ title: "Good image", featured_image: "/uploads/2026-12-abc.webp" }).expect(201);
  });
});

describe("persistence", () => {
  test("data survives a restart (file database)", async () => {
    const os = require("os");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "oasis-db-"));
    const dbPath = path.join(dir, "oasis.db");
    const first = makeApp({ databasePath: dbPath });
    const { orderPayload } = require("./helpers");
    const res = await request(first.app).post("/api/orders").send(orderPayload({ customer_phone: "0700123123" })).expect(201);
    first.db.close();
    const second = makeApp({ databasePath: dbPath, _second: true });
    const n = second.db.prepare("SELECT COUNT(*) n FROM orders WHERE order_reference = ?").get(res.body.order.reference).n;
    assert.equal(n, 1);
    assert.equal(second.db.prepare("SELECT COUNT(*) n FROM products").get().n >= 5, true, "seed didn't duplicate");
    assert.equal(second.db.prepare("SELECT COUNT(*) n FROM blog_posts").get().n, 4);
    second.db.close();
  });
});
