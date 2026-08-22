/**
 * OASIS STILL WATERS — SCROLL-LINKED PRODUCT SHOWCASE
 * ---------------------------------------------------------------
 * Products page: as the visitor scrolls down through the pinned
 * section, one product at a time slides in from the right and
 * exits to the left — driven directly by scroll position (not a
 * one-shot "reveal on scroll" fade). Built from window.OASIS.products
 * (see js/config.js) so it stays in sync with the rest of the site.
 *
 * Fallback: if the visitor has "reduce motion" enabled, or if this
 * script fails to run at all, CSS alone renders the same content as
 * a normal vertical stack — nothing is ever hidden.
 * ---------------------------------------------------------------
 */
(function () {
  "use strict";

  function pad(n) {
    return String(n).padStart(2, "0");
  }

  function waLink(product) {
    var CFG = window.OASIS || {};
    var msg = encodeURIComponent(
      "Hello Oasis Still Waters, I'd like to order: " + product.name + "."
    );
    return (
      "https://wa.me/" + (CFG.business && CFG.business.whatsappIntl) + "?text=" + msg
    );
  }
  function escapeAttr(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function buildPanels(track, dots, products) {
    track.innerHTML = products
      .map(function (p, i) {
        return (
          '<div class="showcase-panel" data-index="' + i + '">' +
          '<div class="showcase-panel-inner">' +
          '<div class="showcase-copy">' +
          '<span class="showcase-num" aria-hidden="true">' + pad(i + 1) + "</span>" +
          '<span class="tag">' + p.category + "</span>" +
          "<h3>" + p.name + "</h3>" +
          '<span class="size-label">' + p.size + "</span>" +
          '<p class="blurb">' + p.blurb + "</p>" +
          '<div class="btn-row">' +
          '<a class="btn btn--gold" href="contact.html?product=' + encodeURIComponent(p.name) + '">Order Now</a>' +
          '<button type="button" class="btn btn--outline" data-add-to-cart="' + p.id + '">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>' +
          "Add to Cart</button>" +
          '<a class="btn btn--outline" target="_blank" rel="noopener" href="' + waLink(p) + '" data-oasis="whatsapp-href" data-oasis-message="' + escapeAttr("I'd like to order: " + p.name + ".") + '">' +
          '<svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true"><path d="M16.02 3C9.4 3 4 8.4 4 15.02c0 2.36.66 4.56 1.8 6.44L4 29l7.73-1.75a11.9 11.9 0 0 0 4.29.8h.01c6.62 0 12.02-5.4 12.02-12.03C28.05 8.4 22.65 3 16.02 3z"/></svg>' +
          "WhatsApp</a>" +
          "</div></div>" +
          '<div class="showcase-art">' +
          '<span class="glow" aria-hidden="true"></span>' +
          '<img src="' + p.image + '" alt="' + p.name + ' — Oasis Still Waters" loading="lazy" width="300" height="380">' +
          "</div></div></div>"
        );
      })
      .join("");

    dots.innerHTML = products
      .map(function (p, i) {
        return (
          '<button type="button" data-dot-index="' + i + '" aria-label="Go to ' + p.name + '"' +
          (i === 0 ? ' aria-current="true"' : "") + "></button>"
        );
      })
      .join("");
  }

  function initShowcase(root) {
    var CFG = window.OASIS || {};
    var products = CFG.products || [];
    var track = root.querySelector("[data-showcase-track]");
    var dotsWrap = root.querySelector("[data-showcase-dots]");
    var currentEl = root.querySelector("[data-showcase-current]");
    var totalEl = root.querySelector("[data-showcase-total]");
    if (!track || !products.length) return;

    buildPanels(track, dotsWrap, products);
    var panels = Array.prototype.slice.call(track.children);
    var dots = Array.prototype.slice.call(dotsWrap.children);
    var count = panels.length;
    if (totalEl) totalEl.textContent = pad(count);
    if (currentEl) currentEl.textContent = pad(1);

    var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion || count < 2) {
      // Leave as the CSS static fallback (plain vertical stack).
      return;
    }

    root.classList.add("showcase--js");
    var isMobile = window.matchMedia("(max-width: 760px)").matches;
    var vhPerPanel =
      parseFloat(root.getAttribute(isMobile ? "data-vh-per-panel-mobile" : "data-vh-per-panel")) ||
      (isMobile ? 62 : 85);

    function layout() {
      var vh = window.innerHeight;
      root.style.height = Math.round(count * (vhPerPanel / 100) * vh) + "px";
    }

    function setActive(idx) {
      dots.forEach(function (d, i) {
        if (i === idx) d.setAttribute("aria-current", "true");
        else d.removeAttribute("aria-current");
      });
      if (currentEl) currentEl.textContent = pad(idx + 1);
    }

    var lastIdx = 0;
    function onScroll() {
      var rect = root.getBoundingClientRect();
      var scrollable = root.offsetHeight - window.innerHeight;
      if (scrollable <= 0) return;
      var scrolledIn = -rect.top;
      var progress = Math.min(1, Math.max(0, scrolledIn / scrollable));
      var continuous = progress * (count - 1);
      var translateVW = -continuous * 100;
      track.style.transform = "translate3d(" + translateVW + "vw,0,0)";

      panels.forEach(function (panel, i) {
        var dist = Math.abs(i - continuous);
        var opacity = Math.max(0.18, 1 - dist * 1.15);
        panel.style.opacity = opacity.toFixed(2);
      });

      var idx = Math.round(continuous);
      if (idx !== lastIdx) {
        lastIdx = idx;
        setActive(idx);
      }
    }

    var ticking = false;
    function onScrollThrottled() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () {
        onScroll();
        ticking = false;
      });
    }

    dots.forEach(function (dot, i) {
      dot.addEventListener("click", function () {
        var scrollable = root.offsetHeight - window.innerHeight;
        var absoluteTop = root.getBoundingClientRect().top + window.scrollY;
        var target = absoluteTop + (i / (count - 1)) * scrollable;
        window.scrollTo({ top: target, behavior: "smooth" });
      });
    });

    function debounce(fn, wait) {
      var t;
      return function () {
        clearTimeout(t);
        var args = arguments;
        t = setTimeout(function () { fn.apply(null, args); }, wait);
      };
    }

    layout();
    onScroll();
    window.addEventListener("scroll", onScrollThrottled, { passive: true });
    window.addEventListener(
      "resize",
      debounce(function () {
        layout();
        onScroll();
      }, 200)
    );
  }

  document.addEventListener("DOMContentLoaded", function () {
    document.querySelectorAll("[data-showcase]").forEach(initShowcase);
  });
})();
