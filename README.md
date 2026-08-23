# Oasis Still Waters Ltd — Website

A fast, mobile-first static website for Oasis Still Waters Ltd. Plain HTML, CSS and JavaScript — no backend, no build step, no database.

## Folder structure

```
oasis-website/
├── index.html            Home
├── products.html          Products (scroll-linked showcase)
├── about.html              About Us (vision, mission, values, video hero)
├── business.html           Business & Events (photo hero)
├── blog.html                Blog (Rusinga Cycling Competition + carousel)
├── locations.html           Locations & Coverage (branches + map)
├── contact.html             Contact & Order (enquiry form)
├── robots.txt
├── sitemap.xml
├── netlify.toml             Deployment config (HTTPS, headers, redirects)
├── css/
│   └── style.css           All styling (brand colours, layout, components)
├── js/
│   ├── config.js           ← EDIT THIS to update contact info, products, branches
│   ├── main.js              Site behaviour (nav, forms, product rendering, etc.)
│   ├── cart.js               "Add to Cart" drawer + WhatsApp checkout
│   ├── branch-picker.js      Branch-choice modal for WhatsApp/Call buttons
│   ├── carousel.js            Reusable photo carousel (used on the Blog page)
│   └── email.js                EmailJS order-notification integration
├── videos/                  About page hero video (mp4 + webm) + poster
└── images/
    ├── logo.png              Circular Oasis logo (transparent background)
    ├── favicon-*.png          Favicons
    ├── og-image.jpg            Social share image
    ├── hero-photo-*.jpg         Home hero photo (desktop/mobile)
    ├── business-hero-*.jpg      Business & Events hero photo (desktop/mobile)
    ├── about-hero-poster.jpg    Poster frame for the About page video
    ├── blog/                    Rusinga Cycling Competition carousel photos
    └── products/                Product illustrations (SVG placeholders — see below)
```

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

## Blog page + photo carousel

A new **Blog** page (`blog.html`) covers news and community events. It
currently holds two posts, newest/most-relevant first: a short **"Our
Story"** company update, followed by a full write-up of Oasis's partnership
at the Rusinga Cycling Competition on Rusinga Island, including a swipeable
photo carousel.

**Post structure:** each post is wrapped in `<article class="blog-post">`.
Stacking another `.blog-post` article directly after one automatically adds
a divider and spacing between them (see `.blog-post + .blog-post` in
`css/style.css`) — so adding a new post is just a matter of copying one of
the existing `<article class="blog-post">…</article>` blocks, placing it
where you want it in the order (top = first/most prominent), and swapping
in the eyebrow, heading, meta line and paragraphs. A photo carousel and
highlights grid are optional per-post — "Our Story" doesn't use either.

**The carousel** (`js/carousel.js`) is a small, reusable, dependency-free
component — works with arrow buttons, dot navigation, left/right arrow
keys, and drag/swipe on both mouse and touch. It auto-advances gently every
5 seconds, pausing whenever the visitor hovers or focuses it, and skips
auto-advance entirely for visitors with "reduce motion" enabled (manual
navigation still works either way).

To use it elsewhere, wrap any set of images in the same markup structure —
copy the `.carousel` block from `blog.html`, using one `.carousel-slide`
per image inside `.carousel-track`. Dots and the counter are generated
automatically from however many slides are present.

**If the blog grows a lot:** stacking many long posts on one HTML page
will eventually get unwieldy. At that point it's worth splitting posts into
separate pages (duplicating `blog.html` per post, the way other pages on
this site work) or moving to a static-site generator — but for a handful of
posts, one page is the simplest approach and needs no extra tooling.

## Branch picker (WhatsApp + Call)

Every "WhatsApp Us" **and** "Call Us / Call Now" entry point on the site —
the floating WhatsApp button, the mobile call/WhatsApp bar, hero buttons,
footer icons, the inline CTAs on each page, **and the per-product
"WhatsApp" quick-order buttons on product cards and the showcase** — asks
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
**Oyugis**, and **Mbita**. Both order flows — the Contact page form and the
cart checkout drawer — ask the customer to pick a branch, and the order
(WhatsApp message + email, once set up) is sent straight to that branch's
own number, not a single shared line.

To add, remove, or edit a branch (name, address, hours, phone, map), edit
the `branches` array in `js/config.js` — every page that lists branches or
lets someone choose one reads from that same array, so there's nothing
else to update.

## Order cart ("Add to Cart")

Every product — in the homepage grid and in the Products page showcase —
now has an **Add to Cart** button alongside the existing "Order Now" and
"WhatsApp" buttons. A cart icon appears in the navigation on every page,
with a badge showing how many items are in it.

**How it works:**
- `js/cart.js` is a small, dependency-free engine. It listens for clicks on
  any element with `data-add-to-cart="<product-id>"` anywhere on the site —
  no direct coupling to the scripts that render those buttons.
- The cart is stored in the browser's `localStorage`, so it survives
  navigating between pages (add a product on Home, keep browsing, it's
  still there when you open the cart on the Products page).
