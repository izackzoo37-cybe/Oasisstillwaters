/**
 * OASIS STILL WATERS — SHARED SITE BEHAVIOUR
 * Reads everything from window.OASIS (see js/config.js)
 */
(function () {
  "use strict";
  var CFG = window.OASIS || {};

  function waLink(message) {
    var msg = encodeURIComponent(message || CFG.whatsappDefaultMessage || "Hello Oasis Still Waters!");
    return "https://wa.me/" + (CFG.business && CFG.business.whatsappIntl) + "?text=" + msg;
  }
  function escapeAttr(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }
  function telLink() {
    return "tel:+" + (CFG.business && CFG.business.phoneIntl);
  }
  function mailLink() {
    return "mailto:" + (CFG.business && CFG.business.email);
  }

  /* ---------------------------------------------------------
     1. Populate every element tagged with data-oasis-*
        so contact info is edited in one place (config.js)
     --------------------------------------------------------- */
  function hydrateContacts() {
    if (!CFG.business) return;

    document.querySelectorAll('[data-oasis="phone-href"]').forEach(function (el) {
      el.setAttribute("href", telLink());
    });
    document.querySelectorAll('[data-oasis="phone-text"]').forEach(function (el) {
      el.textContent = CFG.business.phoneDisplay;
    });
    document.querySelectorAll('[data-oasis="whatsapp-href"]').forEach(function (el) {
      el.setAttribute("href", waLink(el.getAttribute("data-oasis-message")));
    });
    document.querySelectorAll('[data-oasis="email-href"]').forEach(function (el) {
      el.setAttribute("href", mailLink());
    });
    document.querySelectorAll('[data-oasis="email-text"]').forEach(function (el) {
      el.textContent = CFG.business.email;
    });
    if (CFG.social) {
      document.querySelectorAll('[data-oasis="facebook-href"]').forEach(function (el) {
        el.setAttribute("href", CFG.social.facebook);
      });
      document.querySelectorAll('[data-oasis="tiktok-href"]').forEach(function (el) {
        el.setAttribute("href", CFG.social.tiktok);
      });
      document.querySelectorAll('[data-oasis="instagram-href"]').forEach(function (el) {
        el.setAttribute("href", CFG.social.instagram);
      });
    }
    document.querySelectorAll('[data-oasis="year"]').forEach(function (el) {
      el.textContent = new Date().getFullYear();
    });
  }

  /* ---------------------------------------------------------
     2. Floating WhatsApp button + mobile call/whatsapp bar
     --------------------------------------------------------- */
  function injectFloatingButtons() {
    if (!CFG.business) return;

    var fab = document.createElement("a");
    fab.href = waLink();
    fab.className = "float-whatsapp";
    fab.target = "_blank";
    fab.rel = "noopener";
    fab.setAttribute("data-oasis", "whatsapp-href");
    fab.setAttribute("aria-label", "Chat with us on WhatsApp");
    fab.innerHTML =
      '<svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true"><path d="M16.02 3C9.4 3 4 8.4 4 15.02c0 2.36.66 4.56 1.8 6.44L4 29l7.73-1.75a11.9 11.9 0 0 0 4.29.8h.01c6.62 0 12.02-5.4 12.02-12.03C28.05 8.4 22.65 3 16.02 3zm0 21.9h-.01a9.9 9.9 0 0 1-5.05-1.38l-.36-.21-4.5 1.02 1.05-4.39-.24-.37a9.86 9.86 0 0 1-1.53-5.33c0-5.46 4.45-9.9 9.92-9.9 2.65 0 5.14 1.03 7.01 2.9a9.83 9.83 0 0 1 2.9 7.01c0 5.46-4.45 9.9-9.92 9.9h-.27zm5.46-7.4c-.3-.15-1.77-.87-2.04-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.24-.46-2.36-1.46-.87-.78-1.46-1.74-1.63-2.04-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.35.2 1.86.12.57-.09 1.77-.72 2.02-1.42.25-.7.25-1.3.17-1.42-.07-.13-.27-.2-.57-.35z"/></svg>';
    document.body.appendChild(fab);

    var bar = document.createElement("div");
    bar.className = "mobile-cta-bar";
    bar.innerHTML =
      '<a class="call" href="' + telLink() + '" data-oasis="phone-href">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.362 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.338 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>' +
      "Call Now</a>" +
      '<a class="whatsapp" href="' + waLink() + '" target="_blank" rel="noopener" data-oasis="whatsapp-href">' +
      '<svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true"><path d="M16.02 3C9.4 3 4 8.4 4 15.02c0 2.36.66 4.56 1.8 6.44L4 29l7.73-1.75a11.9 11.9 0 0 0 4.29.8h.01c6.62 0 12.02-5.4 12.02-12.03C28.05 8.4 22.65 3 16.02 3z"/></svg>' +
      "WhatsApp</a>";
    document.body.appendChild(bar);
  }

  /* ---------------------------------------------------------
     3. Mobile nav toggle
     --------------------------------------------------------- */
  function initNav() {
    var toggle = document.querySelector(".nav-toggle");
    var links = document.querySelector(".nav-links");
    if (!toggle || !links) return;
    toggle.addEventListener("click", function () {
      var open = toggle.getAttribute("aria-expanded") === "true";
      toggle.setAttribute("aria-expanded", String(!open));
      links.classList.toggle("is-open", !open);
    });
    links.querySelectorAll("a").forEach(function (a) {
      a.addEventListener("click", function () {
        toggle.setAttribute("aria-expanded", "false");
        links.classList.remove("is-open");
      });
    });
  }

  /* ---------------------------------------------------------
     4. Scroll reveal
     --------------------------------------------------------- */
  function initReveal() {
    var els = document.querySelectorAll(".reveal");
    if (!("IntersectionObserver" in window) || !els.length) {
      els.forEach(function (el) { el.classList.add("is-visible"); });
      return;
    }
    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );
    els.forEach(function (el) { io.observe(el); });
  }

  /* ---------------------------------------------------------
     5. Render product cards (used on home + products page)
     --------------------------------------------------------- */
  function productCardMarkup(p) {
    var msg = "Hello Oasis Still Waters, I'd like to order: " + p.name + ".";
    var pickerMsg = "I'd like to order: " + p.name + ".";
    return (
      '<article class="product-card reveal">' +
      '<div class="thumb"><img src="' + p.image + '" alt="' + p.name + ' — Oasis Still Waters" loading="lazy" width="300" height="380"></div>' +
      '<div class="body">' +
      '<span class="tag">' + p.category + "</span>" +
      "<h3>" + p.name + "</h3>" +
      "<p>" + p.blurb + "</p>" +
      '<div class="card-actions">' +
      '<a class="btn btn--navy btn--sm" href="contact.html?product=' + encodeURIComponent(p.name) + '">Order Now</a>' +
      '<button type="button" class="btn btn--outline-navy btn--sm" data-add-to-cart="' + p.id + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>' +
      "Add to Cart</button>" +
      '<a class="btn btn--whatsapp btn--sm" target="_blank" rel="noopener" href="' + waLink(msg) + '" data-oasis="whatsapp-href" data-oasis-message="' + escapeAttr(pickerMsg) + '">' +
      '<svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true"><path d="M16.02 3C9.4 3 4 8.4 4 15.02c0 2.36.66 4.56 1.8 6.44L4 29l7.73-1.75a11.9 11.9 0 0 0 4.29.8h.01c6.62 0 12.02-5.4 12.02-12.03C28.05 8.4 22.65 3 16.02 3z"/></svg>' +
      "WhatsApp</a>" +
      "</div></div></article>"
    );
  }

  function renderProducts(targetSelector, opts) {
    var target = document.querySelector(targetSelector);
    if (!target || !CFG.products) return;
    opts = opts || {};
    var list = opts.limit ? CFG.products.slice(0, opts.limit) : CFG.products;
    target.innerHTML = list.map(productCardMarkup).join("");
    initReveal();
  }

  /* ---------------------------------------------------------
     5b. Render the full product catalogue (Products page),
     grouped into sections by category, in config order.
     --------------------------------------------------------- */
  function coverflowSlideMarkup(p, isSingle) {
    var pickerMsg = "I'd like to order: " + p.name + ".";
    return (
      '<div class="coverflow-slide' + (isSingle ? " is-active" : "") + '" ' +
      'data-id="' + p.id + '" ' +
      'data-name="' + escapeAttr(p.name) + '" ' +
      'data-blurb="' + escapeAttr(p.blurb) + '" ' +
      'data-category="' + escapeAttr(p.category) + '" ' +
      'data-picker-msg="' + escapeAttr(pickerMsg) + '">' +
      '<img src="' + p.image + '" alt="' + escapeAttr(p.name) + ' — Oasis Still Waters" loading="lazy">' +
      "</div>"
    );
  }

  var chevronLeft =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M15 18l-6-6 6-6"/></svg>';
  var chevronRight =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M9 18l6-6-6-6"/></svg>';

  function renderCatalogue(targetSelector) {
    var target = document.querySelector(targetSelector);
    if (!target || !CFG.products || !CFG.products.length) return;

    var groups = [];
    CFG.products.forEach(function (p) {
      var last = groups[groups.length - 1];
      if (!last || last.category !== p.category) {
        groups.push({ category: p.category, items: [p] });
      } else {
        last.items.push(p);
      }
    });

    target.innerHTML = groups
      .map(function (g) {
        var single = g.items.length <= 1;
        var nav = single
          ? ""
          : '<div class="coverflow-nav">' +
            '<button type="button" class="coverflow-arrow coverflow-arrow--prev" aria-label="Previous product">' + chevronLeft + "</button>" +
            '<div class="coverflow-dots"></div>' +
            '<button type="button" class="coverflow-arrow coverflow-arrow--next" aria-label="Next product">' + chevronRight + "</button>" +
            "</div>";
        return (
          '<div class="catalogue-group reveal">' +
          '<h3 class="catalogue-group-title">' + g.category + "</h3>" +
          '<div class="coverflow-wrap">' +
          '<div class="coverflow" data-coverflow>' +
          '<div class="coverflow-track">' +
          g.items.map(function (p) { return coverflowSlideMarkup(p, single); }).join("") +
          "</div></div>" +
          nav +
          '<div class="coverflow-info">' +
          (single ? productInfoHTML(g.items[0]) : "") +
          "</div></div></div>"
        );
      })
      .join("");
    initReveal();
    document.dispatchEvent(new CustomEvent("oasis:catalogue-rendered"));
  }

  function productInfoHTML(p) {
    var pickerMsg = "I'd like to order: " + p.name + ".";
    var msg = "Hello Oasis Still Waters, I'd like to order: " + p.name + ".";
    return (
      '<span class="tag">' + p.category + "</span>" +
      "<h3>" + p.name + "</h3>" +
      "<p>" + p.blurb + "</p>" +
      '<div class="card-actions">' +
      '<a class="btn btn--navy btn--sm" href="contact.html?product=' + encodeURIComponent(p.name) + '">Order Now</a>' +
      '<button type="button" class="btn btn--outline-navy btn--sm" data-add-to-cart="' + p.id + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>' +
      "Add to Cart</button>" +
      '<a class="btn btn--whatsapp btn--sm" target="_blank" rel="noopener" href="' + waLink(msg) + '" data-oasis="whatsapp-href" data-oasis-message="' + escapeAttr(pickerMsg) + '">' +
      '<svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true"><path d="M16.02 3C9.4 3 4 8.4 4 15.02c0 2.36.66 4.56 1.8 6.44L4 29l7.73-1.75a11.9 11.9 0 0 0 4.29.8h.01c6.62 0 12.02-5.4 12.02-12.03C28.05 8.4 22.65 3 16.02 3z"/></svg>' +
      "WhatsApp</a>" +
      "</div>"
    );
  }

  /* ---------------------------------------------------------
     6. Populate the product <select> on the contact/order form
     --------------------------------------------------------- */
  function hydrateProductSelect() {
    var select = document.querySelector("#product");
    if (!select || !CFG.products) return;
    CFG.products.forEach(function (p) {
      var opt = document.createElement("option");
      opt.value = p.name;
      opt.textContent = p.name;
      select.appendChild(opt);
    });
    // Pre-select product passed via ?product= in the URL (from product card "Order Now")
    var params = new URLSearchParams(window.location.search);
    var pre = params.get("product");
    if (pre) {
      var match = Array.from(select.options).find(function (o) { return o.value === pre; });
      if (match) select.value = pre;
    }
  }

  /* ---------------------------------------------------------
     6b. Populate the branch <select> on the contact/order form
     --------------------------------------------------------- */
  function hydrateBranchSelect() {
    var select = document.querySelector("#branch");
    if (!select || !CFG.branches) return;
    CFG.branches.forEach(function (b) {
      var opt = document.createElement("option");
      opt.value = b.id;
      opt.textContent = b.name;
      select.appendChild(opt);
    });
  }

  /* ---------------------------------------------------------
     7. Render branches + areas served (Locations page)
     --------------------------------------------------------- */
  function renderBranches(targetSelector) {
    var target = document.querySelector(targetSelector);
    if (!target || !CFG.branches) return;
    target.innerHTML = CFG.branches
      .map(function (b) {
        return (
          '<div class="branch-card reveal">' +
          '<iframe class="map-embed" src="' + b.mapsEmbedUrl + '" loading="lazy" referrerpolicy="no-referrer-when-downgrade" title="Map: ' + b.name + '"></iframe>' +
          '<div class="info">' +
          "<h3>" + b.name + "</h3>" +
          '<div class="meta"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg><span>' + b.address + "</span></div>" +
          '<div class="meta"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg><span>' + b.hours + "</span></div>" +
          '<div class="meta"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.362 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.338 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg><span>' + b.phoneDisplay + "</span></div>" +
          '<div class="btn-row" style="margin-top:14px;">' +
          '<a class="btn btn--outline-navy btn--sm" href="' + b.mapsLinkUrl + '" target="_blank" rel="noopener">Open in Google Maps</a>' +
          "</div></div></div>"
        );
      })
      .join("");

    var areasTarget = document.querySelector("#areas-served");
    if (areasTarget && CFG.areasServed) {
      areasTarget.innerHTML = CFG.areasServed
        .map(function (a) { return '<span class="area-pill">' + a + "</span>"; })
        .join("");
    }
    initReveal();
  }

  /* ---------------------------------------------------------
     8. Contact / order form — no backend, so we:
        - validate + honeypot spam check
        - open a pre-filled WhatsApp chat with the enquiry
        - (optional) also open a mailto: fallback
     --------------------------------------------------------- */
  function initOrderForm() {
    var form = document.querySelector("#order-form");
    if (!form) return;
    var status = document.querySelector("#form-status");

    form.addEventListener("submit", function (e) {
      e.preventDefault();

      // Honeypot spam trap — if filled, silently drop
      var hp = form.querySelector('input[name="company"]');
      if (hp && hp.value) {
        return;
      }

      var name = form.name.value.trim();
      var phone = form.phone.value.trim();
      var branchId = form.branch ? form.branch.value : "";
      var location = form.location.value.trim();
      var product = form.product.value;
      var quantity = form.quantity.value.trim();
      var message = form.message.value.trim();
      var branch = (CFG.branches || []).find(function (b) { return b.id === branchId; });

      if (!name || !phone || !branch || !location || !product) {
        status.textContent = "Please fill in your name, phone, branch, location and product.";
        status.className = "form-status error";
        return;
      }

      var text =
        "New order enquiry — Oasis Still Waters (" + branch.name + ")%0A" +
        "Name: " + name + "%0A" +
        "Phone: " + phone + "%0A" +
        "Location: " + location + "%0A" +
        "Product: " + product + "%0A" +
        "Quantity: " + (quantity || "-") + "%0A" +
        "Message: " + (message || "-");

      var url = "https://wa.me/" + branch.whatsappIntl + "?text=" + text;

      if (window.OasisEmail) {
        window.OasisEmail.sendOrderEmail({
          source: "Contact Form",
          branch_name: branch.name,
          branch_phone: branch.phoneDisplay,
          customer_name: name,
          customer_phone: phone,
          location: location,
          product: product,
          quantity: quantity || "-",
          message: message || "-",
        });
      }

      status.textContent = "Thanks! Opening WhatsApp so you can send your order directly to " + branch.name + "…";
      status.className = "form-status success";
      window.open(url, "_blank", "noopener");
      form.reset();
    });
  }

  /* ---------------------------------------------------------
     9. Google Analytics loader (only runs if an ID is set)
     --------------------------------------------------------- */
  function initAnalytics() {
    if (!CFG.googleAnalyticsId) return;
    var s1 = document.createElement("script");
    s1.async = true;
    s1.src = "https://www.googletagmanager.com/gtag/js?id=" + CFG.googleAnalyticsId;
    document.head.appendChild(s1);
    window.dataLayer = window.dataLayer || [];
    function gtag() { window.dataLayer.push(arguments); }
    gtag("js", new Date());
    gtag("config", CFG.googleAnalyticsId);
  }

  document.addEventListener("DOMContentLoaded", function () {
    hydrateContacts();
    injectFloatingButtons();
    initNav();
    renderProducts('[data-render="products-home"]', { limit: 8 });
    renderProducts('[data-render="products-all"]');
    renderCatalogue('[data-render="catalogue"]');
    hydrateProductSelect();
    hydrateBranchSelect();
    renderBranches('[data-render="branches"]');
    initOrderForm();
    initReveal();
    initAnalytics();
  });
})();
