/**
 * OASIS STILL WATERS — BRANCH PICKER (WhatsApp + Call)
 * ---------------------------------------------------------------
 * Every "WhatsApp Us" AND "Call Us / Call Now" entry point on the
 * site (floating button, mobile call/WhatsApp bar, hero buttons,
 * footer icons, page CTAs, and the per-product "WhatsApp" quick-order
 * buttons on product cards / the showcase — anything tagged
 * data-oasis="whatsapp-href" or data-oasis="phone-href") asks the
 * visitor to pick their nearest branch first, then either opens a
 * WhatsApp chat or places a phone call with THAT branch's own number
 * — not one shared line. Per-product buttons carry their product name
 * into the message via data-oasis-message, so the branch is added on
 * top of it rather than replacing it.
 *
 * Progressive enhancement: every trigger still has a real href (set by
 * hydrateContacts() in main.js, pointing at the default branch) so it
 * works even if this script fails to load — this module simply
 * intercepts the click and offers a better, branch-aware path.
 * ---------------------------------------------------------------
 */
(function () {
  "use strict";

  var CFG = window.OASIS || {};
  var overlayEl, modalEl, titleEl, subEl, listEl;
  var pendingMessage = "";

  function waIconSVG() {
    return (
      '<svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true">' +
      '<path d="M16.02 3C9.4 3 4 8.4 4 15.02c0 2.36.66 4.56 1.8 6.44L4 29l7.73-1.75a11.9 11.9 0 0 0 4.29.8h.01c6.62 0 12.02-5.4 12.02-12.03C28.05 8.4 22.65 3 16.02 3z"/>' +
      "</svg>"
    );
  }
  function phoneIconSVG() {
    return (
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
      '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.362 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.338 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/>' +
      "</svg>"
    );
  }
  function pinIconSVG() {
    return (
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
      '<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>' +
      "</svg>"
    );
  }

  function ensureModal() {
    if (overlayEl) return;

    overlayEl = document.createElement("div");
    overlayEl.className = "wa-picker-overlay";
    overlayEl.addEventListener("click", closePicker);

    modalEl = document.createElement("div");
    modalEl.className = "wa-picker-modal";
    modalEl.setAttribute("role", "dialog");
    modalEl.setAttribute("aria-label", "Choose a branch");
    modalEl.innerHTML =
      '<div class="wa-picker-head">' +
      "<h3></h3>" +
      '<button type="button" class="wa-picker-close" aria-label="Close">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18M6 6l12 12"/></svg>' +
      "</button>" +
      "</div>" +
      '<p class="wa-picker-sub"></p>' +
      '<div class="wa-picker-list"></div>';

    document.body.appendChild(overlayEl);
    document.body.appendChild(modalEl);

    modalEl.querySelector(".wa-picker-close").addEventListener("click", closePicker);
    titleEl = modalEl.querySelector(".wa-picker-head h3");
    subEl = modalEl.querySelector(".wa-picker-sub");
    listEl = modalEl.querySelector(".wa-picker-list");
  }

  function renderBranchList(mode) {
    listEl.innerHTML = "";
    (CFG.branches || []).forEach(function (b) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "wa-picker-branch";
      btn.innerHTML =
        '<span class="wa-picker-branch-icon">' + pinIconSVG() + "</span>" +
        '<span class="wa-picker-branch-info">' +
        "<strong>" + b.name + "</strong>" +
        "<span>" + b.address + "</span>" +
        "<span>" + b.phoneDisplay + "</span>" +
        "</span>" +
        '<span class="wa-picker-branch-go' + (mode === "call" ? " wa-picker-branch-go--call" : "") + '">' +
        (mode === "call" ? phoneIconSVG() : waIconSVG()) +
        "</span>";
      btn.addEventListener("click", function () {
        if (mode === "call") {
          window.location.href = "tel:+" + b.whatsappIntl;
        } else {
          var msg = "Hello Oasis Still Waters (" + b.name + ")! " + pendingMessage;
          var url = "https://wa.me/" + b.whatsappIntl + "?text=" + encodeURIComponent(msg);
          window.open(url, "_blank", "noopener");
        }
        closePicker();
      });
      listEl.appendChild(btn);
    });
  }

  function openPicker(mode, message) {
    var branches = CFG.branches || [];

    // Only one branch configured — nothing to choose between, so act directly.
    if (branches.length < 2) {
      var only = branches[0];
      var num = only ? only.whatsappIntl : CFG.business && CFG.business.whatsappIntl;
      if (mode === "call") {
        window.location.href = "tel:+" + ((only && only.whatsappIntl) || (CFG.business && CFG.business.phoneIntl));
      } else {
        var fallbackMsg = message || CFG.whatsappGenericMessage || CFG.whatsappDefaultMessage || "I'd like to enquire.";
        window.open("https://wa.me/" + num + "?text=" + encodeURIComponent(fallbackMsg), "_blank", "noopener");
      }
      return;
    }

    ensureModal();
    pendingMessage = message || CFG.whatsappGenericMessage || CFG.whatsappDefaultMessage || "I'd like to enquire.";
    titleEl.textContent = mode === "call" ? "Call a Branch" : "Chat on WhatsApp";
    subEl.textContent =
      mode === "call"
        ? "Choose your nearest branch to call."
        : "Choose your nearest branch to start chatting.";
    renderBranchList(mode);

    overlayEl.classList.add("is-open");
    modalEl.classList.add("is-open");
    document.documentElement.classList.add("cart-open"); // reuse existing body-scroll-lock class
  }

  function closePicker() {
    if (!overlayEl) return;
    overlayEl.classList.remove("is-open");
    modalEl.classList.remove("is-open");
    document.documentElement.classList.remove("cart-open");
  }

  document.addEventListener("click", function (e) {
    var waTrigger = e.target.closest('[data-oasis="whatsapp-href"]');
    if (waTrigger) {
      if (!CFG.branches || CFG.branches.length < 2) return; // let the plain href handle it
      e.preventDefault();
      openPicker("whatsapp", waTrigger.getAttribute("data-oasis-message"));
      return;
    }
    var callTrigger = e.target.closest('[data-oasis="phone-href"]');
    if (callTrigger) {
      if (!CFG.branches || CFG.branches.length < 2) return;
      e.preventDefault();
      openPicker("call");
      return;
    }
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && modalEl && modalEl.classList.contains("is-open")) {
      closePicker();
    }
  });
})();
