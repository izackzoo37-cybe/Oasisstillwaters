# Oasis Still Waters Ltd — Website

A fast, mobile-first website for Oasis Still Waters Ltd. The pages are plain
HTML, CSS and JavaScript hosted on **Netlify** (no build step). Since the
December 2026 upgrade, a small **Node.js backend** (in `backend/`) adds:

- **Online ordering**: cart with prices, checkout (delivery or branch
  collection), order reference and confirmation, order tracking. There is
  no online payment: staff confirm availability, delivery and payment by phone.
  If the backend can't be reached, checkout switches by itself to sending the
  order to the chosen branch on WhatsApp, as the site did before.
- **Admin dashboard** at `/admin/`: orders (search, filter, status, notes,
  print), products (prices, availability, photos), settings, staff accounts.
- **Blog CMS**: write, preview, schedule, publish, unpublish, delete and
  restore articles with a rich-text editor; public blog at `/blog`.

| Read this | For |
|---|---|
| [DEPLOYMENT.md](DEPLOYMENT.md) | Putting the backend online and connecting it to Netlify |
| [docs/ADMIN-GUIDE.md](docs/ADMIN-GUIDE.md) | Day-to-day use of the dashboard (for staff) |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How it fits together, API, database, security, tests |

## Folder structure

```
Oasisstillwaters/
├── index.html               Home
├── products.html             Products (catalogue with live prices)
├── about.html                About Us
├── business.html             Business & Events
├── blog.html                 Copy of the blog listing (/blog.html redirects to /blog)
├── blog/                     The blog: listing, articles, categories, sitemap, feed
├── locations.html            Locations & Coverage
├── contact.html              Contact & Order (WhatsApp enquiry form)
├── checkout.html             Checkout (online ordering)              ← new
├── order-confirmation.html   Order received + reference              ← new
├── track-order.html          Order status lookup                      ← new
├── 404.html                  Not-found page                           ← new
├── admin/                    Admin dashboard (sign-in, orders, products, blog) ← new
├── backend/                  Node.js API + database + blog renderer   ← new
├── docs/                     Admin guide + technical documentation    ← new
├── netlify.toml              Netlify config: headers + proxy to the backend
├── render.yaml               Backend setup on Render (optional)
├── robots.txt / sitemap.xml
├── css/style.css             All website styling
├── fonts/figtree/            Self-hosted Figtree font (OFL licence) — no Google Fonts needed
├── js/
│   ├── config.js             ← EDIT THIS for contact info, branches, social links
│   ├── api.js                Loads live products/prices from the backend   ← new
│   ├── cart.js               Cart drawer (prices, quantities, subtotal)
│   ├── checkout.js           Checkout, confirmation and tracking pages     ← new
│   ├── blog.js               "Copy link" button on blog pages               ← new
│   ├── main.js               Site behaviour (nav, product rendering, forms)
│   ├── branch-picker.js      Branch-choice modal for WhatsApp/Call buttons
│   ├── coverflow.js          Products page carousel
│   ├── carousel.js           Photo carousel component
│   └── email.js              Optional EmailJS for the Contact form
├── videos/
└── images/                   (product photos are served as optimised .webp; the
                               original .png files are kept as masters)
```

**Products and prices now live in the database** (edit them in Admin →
Products). The `products` list in `js/config.js` is only used to fill the
database the first time, and as a fallback if the backend can't be reached.

## Home hero background

The Home page hero uses a **static photo** (your real customer + team photo)
as its full-bleed background — `images/hero-photo-desktop.jpg` (2400×1600) on
larger screens and a lighter `images/hero-photo-mobile.jpg` (1000×667) on
phones, swapped automatically via `<picture>`. A navy scrim keeps the hero
text readable over the photo.

To swap the Home hero photo later, just replace those two files (same names)
in `images/`.

## Photo hero backgrounds (Business & Events, Blog, Contact, Locations)

Four page-heroes use a real photo background instead of the plain gradient
— Business & Events, Blog, Contact & Order, and Locations & Coverage —
each with its own desktop/mobile image pair swapped via `<picture>` and the
same navy scrim treatment for text contrast:

| Page | Images |
|---|---|
| Business & Events | `images/business-hero-desktop.jpg` / `-mobile.jpg` |
| Blog | `images/blog-hero-desktop.jpg` / `-mobile.jpg` |
| Contact & Order | `images/contact-hero-desktop.jpg` / `-mobile.jpg` |
| Locations & Coverage | `images/locations-hero-desktop.jpg` / `-mobile.jpg` |

