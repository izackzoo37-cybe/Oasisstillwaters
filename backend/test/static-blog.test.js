"use strict";
/** The static copy of the blog: export endpoint, rebuild trigger, build script. */
const { test, describe, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFile } = require("child_process");
const { makeApp, login, request } = require("./helpers");

const SCRIPT = path.join(__dirname, "..", "scripts", "build-static-blog.js");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function runBuild(env) {
  return new Promise((resolve) => {
    execFile(process.execPath, [SCRIPT], { env: { ...process.env, BLOG_FETCH_TIMEOUT_MS: "3000", ...env } }, (err, stdout, stderr) =>
      resolve({ code: err ? err.code : 0, out: stdout + stderr }));
  });
}

describe("static blog", () => {
  let app, db, admin, hookCalls, server, base;
  const HOOK = "https://api.netlify.com/build_hooks/test-hook";

  before(async () => {
    hookCalls = [];
    const fakeFetch = async (url, opts) => {
      hookCalls.push({ url, method: opts && opts.method });
      return { ok: true, status: 200 };
    };
    ({ app, db } = makeApp({ netlifyBuildHook: HOOK }, { staticBlog: { delayMs: 0, fetch: fakeFetch } }));
    admin = await login(app);
    await new Promise((r) => { server = app.listen(0, "127.0.0.1", r); });
    base = `http://127.0.0.1:${server.address().port}`;
  });
  after(() => {
    app.locals.ctx.staticBlog.stop();
    server.close();
  });

  test("export holds published articles only, with content and related cards", async () => {
    await admin.agent.post("/api/admin/blog").set("X-CSRF-Token", admin.csrf)
      .send({ title: "Secret Draft", content: "<p>Not yet</p>", status: "draft" }).expect(201);
    await admin.agent.post("/api/admin/blog").set("X-CSRF-Token", admin.csrf)
      .send({ title: "Future Post", content: "<p>Later</p>", status: "published", published_at: "2099-01-01T08:00:00.000Z" }).expect(201);
    const res = await request(app).get("/api/blog-export").expect(200);
    assert.equal(res.headers["cache-control"], "no-store");
    const slugs = res.body.posts.map((p) => p.slug);
    assert.equal(slugs.length, 4);
    assert.ok(!slugs.includes("secret-draft") && !slugs.includes("future-post"));
    const p = res.body.posts[0];
    assert.ok(p.content && Array.isArray(p.related) && p.related.length === 3);
    assert.equal(p.related[0].content, undefined);
    assert.equal(p.author_id, undefined);
    assert.ok(res.body.categories.every((c) => "description" in c && c.count > 0));
  });

  test("a dashboard change asks Netlify to rebuild; reads and refused writes don't", async () => {
    hookCalls.length = 0;
    await admin.agent.get("/api/admin/blog").expect(200);
    await admin.agent.post("/api/admin/blog").set("X-CSRF-Token", admin.csrf).send({ title: "" }).expect(400);
    await wait(30);
    assert.equal(hookCalls.length, 0);
    await admin.agent.post("/api/admin/blog").set("X-CSRF-Token", admin.csrf)
      .send({ title: "Rainy Season Deliveries", content: "<p>We still deliver.</p>", status: "published" }).expect(201);
    await wait(30);
    assert.equal(hookCalls.length, 1);
    assert.equal(hookCalls[0].method, "POST");
    assert.ok(hookCalls[0].url.startsWith(HOOK + "?trigger_title="));
  });

  test("a scheduled article whose time has come triggers a rebuild", async () => {
    hookCalls.length = 0;
    const sb = app.locals.ctx.staticBlog;
    assert.equal(sb.checkScheduled(), false);
    db.prepare("UPDATE settings SET value = ? WHERE key = 'static_blog_synced_at'").run("2000-01-01T00:00:00.000Z");
    db.prepare("UPDATE blog_posts SET published_at = ? WHERE slug = 'future-post'").run(new Date(Date.now() - 1000).toISOString());
    assert.equal(sb.checkScheduled(), true);
    await wait(30);
    assert.equal(hookCalls.length, 1);
  });

  test("build script writes the whole blog from the backend", async () => {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), "oasis-static-"));
    const r = await runBuild({ BLOG_SOURCE_URL: base, BLOG_OUT_DIR: out });
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /source: backend/);
    const blogDir = path.join(out, "blog");
    for (const f of ["index.html", "sitemap.xml", "feed.xml", "posts.json", "rainy-season-deliveries.html", "category/company-news.html"]) {
      assert.ok(fs.existsSync(path.join(blogDir, f)), f);
    }
    assert.ok(!fs.existsSync(path.join(blogDir, "secret-draft.html")));
    const article = fs.readFileSync(path.join(blogDir, "rainy-season-deliveries.html"), "utf8");
    assert.match(article, /<h1>Rainy Season Deliveries<\/h1>/);
    assert.match(article, /<base href="\/">/);
    assert.match(article, /rel="canonical" href="https:\/\/www\.oasisstillwaters\.co\.ke\/blog\/rainy-season-deliveries"/);
    const index = fs.readFileSync(path.join(blogDir, "index.html"), "utf8");
    assert.match(index, /Rainy Season Deliveries/);
    assert.doesNotMatch(index, /Secret Draft/); // "Future Post" went live in the previous test
  });

  test("with the backend down, the build keeps the previous copy or the bundled articles", async () => {
    // No server at all → the four articles shipped in the repository.
    const out = fs.mkdtempSync(path.join(os.tmpdir(), "oasis-static-"));
    const r = await runBuild({ BLOG_SOURCE_URL: "http://127.0.0.1:9", BLOG_OUT_DIR: out });
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /source: repository/);
    const snap = JSON.parse(fs.readFileSync(path.join(out, "blog", "posts.json"), "utf8"));
    assert.equal(snap.posts.length, 4);
    assert.ok(fs.existsSync(path.join(out, "blog", "international-day-of-persons-with-disabilities-2026.html")));
  });
});
