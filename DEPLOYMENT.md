# Deployment guide

The website stays on **Netlify**. The new ordering, admin and blog features
run on a small **Node.js backend** (the `backend/` folder) hosted separately.
Netlify passes these addresses through to the backend, so customers and
staff only ever see `oasisstillwaters.co.ke`:

| Address on your site | Served by |
|---|---|
| `/`, `/products.html`, `/checkout.html`, `/admin/` … | Netlify (static files, as today) |
| `/blog`, `/blog/*` | Netlify: plain files built from the backend's articles on every deploy |
| `/api/*` | Backend: products, orders, admin, blog data |
| `/uploads/*` | Netlify's copy for article photos, otherwise the backend |

```
Visitor ──► oasisstillwaters.co.ke (Netlify) ──signed proxy──► Node backend ──► SQLite on a persistent disk
                  ▲                                                   │
                  └──── rebuild the blog when an article changes ─────┘
```

**When the backend is down, asleep or unreachable:**

- The **blog** keeps working: it's a copy on Netlify, not served by the backend.
  A deploy made while the backend is down reuses the previous copy, so articles
  never disappear.
- **Checkout switches to WhatsApp ordering by itself.** Customers fill in the
  same form, pick a branch, and the order opens in WhatsApp addressed to that
  branch, with every item and detail. This also happens if an order fails
  while it's being placed, and when the backend takes more than 8 seconds to
  answer (for example while a sleeping server wakes up).
- **Product pages** show the products from `js/config.js` with "Price on
  request", and **order tracking** points customers to WhatsApp.

The steps below use **Render** (render.com) because it is simple and has a
persistent disk. Any host that runs Node.js 20+ with a persistent disk
works the same way (Railway with a volume, Fly.io, or a small VPS with PM2).

---

## 1. Create the backend on Render (about 15 minutes, once)

You need: a Render account, and the website's Git repository (the one
Netlify deploys from) pushed to GitHub/GitLab.

**Option A — Blueprint (quickest).** In Render, choose **New → Blueprint**,
pick the repository, and Render reads `render.yaml`. Fill in
`NETLIFY_PROXY_SECRET` when asked (see step 2), then **Apply**.

**Option B — by hand.** **New → Web Service**, pick the repository, then:

| Setting | Value |
|---|---|
| Root Directory | `backend` |
| Runtime | Node |
| Build Command | `npm ci --omit=dev` |
| Start Command | `npm run migrate && npm start` |
| Instance type | Starter (a paid plan is needed for a disk) |
| Health Check Path | `/health` |
| Disk | Name `oasis-data`, mount path `/var/data`, 1 GB |

Environment variables (Render → *Environment*) — see `backend/.env.example`
for every option:

| Key | Value |
|---|---|
| `NODE_ENV` | `production` |
| `SITE_URL` | `https://www.oasisstillwaters.co.ke` (your main address, no trailing slash) |
| `DATABASE_PATH` | `/var/data/oasis.db` |
| `UPLOAD_DIR` | `/var/data/uploads` |
| `NETLIFY_PROXY_SECRET` | the secret from step 2 |
| `ORDER_NOTIFY_EMAIL` + `SMTP_*` | optional: email the office for each new order |

On the first start the backend creates the database and fills it with your
current products (from `js/config.js`) and the four existing blog articles.

Note the service address Render gives you, e.g. `https://oasis-api.onrender.com`.
Check `https://oasis-api.onrender.com/health` shows `{"ok":true}`.

> The database and uploaded images live **only on the disk**. Don't use a
> free instance without a disk — every restart would erase orders.

## 2. Create the shared proxy secret

Make one long random value, for example:

