"use strict";
/** npm run dev — local development: API + website on http://localhost:8787 (works on Windows too). */
process.env.NODE_ENV = process.env.NODE_ENV || "development";
process.env.SERVE_STATIC = "1";
require("../src/db/migrate");
require("../src/server");
