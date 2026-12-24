"use strict";
/**
 * Admin authentication: scrypt password hashes, server-side sessions,
 * role checks and CSRF protection.
 *
 * - The session cookie is HttpOnly + SameSite=Strict (+ Secure in production)
 *   and holds a random 256-bit token; only its SHA-256 is stored.
 * - Every state-changing admin request must also send X-CSRF-Token matching
 *   the session's token (given to the dashboard by GET /api/admin/me) and,
 *   when the browser sends one, an Origin from the site's allow-list.
 */
const crypto = require("crypto");
const { now } = require("../db");

const COOKIE = "oasis_admin";
const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };

function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(String(password), salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString("base64")}$${key.toString("base64")}`;
}

function verifyPassword(password, stored) {
  try {
    const [algo, N, r, p, saltB64, keyB64] = String(stored).split("$");
    if (algo !== "scrypt") return false;
    const expected = Buffer.from(keyB64, "base64");
    const key = crypto.scryptSync(String(password), Buffer.from(saltB64, "base64"), expected.length, {
      N: +N, r: +r, p: +p,
    });
    return crypto.timingSafeEqual(key, expected);
  } catch (_) {
    return false;
  }
}

// A fixed hash to compare against when the email is unknown, so response
// time doesn't reveal which accounts exist.
const DUMMY_HASH = hashPassword(crypto.randomBytes(12).toString("hex"));

const sha256 = (s) => crypto.createHash("sha256").update(s).digest("hex");

function createSession(db, userId, days) {
  const token = crypto.randomBytes(32).toString("base64url");
  const csrf = crypto.randomBytes(24).toString("base64url");
  const expires = new Date(Date.now() + days * 86400000).toISOString();
  db.prepare("INSERT INTO sessions (token_hash, csrf_token, user_id, expires_at) VALUES (?, ?, ?, ?)")
    .run(sha256(token), csrf, userId, expires);
  db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(now());
  return { token, csrf, expires };
}

function cookieOptions(cfg, expires) {
  return {
    httpOnly: true,
    secure: cfg.cookieSecure,
    sameSite: "strict",
    path: "/",
    expires: expires ? new Date(expires) : undefined,
  };
}

/** Attaches req.user / req.session when a valid session cookie is present. */
function loadSession(db) {
  const stmt = db.prepare(`SELECT s.id AS session_id, s.csrf_token, s.expires_at,
      u.id, u.email, u.display_name, u.role, u.is_active
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ?`);
  return (req, _res, next) => {
    const token = req.cookies && req.cookies[COOKIE];
    if (token) {
      const row = stmt.get(sha256(token));
      if (row && row.is_active && row.expires_at > now()) {
        req.session = { id: row.session_id, csrf: row.csrf_token };
        req.user = { id: row.id, email: row.email, display_name: row.display_name, role: row.role };
      }
    }
    next();
  };
}

function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: "Please sign in." });
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: "Please sign in." });
    if (!roles.includes(req.user.role)) return res.status(403).json({ error: "You don't have permission to do that." });
    next();
  };
}

function originAllowed(cfg, origin) {
  if (!origin) return true; // same-origin GET/HEAD or non-browser client; token still required
  const allowed = new Set([cfg.siteUrl, ...cfg.allowedOrigins]);
  try {
    const u = new URL(cfg.siteUrl);
    // www. and bare domain are the same site
    allowed.add(`${u.protocol}//${u.host.startsWith("www.") ? u.host.slice(4) : "www." + u.host}`);
  } catch (_) {}
  if (!cfg.isProd && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return true;
  return allowed.has(origin);
}

/** CSRF guard for every non-GET admin request. */
function csrfProtect(cfg) {
  return (req, res, next) => {
    if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
    if (!originAllowed(cfg, req.get("origin"))) {
      return res.status(403).json({ error: "Request origin not allowed." });
    }
    const sent = req.get("x-csrf-token") || "";
    const expected = (req.session && req.session.csrf) || "";
    if (!expected || sent.length !== expected.length ||
        !crypto.timingSafeEqual(Buffer.from(sent), Buffer.from(expected))) {
      return res.status(403).json({ error: "Security token missing or expired. Refresh the page and try again." });
    }
    next();
  };
}

module.exports = {
  COOKIE, hashPassword, verifyPassword, DUMMY_HASH, createSession, cookieOptions,
  loadSession, requireAuth, requireRole, csrfProtect, sha256, originAllowed,
};
