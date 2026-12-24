"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const request = require("supertest");
const { loadConfig } = require("../src/config");
const { createApp } = require("../src/app");
const { openDb } = require("../src/db");
const { hashPassword } = require("../src/lib/auth");

/** Fresh app + in-memory database for each test file. */
function makeApp(overrides = {}, appOpts = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "oasis-test-"));
  const cfg = loadConfig({
    nodeEnv: "test",
    isProd: false,
    databasePath: overrides.databasePath || ":memory:",
    uploadDir: path.join(tmp, "uploads"),
    frontendDir: path.join(__dirname, "..", ".."),
    proxySecret: "",
    cookieSecure: false,
    siteUrl: "https://oasisstillwaters.co.ke",
    orderRateLimit: 50,
    loginRateLimit: 50,
    smtp: { host: "", to: "", from: "" },
    ...overrides,
  });
  const db = openDb(cfg.databasePath);
  const app = createApp(cfg, { db, ...appOpts });
  db.prepare("INSERT OR IGNORE INTO users (email, display_name, password_hash, role) VALUES (?, ?, ?, ?)")
    .run("admin@oasis.test", "Ada Admin", hashPassword("admin-password-1"), "admin");
  db.prepare("INSERT OR IGNORE INTO users (email, display_name, password_hash, role) VALUES (?, ?, ?, ?)")
    .run("editor@oasis.test", "Eddie Editor", hashPassword("editor-password-1"), "editor");
  return { app, db, cfg, tmp };
}

/** Logged-in agent; returns { agent, csrf }. */
async function login(app, email = "admin@oasis.test", password = "admin-password-1") {
  const agent = request.agent(app);
  const res = await agent.post("/api/admin/login").send({ email, password }).expect(200);
  return { agent, csrf: res.body.csrf };
}

function orderPayload(extra = {}) {
  return {
    idempotency_key: "k" + Math.random().toString(36).slice(2) + Date.now().toString(36),
    customer_name: "Jane Achieng",
    customer_phone: "0712 345 678",
    delivery_method: "delivery",
    delivery_location: "Kadongo",
    delivery_address: "Near the market, blue gate",
    items: [{ product: "20l", quantity: 2 }, { product: "500ml", quantity: 3 }],
    ...extra,
  };
}

module.exports = { makeApp, login, orderPayload, request };