All four share one reusable `.page-hero--photo` class (see `css/style.css`)
— to add this treatment to a new page, copy the `hero-photo-bg` /
`hero-photo-img` / `hero-photo-scrim` markup block from any of these pages
and point it at a new pair of images. If a photo's important content sits
higher or lower in the frame than the default crop, adjust that image's
`object-position` — Contact and Locations both override it inline
(`style="object-position:center 66%;"`) since their source photos are tall
product shots where the default crop cut off the bottles.

## Autoplaying video hero (About page)

The About page hero uses a real short video (delivery loading footage) as
its background instead of a static image, muted and looping automatically
from the moment someone lands on the page — no click needed.

**Files:** `videos/about-hero.webm` (VP9, primary) and `videos/about-hero.mp4`
(H.264, fallback) — the browser picks whichever it supports; every modern
browser supports at least one. `images/about-hero-poster.jpg` shows instantly
while the video loads, and stays as the fallback background if the video
can't play at all.

**Autoplay, the reliable way:** the `<video>` has `autoplay muted loop
playsinline` — this exact combination is what lets browsers (including
mobile Safari) autoplay without a click. Removing `muted` will silently
break autoplay in most browsers.

**Accessibility:** if the visitor has "reduce motion" enabled, pure CSS
hides the `<video>` and the static poster frame underneath shows instead —
no JavaScript involved, so it can't fail silently.

**Swapping the video:** replace `videos/about-hero.mp4` /
`videos/about-hero.webm` (same file names) and regenerate the poster from the
new video's first frame. Keep clips short (10–15s) and without dialogue —
audio is stripped anyway, since the video is always muted.

## Blog

The blog is plain HTML pages in the `blog/` folder, served by Netlify with no
server or build step:

| Address | File |
|---|---|
| `/blog` | `blog/index.html` (all articles, newest first, with category filter) |
| `/blog/<article>` | `blog/<article>.html` (photo, text, share buttons, related articles) |
| `/blog/category/<name>` | `blog/category/<name>.html` |
| `/blog/sitemap.xml`, `/blog/feed.xml` | sitemap for Google, RSS feed |

Each article page carries its own SEO title, description, canonical address,
Open Graph tags (for WhatsApp and Facebook previews) and Article structured
data. The homepage **Latest news** section repeats the three newest article
cards. The old `/blog.html` address redirects to `/blog` (`blog.html` is a
copy of the listing).

Articles (newest first): Dr. Raymond Omollo appreciation (27 Dec 2026),
IDPD 2026 (3 Dec), Rusinga Cycling Competition (20 Aug), public gathering
(19 Aug), Our Story. Article photos live in `images/blog/`.

**Adding an article by hand:** copy an article file in `blog/`, rename it to
the new address (lowercase words joined by hyphens), and change its title,
date, photo, text and the SEO tags in its `<head>`. Then add its card to
`blog/index.html`, `blog.html`, its category page, the homepage Latest news
section (keep three), `blog/sitemap.xml` and `blog/feed.xml`.

## Branch picker (WhatsApp + Call)

