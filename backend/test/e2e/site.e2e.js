"use strict";
/**
 * Browser end-to-end test: the real website + admin dashboard against a
 * throw-away database. Run with:  npm run test:e2e
 * (first time: npm i -D playwright && npx playwright install chromium)
 *
 * Covers cart (add / quantity / remove), checkout validation, order
 * submission + confirmation, order tracking, admin sign-in, order in the
 * dashboard, status change, print view, product price edit, blog
 * create → publish → public, mobile layouts, and that every existing page
 * still loads without JavaScript errors.
 */
const fs = require("fs");
const os = require("os");
const path = require("path");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { loadConfig } = require("../../src/config");
const { createApp } = require("../../src/app");
const { hashPassword } = require("../../src/lib/auth");

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "oasis-e2e-"));
const cfg = loadConfig({
  databasePath: path.join(tmp, "e2e.db"),
  uploadDir: path.join(tmp, "uploads"),
  frontendDir: path.join(__dirname, "..", "..", ".."),
  serveStatic: true,
  cookieSecure: false,
  proxySecret: "",
  isProd: false,
  smtp: { host: "", to: "", from: "" },
});
const app = createApp(cfg);
app.locals.db.prepare("INSERT INTO users (email, display_name, password_hash, role) VALUES (?, ?, ?, ?)")
  .run("e2e@oasis.test", "E2E Admin", hashPassword("e2e-password-123"), "admin");
app.locals.db.prepare("UPDATE products SET price = 450 WHERE slug = '20l'").run();

const IGNORE = /fonts\.g|googleapis|gstatic|google\.com|ERR_TUNNEL|ERR_NAME|ERR_INTERNET|net::ERR|401 \(Unauthorized\)/;
let step = 0;
const ok = (msg) => console.log(`  ✓ ${++step}. ${msg}`);

