"use strict";
/**
 * Netlify "signed proxy" support.
 *
 * netlify.toml proxies /api, /uploads and /blog to this server with
 * `signed = "NETLIFY_PROXY_SECRET"`. Netlify then adds an `x-nf-sign`
 * header: a JWT (HS256) signed with that secret. When NETLIFY_PROXY_SECRET
 * is set here too, requests without a valid signature are refused — so the
 * API can't be called around the website, and the client IP header Netlify
 * adds (x-nf-client-connection-ip) can be trusted for rate limiting.
 */
const crypto = require("crypto");

function b64urlJson(part) {
  return JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
}

function verifyNetlifySignature(token, secret) {
  if (!token || !secret) return false;
  const parts = String(token).split(".");
  if (parts.length !== 3) return false;
  try {
    const header = b64urlJson(parts[0]);
    if (header.alg !== "HS256") return false;
    const expected = crypto.createHmac("sha256", secret).update(`${parts[0]}.${parts[1]}`).digest();
    const got = Buffer.from(parts[2], "base64url");
    if (got.length !== expected.length || !crypto.timingSafeEqual(got, expected)) return false;
    const payload = b64urlJson(parts[1]);
    if (payload.iss && payload.iss !== "netlify") return false;
    if (payload.exp && payload.exp * 1000 < Date.now() - 60000) return false;
    return true;
  } catch (_) {
    return false;
  }
}

function requireNetlifyProxy(cfg) {
  return (req, res, next) => {
    if (!cfg.proxySecret || req.path === "/health") return next();
    if (verifyNetlifySignature(req.get("x-nf-sign"), cfg.proxySecret)) {
      req.viaNetlify = true;
      return next();
    }
    res.status(403).json({ error: "Forbidden." });
  };
}

let warnedNoIp = false;

/** Client IP: Netlify's header when the request is verified as proxied, else the socket. */
function clientIp(req) {
  if (req.viaNetlify) {
    const ip = req.get("x-nf-client-connection-ip") || String(req.get("x-forwarded-for") || "").split(",")[0].trim();
    if (ip) return ip;
    if (!warnedNoIp) {
      warnedNoIp = true;
      console.warn("[proxy] Netlify request without a client IP header — rate limits will be shared per proxy address.");
    }
  }
  return req.ip || (req.socket && req.socket.remoteAddress) || "unknown";
}

module.exports = { verifyNetlifySignature, requireNetlifyProxy, clientIp };
