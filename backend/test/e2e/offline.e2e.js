"use strict";
/**
 * Browser test: the website with the backend DOWN (or failing mid-order).
 * Run with:  npm run test:e2e:offline
 *
 *  - /blog and its articles load from the static copy (as Netlify serves it)
 *  - products still show, checkout switches to WhatsApp ordering by itself,
 *    and the WhatsApp message carries the customer's whole order
 *  - a backend that hangs (asleep) also switches checkout to WhatsApp
 *  - an order that fails at "Place Order" switches to WhatsApp, keeping the form
 *  - order tracking points to WhatsApp when it can't reach the backend
 */
const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");
const { execFileSync } = require("child_process");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { loadConfig } = require("../../src/config");
const { createApp } = require("../../src/app");

const ROOT = path.join(__dirname, "..", "..", "..");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "oasis-offline-"));
const IGNORE = /fonts\.g|googleapis|gstatic|google\.com|ERR_TUNNEL|ERR_NAME|ERR_INTERNET|net::ERR|status of 50[234]|Failed to load resource/;
let step = 0;
const ok = (msg) => console.log(`  ✓ ${++step}. ${msg}`);

const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".json": "application/json",
  ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".woff2": "font/woff2",
  ".ico": "image/x-icon", ".xml": "application/xml", ".mp4": "video/mp4" };

/** Serves the site the way Netlify does, with the backend unreachable. */
function netlifyLike(blogOut, api) {
  return http.createServer((req, res) => {
    const url = new URL(req.url, "http://x");
    let p = decodeURIComponent(url.pathname);
    if (p.startsWith("/api/") || p.startsWith("/uploads/")) return api(req, res);
    if (p === "/blog") p = "/blog/index.html";
    if (p.endsWith("/")) p += "index.html";
    const base = p.startsWith("/blog/") ? blogOut : ROOT;
    let file = path.join(base, p);
    if (!path.extname(file) && fs.existsSync(file + ".html")) file += ".html";
    if (!file.startsWith(base) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404, { "Content-Type": TYPES[".html"] });
      return res.end(fs.readFileSync(path.join(ROOT, "404.html")));
    }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  });
}
const listen = (srv) => new Promise((r) => srv.listen(0, "127.0.0.1", () => r(`http://127.0.0.1:${srv.address().port}`)));

