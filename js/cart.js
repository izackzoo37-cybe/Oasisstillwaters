/**
 * OASIS STILL WATERS — ORDER CART
 * ---------------------------------------------------------------
 * Items persist in localStorage ({ productId: quantity }) so the cart
 * survives moving between pages. The drawer shows prices, line totals and
 * the subtotal, and "Proceed to Checkout" opens checkout.html, where the
 * order is submitted to the backend (prices are always re-checked there).
 *
 * Any element with data-add-to-cart="<product id>" adds that product —
 * no direct coupling to other scripts needed.
 * ---------------------------------------------------------------
 */
(function () {
  "use strict";

  var STORAGE_KEY = "oasis_cart_v1";
  var MAX_QTY = 1000;
  var CFG = window.OASIS || {};
  var API = window.OasisAPI;

  function fmt(n) {
    return API ? API.formatKes(n) : n == null ? "Price on request" : "KES " + n;
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /** "KES 1,200", "KES 1,200 + TBC", or "To be confirmed" when nothing is priced yet. */
  function moneyOrPending(amount, pending) {
    if (pending && !amount) return "To be confirmed";
    return fmt(amount) + (pending ? " + TBC" : "");
  }

  function loadCart() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      var parsed = raw ? JSON.parse(raw) : {};
      if (!parsed || typeof parsed !== "object") return {};
      // Carts saved before the online-ordering upgrade used config.js ids.
      var legacy = (API && API.legacyIds) || {};
      var out = {};
      Object.keys(parsed).forEach(function (id) {
        var q = parseInt(parsed[id], 10);
        if (q > 0) out[legacy[id] || id] = Math.min(MAX_QTY, (out[legacy[id] || id] || 0) + q);
      });
      return out;
    } catch (e) {
      return {};
    }
  }

  function saveCart() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cart));
    } catch (e) {
      /* storage unavailable (private browsing) — cart just won't persist */
    }
  }

  var cart = loadCart();

  function getProduct(id) {
    var products = CFG.products || [];
    for (var i = 0; i < products.length; i++) {
      if (String(products[i].id) === String(id)) return products[i];
    }
    return null;
  }

  function totalCount() {
    return Object.keys(cart).reduce(function (sum, id) { return sum + cart[id]; }, 0);
  }

  /** Cart lines joined with current product data. */
  function lines() {
    return Object.keys(cart)
      .map(function (id) {
        var p = getProduct(id);
        if (!p) return null;
        var qty = cart[id];
        return {
          id: id,
          product: p,
          quantity: qty,
          unitPrice: p.price,
          lineTotal: p.price == null ? null : p.price * qty,
        };
      })
      .filter(Boolean);
  }

  function totals() {
    var ls = lines();
    var subtotal = 0;
    var pending = false;
    ls.forEach(function (l) {
      if (l.lineTotal == null) pending = true;
      else subtotal += l.lineTotal;
    });
    return { lines: ls, subtotal: subtotal, pricePending: pending, count: totalCount() };
  }

  function addItem(id, qty) {
    var p = getProduct(id);
    if (!p) return;
    if (p.availability === "out_of_stock") return;
    var wasEmpty = totalCount() === 0;
    cart[id] = Math.min(MAX_QTY, (cart[id] || 0) + (qty || 1));
    saveCart();
    render();
    pulseBadges();
    announce(p.name + " added to your cart.");
    // Open on the first add as feedback; afterwards stay out of the way so
    // people can keep adding products.
    if (wasEmpty) openDrawer();
  }

  function setQty(id, qty) {
    qty = parseInt(qty, 10) || 0;
    if (qty <= 0) delete cart[id];
    else cart[id] = Math.min(MAX_QTY, qty);
    saveCart();
    render();
  }

  function removeItem(id) {
    delete cart[id];
    saveCart();
    render();
  }

  function clearCart() {
    cart = {};
    saveCart();
    render();
  }

  /* ---------------------------------------------------------
     DOM: cart button (injected into every page's nav) + drawer
     --------------------------------------------------------- */
  var drawerEl, overlayEl, itemsEl, emptyEl, footerEl, liveEl, lastFocus;

  function cartIconSVG() {
    return (
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
      '<circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/>' +
      '<path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>' +
      "</svg>"
    );
  }

  function buildNavButtons() {
    document.querySelectorAll(".nav-cta").forEach(function (navCta) {
      if (navCta.querySelector(".cart-toggle")) return;
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cart-toggle";
      btn.setAttribute("aria-label", "Open your cart");
      btn.innerHTML = cartIconSVG() + '<span class="cart-badge" hidden>0</span>';
      btn.addEventListener("click", openDrawer);
      var toggle = navCta.querySelector(".nav-toggle");
      if (toggle) navCta.insertBefore(btn, toggle);
      else navCta.appendChild(btn);
    });
  }

  function buildDrawer() {
    overlayEl = document.createElement("div");
    overlayEl.className = "cart-overlay";
    overlayEl.addEventListener("click", closeDrawer);

    drawerEl = document.createElement("aside");
    drawerEl.className = "cart-drawer";
    drawerEl.setAttribute("aria-hidden", "true");
    drawerEl.setAttribute("role", "dialog");
    drawerEl.setAttribute("aria-modal", "true");
    drawerEl.setAttribute("aria-label", "Your cart");
    drawerEl.innerHTML =
      '<div class="cart-drawer-head">' +
      "<h3>Your Cart</h3>" +
      '<button type="button" class="cart-close" aria-label="Close cart">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18M6 6l12 12"/></svg>' +
      "</button>" +
      "</div>" +
      '<div class="cart-items"></div>' +
      '<div class="cart-empty">' +
      cartIconSVG() +
      "<p>Your cart is empty.</p>" +
      '<span>Browse products and tap "Add to Cart" to build your order.</span>' +
      '<a href="products.html" class="btn btn--navy btn--sm" style="margin-top:14px;">Browse Products</a>' +
      "</div>" +
      '<div class="cart-footer">' +
      '<div class="cart-summary">' +
      '<div class="cart-summary-row"><span>Subtotal</span><strong class="cart-subtotal">KES 0</strong></div>' +
      '<p class="cart-pending-note" hidden>Some items are priced on request — we\'ll confirm the final total when we call you.</p>' +
      '<p class="cart-note">Delivery or branch collection is chosen at checkout. No payment is taken online.</p>' +
      "</div>" +
      '<a href="checkout.html" class="btn btn--gold btn--block cart-checkout">Proceed to Checkout</a>' +
      '<div class="cart-secondary">' +
      '<button type="button" class="cart-continue">Continue shopping</button>' +
      '<button type="button" class="cart-clear">Clear cart</button>' +
      "</div>" +
      "</div>" +
      '<p class="visually-hidden" aria-live="polite"></p>';

    document.body.appendChild(overlayEl);
    document.body.appendChild(drawerEl);

    drawerEl.querySelector(".cart-close").addEventListener("click", closeDrawer);
    drawerEl.querySelector(".cart-continue").addEventListener("click", closeDrawer);
    drawerEl.querySelector(".cart-clear").addEventListener("click", function () {
      clearCart();
      announce("Cart cleared.");
    });

    itemsEl = drawerEl.querySelector(".cart-items");
    emptyEl = drawerEl.querySelector(".cart-empty");
    footerEl = drawerEl.querySelector(".cart-footer");
    liveEl = drawerEl.querySelector("[aria-live]");
  }

  function announce(msg) {
    if (liveEl) liveEl.textContent = msg;
  }

  function itemRow(l) {
    var p = l.product;
    return (
      '<div class="cart-item">' +
      '<img src="' + esc(p.image) + '" alt="" class="cart-item-thumb" loading="lazy">' +
      '<div class="cart-item-info"><strong>' + esc(p.name) + "</strong>" +
      "<span>" + esc(p.size) + " · " + esc(fmt(p.price)) + (p.price != null ? " each" : "") + "</span>" +
      '<span class="cart-item-line">' + (l.lineTotal == null ? "Price on request" : esc(fmt(l.lineTotal))) + "</span>" +
      "</div>" +
      '<div class="cart-item-qty">' +
      '<button type="button" class="qty-btn" data-qty-dec="' + esc(l.id) + '" aria-label="Decrease quantity of ' + esc(p.name) + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M5 12h14"/></svg></button>' +
      '<span aria-label="Quantity">' + l.quantity + "</span>" +
      '<button type="button" class="qty-btn" data-qty-inc="' + esc(l.id) + '" aria-label="Increase quantity of ' + esc(p.name) + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M12 5v14M5 12h14"/></svg></button>' +
      "</div>" +
      '<button type="button" class="cart-item-remove" data-remove="' + esc(l.id) + '" aria-label="Remove ' + esc(p.name) + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/></svg>' +
      "</button>" +
      "</div>"
    );
  }

  function render() {
    var count = totalCount();
    document.querySelectorAll(".cart-badge").forEach(function (b) {
      b.textContent = String(count);
      b.hidden = count === 0;
    });
    document.dispatchEvent(new CustomEvent("oasis:cart-changed"));

    if (!itemsEl) return;
    var t = totals();
    if (t.lines.length === 0) {
      itemsEl.innerHTML = "";
      emptyEl.style.display = "flex";
      footerEl.style.display = "none";
      return;
    }
    emptyEl.style.display = "none";
    footerEl.style.display = "block";
    itemsEl.innerHTML = t.lines.map(itemRow).join("");
    drawerEl.querySelector(".cart-subtotal").textContent = moneyOrPending(t.subtotal, t.pricePending);
    drawerEl.querySelector(".cart-pending-note").hidden = !t.pricePending;
  }

  function openDrawer() {
    lastFocus = document.activeElement;
    drawerEl.classList.add("is-open");
    overlayEl.classList.add("is-open");
    drawerEl.setAttribute("aria-hidden", "false");
    document.documentElement.classList.add("cart-open");
    var close = drawerEl.querySelector(".cart-close");
    if (close) close.focus();
  }

  function closeDrawer() {
    if (!drawerEl.classList.contains("is-open")) return;
    drawerEl.classList.remove("is-open");
    overlayEl.classList.remove("is-open");
    drawerEl.setAttribute("aria-hidden", "true");
    document.documentElement.classList.remove("cart-open");
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  function pulseBadges() {
    document.querySelectorAll(".cart-badge").forEach(function (b) {
      b.classList.remove("pulse");
      void b.offsetWidth;
      b.classList.add("pulse");
    });
  }

  /** Brief "Added" confirmation on the button that was pressed. */
  function flashAdded(btn) {
    if (btn.classList.contains("is-added")) {
      clearTimeout(btn._addedTimer);
    } else {
      btn._label = btn.innerHTML;
      btn.classList.add("is-added");
      btn.innerHTML =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>Added';
    }
    btn._addedTimer = setTimeout(function () {
      btn.classList.remove("is-added");
      if (btn._label) btn.innerHTML = btn._label;
    }, 1400);
  }

  /* Event delegation — works for buttons rendered by other scripts. */
  document.addEventListener("click", function (e) {
    var addBtn = e.target.closest("[data-add-to-cart]");
    if (addBtn) {
      e.preventDefault();
      if (!addBtn.disabled) {
        addItem(addBtn.getAttribute("data-add-to-cart"), 1);
        flashAdded(addBtn);
      }
      return;
    }
    var incBtn = e.target.closest("[data-qty-inc]");
    if (incBtn) {
      var incId = incBtn.getAttribute("data-qty-inc");
      setQty(incId, (cart[incId] || 0) + 1);
      return;
    }
    var decBtn = e.target.closest("[data-qty-dec]");
    if (decBtn) {
      var decId = decBtn.getAttribute("data-qty-dec");
      setQty(decId, (cart[decId] || 0) - 1);
      return;
    }
    var rmBtn = e.target.closest("[data-remove]");
    if (rmBtn) {
      removeItem(rmBtn.getAttribute("data-remove"));
      announce("Item removed.");
    }
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && drawerEl && drawerEl.classList.contains("is-open")) closeDrawer();
  });

  // Once live products arrive: drop items that no longer exist and re-price.
  document.addEventListener("oasis:products-ready", function () {
    if (CFG.productsSource === "api") {
      var changed = false;
      Object.keys(cart).forEach(function (id) {
        if (!getProduct(id)) {
          delete cart[id];
          changed = true;
        }
      });
      if (changed) saveCart();
    }
    render();
  });

  document.addEventListener("DOMContentLoaded", function () {
    buildNavButtons();
    buildDrawer();
    render();
  });

  window.OasisCart = {
    totals: totals,
    money: moneyOrPending,
    setQty: setQty,
    remove: removeItem,
    clear: clearCart,
    open: function () { openDrawer(); },
    raw: function () { return JSON.parse(JSON.stringify(cart)); },
  };
})();
