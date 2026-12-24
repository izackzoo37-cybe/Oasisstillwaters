#!/usr/bin/env node
"use strict";
/**
 * Builds the public blog as plain files, so /blog stays online even when the
 * backend is asleep, restarting or down. Netlify runs this on every deploy
 * (netlify.toml → [build] command); the backend asks Netlify to redeploy
 * whenever an article changes (NETLIFY_BUILD_HOOK).
 *
 * Where the articles come from, in order:
 *   1. the backend, through the live site: <site>/api/blog-export
 *   2. the previous static copy:            <site>/blog/posts.json
 *   3. the four original articles bundled in the repository
 * So a deploy made while the backend is down keeps the blog as it was,
 * instead of emptying it.
 *
 * Writes (into the site folder):
 *   blog/index.html, blog/<slug>.html, blog/category/<slug>.html,
 *   blog/sitemap.xml, blog/feed.xml, blog/posts.json,
 *   uploads/... (copies of the article photos uploaded in the dashboard)
 *
 * Uses only Node's standard library: Netlify runs it without npm install.
 *
 * Options (environment variables):
 *   SITE_URL         canonical address   (default https://www.oasisstillwaters.co.ke)
 *   BLOG_SOURCE_URL  where to fetch from (default Netlify's URL, else SITE_URL)
 *   BLOG_OUT_DIR     where to write      (default the repository root)
 *   BLOG_FETCH_TIMEOUT_MS                (default 45000; a sleeping free server can take ~1 min to wake)
 */
const fs = require("fs");
const path = require("path");
const { loadShell } = require("../src/lib/site");
const { slugify, escapeHtml: e } = require("../src/lib/text");
const createViews = require("../src/views/blog");

const ROOT = path.resolve(__dirname, "..", "..");
const OUT = path.resolve(process.env.BLOG_OUT_DIR || ROOT);
const SITE_URL = (process.env.SITE_URL || "https://www.oasisstillwaters.co.ke").replace(/\/+$/, "");
const SOURCE = (process.env.BLOG_SOURCE_URL || process.env.URL || SITE_URL).replace(/\/+$/, "");
const TIMEOUT = parseInt(process.env.BLOG_FETCH_TIMEOUT_MS, 10) || 45000;
const SAFE_SLUG = /^[a-z0-9][a-z0-9-]{0,99}$/;
const UPLOAD_PATH = /\/uploads\/[A-Za-z0-9][A-Za-z0-9._-]*(?:\/[A-Za-z0-9][A-Za-z0-9._-]*)*/g;

const log = (...a) => console.log("[blog]", ...a);

async function getJson(url, attempts) {
  let lastErr;
  for (let i = 1; i <= attempts; i++) {
    try {
      const res = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(TIMEOUT) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!data || !Array.isArray(data.posts) || !Array.isArray(data.categories)) throw new Error("unexpected response");
      return data;
    } catch (err) {
      lastErr = err;
      if (i < attempts) await new Promise((r) => setTimeout(r, 3000));
    }
  }
  throw lastErr;
}

/** The four articles shipped in the repo, shaped like the backend's export. */
function bundledArticles() {
  const seed = require("../src/db/seed-data/blog-posts");
  const cats = seed.categories.map((c, i) => ({ id: i + 1, name: c.name, slug: slugify(c.name), description: c.description || "" }));
  const bySlug = Object.fromEntries(cats.map((c) => [c.name, c]));
  const posts = seed.posts
    .map((p, i) => ({
      id: i + 1,
      title: p.title,
      slug: p.slug,
      excerpt: p.excerpt || "",
      content: p.content,
      featured_image: p.featured_image || null,
      featured_image_alt: p.featured_image_alt || null,
      featured_image_caption: p.featured_image_caption || null,
      author_name: p.author_name || "Oasis Still Waters Team",
      category: bySlug[p.category] ? { name: bySlug[p.category].name, slug: bySlug[p.category].slug } : null,
      tags: String(p.tags || "").split(",").map((t) => t.trim()).filter(Boolean),
      meta_title: p.meta_title || null,
      meta_description: p.meta_description || null,
      published_at: p.published_at || new Date().toISOString(),
      updated_at: p.published_at || new Date().toISOString(),
    }))
    .sort((a, b) => (a.published_at < b.published_at ? 1 : -1));
  posts.forEach((p) => {
    p.related = posts
      .filter((o) => o !== p)
      .sort((a, b) => {
        const sa = a.category && p.category && a.category.slug === p.category.slug ? 1 : 0;
        const sb = b.category && p.category && b.category.slug === p.category.slug ? 1 : 0;
        return sb - sa || (a.published_at < b.published_at ? 1 : -1);
      })
      .slice(0, 3)
      .map(({ content, related, ...card }) => card); // eslint-disable-line no-unused-vars
  });
  const categories = cats
    .map((c) => ({ ...c, count: posts.filter((p) => p.category && p.category.slug === c.slug).length }))
    .filter((c) => c.count);
  return { generated_at: new Date().toISOString(), posts, categories };
}

