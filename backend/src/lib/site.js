"use strict";
/**
 * Reads the static frontend so the site keeps ONE source of truth:
 *  - js/config.js  → branches, business details, seed products
 *  - blog.html     → the page shell (header, footer, scripts) for /blog pages
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

function loadSiteConfig(frontendDir) {
  const file = path.join(frontendDir, "js", "config.js");
  try {
    const code = fs.readFileSync(file, "utf8");
    const sandbox = { window: {} };
    vm.runInNewContext(code, sandbox, { filename: "config.js", timeout: 1000 });
    return sandbox.window.OASIS || {};
  } catch (err) {
    console.warn("[site] could not read js/config.js:", err.message);
    return {};
  }
}

/**
 * Split blog.html into the parts around <main>…</main> so the server can
 * render blog listing/article content inside the real site layout.
 */
function loadShell(frontendDir) {
  const file = path.join(frontendDir, "blog.html");
  let html;
  try {
    html = fs.readFileSync(file, "utf8");
  } catch (_) {
    html = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Blog</title><link rel="stylesheet" href="css/style.css"></head><body><main id="main"></main></body></html>`;
  }
  const mainStart = html.indexOf("<main");
  const mainOpenEnd = html.indexOf(">", mainStart) + 1;
  const mainEnd = html.indexOf("</main>");
  let before = html.slice(0, mainOpenEnd);
  const after = html.slice(mainEnd);
  const headEnd = before.indexOf("</head>");
  // Strip the page-specific <title>/meta tags; the renderer writes its own.
  let head = before.slice(0, headEnd);
  head = head
    .replace(/<title>[\s\S]*?<\/title>\s*/i, "")
    .replace(/<meta\s+name="(description|robots)"[^>]*>\s*/gi, "")
    .replace(/<link\s+rel="canonical"[^>]*>\s*/gi, "")
    .replace(/<meta\s+(property|name)="(og:[^"]*|twitter:[^"]*)"[^>]*>\s*/gi, "");
  // /blog/<slug> is one level deep, so relative asset links need a base.
  head = head.replace(/<head>/i, '<head>\n<base href="/">');
  let body = before.slice(headEnd);
  // With <base href="/">, "#main" would point at the home page; the renderer
  // swaps __SELF__ for the page's own path.
  body = body.replace('href="#main"', 'href="__SELF__#main"');
  return { head, body, after };
}

module.exports = { loadSiteConfig, loadShell };
