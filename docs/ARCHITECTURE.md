# Technical documentation: ordering + blog CMS upgrade (December 2026)

## 1. Audit of the existing project (before the upgrade)

| Area | Finding |
|---|---|
| Frontend | 7 static pages (HTML/CSS/vanilla JS), no build step, deployed on Netlify (`netlify.toml`, publish `.`) |
| Backend / database | **None**. No server, API, database, admin or authentication existed |
| Content source | `js/config.js` (`window.OASIS`): business details, 4 branches, 10 products in 5 categories, **no prices** |
| Ordering | `js/cart.js` cart in `localStorage`; checkout opened a pre-filled WhatsApp chat to the chosen branch; `contact.html` form also went to WhatsApp; optional EmailJS from the browser |
| Blog | 4 articles hard-coded in `blog.html` |
| Branding | Navy + gold palette and Poppins/Inter in `css/style.css`; real product photos in `images/products/` |

Because the spec assumes an existing admin, authentication and database
but none existed, all of those were **added**. The frontend stack
(static HTML/vanilla JS on Netlify) was kept, as the owner asked:
*"Keep the frontend on Netlify and add a Node.js backend."*

## 2. Architecture

```
Browser ── oasisstillwaters.co.ke (Netlify) ─┬─ static pages, /admin/ (HTML/JS/CSS)
                                             ├─ /blog* — static copy, built on each deploy from /api/blog-export
                                             └─ /api/*, /uploads/*  ── signed proxy ──► Node.js backend
                                                                                         ├─ Express API
                                                                                         ├─ blog renderer (shared with the build)
                                                                                         ├─ calls the Netlify build hook after blog changes
                                                                                         └─ SQLite (better-sqlite3) + uploads on a persistent disk
```

- **Works without the backend.** `/blog` is a set of static files written by
  `backend/scripts/build-static-blog.js` during the Netlify build, using the
  same templates as the backend. The build reads `/api/blog-export` through the
  live site; if that fails it reuses the previous copy (`/blog/posts.json`),
  and failing that, the four articles bundled in the repository. Article photos
  under `/uploads/` are copied too. The backend calls `NETLIFY_BUILD_HOOK`
  about 20 s after any blog change (and when a scheduled article's time
  arrives), so the copy stays current. In the browser, `js/api.js` gives
  every request a timeout (8 s for reads, 20 s for orders) and marks network
  errors, timeouts and 502–504 answers as `offline`; on that, checkout switches
  to WhatsApp ordering (same form, branch required, full order in the message)
  and tracking points to WhatsApp.
- **Same origin.** The browser only ever talks to the website's domain, so
  there is no CORS. Admin cookies can be `SameSite=Strict`, and CSRF
  protection stays simple.
- **Signed proxy.** Netlify signs proxied requests (`x-nf-sign`, an HS256
  JWT). With `NETLIFY_PROXY_SECRET` set, the backend rejects anything else,
  and it can trust Netlify's client-IP header for rate limiting.
- **SQLite** was chosen over a database server because the business is a
  single-instance workload (a few hundred orders a day at most). It needs
  zero administration, backups are a single file, and transactions are
  fully ACID. Moving to Postgres later only means changing the data layer;
  the API contract stays the same.
- **One source of truth for site data.** The backend reads `js/config.js`
  (branches, seed products) and `blog.html` (page header and footer) from
  the same repository, so branches and layout aren't duplicated.

### Responsibilities

| Layer | Files | Does |
|---|---|---|
| Static frontend | `*.html`, `css/`, `js/` | Pages, cart (browser storage), checkout form, rendering products from `/api/products` (falls back to `config.js` if the API is down) |
| Admin UI | `admin/` | Single-page dashboard (hash routes) using only `/api/admin/*`; Quill 2.0.3 bundled in `admin/vendor/quill` (BSD-3) |
| API | `backend/src/routes/` | Validation (zod), auth, business rules |
| Services | `backend/src/services/` | Order creation and pricing, status changes, blog queries |
| Views | `backend/src/views/blog.js` | SEO-complete HTML for `/blog` pages |
| Data | `backend/src/db/` | Connection, migrations (`migrations/*.sql`), idempotent seed |

