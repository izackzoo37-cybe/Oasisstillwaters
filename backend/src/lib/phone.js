"use strict";
/**
 * Kenyan phone numbers: accepts 07XX…, 01XX…, +2547…, 2541…, with spaces or
 * dashes, and normalises to 2547XXXXXXXX / 2541XXXXXXXX (12 digits).
 * Returns null when the number isn't a valid Kenyan mobile.
 */
function normalizeKenyanPhone(input) {
  const digits = String(input || "").replace(/[\s\-().]/g, "").replace(/^\+/, "");
  let m;
  if ((m = digits.match(/^0([17]\d{8})$/))) return "254" + m[1];
  if ((m = digits.match(/^254([17]\d{8})$/))) return "254" + m[1];
  if ((m = digits.match(/^([17]\d{8})$/))) return "254" + m[1];
  return null;
}

function displayPhone(normalized) {
  const s = String(normalized || "");
  if (!/^254\d{9}$/.test(s)) return s;
  const local = "0" + s.slice(3);
  return `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}`;
}

module.exports = { normalizeKenyanPhone, displayPhone };
