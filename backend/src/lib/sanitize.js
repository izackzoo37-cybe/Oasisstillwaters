"use strict";
/**
 * Blog HTML is sanitised on the SERVER before it is stored, so whatever the
 * editor (or a hand-crafted request) sends, only safe formatting survives.
 */
const sanitizeHtml = require("sanitize-html");

const OPTIONS = {
  allowedTags: [
    "h2", "h3", "h4", "p", "br", "strong", "b", "em", "i", "u", "s", "a",
    "ul", "ol", "li", "blockquote", "img", "figure", "figcaption", "hr", "span",
  ],
  allowedAttributes: {
    a: ["href", "title", "target", "rel"],
    img: ["src", "alt", "title", "width", "height"],
    // Quill marks alignment/indent with classes
    p: ["class"], h2: ["class"], h3: ["class"], h4: ["class"], li: ["class", "data-list"],
    span: ["class"],
  },
  allowedClasses: {
    "*": ["ql-align-center", "ql-align-right", "ql-align-justify", "ql-indent-1", "ql-indent-2", "ql-ui"],
  },
  allowedSchemes: ["https", "http", "mailto", "tel"],
  allowedSchemesByTag: { img: ["https", "http"] },
  allowProtocolRelative: false,
  transformTags: {
    // External links open safely; internal links stay in the tab.
    a: (tagName, attribs) => {
      const href = attribs.href || "";
      const external = /^https?:\/\//i.test(href) && !/^https?:\/\/(www\.)?oasisstillwaters\.co\.ke/i.test(href);
      return {
        tagName,
        attribs: external
          ? { ...attribs, target: "_blank", rel: "noopener noreferrer" }
          : { href, ...(attribs.title ? { title: attribs.title } : {}) },
      };
    },
    h1: "h2", // one <h1> per page: the article title
    b: "strong",
    i: "em",
  },
  exclusiveFilter: (frame) => frame.tag === "img" && !frame.attribs.src,
};

function sanitizeArticleHtml(html) {
  return sanitizeHtml(String(html || ""), OPTIONS).trim();
}

/** Only site-relative paths ("/images/…", "/uploads/…") or https URLs. */
function safeImagePath(src) {
  if (!src) return null;
  const s = String(src).trim();
  if (/^\/(images|uploads)\/[A-Za-z0-9._\-\/]+$/.test(s) && !s.includes("..")) return s;
  if (/^images\/[A-Za-z0-9._\-\/]+$/.test(s) && !s.includes("..")) return s; // legacy relative
  if (/^https:\/\/[^\s"'<>]+$/.test(s)) return s;
  return null;
}

module.exports = { sanitizeArticleHtml, safeImagePath };