- Clicking the cart icon opens a slide-out drawer listing every item, with
  +/− quantity steppers and a remove button per line, plus fields to choose
  a **branch**, name and phone number before checkout.
- **Checkout is WhatsApp, like everything else on this site** — "Send Order
  via WhatsApp" compiles every item, quantity, and the customer's details
  into one message and opens a chat with the *selected branch's* number
  (see "Branches & order routing" above), consistent with the single-product
  order flow and the Contact page form. There's no payment step or backend
  involved. If email notifications are set up, the same order is also
  emailed to your team.
- The drawer opens automatically the first time something is added (so the
  action has visible feedback), but stays out of the way on later adds so
  people can add several products in a row without interruption — the
  badge count updates each time regardless.

**To add this to a new page or product list:** just render a button with
`data-add-to-cart="<id>"` where `<id>` matches a product's `id` field in
`js/config.js` — the cart icon, drawer, and checkout link are already
present on every page via `js/cart.js` and need no further wiring.

## Scroll-linked product showcase (Products page)

Instead of a plain grid, the Products page presents the range **one product
at a time**, pinned in place while the visitor scrolls: each product's photo
and description slide in from the right and exit to the left, directly tied
to scroll position (not a one-shot animation — scrolling up reverses it,
scrolling fast skips ahead, exactly like Apple's product pages).

**How it works:**
- `js/scroll-showcase.js` reads the same `products` array from
  `js/config.js` used everywhere else, so adding/editing a product there
  automatically updates the showcase too — no separate content to maintain.
- The section's scroll distance is set in JS based on the number of
  products, then a sticky inner viewport translates a horizontal track of
  panels as the visitor scrolls through that distance.
- A counter ("01 / 09"), a column of dots, and a scroll hint help orient the
  visitor; dots are clickable to jump straight to a product.
- **Accessibility & fallback:** if the visitor has "reduce motion" enabled
  (or JavaScript doesn't run), CSS alone renders the exact same content as a
  normal vertical stack — nothing is hidden, nothing scroll-jacks.

**Adjusting the pacing:** each `.showcase` element in `products.html` has
`data-vh-per-panel` (desktop) and `data-vh-per-panel-mobile` attributes —
these control how many viewport-heights of scrolling each product gets.
Lower them for a snappier feel, raise them to slow it down.

The showcase's background is a real photo (`images/showcase-photo-desktop.jpg`
/ `images/showcase-photo-mobile.jpg`) that stays fixed in place while the
product panels slide over it, with a navy scrim for text contrast. Swap
those two files (same names) to change it. It's automatically hidden in the
reduce-motion/no-JS fallback so it never stretches oddly behind the plain
stacked layout.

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
- `products[]` — name, size, description and image for each product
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

## Product catalogue (5 categories, 14 products)

All products live in one place — `js/config.js` → `products` — organised
into 5 categories, in this order:

1. **Packaged (Bales) Drinking Water** — 300ml, 500ml, 1L, 1.5L
2. **PET Bottle Drinking Water** — 3L, 5L, 10L, 20L
3. **Refills** — 3L, 5L, 10L, 20L
4. **Water Dispenser/Pumps** — 1 product
5. **Bulk Raw Water** — untreated water sold in bulk/by the tanker for
   non-drinking uses (construction, irrigation, cleaning); its blurb says
   so explicitly so it's never confused with the purified drinking-water
   range

Every product list on the site — the homepage grid, the Products page
scroll showcase, the Contact form's product dropdown, and the cart —
reads from this single array in the order it's written, category by
category. To add, remove, reorder, or re-categorise a product, edit it
here; nothing else needs to change. Each product needs a unique `id`
(used by the cart and the "Order Now" link), a `category` (shown as the
tag on its card), and an `image` pointing into `images/products/`.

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

## Contact form (no backend)

The order form on `contact.html` doesn't use a server. On submit, it opens a
pre-filled WhatsApp chat with the customer's details so your team receives
the enquiry directly. A hidden honeypot field (`company`) provides basic bot
protection — real visitors never see or fill it, so if it's filled the
submission is silently ignored.

If you'd prefer email-based submissions or a hosted form backend later (e.g.
Formspree, Netlify Forms), that can be added without changing the page design.

## Deploying (HTTPS-ready)

This is a static site, so it deploys to any static host with automatic HTTPS:

- **Netlify** — drag the `oasis-website` folder into Netlify's dashboard, or
  connect a Git repo. `netlify.toml` is already included with security
  headers and a www/HTTPS redirect.
- **Vercel** — import the folder as a project; no build command needed.
- **Cloudflare Pages / GitHub Pages** — also supported; just upload/point at
  this folder as the site root.

Before going live, update every `https://www.oasisstillwaters.co.ke/...` URL
in the `<meta>` tags and `sitemap.xml` to your real domain.

## Browser support

Modern evergreen browsers (Chrome, Safari, Edge, Firefox) on both desktop and
mobile. Built mobile-first with a responsive hamburger menu, a floating
WhatsApp button, and a sticky call/WhatsApp bar on small screens.
