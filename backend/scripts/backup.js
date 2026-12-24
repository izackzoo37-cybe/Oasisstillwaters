"use strict";
/**
 * npm run backup [-- --out /path/file.db]
 * Safe online backup of the SQLite database (consistent even while the
 * server is running). Default: next to the database, dated.
 */
const path = require("path");
const Database = require("better-sqlite3");
const { loadConfig } = require("../src/config");

const cfg = loadConfig();
const i = process.argv.indexOf("--out");
const out = i > -1 ? process.argv[i + 1]
  : path.join(path.dirname(cfg.databasePath), `backup-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.db`);
const db = new Database(cfg.databasePath, { readonly: true, fileMustExist: true });
db.backup(out)
  .then(() => { console.log(`Backup written to ${out}`); db.close(); })
  .catch((err) => { console.error("Backup failed:", err.message); process.exit(1); });
