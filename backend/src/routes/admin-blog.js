"use strict";
/** /api/admin/blog — article + category management (admin and editor). */
const express = require("express");
const { z, validate, text, reqText } = require("../lib/validate");
const { now } = require("../db");
const blog = require("../services/blog");
const { sanitizeArticleHtml, safeImagePath } = require("../lib/sanitize");
const { slugify, stripTags, truncate } = require("../lib/text");
const auth = require("../lib/auth");

module.exports = function adminBlog(ctx) {
  const { db } = ctx;
  const r = express.Router();

  // Any successful change to articles or categories refreshes Netlify's
  // static copy of the blog.
  r.use((req, res, next) => {
    if (req.method !== "GET" && ctx.staticBlog) {
      res.on("finish", () => {
        if (res.statusCode < 400) ctx.staticBlog.trigger("Blog updated in the dashboard");
      });
    }
    next();
  });

  /* ---------------- categories (declared before /:id) ---------------- */

  const catSchema = z.object({
    name: reqText(60, "Enter a category name.", 2),
    slug: z.string().max(60).optional(),
    description: text(300).optional(),
  }).strict();

  function categoryList() {
    return db.prepare(`SELECT c.*, (SELECT COUNT(*) FROM blog_posts p WHERE p.category_id = c.id AND p.deleted_at IS NULL) AS post_count
      FROM blog_categories c ORDER BY c.name`).all();
  }

  r.get("/categories", (_req, res) => res.json({ categories: categoryList() }));

  function saveCategory(id, v, res) {
    const slug = slugify(v.slug || v.name);
    if (!slug) return res.status(400).json({ error: "Invalid category name." });
    const clash = db.prepare("SELECT id FROM blog_categories WHERE (slug = ? OR name = ?) AND id != ?").get(slug, v.name, id || -1);
    if (clash) return res.status(409).json({ error: "A category with that name already exists." });
    if (id) {
      const info = db.prepare("UPDATE blog_categories SET name = ?, slug = ?, description = ?, updated_at = ? WHERE id = ?")
        .run(v.name, slug, v.description || "", now(), id);
      if (!info.changes) return res.status(404).json({ error: "Category not found." });
      return res.json({ category: db.prepare("SELECT * FROM blog_categories WHERE id = ?").get(id) });
    }
    const info = db.prepare("INSERT INTO blog_categories (name, slug, description) VALUES (?, ?, ?)").run(v.name, slug, v.description || "");
    res.status(201).json({ category: db.prepare("SELECT * FROM blog_categories WHERE id = ?").get(info.lastInsertRowid) });
  }

  r.post("/categories", validate(catSchema), (req, res) => saveCategory(null, req.valid, res));
  r.put("/categories/:id", validate(catSchema), (req, res) => saveCategory(parseInt(req.params.id, 10) || -1, req.valid, res));
  r.delete("/categories/:id", (req, res) => {
    const id = parseInt(req.params.id, 10) || -1;
    // Articles keep existing and become "Uncategorised" (FK ON DELETE SET NULL).
    const info = db.prepare("DELETE FROM blog_categories WHERE id = ?").run(id);
    if (!info.changes) return res.status(404).json({ error: "Category not found." });
    res.json({ ok: true });
  });

  /* ---------------- articles ---------------- */

  r.get("/stats", (_req, res) => res.json(blog.stats(db)));

  r.get("/", (req, res) => {
    res.json(blog.adminList(db, {
      q: String(req.query.q || "").slice(0, 80),
      status: req.query.status,
      category: req.query.category,
      deleted: req.query.deleted === "1",
      page: Math.max(1, parseInt(req.query.page, 10) || 1),
    }));
  });

  const postSchema = z.object({
    title: reqText(160, "Give the article a title.", 3),
    slug: z.string().max(90).optional(),
    excerpt: text(400).optional(),
    content: z.string().max(200000).optional(),
    featured_image: z.string().max(300).nullable().optional(),
    featured_image_alt: text(200).optional(),
    featured_image_caption: text(200).optional(),
    category_id: z.number().int().positive().nullable().optional(),
    tags: z.array(text(30)).max(15).optional(),
    author_name: text(80).optional(),
    meta_title: text(70).optional(),
    meta_description: text(170).optional(),
    status: z.enum(["draft", "published"]).optional(),
    published_at: z.string().datetime({ offset: true }).nullable().optional(),
  }).strict();

  function prepare(v, existing, user) {
    const errors = {};
    const content = v.content !== undefined ? sanitizeArticleHtml(v.content) : existing ? existing.content : "";
    let featured = existing ? existing.featured_image : null;
    if (v.featured_image !== undefined) {
      featured = v.featured_image ? safeImagePath(v.featured_image) : null;
      if (v.featured_image && !featured) errors.featured_image = "Upload the featured image instead of pasting a link.";
    }
    if (v.category_id) {
      if (!db.prepare("SELECT 1 FROM blog_categories WHERE id = ?").get(v.category_id)) errors.category_id = "Choose a valid category.";
    }
    const status = v.status || (existing ? existing.status : "draft");
    let publishedAt = v.published_at !== undefined ? v.published_at : existing ? existing.published_at : null;
    if (publishedAt) publishedAt = new Date(publishedAt).toISOString();
    if (status === "published" && !publishedAt) publishedAt = now();
    if (status === "published" && !stripTags(content) && !content.includes("<img")) errors.content = "Add some content before publishing.";
    const pick = (k, dflt) => (v[k] !== undefined ? v[k] || null : existing ? existing[k] : dflt);
    return {
      errors,
      row: {
        title: v.title,
        excerpt: v.excerpt !== undefined ? v.excerpt || "" : existing ? existing.excerpt : "",
        content,
        featured_image: featured,
        featured_image_alt: pick("featured_image_alt", null),
        featured_image_caption: pick("featured_image_caption", null),
        category_id: v.category_id !== undefined ? v.category_id : existing ? existing.category_id : null,
        tags: v.tags !== undefined ? [...new Set(v.tags.map((t) => t.toLowerCase()).filter(Boolean))].join(", ") : existing ? existing.tags.join(", ") : "",
        author_name: v.author_name || (existing ? existing.author_name : user.display_name),
        meta_title: pick("meta_title", null),
        meta_description: pick("meta_description", null),
        status,
        published_at: publishedAt,
      },
    };
  }

  function autoExcerpt(row) {
    if (!row.excerpt) row.excerpt = truncate(stripTags(row.content), 200);
  }

  r.post("/", validate(postSchema), (req, res) => {
    const { errors, row } = prepare(req.valid, null, req.user);
    if (Object.keys(errors).length) return res.status(400).json({ error: Object.values(errors)[0], fields: errors });
    autoExcerpt(row);
    row.slug = blog.uniqueSlug(db, req.valid.slug || req.valid.title);
    row.author_id = req.user.id;
    const info = db.prepare(`INSERT INTO blog_posts (title, slug, excerpt, content, featured_image, featured_image_alt,
        featured_image_caption, author_id, author_name, category_id, tags, meta_title, meta_description, status, published_at)
      VALUES (@title, @slug, @excerpt, @content, @featured_image, @featured_image_alt, @featured_image_caption, @author_id,
        @author_name, @category_id, @tags, @meta_title, @meta_description, @status, @published_at)`).run(row);
    res.status(201).json({ post: blog.getById(db, info.lastInsertRowid) });
  });

  const postId = (req, res, next) => {
    const id = parseInt(req.params.id, 10);
    const post = id ? blog.getById(db, id) : null;
    if (!post) return res.status(404).json({ error: "Article not found." });
    req.post = post;
    next();
  };

  r.get("/:id", postId, (req, res) => res.json({ post: req.post }));

  r.put("/:id", postId, validate(postSchema), (req, res) => {
    if (req.post.deleted_at) return res.status(409).json({ error: "Restore this article before editing it." });
    const { errors, row } = prepare(req.valid, req.post, req.user);
    if (Object.keys(errors).length) return res.status(400).json({ error: Object.values(errors)[0], fields: errors });
    autoExcerpt(row);
    row.slug = req.valid.slug !== undefined && slugify(req.valid.slug) !== req.post.slug
      ? blog.uniqueSlug(db, req.valid.slug || req.valid.title, req.post.id)
      : req.post.slug;
    db.prepare(`UPDATE blog_posts SET title=@title, slug=@slug, excerpt=@excerpt, content=@content, featured_image=@featured_image,
        featured_image_alt=@featured_image_alt, featured_image_caption=@featured_image_caption, author_name=@author_name,
        category_id=@category_id, tags=@tags, meta_title=@meta_title, meta_description=@meta_description, status=@status,
        published_at=@published_at, updated_at=@now WHERE id=@id`).run({ ...row, now: now(), id: req.post.id });
    res.json({ post: blog.getById(db, req.post.id) });
  });

  r.patch("/:id/publish", postId, validate(z.object({ published: z.boolean() }).strict()), (req, res) => {
    if (req.post.deleted_at) return res.status(409).json({ error: "Restore this article first." });
    if (req.valid.published) {
      if (!stripTags(req.post.content) && !req.post.content.includes("<img")) {
        return res.status(400).json({ error: "Add some content before publishing." });
      }
      db.prepare("UPDATE blog_posts SET status = 'published', published_at = COALESCE(published_at, ?), updated_at = ? WHERE id = ?")
        .run(now(), now(), req.post.id);
    } else {
      db.prepare("UPDATE blog_posts SET status = 'draft', updated_at = ? WHERE id = ?").run(now(), req.post.id);
    }
    res.json({ post: blog.getById(db, req.post.id) });
  });

  // Soft delete: hidden everywhere public, kept for restoring.
  r.delete("/:id", postId, (req, res) => {
    if (req.post.deleted_at) return res.status(409).json({ error: "Already deleted." });
    db.prepare("UPDATE blog_posts SET deleted_at = ?, updated_at = ? WHERE id = ?").run(now(), now(), req.post.id);
    res.json({ post: blog.getById(db, req.post.id) });
  });

  // Restoring is limited to administrators. It comes back as a draft so it
  // is reviewed before going live again.
  r.patch("/:id/restore", auth.requireRole("admin"), postId, (req, res) => {
    if (!req.post.deleted_at) return res.status(409).json({ error: "This article isn't deleted." });
    db.prepare("UPDATE blog_posts SET deleted_at = NULL, status = 'draft', updated_at = ? WHERE id = ?").run(now(), req.post.id);
    res.json({ post: blog.getById(db, req.post.id) });
  });

  // Full-page preview of any article (draft included) in the site layout.
  r.get("/:id/preview", postId, (req, res) => {
    const html = ctx.views.articlePage(req.post, { preview: true, related: [] });
    res.set("Cache-Control", "no-store");
    res.set("X-Robots-Tag", "noindex, nofollow");
    res.type("html").send(html);
  });

  return r;
};