(async () => {
  const server = app.listen(0);
  const B = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  const errors = [];
  const watch = (page) => {
    page.on("pageerror", (e) => errors.push(`${page.url()} pageerror: ${e.message}`));
    page.on("console", (m) => { if (m.type() === "error" && !IGNORE.test(m.text())) errors.push(`${page.url()}: ${m.text()}`); });
    page.on("dialog", (d) => d.accept(d.type() === "prompt" ? "Out of area" : undefined));
  };
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const p = await ctx.newPage();
    watch(p);

    // 20. existing pages still work
    for (const page of ["index", "products", "about", "business", "locations", "contact"]) {
      await p.goto(`${B}/${page}.html`);
      await p.waitForLoadState("load");
      assert.ok(await p.locator(".site-header").count(), `${page} header`);
    }
    await p.goto(`${B}/locations.html`);
    await p.waitForSelector(".branch-card");
    await p.goto(`${B}/blog.html`);
    assert.match(p.url(), /\/blog$/);
    ok("existing pages load; /blog.html redirects to /blog");

    // 1. browsing with live prices
    await p.goto(`${B}/index.html`);
    await p.waitForSelector(".product-card .price");
    assert.ok((await p.locator(".product-card .price", { hasText: "KES 450" }).count()) >= 1, "20L price shown");
    ok("product cards show prices from the database");

    // 2/3. cart add, quantity, remove
    const card20 = p.locator(".product-card", { hasText: "20 Litre" });
    await card20.locator("[data-add-to-cart]").click();
    await p.waitForSelector(".cart-drawer.is-open");
    await p.locator(".cart-drawer [data-qty-inc]").first().click();
    assert.equal(await p.locator(".cart-subtotal").textContent(), "KES 900");
    await p.locator(".cart-continue").click();
    await p.locator(".product-card", { hasText: "500ml" }).locator("[data-add-to-cart]").click();
    await p.locator(".cart-toggle").first().click();
    assert.equal(await p.locator(".cart-drawer .cart-item").count(), 2);
    await p.locator('.cart-drawer [data-remove="500ml"]').click();
    assert.equal(await p.locator(".cart-drawer .cart-item").count(), 1);
    assert.equal(await p.locator(".cart-badge").first().textContent(), "2");
    ok("cart: add, quantity change, remove, subtotal and badge");

    // 4. checkout validation
    await p.locator(".cart-checkout").click();
    await p.waitForSelector("#checkout-form:not([hidden])");
    await p.click("[data-submit]");
    assert.ok((await p.locator(".field-error:not(:empty)").count()) >= 3);
    await p.fill("#co-name", "Jane Achieng");
    await p.fill("#co-phone", "12345");
    await p.fill("#co-location", "Kadongo");
    await p.fill("#co-address", "Blue gate near the market");
    await p.click("[data-submit]");
    assert.match(await p.locator("#co-phone-err").textContent(), /valid Kenyan phone/);
    ok("checkout validation messages");

    // 5. successful order → confirmation
    await p.fill("#co-phone", "0712 345 678");
    assert.equal(await p.locator("[data-summary-total]").textContent(), "KES 900");
    await p.click("[data-submit]");
    await p.waitForURL(/order-confirmation\.html\?ref=OSW-/);
    const ref = (await p.locator("[data-confirm-ref]").textContent()).trim();
    assert.match(ref, /^OSW-\d{6}-[A-Z0-9]{5}$/);
    assert.match(await p.locator(".confirm-card").textContent(), /No payment has been taken/);
    assert.match(await p.locator("[data-confirm-whatsapp]").getAttribute("href"), /wa\.me\/254/);
    assert.equal(await p.locator(".cart-badge").first().isHidden(), true, "cart cleared");
    ok(`order placed (${ref}); confirmation shows reference and WhatsApp option`);

    // tracking
    await p.goto(`${B}/track-order.html?ref=${ref}`);
    await p.fill("#tr-phone", "0712345678");
    await p.click("#track-form button[type=submit]");
    await p.waitForSelector(".status-pill");
    assert.equal(await p.locator(".status-pill").textContent(), "Pending");
    ok("order lookup by reference + phone");

    // 18. admin requires sign-in
    await p.goto(`${B}/admin/`);
    await p.waitForURL(/login\.html/);
    await p.fill("input[name=email]", "e2e@oasis.test");
    await p.fill("input[name=password]", "e2e-password-123");
    await p.click("button[type=submit]");
    await p.waitForSelector(".stat");
    ok("admin sign-in");

    // 7/8/9. order in dashboard, status update, print
    await p.goto(`${B}/admin/#/orders`);
    await p.waitForSelector(`#ol >> text=${ref}`);
    await p.locator(`#ol tr`, { hasText: ref }).click();
    await p.waitForSelector("[data-quick=confirmed]");
    await p.click("[data-quick=confirmed]");
    await p.waitForSelector(".card-head .pill--confirmed");
    await p.fill("#nf textarea", "Deliver after 2pm");
    await p.click("#nf button");
    await p.emulateMedia({ media: "print" });
    assert.equal(await p.locator(".side").isVisible(), false, "sidebar hidden in print");
    assert.equal(await p.locator(".print-only").first().isVisible(), true);
    await p.emulateMedia({ media: "screen" });
    ok("order visible in dashboard, confirmed, notes saved, print layout");

    // product price edit reflects on the site
    await p.goto(`${B}/admin/#/products`);
    await p.locator("tbody tr", { hasText: "1 Litre" }).click();
    await p.fill("input[name=price]", "60");
    await p.click("#pf button.b--primary");
    await p.waitForURL(/#\/products$/);
    const prod = await (await ctx.request.get(`${B}/api/products/1l`)).json();
    assert.equal(prod.product.price, 60);
    ok("product price edited in admin");

    // 10-15. blog create → draft hidden → publish → public
    await p.goto(`${B}/admin/#/blog/new`);
    await p.waitForSelector("#editor .ql-editor");
    await p.fill("input[name=title]", "E2E Holiday Schedule");
    await p.click("#editor .ql-editor");
    await p.keyboard.type("Open every day through the holidays.");
    const [chooser] = await Promise.all([p.waitForEvent("filechooser"), p.click("[data-fupload]")]);
    const sharp = require("sharp");
    const img = path.join(tmp, "photo.png");
    await sharp({ create: { width: 800, height: 500, channels: 3, background: "#2A56B8" } }).png().toFile(img);
    await chooser.setFiles(img);
    await p.waitForFunction(() => /\/uploads\//.test(document.querySelector("input[name=featured_image]").value));
    await p.click("[data-save=draft]");
    await p.waitForURL(/#\/blog\/\d+$/);
    assert.equal((await ctx.request.get(`${B}/blog/e2e-holiday-schedule`)).status(), 404);
    await p.waitForSelector("[data-save=published]");
    await p.click("[data-save=published]");
    await p.waitForSelector(".pill--published");
    const pub = await ctx.request.get(`${B}/blog/e2e-holiday-schedule`);
    assert.equal(pub.status(), 200);
    assert.match(await pub.text(), /Open every day through the holidays/);
    ok("blog: draft hidden, published visible, featured image uploaded");

    await p.goto(`${B}/blog`);
    await p.waitForSelector(".post-card");
    assert.ok(await p.locator(".post-card", { hasText: "E2E Holiday Schedule" }).count());
    ok("public blog listing shows the new article");

    // 17. mobile
    const m = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    watch(m);
    await m.goto(`${B}/products.html`);
    await m.waitForSelector(".coverflow-info [data-add-to-cart]");
    await m.locator(".coverflow-info [data-add-to-cart]").first().click();
    await m.goto(`${B}/checkout.html`);
    await m.waitForSelector("#checkout-form:not([hidden])");
    const overflow = await m.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    assert.equal(overflow, false, "no horizontal scroll on mobile checkout");
    await m.goto(`${B}/blog/e2e-holiday-schedule`);
    assert.equal(await m.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1), false);
    ok("mobile: cart + checkout + article fit a 390px screen");

    assert.deepEqual(errors, [], "no JavaScript errors");
    ok("no JavaScript errors on any page");
    console.log(`\nAll ${step} end-to-end checks passed.`);
  } catch (err) {
    console.error("\nE2E FAILED:", err.message);
    if (errors.length) console.error("Console errors:\n" + errors.join("\n"));
    process.exitCode = 1;
  } finally {
    await browser.close();
    server.close();
    app.locals.db.close();
  }
})();
