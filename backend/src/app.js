"use strict";
const fs = require("fs");
const path = require("path");
const express = require("express");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const { openDb, migrate } = require("./db");
const { seed } = require("./db/seed");
const { loadSiteConfig, loadShell } = require("./lib/site");
const { loadSession } = require("./lib/auth");
const { requireNetlifyProxy } = require("./lib/proxy");

/**
 * Build the Express app. Tests call this with an in-memory database.
 * @param {object} cfg  from loadConfig()
 * @param {object} [opts] { db }  inject an open database
 */
const { createStaticBlog } = require("./lib/static-blog");

function createApp(cfg, opts = {}) {
  const db = opts.db || openDb(cfg.databasePath);
  migrate(db);
  seed(db, cfg);

  // Re-read the frontend's config/shell at most once a minute so a Netlify
  // redeploy of the same repo is picked up without restarting the API.
  const cache = {};
  const cached = (key, loader) => () => {
    const c = cache[key];
    if (c && Date.now() - c.at < 60000) return c.value;
    cache[key] = { at: Date.now(), value: loader() };
    return cache[key].value;
  };
  const ctx = {
    db,
    cfg,
    site: cached("site", () => loadSiteConfig(cfg.frontendDir)),
    shell: cached("shell", () => loadShell(cfg.frontendDir)),
  };
  ctx.views = require("./views/blog")(ctx);
  ctx.staticBlog = createStaticBlog(cfg, db, opts.staticBlog);

  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", cfg.trustProxy !== undefined ? cfg.trustProxy : false);

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          "default-src": ["'self'"],
          "script-src": ["'self'", "https://www.googletagmanager.com", "https://cdn.jsdelivr.net"],
          "style-src": ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
          "font-src": ["'self'", "https://fonts.gstatic.com", "data:"],
          "img-src": ["'self'", "data:", "https:"],
          "connect-src": ["'self'", "https://*.google-analytics.com", "https://api.emailjs.com"],
          "frame-src": ["https://www.google.com"],
          "object-src": ["'none'"],
          "base-uri": ["'self'"],
          "form-action": ["'self'"],
          "frame-ancestors": ["'self'"],
        },
      },
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: "same-site" },
      hsts: cfg.isProd ? { maxAge: 31536000, includeSubDomains: true } : false,
    })
  );

  app.get("/health", (_req, res) => {
    db.prepare("SELECT 1").get();
    res.json({ ok: true });
  });

  app.use(requireNetlifyProxy(cfg));
  app.use(cookieParser());
  app.use(express.json({ limit: "300kb" }));
  app.use(loadSession(db));

  // Uploaded images: random names, re-encoded by sharp, served as plain files.
  app.use(
    "/uploads",
    express.static(cfg.uploadDir, {
      fallthrough: false,
      dotfiles: "deny",
      index: false,
      maxAge: "30d",
      immutable: true,
      setHeaders: (res) => {
        res.set("X-Content-Type-Options", "nosniff");
        res.set("Content-Security-Policy", "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'");
      },
    })
  );

  app.use("/api/admin", require("./routes/admin")(ctx));
  app.use("/api", require("./routes/public")(ctx));
  app.use("/api", (_req, res) => res.status(404).json({ error: "Not found." }));
  app.use("/", require("./routes/pages")(ctx));

  if (cfg.serveStatic) {
    // Local development / e2e tests only: behave like Netlify does in production.
    app.get("/blog.html", (_req, res) => res.redirect(301, "/blog"));
    app.use(["/backend", "/node_modules", "/.git"], (_req, res) => res.status(404).send("Not found"));
    app.get("/admin", (req, res, next) => (req.path === "/admin" && !req.originalUrl.startsWith("/admin/") ? res.redirect(301, "/admin/") : next()));
    app.use(express.static(cfg.frontendDir, { dotfiles: "ignore", extensions: ["html"] }));
  }

  // Errors: expected ones (validation, 404, upload problems) carry .expose.
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, _next) => {
    if (err.type === "entity.parse.failed") return res.status(400).json({ error: "Invalid request." });
    if (err.type === "entity.too.large") return res.status(413).json({ error: "That request is too large." });
    if (err.status === 404 && req.path.startsWith("/uploads")) return res.status(404).end();
    if (err.expose && err.status && err.status < 500) {
      return res.status(err.status).json({ error: err.message, ...(err.field ? { fields: { [err.field]: err.message } } : {}) });
    }
    console.error("[error]", req.method, req.path, err);
    res.status(500).json({ error: "Something went wrong on our side. Please try again, or call us to place your order." });
  });

  app.locals.db = db;
  app.locals.ctx = ctx;
  return app;
}

module.exports = { createApp };
