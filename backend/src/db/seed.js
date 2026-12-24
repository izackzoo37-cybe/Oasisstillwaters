"use strict";
/**
 * First-run seed. Idempotent: each block only runs when its table is empty,
 * so re-running never duplicates or overwrites what staff have edited.
 *
 *  - products   ← the catalogue in js/config.js (no prices: none exist yet;
 *                 staff set them in Admin → Products)
 *  - blog       ← the four articles that were hard-coded in blog.html
 */
const { loadSiteConfig } = require("../lib/site");
const { slugify } = require("../lib/text");
const blogSeed = require("./seed-data/blog-posts");

function seed(db, cfg) {
  const done = [];

  if (db.prepare("SELECT COUNT(*) AS n FROM products").get().n === 0) {
    const site = loadSiteConfig(cfg.frontendDir);
    const products = site.products || [];
    const insert = db.prepare(`INSERT INTO products
      (name, slug, category, size, description, image, price, availability, status, sort_order)
      VALUES (@name, @slug, @category, @size, @description, @image, NULL, 'in_stock', 'active', @sort_order)`);
    const used = new Set();
    db.transaction(() => {
      products.forEach((p, i) => {
        let slug = slugify(p.id || p.name) || `product-${i + 1}`;
        while (used.has(slug)) slug += "-x";
        used.add(slug);
        insert.run({
          name: p.name,
          slug,
          category: p.category || "",
          size: p.size || "",
          description: p.blurb || "",
          image: p.image || "",
          sort_order: (i + 1) * 10,
        });
      });
    })();
    if (products.length) done.push(`${products.length} products`);
  }

  if (db.prepare("SELECT COUNT(*) AS n FROM blog_categories").get().n === 0) {
    const insertCat = db.prepare("INSERT INTO blog_categories (name, slug, description) VALUES (?, ?, ?)");
    db.transaction(() => {
      for (const c of blogSeed.categories) insertCat.run(c.name, slugify(c.name), c.description || "");
    })();
    done.push(`${blogSeed.categories.length} blog categories`);
  }

  if (db.prepare("SELECT COUNT(*) AS n FROM blog_posts").get().n === 0) {
    const catId = db.prepare("SELECT id FROM blog_categories WHERE name = ?");
    const insert = db.prepare(`INSERT INTO blog_posts
      (title, slug, excerpt, content, featured_image, featured_image_alt, featured_image_caption,
       author_name, category_id, tags, meta_title, meta_description, status, published_at)
      VALUES (@title, @slug, @excerpt, @content, @featured_image, @featured_image_alt, @featured_image_caption,
       @author_name, @category_id, @tags, @meta_title, @meta_description, 'published', @published_at)`);
    db.transaction(() => {
      for (const p of blogSeed.posts) {
        const cat = catId.get(p.category);
        insert.run({
          title: p.title,
          slug: p.slug,
          excerpt: p.excerpt,
          content: p.content,
          featured_image: p.featured_image || null,
          featured_image_alt: p.featured_image_alt || null,
          featured_image_caption: p.featured_image_caption || null,
          author_name: p.author_name || "Oasis Still Waters Team",
          category_id: cat ? cat.id : null,
          tags: p.tags || "",
          meta_title: p.meta_title || null,
          meta_description: p.meta_description || null,
          published_at: p.published_at || new Date().toISOString(),
        });
      }
    })();
    done.push(`${blogSeed.posts.length} blog posts`);
  }

  return done;
}

module.exports = { seed };

if (require.main === module) {
  const { loadConfig } = require("../config");
  const { openDb, migrate } = require("./index");
  const cfg = loadConfig();
  const db = openDb(cfg.databasePath);
  migrate(db);
  console.log(seed(db, cfg).join(", ") || "Nothing to seed.");
  db.close();
}
