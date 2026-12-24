/**
 * OASIS STILL WATERS — COVERFLOW PRODUCT CAROUSEL
 * ---------------------------------------------------------------
 * A 3D "coverflow" style carousel: the active product sits centered
 * and upright, the rest fan out to either side, progressively
 * smaller, rotated and pushed back — like flipping through a stack
 * of photos. Used per-category on the Products page catalogue.
 *
 * Each slide only needs to be an image with a few data-* attributes
 * (set by js/main.js when it builds the catalogue) — this module
 * reads those to build the info panel (name, blurb, action buttons)
 * for whichever product is currently centered.
 * ---------------------------------------------------------------
 */
(function () {
  "use strict";

  function waLink(intl, message) {
    return "https://wa.me/" + intl + "?text=" + encodeURIComponent(message);
  }

  function buildInfoHTML(slide) {
    var d = slide.dataset;
    // Prefer the shared renderer in main.js (shows live price + stock).
    var list = (window.OASIS && window.OASIS.products) || [];
    for (var i = 0; i < list.length; i++) {
      if (String(list[i].id) === d.id && window.OasisProductInfoHTML) return window.OasisProductInfoHTML(list[i]);
    }
    var whatsappIntl = (window.OASIS && window.OASIS.business && window.OASIS.business.whatsappIntl) || "";
    return (
      '<span class="tag">' + d.category + "</span>" +
      "<h3>" + d.name + "</h3>" +
      "<p>" + d.blurb + "</p>" +
      '<div class="card-actions">' +
      '<a class="btn btn--navy btn--sm" href="contact.html?product=' + encodeURIComponent(d.name) + '">Order Now</a>' +
      '<button type="button" class="btn btn--outline-navy btn--sm" data-add-to-cart="' + d.id + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>' +
      "Add to Cart</button>" +
      '<a class="btn btn--whatsapp btn--sm" target="_blank" rel="noopener" href="' +
      waLink(whatsappIntl, "Hello Oasis Still Waters, I'd like to order: " + d.name + ".") +
      '" data-oasis="whatsapp-href" data-oasis-message="' + d.pickerMsg + '">' +
      '<svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true"><path d="M16.02 3C9.4 3 4 8.4 4 15.02c0 2.36.66 4.56 1.8 6.44L4 29l7.73-1.75a11.9 11.9 0 0 0 4.29.8h.01c6.62 0 12.02-5.4 12.02-12.03C28.05 8.4 22.65 3 16.02 3z"/></svg>' +
      "WhatsApp</a>" +
      "</div>"
    );
  }

  function initCoverflow(root) {
    var track = root.querySelector(".coverflow-track");
    var slides = Array.prototype.slice.call(root.querySelectorAll(".coverflow-slide"));
    if (!track || !slides.length) return;

    var wrap = root.closest(".coverflow-wrap") || root.parentElement;
    var dotsWrap = wrap.querySelector(".coverflow-dots");
    var prevBtn = wrap.querySelector(".coverflow-arrow--prev");
    var nextBtn = wrap.querySelector(".coverflow-arrow--next");
    var infoEl = wrap.querySelector(".coverflow-info");
    var active = 0;
    var dots = [];

    if (dotsWrap) {
      slides.forEach(function (_, i) {
        var dot = document.createElement("button");
        dot.type = "button";
        dot.className = "coverflow-dot";
        dot.setAttribute("aria-label", "Show item " + (i + 1));
        dot.addEventListener("click", function () { goTo(i); });
        dotsWrap.appendChild(dot);
        dots.push(dot);
      });
    }

    function update() {
      slides.forEach(function (slide, i) {
        var offset = i - active;
        var abs = Math.abs(offset);
        var translateX = offset * 46;
        var rotateY = Math.max(-42, Math.min(42, -offset * 34));
        var translateZ = -abs * 70;
        var scale = i === active ? 1 : Math.max(0.62, 1 - abs * 0.16);
        var opacity = abs > 3 ? 0 : 1 - abs * 0.16;
        slide.style.transform =
          "translate(-50%, -50%) translateX(" + translateX + "%) translateZ(" + translateZ + "px) rotateY(" + rotateY + "deg) scale(" + scale + ")";
        slide.style.zIndex = String(100 - abs);
        slide.style.opacity = String(Math.max(0, opacity));
        slide.classList.toggle("is-active", i === active);
      });
      dots.forEach(function (d, i) {
        if (i === active) d.setAttribute("aria-current", "true");
        else d.removeAttribute("aria-current");
      });
      if (infoEl) infoEl.innerHTML = buildInfoHTML(slides[active]);
    }

    function goTo(i) {
      active = Math.max(0, Math.min(slides.length - 1, i));
      update();
    }
    function next() { goTo(active + 1); }
    function prev() { goTo(active - 1); }

    if (prevBtn) prevBtn.addEventListener("click", prev);
    if (nextBtn) nextBtn.addEventListener("click", next);

    slides.forEach(function (slide, i) {
      slide.addEventListener("click", function () {
        if (i !== active) goTo(i);
      });
    });

    // swipe / drag support
    var startX = null, dragging = false, deltaX = 0;
    function dragStart(x) { dragging = true; startX = x; }
    function dragMove(x) { if (dragging) deltaX = x - startX; }
    function dragEnd() {
      if (!dragging) return;
      dragging = false;
      if (deltaX > 40) prev();
      else if (deltaX < -40) next();
      deltaX = 0;
    }
    root.addEventListener("touchstart", function (e) { dragStart(e.touches[0].clientX); }, { passive: true });
    root.addEventListener("touchmove", function (e) { dragMove(e.touches[0].clientX); }, { passive: true });
    root.addEventListener("touchend", dragEnd);
    root.addEventListener("mousedown", function (e) { dragStart(e.clientX); e.preventDefault(); });
    window.addEventListener("mousemove", function (e) { dragMove(e.clientX); });
    window.addEventListener("mouseup", dragEnd);

    root.setAttribute("tabindex", "0");
    document.addEventListener("keydown", function (e) {
      if (!root.matches(":hover") && document.activeElement !== root) return;
      if (e.key === "ArrowLeft") prev();
      if (e.key === "ArrowRight") next();
    });

    update();
  }

  function initAll() {
    document.querySelectorAll("[data-coverflow]").forEach(function (el) {
      if (!el.dataset.coverflowInit) {
        el.dataset.coverflowInit = "1";
        initCoverflow(el);
      }
    });
  }

  document.addEventListener("DOMContentLoaded", initAll);
  // Products render asynchronously via main.js — watch for late-added coverflows.
  document.addEventListener("oasis:catalogue-rendered", initAll);
})();