## 3. Database (migration `001_init.sql`)

| Table | Purpose / notes |
|---|---|
| `products` | name, slug, category, size, description, image, **price** (integer KES, `NULL` = price on request), availability (`in_stock`/`limited`/`out_of_stock`), status (`active`/`inactive`), sort_order |
| `orders` | order_reference (`OSW-YYMMDD-XXXXX`), idempotency_key (unique), customer + delivery fields, subtotal, delivery_fee, total, `price_pending`, status (8 values, CHECK-constrained), admin_notes |
| `order_items` | **snapshots** of product_name, size and unit_price, plus quantity and line_total, so old orders stay accurate when prices change |
| `order_status_history` | who changed which status and when, with a note (accountability; shown as a timeline) |
| `blog_posts` | spec fields + `featured_image_alt`, `featured_image_caption`, `author_name`, `tags` (comma list); `deleted_at` = soft delete |
| `blog_categories` | name, slug, description |
| `users`, `sessions` | admin accounts (scrypt hashes) and server-side sessions (SHA-256 of the token only) |
| `settings` | `delivery_fee`, `delivery_enabled`, `collection_enabled` |

Migrations run automatically on start (`npm run migrate`), each in a
transaction, recorded in `schema_migrations`. Add a new numbered `.sql`
file for future changes. Never edit an applied one.

## 4. API reference

All bodies are JSON. Errors are `{ "error": "message", "fields": { "field": "message" } }`
with 400 (validation), 401 (not signed in), 403 (no permission / CSRF),
404, 409 (conflict, e.g. out of stock) or 429 (rate limited).

### Public

| Method & path | Notes |
|---|---|
| `GET /api/products` | Active products: `id`(=slug), name, category, size, description, image, price, availability |
| `GET /api/products/:slug` | One active product |
| `GET /api/checkout-settings` | Delivery fee, which methods are enabled, branches |
| `POST /api/orders` | `{ idempotency_key, customer_name, customer_phone, customer_email?, delivery_method: "delivery"\|"collection", delivery_location?, delivery_address?, preferred_branch?, order_notes?, items: [{ product: slug, quantity }] }` → 201 `{ order }` (200 + `duplicate: true` for a replay). **Rate limited** (5 per 10 min per visitor). Unknown fields are rejected, so prices and totals can't be supplied |
| `POST /api/orders/lookup` | `{ reference, phone }` → status, items, totals only. Rate limited (10 per 15 min). There is deliberately no `GET` by reference or id |
| `GET /api/blog?page=&category=` | Published articles (9 per page) |
| `GET /api/blog/:slug` | One published article |
| `GET /api/blog-export` | Every published article with content and related cards, plus categories (read by the Netlify build) |
| `GET /blog`, `/blog/category/:slug`, `/blog/:slug` | Server-rendered HTML pages (local development; the live site serves the static copy) |
| `GET /blog/sitemap.xml`, `/blog/feed.xml` | Sitemap and RSS |
| `GET /health` | Liveness check (the only path exempt from the proxy signature) |

### Admin (`/api/admin/*`, session cookie + `X-CSRF-Token` on writes)

| Method & path | Role |
|---|---|
| `POST /login`, `POST /logout`, `GET /me`, `PUT /me/password` | any |
| `GET /dashboard` | admin |
| `GET /orders?q=&status=&from=&to=&page=` · `GET /orders/:id` | admin |
| `PATCH /orders/:id/status` `{status, note?}` · `PATCH /orders/:id/notes` `{admin_notes}` | admin |
| `GET /products` · `POST /products` · `PUT /products/:id` | admin |
| `GET/PUT /settings` · `GET/POST /users` · `PATCH /users/:id` | admin |
| `POST /uploads` (multipart `image`) | admin, editor |
| `GET /blog?q=&status=&category=&deleted=1&page=` · `GET /blog/stats` · `GET /blog/:id` | admin, editor |
| `POST /blog` · `PUT /blog/:id` · `DELETE /blog/:id` (soft) · `PATCH /blog/:id/publish` `{published}` | admin, editor |
| `PATCH /blog/:id/restore` | **admin** |
| `GET /blog/:id/preview` (HTML, noindex) | admin, editor |
| `GET/POST /blog/categories` · `PUT/DELETE /blog/categories/:id` | admin, editor |

