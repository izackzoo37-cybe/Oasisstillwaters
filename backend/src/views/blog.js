"use strict";
/**
 * Server-rendered public blog pages, wrapped in the site's own layout
 * (header, footer, scripts) taken from blog.html, so they look exactly like
 * the rest of the website and are fully readable by search engines and by
 * WhatsApp/Facebook link previews.
 */
const { escapeHtml: e, truncate, stripTags } = require("../lib/text");

const fmtDate = (iso) =>
  iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Nairobi" }) : "";

const ICON = {
  calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M16 3v4M8 3v4M3 11h18M5 7h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z"/></svg>',
  user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
  tag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
};

function absUrl(siteUrl, path) {
  if (!path) return "";
  if (/^https?:\/\//.test(path)) return path;
  return siteUrl + (path.startsWith("/") ? path : "/" + path);
}
const imgSrc = (p) => (p && !/^https?:|^\//.test(p) ? "/" + p : p);

module.exports = function createViews(ctx) {
  const { cfg } = ctx;

  function page({ title, description, canonical, image, type = "website", robots = "index, follow", body, jsonLd, selfPath }) {
    const shell = ctx.shell();
    const head =
      shell.head +
      `<title>${e(title)}</title>\n` +
      `<meta name="description" content="${e(description)}">\n` +
      `<meta name="robots" content="${e(robots)}">\n` +
      (canonical ? `<link rel="canonical" href="${e(canonical)}">\n` : "") +
      `<meta property="og:type" content="${e(type)}">\n<meta property="og:site_name" content="Oasis Still Waters Ltd">\n` +
      `<meta property="og:title" content="${e(title)}">\n<meta property="og:description" content="${e(description)}">\n` +
      (canonical ? `<meta property="og:url" content="${e(canonical)}">\n` : "") +
      `<meta property="og:image" content="${e(absUrl(cfg.siteUrl, image || "/images/og-image.jpg?v=2"))}">\n` +
      `<meta name="twitter:card" content="summary_large_image">\n` +
      `<link rel="alternate" type="application/rss+xml" title="Oasis Still Waters Blog" href="/blog/feed.xml">\n` +
      (jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, "\\u003c")}</script>\n` : "");
    const bodyStart = shell.body.replace("__SELF__", e(selfPath || "/blog"));
    const after = shell.after.replace("</body>", '<script src="/js/blog.js" defer></script>\n</body>');
    return head + bodyStart + "\n" + body + "\n" + after;
  }

  function hero(h1, sub, crumbs) {
    return `<section class="page-hero page-hero--photo">
    <div class="hero-photo-bg" aria-hidden="true">
      <picture>
        <source media="(max-width: 760px)" srcset="/images/blog-hero-mobile.jpg">
        <img src="/images/blog-hero-desktop.jpg" alt="" class="hero-photo-img">
      </picture>
      <div class="hero-photo-scrim"></div>
    </div>
    <div class="container">
      <p class="breadcrumb">${crumbs}</p>
      <h1>${h1}</h1>
      ${sub ? `<p>${sub}</p>` : ""}
    </div>
  </section>
  <svg class="ripple-divider to-ice" viewBox="0 0 1440 70" preserveAspectRatio="none" aria-hidden="true" style="margin-top:-70px;">
    <path d="M0,32 C240,70 480,0 720,24 C960,48 1200,64 1440,24 L1440,70 L0,70 Z" fill="#F6FAFF"></path>
  </svg>`;
  }

  function card(p) {
    const url = `/blog/${encodeURIComponent(p.slug)}`;
    return `<article class="post-card">
      <a href="${url}" class="post-card-media" tabindex="-1" aria-hidden="true">
        ${p.featured_image
          ? `<img src="${e(imgSrc(p.featured_image))}" alt="" loading="lazy">`
          : `<span class="post-card-placeholder"><img src="/images/logo.png" alt=""></span>`}
      </a>
      <div class="post-card-body">
        ${p.category ? `<a class="tag" href="/blog/category/${e(p.category.slug)}">${e(p.category.name)}</a>` : ""}
        <h2 class="post-card-title"><a href="${url}">${e(p.title)}</a></h2>
        <p class="post-card-excerpt">${e(truncate(p.excerpt, 180))}</p>
        <div class="post-card-meta">
          <time datetime="${e(p.published_at)}">${ICON.calendar}${e(fmtDate(p.published_at))}</time>
          <a href="${url}" class="post-card-more">Read article ${ICON.arrow}</a>
        </div>
      </div>
    </article>`;
  }

  function pagination(cur, pages, base) {
    if (pages <= 1) return "";
    const href = (n) => (n === 1 ? base : `${base}?page=${n}`);
    let out = '<nav class="pagination" aria-label="Blog pages">';
    out += cur > 1 ? `<a href="${href(cur - 1)}" rel="prev">← Newer</a>` : '<span class="is-disabled">← Newer</span>';
    for (let n = 1; n <= pages; n++) {
      out += n === cur ? `<span aria-current="page">${n}</span>` : `<a href="${href(n)}">${n}</a>`;
    }
    out += cur < pages ? `<a href="${href(cur + 1)}" rel="next">Older →</a>` : '<span class="is-disabled">Older →</span>';
    return out + "</nav>";
  }

  function listingPage({ posts, page: cur, pages, category, categories }) {
    const base = category ? `/blog/category/${category.slug}` : "/blog";
    const title = (category ? `${category.name} — Blog` : "Blog") + (cur > 1 ? ` (page ${cur})` : "") + " | Oasis Still Waters Ltd";
    const chips =
      `<div class="blog-filter" role="list">` +
      `<a role="listitem" href="/blog"${!category ? ' aria-current="page"' : ""}>All</a>` +
      categories.map((c) => `<a role="listitem" href="/blog/category/${e(c.slug)}"${category && category.id === c.id ? ' aria-current="page"' : ""}>${e(c.name)} <span>${c.count}</span></a>`).join("") +
      `</div>`;
    const body = `
  ${hero(category ? e(category.name) : "Blog",
    category ? e(category.description || "Articles in this category.") : "News, community events and stories from Oasis Still Waters Ltd.",
    category ? `<a href="/index.html">Home</a> / <a href="/blog">Blog</a> / ${e(category.name)}` : `<a href="/index.html">Home</a> / Blog`)}
  <section class="section section--ice">
    <div class="container">
      ${categories.length ? chips : ""}
      ${posts.length
        ? `<div class="post-grid">${posts.map(card).join("")}</div>${pagination(cur, pages, base)}`
        : `<div class="empty-state"><h2>No articles yet</h2><p>New stories are on the way — check back soon.</p><a class="btn btn--navy" href="/blog">See all articles</a></div>`}
      <div class="cta-band" style="margin-top:56px; background:linear-gradient(120deg,var(--navy-800),var(--navy-950));">
        <h2>Planning a community event?</h2>
        <p>From sports days to school functions, Oasis can help keep your event hydrated. Get in touch to talk about a partnership.</p>
        <div class="btn-row">
          <a href="/business.html" class="btn btn--gold">Business &amp; Events Info</a>
          <a href="#" class="btn btn--outline" data-oasis="whatsapp-href" target="_blank" rel="noopener">WhatsApp Us</a>
        </div>
      </div>
    </div>
  </section>`;
    return page({
      title,
      description: category
        ? truncate(category.description || `${category.name} articles from Oasis Still Waters Ltd.`, 160)
        : "News, community events and stories from Oasis Still Waters Ltd, purified drinking water from Kadongo, Homa Bay County.",
      canonical: cfg.siteUrl + base + (cur > 1 ? `?page=${cur}` : ""),
      body,
      selfPath: base,
    });
  }

  function share(url, title) {
    const u = encodeURIComponent(url);
    const t = encodeURIComponent(title);
    return `<div class="share-row" aria-label="Share this article">
      <span>Share:</span>
      <a href="https://wa.me/?text=${t}%20${u}" target="_blank" rel="noopener" class="share-btn share-btn--wa">WhatsApp</a>
      <a href="https://www.facebook.com/sharer/sharer.php?u=${u}" target="_blank" rel="noopener" class="share-btn">Facebook</a>
      <a href="https://twitter.com/intent/tweet?url=${u}&amp;text=${t}" target="_blank" rel="noopener" class="share-btn">X</a>
      <a href="https://www.linkedin.com/sharing/share-offsite/?url=${u}" target="_blank" rel="noopener" class="share-btn">LinkedIn</a>
      <button type="button" class="share-btn" data-copy-link="${e(url)}">Copy link</button>
    </div>`;
  }

  function articlePage(post, { related = [], preview = false } = {}) {
    const url = `${cfg.siteUrl}/blog/${post.slug}`;
    const description = post.meta_description || post.excerpt || truncate(stripTags(post.content), 160);
    const crumbs = `<a href="/index.html">Home</a> / <a href="/blog">Blog</a>` +
      (post.category ? ` / <a href="/blog/category/${e(post.category.slug)}">${e(post.category.name)}</a>` : "");
    const body = `
  ${preview ? `<div class="preview-banner" role="status">Preview — ${post.status === "published" ? "published" : "draft, not visible to the public"}${post.deleted_at ? " (deleted)" : ""}</div>` : ""}
  ${hero(e(post.title), "", crumbs)}
  <section class="section section--ice">
    <div class="container">
      <article class="article" itemscope itemtype="https://schema.org/Article">
        <div class="article-meta">
          ${post.category ? `<a class="tag" href="/blog/category/${e(post.category.slug)}">${e(post.category.name)}</a>` : ""}
          <span>${ICON.user}<span itemprop="author">${e(post.author_name)}</span></span>
          ${post.published_at ? `<time datetime="${e(post.published_at)}" itemprop="datePublished">${ICON.calendar}${e(fmtDate(post.published_at))}</time>` : ""}
        </div>
        ${post.featured_image
          ? `<figure class="article-figure"><img src="${e(imgSrc(post.featured_image))}" alt="${e(post.featured_image_alt || "")}" itemprop="image">${post.featured_image_caption ? `<figcaption>${e(post.featured_image_caption)}</figcaption>` : ""}</figure>`
          : ""}
        <div class="article-body blog-article" itemprop="articleBody">${post.content}</div>
        ${post.tags && post.tags.length ? `<p class="article-tags">${ICON.tag}${post.tags.map((t) => `<span>${e(t)}</span>`).join("")}</p>` : ""}
        ${share(url, post.title)}
      </article>
      ${related.length ? `<section class="related" aria-labelledby="related-h"><h2 id="related-h">Related articles</h2><div class="post-grid post-grid--3">${related.map(card).join("")}</div></section>` : ""}
      <p class="text-center" style="margin-top:40px;"><a class="btn btn--outline-navy" href="/blog">← All articles</a></p>
    </div>
  </section>`;
    return page({
      title: `${post.meta_title || post.title} | Oasis Still Waters Ltd`,
      description: truncate(description, 160),
      canonical: preview ? null : url,
      image: post.featured_image,
      type: "article",
      robots: preview ? "noindex, nofollow" : "index, follow",
      selfPath: `/blog/${post.slug}`,
      jsonLd: preview ? null : {
        "@context": "https://schema.org",
        "@type": "BlogPosting",
        headline: post.title,
        description: truncate(description, 160),
        image: post.featured_image ? [absUrl(cfg.siteUrl, imgSrc(post.featured_image))] : undefined,
        datePublished: post.published_at,
        dateModified: post.updated_at,
        author: { "@type": "Organization", name: post.author_name },
        publisher: { "@type": "Organization", name: "Oasis Still Waters Ltd", logo: { "@type": "ImageObject", url: absUrl(cfg.siteUrl, "/images/logo.png") } },
        mainEntityOfPage: url,
      },
      body,
    });
  }

  function notFoundPage() {
    return page({
      title: "Article not found | Oasis Still Waters Ltd",
      description: "This article isn't available.",
      robots: "noindex",
      body: `${hero("Article not found", "It may have been moved or unpublished.", '<a href="/index.html">Home</a> / <a href="/blog">Blog</a>')}
  <section class="section section--ice"><div class="container text-center"><a class="btn btn--navy" href="/blog">Browse all articles</a></div></section>`,
    });
  }

  return { listingPage, articlePage, notFoundPage, fmtDate };
};