Every "WhatsApp Us" **and** "Call Us / Call Now" entry point on the site —
the floating WhatsApp button, the mobile call/WhatsApp bar, hero buttons,
footer icons, the inline CTAs on each page, **and the per-product
"WhatsApp" quick-order buttons on product cards throughout the catalogue** — asks
the visitor to choose their nearest branch first, then either opens a
WhatsApp chat or places a phone call with **that branch's own number**, not
one shared line. Per-product buttons carry their product name into the
message via `data-oasis-message`, so picking a branch adds it on top
rather than losing the product context (e.g. *"Hello Oasis Still Waters
(Migori Branch)! I'd like to order: 500ml Bottle."*).

**How it works:** `js/branch-picker.js` intercepts clicks on any element
marked `data-oasis="whatsapp-href"` or `data-oasis="phone-href"` (the same
attributes `hydrateContacts()` in `main.js` already uses to fill in
phone/WhatsApp/email links everywhere) and shows a small modal listing
every branch from `js/config.js` → `branches`, with its address and phone
number so the visitor can judge which is nearest. Picking one either opens
WhatsApp or starts a call, with that branch's own number — the two modes
share the same modal, just with a different title and action icon (a green
chat bubble for WhatsApp, a navy phone icon for Call).

If only one branch is configured, the picker is skipped automatically and
the button just goes straight to that branch — no need to "choose" when
there's nothing to choose between. Every trigger still has a real
fallback `href` (pointing at the default branch), so it degrades
gracefully if JavaScript fails to load.

## Automatic order emails

**Important, honest caveat first:** this is a static site with no server,
so a web browser cannot send real email entirely on its own. To make
"automatic email" actually work, this site uses
**[EmailJS](https://www.emailjs.com)** — a free service built exactly for
this: it lets a static site send real email straight from the visitor's
browser, no backend required. Setup takes about 5 minutes and needs no
coding.

**Until it's set up, nothing breaks** — orders keep working perfectly via
WhatsApp (the main way orders reach you already). The email step is simply
skipped with a quiet console note until you connect it.

### Setup (one-time, ~5 minutes)

1. Create a free account at **[emailjs.com](https://www.emailjs.com)**.
2. **Add an Email Service** (Email Services → Add New Service) — connect the
   Gmail/Outlook inbox you want order notifications to land in
   (`oasisstillwaters@gmail.com`, or any inbox you choose). Copy the
   **Service ID** it gives you.
3. **Create an Email Template** (Email Templates → Create New Template).
   Set the "To email" field to your company email, then use these variable
   names in the subject/body — they match exactly what this site sends:

   ```
   {{source}}          e.g. "Contact Form" or "Cart Checkout"
   {{order_time}}       when the order was placed (Africa/Nairobi time)
   {{branch_name}}       e.g. "Migori Branch"
   {{branch_phone}}      that branch's phone number
   {{customer_name}}
   {{customer_phone}}
   {{location}}          delivery location (Contact form orders only)
   {{product}}            (Contact form orders only)
   {{quantity}}            (Contact form orders only)
   {{message}}              (Contact form orders only)
   {{order_items}}       itemized list, one per line (Cart checkout orders only)
   {{to_email}}           your company email, passed automatically
   ```

   A simple template body works well, e.g.:
   ```
   New order via {{source}} — {{branch_name}}

   Customer: {{customer_name}} ({{customer_phone}})
   Location: {{location}}

   {{order_items}}
   Product: {{product}}   Quantity: {{quantity}}
   Message: {{message}}

   Placed: {{order_time}}
   ```
   Copy the **Template ID**.
4. Get your **Public Key** from Account → General.
5. Paste all three into `js/config.js` → `emailNotifications`:
   ```js
   emailNotifications: {
     serviceId: "service_xxxxxxx",
     templateId: "template_xxxxxxx",
     publicKey: "your_public_key",
   },
   ```

That's it — both the Contact page order form and the cart checkout will
now email your team automatically, in addition to opening WhatsApp.

EmailJS's free tier covers 200 emails/month, which is generous for a small
business's order volume; paid tiers are available if you outgrow it.

## Branches & order routing

There are four branches, each with its own WhatsApp number, defined in
`js/config.js` → `branches`: **Kadongo** (main depot), **Migori**,
**Oyugis**, and **Mbita**. The Contact page form sends its WhatsApp message
to the chosen branch's own number. At online checkout the customer picks a
branch (required for collection, optional for delivery); it is saved on the
order in the dashboard, and the confirmation page's WhatsApp button goes to
that branch. The backend reads the same `branches` list to validate orders.

To add, remove, or edit a branch (name, address, hours, phone, map), edit
the `branches` array in `js/config.js` — every page that lists branches or
lets someone choose one reads from that same array, so there's nothing
else to update.

## Order cart and checkout

- Any element with `data-add-to-cart="<product-id>"` adds that product to
  the cart (`js/cart.js`). The cart is stored in the visitor's browser.
- The cart drawer shows unit prices, line totals and the subtotal, with
  +/− quantity, remove, "Continue shopping" and **Proceed to Checkout**.
- `checkout.html` collects name, phone, optional email, delivery or branch
  collection, area, address or directions, branch and notes, shows the
  order summary, and submits to the backend. The backend recalculates every
  price and total from the database and never trusts numbers from the browser.
- After submitting, the customer sees `order-confirmation.html` with their
  order reference (e.g. `OSW-261223-AB3CD`) and a WhatsApp button for
  questions. They can check progress on `track-order.html` with the
  reference and their phone number.
- Products without a price show **"Price on request"**. They can still be
  ordered, and the total is marked "to be confirmed".
- The WhatsApp route is kept: "Prefer WhatsApp? Send this order there" on
  the checkout page, the WhatsApp buttons on every product, and the Contact
  page form all work as before.

## Product catalogue (Products page)

The Products page presents the full range as a **browsable catalogue**,
grouped into sections by category (Packaged (Bales) Drinking Water, PET
Bottle Drinking Water, Refills, Water Dispenser/Pumps, Bulk Raw Water) in
the same order they're listed in `js/config.js` → `products`. Each
category is its own **3D "coverflow" carousel** — the active product sits
centered and upright, the rest fan out to either side, progressively
smaller and rotated, like flipping through a stack of photos.

**How it works:**
- `renderCatalogue()` in `js/main.js` walks the `products` array once,
  starting a new category section every time the `category` value changes.
  Editing, adding, removing, or reordering a product in `js/config.js`
  updates the catalogue automatically — nothing else to touch.
- `js/coverflow.js` handles the 3D positioning, arrow buttons, dot
  navigation, drag/swipe (mouse and touch), and left/right arrow-key
  navigation while hovering a carousel. Clicking a visible side card also
  brings it to the center.
- Below each carousel, an info panel shows the centered product's name,
  category tag, description, and the same Order Now / Add to Cart /
  WhatsApp buttons used everywhere else on the site — it updates live as
  you navigate.
- A category with only one product (Water Dispenser/Pumps, Bulk Raw Water)
  skips the carousel controls entirely and just shows that single card
  with its info panel — no pointless arrows for one item.

## Editing business details (one file to rule them all)

Open **`js/config.js`**. Every phone number, WhatsApp link, email address, social
link, branch, coverage area and product on the entire site is generated from
this single file. Change a value there and it updates everywhere automatically
(navbar, footer, floating WhatsApp button, mobile call bar, forms, product
cards, etc.) — no need to edit the HTML files.

Key things you can edit:
- `business.phoneDisplay` / `phoneIntl` — the phone number shown and dialled
- `business.whatsappIntl` — the WhatsApp number (digits only, country code, no +)
- `business.email`
- `social.facebook`, `social.tiktok`
- `branches[]` — add/edit depot addresses, hours, and Google Maps links
- `areasServed[]` — the list of delivery areas shown on the Locations page
- `products[]` — only the starting list used to fill the database the first
  time (and a fallback if the backend is down). Edit products, prices and
  photos in **Admin → Products** instead.
- `googleAnalyticsId` — paste a GA4 Measurement ID to enable analytics
- `googleSiteVerification` — paste your Search Console verification code

## ⚠️ Product images — please read

Only the official Oasis logo was supplied, so **product photos are custom
brand-styled illustrations** (SVG) generated to match your navy/gold colour
scheme — not generic stock photos. They live in `images/products/`.

**To use real product photos:** take clear photos of each product (300ml,
500ml, 1L, 1.5L, 3L, 5L, 10L, 20L, the four refill sizes, the dispenser
pump, and bulk raw water), save them into `images/products/` (JPG or PNG,
ideally square-ish, under 300KB each for speed), then update the `image`
path for that product in `js/config.js`. Nothing else needs to change — the
product cards will pick up the new photos automatically.

## Product catalogue

Products, prices, availability and photos are managed in **Admin → Products**.
Inactive products disappear from the website; out-of-stock products stay
visible with "Out of stock" and can't be added to the cart.

## Adding Google Maps

Each branch in `js/config.js` has a `mapsEmbedUrl` (used for the embedded map)
and a `mapsLinkUrl` (used for the "Open in Google Maps" button). To use a real
location:
1. Search your address on Google Maps.
2. Click **Share → Embed a map** and copy the `src="..."` URL into `mapsEmbedUrl`.
3. Click **Share → Copy link** and paste it into `mapsLinkUrl`.

## Google Analytics & Search Console

- **Analytics:** paste your GA4 Measurement ID (e.g. `G-XXXXXXXXXX`) into
  `googleAnalyticsId` in `js/config.js`. It only loads when a value is set.
- **Search Console:** paste your verification code into `googleSiteVerification`
  in `js/config.js` — then also paste it into the `<meta name="google-site-verification">`
  tag near the top of each HTML file's `<head>`.

## Contact form

The Contact & Order page form still opens a pre-filled WhatsApp chat with
the chosen branch (and sends an EmailJS email if configured). For orders
with prices and tracking, customers use the cart and checkout.

## Deploying

The website deploys to Netlify exactly as before (push to the connected
repository, or drag-and-drop). The backend is deployed separately once, and
Netlify forwards `/api`, `/uploads` and `/blog` to it. Step-by-step
instructions: **[DEPLOYMENT.md](DEPLOYMENT.md)**.

## Browser support

Modern evergreen browsers (Chrome, Safari, Edge, Firefox) on both desktop and
mobile. Built mobile-first with a responsive hamburger menu, a floating
WhatsApp button, and a sticky call/WhatsApp bar on small screens.

- Christmas snow: switched off. `js/snow.js` is kept for next season; to bring it back, add `<script src="js/snow.js" defer></script>` before `</body>` on each page, and the `.snow-canvas` style (fixed, full screen, `pointer-events: none`, `z-index: 40`) to `css/style.css`.
