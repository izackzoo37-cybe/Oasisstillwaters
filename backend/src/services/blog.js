"use strict";
/**
 * Blog data access. The PUBLIC functions only ever return rows that are
 * status='published', not soft-deleted, and with a publish date that has
 * arrived — so drafts, unpublished, scheduled and deleted articles can never
 * leak onto the website.
 */
const { now } = require("../db");
const { slugify } = require("../lib/text");

const PUBLIC_WHERE = "p.status = 'published' AND p.deleted_at IS NULL AND p.published_at IS NOT NULL AND p.published_at <= @now";

const SELECT = `SELECT p.*, c.name AS category_name, c.slug AS category_slug
  FROM blog_posts p LEFT JOIN blog_categories c ON c.id = p.category_id`;

function shape(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    excerpt: row.excerpt,
    content: row.content,
    featured_image: row.featured_image,
    featured_image_alt: row.featured_image_alt,
    featured_image_caption: row.featured_image_caption,
    author_id: row.author_id,
    author_name: row.author_name,
    category_id: row.category_id,
    category: row.category_id ? { id: row.category_id, name: row.category_name, slug: row.category_slug } : null,
    tags: row.tags ? row.tags.split(",").map((t) => t.trim()).filter(Boolean) : [],
    meta_title: row.meta_title,
    meta_description: row.meta_description,
    status: row.status,
    published_at: row.published_at,
    deleted_at: row.deleted_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function listPublished(db, { page = 1, perPage = 9, category } = {}) {
  const params = { now: now(), limit: perPage, offset: (page - 1) * perPage };
  let where = PUBLIC_WHERE;
  let cat = null;
  if (category) {
    cat = db.prepare("SELECT id, name, slug, description FROM blog_categories WHERE slug = ?").get(String(category));
    if (!cat) return { posts: [], page, pages: 0, total: 0, category: null };
    where += " AND p.category_id = @cat";
    params.cat = cat.id;
  }
  const total = db.prepare(`SELECT COUNT(*) AS n FROM blog_posts p WHERE ${where}`).get(params).n;
  const rows = db.prepare(`${SELECT} WHERE ${where} ORDER BY p.published_at DESC, p.id DESC LIMIT @limit OFFSET @offset`).all(params);
  return {
    posts: rows.map((r) => { const s = shape(r); delete s.content; return s; }),
    page,
    pages: Math.ceil(total / perPage),
    total,
    category: cat,
  };
}

function getPublishedBySlug(db, slug) {
  return shape(db.prepare(`${SELECT} WHERE p.slug = @slug AND ${PUBLIC_WHERE}`).get({ slug: String(slug), now: now() }));
}

function related(db, post, n = 3) {
  const params = { now: now(), id: post.id, cat: post.category_id || -1, n };
  const rows = db.prepare(`${SELECT} WHERE ${PUBLIC_WHERE} AND p.id != @id
    ORDER BY (p.category_id = @cat) DESC, p.published_at DESC LIMIT @n`).all(params);
  return rows.map(shape);
}

function publicCategories(db) {
  return db.prepare(`SELECT c.id, c.name, c.slug, c.description, COUNT(p.id) AS count FROM blog_categories c
    JOIN blog_posts p ON p.category_id = c.id AND ${PUBLIC_WHERE}
    GROUP BY c.id ORDER BY c.name`).all({ now: now() });
}

function allPublishedForSitemap(db) {
  return db.prepare(`SELECT slug, updated_at, published_at FROM blog_posts p WHERE ${PUBLIC_WHERE} ORDER BY published_at DESC`)
    .all({ now: now() });
}

/**
 * Everything the public blog shows, in one payload, for the static copy that
 * Netlify builds (backend/scripts/build-static-blog.js). Published articles
 * only, with their full content and the "related" cards each article shows.
 */
function exportPublished(db) {
  const slugs = db.prepare(`SELECT p.slug FROM blog_posts p WHERE ${PUBLIC_WHERE} ORDER BY p.published_at DESC, p.id DESC`)
    .all({ now: now() });
  const clean = (p) => {
    delete p.author_id;
    delete p.deleted_at;
    delete p.status;
    return p;
  };
  const posts = slugs.map(({ slug }) => {
    const post = getPublishedBySlug(db, slug);
    post.related = related(db, post, 3).map((r) => {
      delete r.content;
      return clean(r);
    });
    return clean(post);
  });
  return { generated_at: now(), posts, categories: publicCategories(db) };
}

/* ---------------- admin ---------------- */

function adminList(db, { q, status, category, deleted, page = 1, perPage = 20 } = {}) {
  const where = [deleted ? "p.deleted_at IS NOT NULL" : "p.deleted_at IS NULL"];
  const params = { limit: perPage, offset: (page - 1) * perPage };
  if (status === "draft" || status === "published") { where.push("p.status = @status"); params.status = status; }
  if (category) { where.push("p.category_id = @cat"); params.cat = parseInt(category, 10) || -1; }
  if (q) {
    where.push("(p.title LIKE @q ESCAPE '\\' OR p.excerpt LIKE @q ESCAPE '\\' OR p.tags LIKE @q ESCAPE '\\')");
    params.q = `%${String(q).replace(/[\\%_]/g, (c) => "\\" + c)}%`;
  }
  const w = where.join(" AND ");
  const total = db.prepare(`SELECT COUNT(*) AS n FROM blog_posts p WHERE ${w}`).get(params).n;
  const rows = db.prepare(`${SELECT} WHERE ${w} ORDER BY p.updated_at DESC, p.id DESC LIMIT @limit OFFSET @offset`).all(params);
  return { posts: rows.map((r) => { const s = shape(r); delete s.content; return s; }), total, page, pages: Math.ceil(total / perPage) };
}

function getById(db, id) {
  return shape(db.prepare(`${SELECT} WHERE p.id = ?`).get(id));
}

function stats(db) {
  const row = db.prepare(`SELECT
      SUM(CASE WHEN deleted_at IS NULL THEN 1 ELSE 0 END) AS total,
      SUM(CASE WHEN deleted_at IS NULL AND status = 'published' THEN 1 ELSE 0 END) AS published,
      SUM(CASE WHEN deleted_at IS NULL AND status = 'draft' THEN 1 ELSE 0 END) AS drafts,
      SUM(CASE WHEN deleted_at IS NOT NULL THEN 1 ELSE 0 END) AS deleted
    FROM blog_posts`).get();
  const recent = db.prepare(`${SELECT} WHERE p.deleted_at IS NULL ORDER BY p.updated_at DESC LIMIT 5`).all()
    .map((r) => ({ id: r.id, title: r.title, status: r.status, updated_at: r.updated_at }));
  return {
    total: row.total || 0, published: row.published || 0, drafts: row.drafts || 0, deleted: row.deleted || 0, recent,
  };
}

/** A slug that isn't used by any other article (deleted ones included). */
function uniqueSlug(db, wanted, exceptId) {
  const base = slugify(wanted) || "article";
  let slug = base;
  let i = 2;
  const taken = db.prepare("SELECT id FROM blog_posts WHERE slug = ? AND id != ?");
  while (taken.get(slug, exceptId || -1)) slug = `${base}-${i++}`;
  return slug;
}

module.exports = {
  listPublished, getPublishedBySlug, related, publicCategories, allPublishedForSitemap, exportPublished,
  adminList, getById, stats, uniqueSlug, shape,
};
