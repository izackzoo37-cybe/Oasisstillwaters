"use strict";
/** CLI: npm run migrate — applies pending migrations, then seeds an empty DB. */
const { loadConfig } = require("../config");
const { openDb, migrate } = require("./index");
const { seed } = require("./seed");

const cfg = loadConfig();
const db = openDb(cfg.databasePath);
const applied = migrate(db);
console.log(applied.length ? `Applied: ${applied.join(", ")}` : "Database is up to date.");
const seeded = seed(db, cfg);
if (seeded.length) console.log(`Seeded: ${seeded.join(", ")}`);
db.close();