## 5. Security measures

| Requirement | Implementation |
|---|---|
| Server-side validation | zod schemas on every write; strict objects reject unknown fields |
| Authentication | scrypt password hashes; random 256-bit session tokens, stored hashed; `HttpOnly`, `SameSite=Strict`, `Secure` cookies; 7-day expiry; password change or account disable revokes other sessions |
| Authorization | Role checked on **every** request server-side (`requireRole`); editors get 403 on orders/products/settings/users; only admins restore articles; the last admin can't be demoted |
| CSRF | Per-session token in `X-CSRF-Token` (timing-safe compare) + Origin allow-list + SameSite=Strict |
| SQL injection | Only prepared statements with bound parameters; `LIKE` wildcards escaped |
| XSS | Blog HTML sanitised server-side (allow-list: sanitize-html); all other output escaped; CSP on backend pages and `/admin/*`; no inline scripts |
| Uploads | 5 MB limit, decoded by sharp (real image formats only), re-encoded to WebP ≤1600px (strips EXIF/GPS and any payload), random filenames, `nosniff` |
| Rate limiting | Orders 5/10 min, lookups 10/15 min, logins 10/15 min per real client IP |
| Duplicate orders | Client idempotency key (unique column) + same phone and basket within 2 minutes returns the existing order; submit button disabled while sending |
| Transactions | Order + items + history inserted in one `IMMEDIATE` transaction; status change + history in one transaction |
| Price integrity | Totals always computed from database prices; the browser sends only slugs and quantities |
| Customer data | Never exposed by a public ID; lookup requires reference + phone; admin responses `no-store`; new-order email contains no customer details |
| Secrets | Only in environment variables (`.env` is git-ignored, see `.env.example`) |
| Bypassing the website | Netlify signed proxy; `/backend/*` never served by Netlify |

## 6. Tests

`backend/test/` (run `npm test`): **44 API tests** with an in-memory
database, covering product browsing, checkout validation, order creation and
pricing, snapshots, duplicate prevention, honeypot, lookup privacy, rate
limits, admin listing/search/filters, status updates and history, notes,
price editing, settings, auth and session security, CSRF, role
authorization, signed-proxy enforcement, blog create/edit/draft/publish/
unpublish/schedule/delete/restore/preview, XSS sanitising, categories,
pagination, public visibility, uploads (valid, fake, oversize, traversal)
persistence across restarts, the blog export, build-hook triggering, and the
static blog build with the backend up and down. `npm run test:e2e:offline`
runs the website in a browser with the backend down: static blog, automatic
WhatsApp checkout (including a backend that never answers and an order that
fails mid-checkout) and tracking.

`backend/test/e2e/site.e2e.js` (run `npm run test:e2e`): **13 browser
checks**, including the existing pages loading without errors, cart
add/quantity/remove, checkout validation, placing an order, confirmation,
tracking, admin sign-in, confirming an order, notes, the print layout,
editing a price, publishing an article with an uploaded image, and 390px
mobile layouts.

## 7. Known limits and next steps

- No online payment (by design for this phase). Orders say clearly that
  nothing has been paid.
- There are no customer SMS or email notifications. Customers use the
  tracking page or WhatsApp. An SMS gateway (e.g. Africa's Talking) could
  be added on status change.
- Rate limits are in memory (single instance). Use a shared store if the
  backend is ever scaled to several instances.
- Branch details are still edited in `js/config.js` (unchanged). The backend
  reads them from there.
