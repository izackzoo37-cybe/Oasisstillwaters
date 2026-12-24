"use strict";
/** Server-rendered public pages: /blog, /blog/category/:slug, /blog/:slug, sitemap, RSS. */
const express = require("express");
const blog = require("../services/blog");
const { escapeHtml: e } = require("../lib/text");

module.exports = function pageRoutes(ctx) {
  const { db, cfg, views } = ctx;
  const r = express.Router();

  const html = (res, body, status = 200) => {
    res.status(status).set("Cache-Control", status === 200 ? "public, no-cache" : "no-store").type("html").send(body);
  };
  const pageNum = (req) => Math.max(1, Math.min(1000, parseInt(req.query.page, 10) || 1));

  r.get("/blog", (req, res) => {
    const result = blog.listPublished(db, { page: pageNum(req) });
    html(res, views.listingPage({ ...result, categories: blog.publicCategories(db) }), result.posts.length || pageNum(req) === 1 ? 200 : 404);
  });

  r.get("/blog/category/:slug", (req, res) => {
    const result = blog.listPublished(db, { page: pageNum(req), category: req.params.slug });
    if (!result.category) return html(res, views.notFoundPage(), 404);
    html(res, views.listingPage({ ...result, categories: blog.publicCategories(db) }));
  });

  r.get("/blog/sitemap.xml", (_req, res) => {
    const urls = [`<url><loc>${cfg.siteUrl}/blog</loc></url>`].concat(
      blog.allPublishedForSitemap(db).map(
        (p) => `<url><loc>${e(`${cfg.siteUrl}/blog/${p.slug}`)}</loc><lastmod>${(p.updated_at || p.published_at).slice(0, 10)}</lastmod></url>`
      )
    );
    res.set("Cache-Control", "public, max-age=600").type("application/xml")
      .send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>`);
  });

  r.get("/blog/feed.xml", (_req, res) => {
    const posts = blog.listPublished(db, { page: 1, perPage: 20 }).posts;
    const items = posts.map((p) => `<item><title>${e(p.title)}</title><link>${e(`${cfg.siteUrl}/blog/${p.slug}`)}</link><guid>${e(`${cfg.siteUrl}/blog/${p.slug}`)}</guid><pubDate>${new Date(p.published_at).toUTCString()}</pubDate><description>${e(p.excerpt)}</description></item>`);
    res.set("Cache-Control", "public, max-age=600").type("application/rss+xml")
      .send(`<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>Oasis Still Waters Blog</title><link>${cfg.siteUrl}/blog</link><description>News and stories from Oasis Still Waters Ltd</description>${items.join("")}</channel></rss>`);
  });

  r.get("/blog/:slug", (req, res) => {
    const post = blog.getPublishedBySlug(db, req.params.slug);
    if (!post) return html(res, views.notFoundPage(), 404);
    html(res, views.articlePage(post, { related: blog.related(db, post, 3) }));
  });

  return r;
};
