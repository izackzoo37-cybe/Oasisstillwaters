/**
 * OASIS STILL WATERS LTD — SITE CONFIGURATION
 * ---------------------------------------------------------------
 * Edit everything about the business (phone numbers, WhatsApp,
 * email, socials, branches, products) right here in ONE file.
 * Every page reads from this object, so a change here updates
 * the whole website — no need to hunt through every HTML file.
 * ---------------------------------------------------------------
 */
window.OASIS = {
  business: {
    name: "Oasis Still Waters Ltd",
    tagline: "Purified drinking water you can trust, every drop.",
    email: "oasisstillwaters@gmail.com",
    // Displayed phone number (as given to customers)
    phoneDisplay: "0113 567 858",
    // Digits only, international format, no + or spaces — used for tel: and wa.me links
    phoneIntl: "254113567858",
    whatsappIntl: "254113567858",
  },

  social: {
    facebook: "https://www.facebook.com/OASISSTILLWATERS",
    tiktok: "https://www.tiktok.com/@oasisstillwaters",
    // Add more if needed, e.g. instagram: "https://instagram.com/yourhandle"
  },

  // Pre-filled WhatsApp message shown when a visitor taps a WhatsApp button
  whatsappDefaultMessage:
    "Hello Oasis Still Waters, I'd like to place an order.",

  // Used specifically by the branch picker (floating button, "WhatsApp Us"
  // buttons, footer icon) — kept separate from whatsappDefaultMessage so
  // the branch-name greeting the picker adds doesn't end up duplicated.
  whatsappGenericMessage: "I'd like to enquire about your products and delivery.",

  // Branches / depots — shown on the Locations page AND used to route
  // orders (Contact form + cart checkout) to the right branch's WhatsApp.
  // Add, remove or edit branches freely — every id must be unique and is
  // referenced by the branch <select> on the order form / cart drawer.
  branches: [
    {
      id: "kadongo",
      name: "Kadongo Main Depot",
      address: "Kadongo, Homa Bay County, Kenya",
      hours: "Mon – Sat: 7:00am – 6:00pm, Sun: 9:00am – 2:00pm",
      phoneDisplay: "0113 567 858",
      whatsappIntl: "254113567858",
      // Street View embed of the actual depot location (from Google Maps "Embed a map" / "Share" panel)
      mapsEmbedUrl:
        "https://www.google.com/maps/embed?pb=!4v1787218642422!6m8!1m7!1skk5E77gpFLXlylH3qRZtpg!2m2!1d-0.4463613840794749!2d34.88774287645079!3f14.72007289383561!4f3.28767123287669!5f3.325193203789971",
      mapsLinkUrl: "https://www.google.com/maps?q=-0.4463613840794749,34.88774287645079",
    },
    {
      id: "migori",
      name: "Migori Branch",
      address: "Migori Town, Migori County, Kenya",
      hours: "Mon – Sat: 7:00am – 6:00pm, Sun: 9:00am – 2:00pm",
      phoneDisplay: "0143 202 666",
      whatsappIntl: "254143202666",
      // Placeholder map (no exact address given yet) — replace with a real
      // "Embed a map" / "Share" link from Google Maps once available.
      mapsEmbedUrl: "https://www.google.com/maps?q=Migori,+Kenya&output=embed",
      mapsLinkUrl: "https://www.google.com/maps?q=Migori,+Kenya",
    },
    {
      id: "oyugis",
      name: "Oyugis Branch",
      address: "Oyugis, Homa Bay County, Kenya",
      hours: "Mon – Sat: 7:00am – 6:00pm, Sun: 9:00am – 2:00pm",
      phoneDisplay: "0141 229 333",
      whatsappIntl: "254141229333",
      mapsEmbedUrl: "https://www.google.com/maps?q=Oyugis,+Kenya&output=embed",
      mapsLinkUrl: "https://www.google.com/maps?q=Oyugis,+Kenya",
    },
    {
      id: "mbita",
      name: "Mbita Branch",
      address: "Mbita, Homa Bay County, Kenya",
      hours: "Mon – Sat: 7:00am – 6:00pm, Sun: 9:00am – 2:00pm",
      phoneDisplay: "0758 261 780",
      whatsappIntl: "254758261780",
      mapsEmbedUrl: "https://www.google.com/maps?q=Mbita,+Kenya&output=embed",
      mapsLinkUrl: "https://www.google.com/maps?q=Mbita,+Kenya",
    },
  ],

  // Areas served — free text list shown on Locations page
  areasServed: [
    "Kadongo",
    "Homa Bay Town",
    "Migori",
    "Oyugis",
    "Kendu Bay",
    "Mbita",
    "Ndhiwa",
    "Surrounding Homa Bay County",
  ],

  // Products — organised into 5 categories as requested:
  //   1. Packaged (Bales) Drinking Water  (300ml – 1.5L)
  //   2. PET Bottle Drinking Water         (3L – 20L)
  //   3. Refills                           (3L – 20L)
  //   4. Water Dispenser/Pumps
  //   5. Bulk Raw Water
  // image points to a placeholder illustration in /images/products/.
  // Swap the "image" path for a real product photo any time (keep the
  // same file name or update the path).
  products: [
    // ---- 1. Packaged (Bales) Drinking Water (300ml – 1.5L) ----
    
    {
      id: "500ml",
      name: "500ml Bottle",
      size: "500ml",
      blurb: "Our best-seller. Easy to carry, ideal for school, gym and daily errands.",
      image: "images/products/500ml.png",
      category: "Packaged (Bales) Drinking Water",
    },
    {
      id: "1l",
      name: "1 Litre Bottle",
      size: "1L",
      blurb: "A family-friendly size for the office desk, car or dinner table.",
      image: "images/products/1L.png",
      category: "Packaged (Bales) Drinking Water",
    },
    {
      id: "1.5l",
      name: "1.5 Litre Bottle",
      size: "1.5L",
      blurb: "More water, fewer refills — great value for home and small gatherings.",
      image: "images/products/1_5L.png",
      category: "Packaged (Bales) Drinking Water",
    },
    {
      id: "500ml custom-brand",
      name: "500ml Custom Brand Bottle",
      size: "500ml",
      blurb: "Our custom brand 500ml bottle — perfect for everyday use.",
      image: "images/products/500ml_custom.png",
      category: "Packaged (Bales) Drinking Water",
    },

    // ---- 2. PET Bottle Drinking Water (3L – 20L) ----
    
    {
      id: "5l",
      name: "5 Litre PET Bottle",
      size: "5L",
      blurb: "A practical mid-size option for small households and offices.",
      image: "images/products/5L.png",
      category: "PET Bottle Drinking Water",
    },
    {
      id: "10l",
      name: "10 Litre PET Bottle",
      size: "10L",
      blurb: "Stock up with less trips — a favourite for busy homes.",
      image: "images/products/10L.png",
      category: "PET Bottle Drinking Water",
    },
    {
      id: "20l",
      name: "20 Litre PET Bottle",
      size: "20L",
      blurb: "Our standard bulk container — reliable supply for homes and businesses.",
      image: "images/products/20L.png",
      category: "PET Bottle Drinking Water",
    },
    

    // ---- 3. Refills (3L – 20L) ----
    {
      id: "Refills",
      name: "Refill",
      size: "Refills",
      blurb: "Bring back your 20L container for an affordable top-up refill.",
      image: "images/products/20L_refill.png",
      category: "Refills",
    },
    {
      id: "3l",
      name: "3 Litre PET Bottle",
      size: "3L",
      blurb: "A convenient mid-size PET bottle — great for small families, offices or quick top-ups.",
      image: "images/products/3L.svg",
      category: "PET Bottle Drinking Water",
    },
    {
      id: "300ml",
      name: "300ml Bottle",
      size: "300ml",
      blurb: "Compact and convenient — perfect for lunchboxes, meetings and on-the-go sips.",
      image: "images/products/300ml.svg",
      category: "Packaged (Bales) Drinking Water",
    },

    // ---- 4. Water Dispenser/Pumps ----
    {
      id: "pump",
      name: "Water Dispenser Pump",
      size: "1 Unit",
      blurb: "Manual and electric pumps to make dispensing from your bottle effortless.",
      image: "images/products/pump.svg",
      category: "Water Dispenser/Pumps",
    },

    // ---- 5. Bulk Raw Water ----
    {
      id: "bulk-raw-water",
      name: "Bulk Raw Water",
      size: "Bulk / Tanker",
      blurb: "Untreated raw water delivered in bulk — suited to construction, irrigation, cleaning and other non-drinking uses. Not purified for drinking.",
      image: "images/products/bulk-raw-water.svg",
      category: "Bulk Raw Water",
    },
  ],

  // Google Analytics — paste your Measurement ID (e.g. "G-XXXXXXXXXX") to enable
  googleAnalyticsId: "",

  // Google Search Console — paste the "content" value of your verification meta tag
  googleSiteVerification: "",

  // ---------------------------------------------------------------
  // AUTOMATIC ORDER EMAILS
  // ---------------------------------------------------------------
  // This is a static site with no server, so "automatic email" is sent
  // straight from the visitor's browser using EmailJS (free, no backend
  // needed): https://www.emailjs.com
  //
  // Until these three values are filled in, order emails are simply
  // skipped — WhatsApp ordering (the main flow) keeps working normally
  // either way. See README.md → "Automatic order emails" for the full
  // 5-minute setup.
  emailNotifications: {
    serviceId: "",   // e.g. "service_abc1234"
    templateId: "",  // e.g. "template_xyz789"
    publicKey: "",   // e.g. "AbCdEfGhIjKlMnOp"
  },
};
