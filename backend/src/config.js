"use strict";
/**
 * Runtime configuration — every value comes from environment variables
 * (see .env.example). Nothing secret is hard-coded or committed.
 */
const path = require("path");

try {
  // Optional: load backend/.env in local development (never committed).
  process.loadEnvFile && process.loadEnvFile(path.join(__dirname, "..", ".env"));
} catch (_) {
  /* no .env file — fine in production, where the host sets env vars */
}

function bool(v, dflt) {
  if (v === undefined || v === "") return dflt;
  return /^(1|true|yes|on)$/i.test(String(v));
}
function int(v, dflt) {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : dflt;
}

function loadConfig(overrides = {}) {
  const env = process.env;
  const isProd = (overrides.nodeEnv || env.NODE_ENV) === "production";
  const cfg = {
    nodeEnv: env.NODE_ENV || "development",
    isProd,
    port: int(env.PORT, 8787),
    // Public site origin, used for canonical URLs, sitemaps and the Origin
    // check on admin writes. No trailing slash.
    siteUrl: (env.SITE_URL || "https://oasisstillwaters.co.ke").replace(/\/+$/, ""),
    // Extra origins allowed to send admin writes (comma-separated), e.g. a
    // Netlify deploy-preview URL. SITE_URL is always allowed.
    allowedOrigins: (env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean),
    databasePath: env.DATABASE_PATH || path.join(__dirname, "..", "data", "oasis.db"),
    uploadDir: env.UPLOAD_DIR || path.join(__dirname, "..", "data", "uploads"),
    // Root of the static frontend (the repo root). Used to read js/config.js
    // (branches, seed products) and blog.html (page shell for /blog pages).
    frontendDir: env.FRONTEND_DIR || path.join(__dirname, "..", ".."),
    // When set, every request must carry Netlify's signed-proxy header
    // (x-nf-sign) made with this secret, so the API can only be reached
    // through oasisstillwaters.co.ke and client IPs can be trusted.
    proxySecret: env.NETLIFY_PROXY_SECRET || "",
    // Netlify build hook URL. When set, article and category changes ask
    // Netlify to rebuild the static copy of the blog (see DEPLOYMENT.md).
    netlifyBuildHook: env.NETLIFY_BUILD_HOOK || "",
    // Serve the static frontend from this process (local dev / e2e tests only).
    serveStatic: bool(env.SERVE_STATIC, false),
    sessionDays: int(env.SESSION_DAYS, 7),
    cookieSecure: bool(env.COOKIE_SECURE, isProd),
    orderRateLimit: int(env.ORDER_RATE_LIMIT, 5), // orders per IP per 10 minutes
    loginRateLimit: int(env.LOGIN_RATE_LIMIT, 10), // login attempts per IP per 15 minutes
    smtp: {
      host: env.SMTP_HOST || "",
      port: int(env.SMTP_PORT, 587),
      user: env.SMTP_USER || "",
      pass: env.SMTP_PASS || "",
      from: env.SMTP_FROM || "",
      to: env.ORDER_NOTIFY_EMAIL || "",
    },
  };
  return Object.assign(cfg, overrides);
}

module.exports = { loadConfig };