(async () => {
  // A real backend, to build the static blog from and for the mid-order failure.
  const cfg = loadConfig({
    databasePath: path.join(tmp, "e2e.db"), uploadDir: path.join(tmp, "uploads"), frontendDir: ROOT,
    serveStatic: true, cookieSecure: false, proxySecret: "", isProd: false, smtp: { host: "", to: "", from: "" },
  });
  const app = createApp(cfg);
  const backend = app.listen(0);
  const API = `http://127.0.0.1:${backend.address().port}`;
  const blogOut = path.join(tmp, "site");
  execFileSync(process.execPath, [path.join(__dirname, "..", "..", "scripts", "build-static-blog.js")], {
    env: { ...process.env, BLOG_SOURCE_URL: API, BLOG_OUT_DIR: blogOut }, stdio: "pipe",
  });

  let apiMode = "down"; // down: 502 like Netlify with a dead backend · hang: never answers
  const site = netlifyLike(path.join(blogOut), (req, res) => {
    if (apiMode === "hang") return; // leave the request open
    res.writeHead(502, { "Content-Type": "text/html" });
    res.end("<h1>502 Bad Gateway</h1>");
  });
  const S = await listen(site);

  const browser = await chromium.launch();
  const errors = [];
  const watch = (page) => {
    page.on("pageerror", (e) => errors.push(`${page.url()} pageerror: ${e.message}`));
    page.on("console", (m) => { if (m.type() === "error" && !IGNORE.test(m.text())) errors.push(`${page.url()}: ${m.text()}`); });
  };
  // Record WhatsApp links instead of opening them.
  const recordOpens = (ctx) => ctx.addInitScript(() => {
    window.__opened = [];
    window.open = (url) => { window.__opened.push(String(url)); return null; };
  });

  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await recordOpens(ctx);
    const p = await ctx.newPage();
    watch(p);

    // 1. blog without the backend
    await p.goto(`${S}/blog`);
    assert.equal(await p.locator(".post-card").count(), 4, "4 article cards");
    await p.locator(".post-card-title a", { hasText: "International Day of Persons" }).click();
    await p.waitForURL(/\/blog\/international-day-of-persons-with-disabilities-2026$/);
    assert.match(await p.locator("h1").innerText(), /International Day of Persons with Disabilities/);
    const imgOk = await p.locator(".article-figure img").evaluate((i) => i.complete && i.naturalWidth > 0);
    assert.ok(imgOk, "article photo loads");
    await p.locator(".article-meta .tag").click();
    await p.waitForURL(/\/blog\/category\/community-and-sponsorship$/);
    assert.ok(await p.locator(".post-card", { hasText: "International Day" }).count());
    await p.locator(".blog-filter a", { hasText: "Company News" }).click();
    await p.waitForURL(/\/blog\/category\/company-news$/);
    assert.ok(await p.locator(".post-card", { hasText: "Our Story" }).count());
    ok("blog, articles, photos and categories load with the backend down");

    // 2. products still show; checkout switches to WhatsApp by itself
    await p.goto(`${S}/index.html`);
    await p.waitForSelector(".product-card [data-add-to-cart]", { timeout: 12000 });
    assert.ok(await p.locator(".product-card .price", { hasText: "Price on request" }).count(), "prices fall back");
    await p.locator(".product-card", { hasText: "20 Litre" }).locator("[data-add-to-cart]").click();
    await p.waitForSelector(".cart-drawer.is-open");
    await p.locator(".cart-continue").click();
    await p.locator(".product-card", { hasText: "500ml" }).locator("[data-add-to-cart]").click();
    await p.goto(`${S}/checkout.html`);
    await p.waitForSelector("[data-offline-note]:not([hidden])", { timeout: 12000 });
    assert.match(await p.locator("[data-submit]").innerText(), /Send Order via WhatsApp/);
    assert.ok(await p.locator("[data-whatsapp-order]").isHidden(), "duplicate WhatsApp link hidden");
    assert.match(await p.locator("[data-branch-label]").innerText(), /Branch to send your order to \*/);
    await p.locator(".checkout-summary").screenshot({ path: path.join(tmp, "checkout-whatsapp-mode.png") });
    ok("checkout opens in WhatsApp mode when the backend is down");

    // 3. same validation; branch required
    await p.fill("#co-name", "Jane Achieng");
    await p.fill("#co-phone", "0712 345 678");
    await p.fill("#co-location", "Kadongo");
    await p.fill("#co-address", "Near the market, blue gate");
    await p.fill("#co-notes", "Before noon please");
    await p.locator("[data-submit]").click();
    assert.match(await p.locator("#co-branch-err").innerText(), /Choose the branch/);
    assert.deepEqual(await p.evaluate(() => window.__opened), []);
    ok("fields are still checked, and a branch must be chosen");

    // 4. send → WhatsApp with the whole order, to that branch
    await p.selectOption("#co-branch", "oyugis");
    await p.locator("[data-submit]").click();
    await p.waitForSelector("[data-checkout-state='whatsapp-sent']:not([hidden])");
    const opened = await p.evaluate(() => window.__opened);
    assert.equal(opened.length, 1);
    assert.ok(opened[0].startsWith("https://wa.me/254143196403?text="), opened[0]);
    const msg = decodeURIComponent(opened[0].split("?text=")[1]);
    for (const part of ["(Oyugis Branch)", "Name: Jane Achieng", "Phone: 0712 345 678", "Delivery to: Kadongo, Near the market, blue gate",
      "- 20 Litre PET Bottle x1", "- 500ml Bottle x1", "Notes: Before noon please"]) {
      assert.ok(msg.includes(part), `message has "${part}":\n${msg}`);
    }
    assert.match(await p.locator("[data-sent-branch]").innerText(), /Oyugis Branch/);
    assert.equal(await p.locator("[data-sent-again]").getAttribute("href"), opened[0]);
    assert.equal(await p.evaluate(() => Object.keys(window.OasisCart.raw()).length), 0, "cart emptied");
    ok("order goes to the chosen branch on WhatsApp with every detail; cart emptied");

    // 5. a backend that never answers (asleep) also switches to WhatsApp
    apiMode = "hang";
    await p.goto(`${S}/index.html`);
    await p.waitForSelector(".product-card [data-add-to-cart]", { timeout: 15000 });
    await p.evaluate(() => window.OasisCart.setQty("5l", 1));
    const t0 = Date.now();
    await p.goto(`${S}/checkout.html`, { waitUntil: "domcontentloaded" });
    await p.waitForSelector("[data-offline-note]:not([hidden])", { timeout: 20000 });
    const waited = Math.round((Date.now() - t0) / 1000);
    assert.ok(waited <= 12, `switched after ${waited}s`);
    ok(`a backend that doesn't answer switches checkout to WhatsApp within ${waited}s`);

    // 6. order tracking when the backend is down
    apiMode = "down";
    await p.goto(`${S}/track-order.html?ref=OSW-TEST1`);
    await p.fill("#track-form [name=phone]", "0712345678");
    await p.locator("#track-form [type=submit]").click();
    await p.waitForSelector("[data-track-status] a[href^='https://wa.me/']");
    assert.match(await p.locator("[data-track-status]").innerText(), /isn't available right now/);
    ok("order tracking offers WhatsApp when it can't reach the backend");

    // 7. backend up, but the order itself fails → switch, keep the form
    const live = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
    await recordOpens(live);
    const m = await live.newPage();
    watch(m);
    await m.goto(`${API}/index.html`);
    await m.waitForFunction(() => window.OASIS && window.OASIS.productsSource === "api");
    await m.evaluate(() => window.OasisCart.setQty("20l", 2));
    await m.route("**/api/orders", (route) => route.abort("connectionreset"));
    await m.goto(`${API}/checkout.html`);
    await m.waitForSelector("#checkout-form:not([hidden])");
    assert.ok(await m.locator("[data-offline-note]").isHidden(), "normal mode while the backend answers");
    assert.match(await m.locator("[data-submit]").innerText(), /Place Order/);
    await m.fill("#co-name", "Otieno Okoth");
    await m.fill("#co-phone", "0722 000 111");
    await m.fill("#co-location", "Mbita");
    await m.fill("#co-address", "Opposite the jetty");
    await m.locator("[data-submit]").click();
    await m.waitForSelector("[data-offline-note]:not([hidden])");
    assert.match(await m.locator("[data-offline-why]").innerText(), /couldn't reach our online ordering/);
    assert.equal(await m.inputValue("#co-name"), "Otieno Okoth", "form kept");
    assert.equal(await m.evaluate(() => document.activeElement.id), "co-branch", "branch picker focused");
    await m.selectOption("#co-branch", "mbita");
    await m.locator("[data-submit]").click();
    await m.waitForSelector("[data-checkout-state='whatsapp-sent']:not([hidden])");
    const sent = await m.evaluate(() => window.__opened);
    assert.ok(sent[0].startsWith("https://wa.me/254758261780?text="), sent[0]);
    const msg2 = decodeURIComponent(sent[0].split("?text=")[1]);
    assert.ok(msg2.includes("- 20 Litre PET Bottle x2"), msg2);
    const noOverflow = await m.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    assert.ok(noOverflow, "no sideways scroll on the phone");
    ok("an order that fails mid-checkout switches to WhatsApp and keeps everything typed (phone)");

    assert.ok(await m.locator("[data-checkout-state='whatsapp-sent'] h2").isVisible());
    const inView = await m.locator("[data-checkout-state='whatsapp-sent'] h2").evaluate((h) => {
      const r = h.getBoundingClientRect();
      return r.top >= 0 && r.bottom <= window.innerHeight;
    });
    assert.ok(inView, "the 'tap Send' message is on screen");
    await m.screenshot({ path: path.join(tmp, "sent-mobile.png") });
    await p.goto(`${S}/blog`);
    await p.screenshot({ path: path.join(tmp, "blog-offline.png") });

    assert.deepEqual(errors, [], "no JavaScript errors:\n" + errors.join("\n"));
    ok("no JavaScript errors");
    console.log(`\nAll ${step} offline checks passed. Screenshots: ${tmp}`);
  } finally {
    await browser.close();
    site.closeAllConnections && site.closeAllConnections();
    site.close();
    backend.close();
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
