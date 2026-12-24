"use strict";
const { loadConfig } = require("./config");
const { createApp } = require("./app");

const cfg = loadConfig();
if (process.env.TRUST_PROXY !== undefined) {
  const v = process.env.TRUST_PROXY;
  cfg.trustProxy = /^\d+$/.test(v) ? parseInt(v, 10) : v === "true" ? true : v === "false" ? false : v;
}
if (cfg.isProd && !cfg.proxySecret) {
  console.warn(
    "[security] NETLIFY_PROXY_SECRET is not set: the API can be called directly (bypassing the website) and " +
    "rate limits can't see real visitor IPs. Set it here AND in Netlify (see DEPLOYMENT.md)."
  );
}

const app = createApp(cfg);
app.locals.ctx.staticBlog.start();
const server = app.listen(cfg.port, () => {
  console.log(`Oasis API listening on :${cfg.port} (${cfg.nodeEnv})${cfg.serveStatic ? " — also serving the website" : ""}`);
});

function shutdown() {
  server.close(() => {
    app.locals.db.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 5000).unref();
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
