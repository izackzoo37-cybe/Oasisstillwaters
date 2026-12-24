"use strict";
/**
 * Create (or reset) an administrator account from the command line:
 *
 *   npm run create-admin -- --email you@example.com --name "Jane Doe"
 *
 * The password is read from ADMIN_PASSWORD, or typed at a hidden prompt —
 * never passed as a command-line argument (it would end up in shell history).
 */
const readline = require("readline");
const { loadConfig } = require("../src/config");
const { openDb, migrate, now } = require("../src/db");
const { hashPassword } = require("../src/lib/auth");

function arg(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}

function askHidden(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (s) => { if (!rl.stdoutMuted) rl.output.write(s); };
    rl.question(question, (answer) => { rl.close(); process.stdout.write("\n"); resolve(answer); });
    rl.stdoutMuted = true;
  });
}

(async () => {
  const email = (arg("email") || "").trim().toLowerCase();
  const name = arg("name") || "Administrator";
  const role = arg("role") === "editor" ? "editor" : "admin";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    console.error('Usage: npm run create-admin -- --email you@example.com --name "Your Name" [--role editor]');
    process.exit(1);
  }
  const password = process.env.ADMIN_PASSWORD || (await askHidden("Password (min 10 characters): "));
  if (!password || password.length < 10) {
    console.error("Password must be at least 10 characters.");
    process.exit(1);
  }
  const cfg = loadConfig();
  const db = openDb(cfg.databasePath);
  migrate(db);
  const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
  if (existing) {
    db.prepare("UPDATE users SET password_hash = ?, role = ?, is_active = 1, updated_at = ? WHERE id = ?")
      .run(hashPassword(password), role, now(), existing.id);
    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(existing.id);
    console.log(`Updated ${email} (${role}). Existing sessions signed out.`);
  } else {
    db.prepare("INSERT INTO users (email, display_name, password_hash, role) VALUES (?, ?, ?, ?)")
      .run(email, name, hashPassword(password), role);
    console.log(`Created ${role} account for ${email}.`);
  }
  db.close();
})();