async function loadArticles() {
  try {
    const data = await getJson(`${SOURCE}/api/blog-export`, 2);
    log(`${data.posts.length} articles from the backend (${SOURCE}/api/blog-export)`);
    return { data, from: "backend" };
  } catch (err) {
    log(`backend unavailable (${err.message}); trying the previous copy`);
  }
  try {
    const data = await getJson(`${SOURCE}/blog/posts.json`, 1);
    log(`${data.posts.length} articles from the previous copy (${SOURCE}/blog/posts.json)`);
    return { data, from: "previous copy" };
  } catch (err) {
    log(`no previous copy (${err.message}); using the articles bundled in the repository`);
  }
  return { data: bundledArticles(), from: "repository" };
}

function write(rel, content) {
  const file = path.join(OUT, rel);
  if (!file.startsWith(OUT + path.sep)) throw new Error(`refusing to write outside the site folder: ${rel}`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

async function copyUploads(posts) {
  const wanted = new Set();
  for (const p of posts) {
    const text = `${p.featured_image || ""} ${p.content || ""}`;
    for (const m of text.match(UPLOAD_PATH) || []) if (!m.includes("..")) wanted.add(m);
  }
  let ok = 0;
  for (const rel of wanted) {
    try {
      const res = await fetch(SOURCE + rel, { signal: AbortSignal.timeout(TIMEOUT) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      write(rel.slice(1), Buffer.from(await res.arrayBuffer()));
      ok++;
    } catch (err) {
      log(`could not copy ${rel} (${err.message}); it will load from the backend instead`);
    }
  }
  if (wanted.size) log(`copied ${ok} of ${wanted.size} uploaded photos`);
}

async function main() {
  const { data, from } = await loadArticles();
  const posts = data.posts.filter((p) => p && SAFE_SLUG.test(String(p.slug)));
  const categories = data.categories.filter((c) => c && SAFE_SLUG.test(String(c.slug)));
  const views = createViews({ cfg: { siteUrl: SITE_URL }, shell: () => loadShell(ROOT) });
  const card = ({ content, related, ...rest }) => rest; // eslint-disable-line no-unused-vars

  fs.rmSync(path.join(OUT, "blog"), { recursive: true, force: true });

  write("blog/index.html", views.listingPage({ posts: posts.map(card), page: 1, pages: 1, category: null, categories }));
  for (const c of categories) {
    const inCat = posts.filter((p) => p.category && p.category.slug === c.slug).map(card);
    write(`blog/category/${c.slug}.html`, views.listingPage({ posts: inCat, page: 1, pages: 1, category: c, categories }));
  }
  for (const p of posts) {
    write(`blog/${p.slug}.html`, views.articlePage(p, { related: (p.related || []).filter((r) => SAFE_SLUG.test(String(r.slug))) }));
  }

  const urls = [`<url><loc>${SITE_URL}/blog</loc></url>`].concat(
    posts.map((p) => `<url><loc>${e(`${SITE_URL}/blog/${p.slug}`)}</loc><lastmod>${String(p.updated_at || p.published_at).slice(0, 10)}</lastmod></url>`)
  );
  write("blog/sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`);

  const items = posts.slice(0, 20).map((p) => `<item><title>${e(p.title)}</title><link>${e(`${SITE_URL}/blog/${p.slug}`)}</link><guid>${e(`${SITE_URL}/blog/${p.slug}`)}</guid><pubDate>${new Date(p.published_at).toUTCString()}</pubDate><description>${e(p.excerpt)}</description></item>`);
  write("blog/feed.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>Oasis Still Waters Blog</title><link>${SITE_URL}/blog</link><description>News and stories from Oasis Still Waters Ltd</description>${items.join("")}</channel></rss>\n`);

  // The copy the next build falls back to if the backend can't be reached.
  write("blog/posts.json", JSON.stringify({ generated_at: data.generated_at, posts, categories }));

  await copyUploads(posts);
  log(`built ${posts.length} articles and ${categories.length} categories (source: ${from})`);
}

main().catch((err) => {
  console.error("[blog] build failed:", err);
  process.exit(1);
});