```
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Put the **same value** in two places:

- Render → Environment → `NETLIFY_PROXY_SECRET`
- Netlify → Site configuration → Environment variables → `API_SIGNATURE_TOKEN`

With it, the backend refuses any request that didn't come through your
website, and it can see each visitor's real IP address for rate limiting.

## 3. Point Netlify at the backend

In `netlify.toml`, replace `oasis-api.onrender.com` (2 places: `/api/*` and
`/uploads/*`) with your backend address from step 1, commit and push. Netlify
redeploys the site.

Each Netlify deploy now runs a short build command
(`node backend/scripts/build-static-blog.js`, already set in `netlify.toml`)
that copies the blog from the backend into plain files. Nothing to install.

Then open `https://www.oasisstillwaters.co.ke/blog`. You should see the blog
with the four articles.

## 3b. Let the backend refresh the blog

So that a new or edited article appears on the website within a couple of
minutes, give the backend Netlify's build hook:

1. Netlify → your site → **Site configuration** → **Build & deploy** →
   **Continuous deployment** → **Build hooks** → **Add build hook**.
   Name it `Blog updates`, branch `main`, save, and copy the URL it shows.
2. Render → your service → **Environment** → add `NETLIFY_BUILD_HOOK` with
   that URL. Save.

From then on, every change in Admin → Blog (publish, edit, delete, categories)
starts a Netlify deploy about 20 seconds later; scheduled articles trigger one
when their time arrives. Treat the hook URL like a password: anyone with it can
start deploys.

## 4. Create the first administrator

In Render → your service → **Shell**:

```
npm run create-admin -- --email you@example.com --name "Your Name"
```

Type a password (at least 10 characters) when asked; it isn't shown or
stored in the shell history. Then sign in at
`https://www.oasisstillwaters.co.ke/admin/` and:

1. **Products** → set prices (leave empty for "Price on request"),
   availability and real product photos.
2. **Settings** → check the delivery fee (0 = free delivery, as the site
   advertises) and add accounts for staff (Editor = blog only).
3. **Blog** → check the two older articles' dates. "Our Story" and the
   public-gathering article had no date on the old page, so they were given
   placeholder dates that keep the old order.

Running the same command again for an existing email resets that
account's password.

## 5. Go-live checklist

- [ ] `/health` on the backend returns `{"ok":true}`
- [ ] `NETLIFY_PROXY_SECRET` (Render) = `API_SIGNATURE_TOKEN` (Netlify)
- [ ] Opening the backend address directly, e.g. `https://oasis-api.onrender.com/api/products`, shows **Forbidden** (proves the secret works)
- [ ] `/blog` and an article open on your domain
- [ ] Publish a test article → it appears on `/blog` within about 2 minutes (then delete it)
- [ ] Netlify → Deploys: the latest deploy log shows `[blog] … (source: backend)`
- [ ] Prices set in Admin → Products show on the Products page
- [ ] Place a test order on your phone → it appears in Admin → Orders → mark it **Cancelled** afterwards
- [ ] Track the test order on `/track-order.html`
- [ ] Submit `https://www.oasisstillwaters.co.ke/blog/sitemap.xml` in Google Search Console (alongside the existing sitemap)

## Backups

Everything (orders, products, articles, staff accounts) is in one file,
`/var/data/oasis.db`, and uploaded images are in `/var/data/uploads/`.

- Render: turn on **disk snapshots** (daily, kept 7 days on paid plans).
- Extra copy whenever you like, from the Render Shell: `npm run backup`
  writes a dated copy such as `/var/data/backup-2026-12-23-10-00-00.db`,
  which you can then download. (Copying the `.db` file directly while the
  server is writing to it can produce a broken copy; `npm run backup` is
  always safe.)

## Updating

Push to the repository. Netlify redeploys the website, and Render redeploys the
backend and runs any new database migrations (`npm run migrate`) before starting.
Migrations only add to the database. They never delete orders or articles.

## Local development

```
cd backend
npm install
npm run dev            # website + API on http://localhost:8787
npm run create-admin -- --email you@example.com --name "You"
npm test               # API tests (44)
npm run test:e2e       # browser tests; first: npm i -D playwright && npx playwright install chromium
npm run test:e2e:offline   # the website with the backend down: static blog + WhatsApp fallback
npm run build:blog     # build the static blog into ../blog/ (as Netlify does)
```

`npm run dev` serves the website and backend together, so
`http://localhost:8787/admin/` and `/checkout.html` work exactly as they
will live. The local database is `backend/data/oasis.db` (ignored by Git).

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| Products show "Price on request" everywhere and checkout says "Your order will go by WhatsApp" | Backend unreachable: check the `netlify.toml` address and the Render service status. Customers can still order on WhatsApp meanwhile |
| A new article doesn't appear on `/blog` | `NETLIFY_BUILD_HOOK` missing or wrong on Render, or the Netlify deploy failed: check Netlify → Deploys |
| Netlify deploy log says `source: previous copy` or `source: repository` | The build couldn't reach the backend, so it kept the last blog. Check the backend, then **Trigger deploy** again |
| Every request returns **Forbidden** | `API_SIGNATURE_TOKEN` (Netlify) and `NETLIFY_PROXY_SECRET` (Render) differ, or Netlify wasn't redeployed after adding the variable |
| Admin says "Request origin not allowed" | Using the dashboard from an address other than `SITE_URL`, e.g. the `*.netlify.app` address: add it to `ALLOWED_ORIGINS` |
| Orders vanished after a restart | No persistent disk, or `DATABASE_PATH` doesn't point at it |
| Blog header/footer looks outdated | The blog pages take their header and footer from `blog.html` at each Netlify deploy: push the change and let Netlify redeploy |
