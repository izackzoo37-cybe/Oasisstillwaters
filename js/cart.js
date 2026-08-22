/**
 * OASIS STILL WATERS — ORDER CART
 * ---------------------------------------------------------------
 * A lightweight cart for building a multi-product order across the
 * site (no backend — this is a static site). Items persist in
 * localStorage so the cart survives navigating between pages.
 * Checkout compiles everything into one pre-filled WhatsApp message,
 * consistent with how the single-product "Order Now" / "WhatsApp"
 * buttons already work.
 *
 * Any button anywhere on the site with a `data-add-to-cart="<id>"`
 * attribute (matching a product id in js/config.js) will add that
 * product — no direct coupling to other scripts needed.
 * ---------------------------------------------------------------
 */
(function () {
  "use strict";

  var STORAGE_KEY = "oasis_cart_v1";
  var CHECKOUT_INFO_KEY = "oasis_checkout_info_v1";
  var CFG = window.OASIS || {};

  function loadCart() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      var parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (e) {
      return {};
    }
  }

  function saveCart() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cart));
    } catch (e) {
      /* localStorage unavailable (private browsing etc.) — cart just won't persist */
    }
  }

  var cart = loadCart(); // { productId: quantity }

  function loadCheckoutInfo() {
    try {
      var raw = localStorage.getItem(CHECKOUT_INFO_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      return {};
    }
  }
  function saveCheckoutInfo(info) {
    try {
      localStorage.setItem(CHECKOUT_INFO_KEY, JSON.stringify(info));
    } catch (e) {
      /* ignore */
    }
  }

  function getBranch(id) {
    var branches = CFG.branches || [];
    for (var i = 0; i < branches.length; i++) {
      if (branches[i].id === id) return branches[i];
    }
    return null;
  }

  function getProduct(id) {
    var products = CFG.products || [];
    for (var i = 0; i < products.length; i++) {
      if (products[i].id === id) return products[i];
    }
    return null;
  }

  function totalCount() {
    return Object.keys(cart).reduce(function (sum, id) {
      return sum + cart[id];
    }, 0);
  }

  function addItem(id, qty) {
    if (!getProduct(id)) return;
    var wasEmpty = totalCount() === 0;
    cart[id] = (cart[id] || 0) + (qty || 1);
    saveCart();
    render();
    pulseBadges();
    // Open automatically the first time something is added (useful feedback),
    // but stay out of the way on subsequent adds so people can keep browsing
    // and add several products in a row without the drawer interrupting them.
    if (wasEmpty) openDrawer();
  }

  function setQty(id, qty) {
    if (qty <= 0) delete cart[id];
    else cart[id] = qty;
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
  var drawerEl, overlayEl, itemsEl, emptyEl, footerEl, checkoutEl;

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
      if (navCta.querySelector(".cart-toggle")) return; // already built (safety)
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cart-toggle";
      btn.setAttribute("aria-label", "Open your order cart");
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
    drawerEl.setAttribute("aria-label", "Your order cart");
    drawerEl.innerHTML =
      '<div class="cart-drawer-head">' +
      "<h3>Your Order</h3>" +
      '<button type="button" class="cart-close" aria-label="Close cart">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18M6 6l12 12"/></svg>' +
      "</button>" +
      "</div>" +
      '<div class="cart-items"></div>' +
      '<div class="cart-empty">' +
      cartIconSVG() +
      "<p>Your cart is empty.</p>" +
      '<span>Browse products and tap "Add to Cart" to build your order.</span>' +
      "</div>" +
      '<div class="cart-footer">' +
      '<div class="cart-checkout-fields">' +
      '<div class="field">' +
      '<label for="cart-branch">Branch *</label>' +
      '<select id="cart-branch" class="cart-branch">' +
      '<option value="" disabled selected>Select a branch</option>' +
      "</select>" +
      "</div>" +
      '<div class="field">' +
      '<label for="cart-name">Your Name *</label>' +
      '<input type="text" id="cart-name" class="cart-name" placeholder="Full name" autocomplete="name">' +
      "</div>" +
      '<div class="field">' +
      '<label for="cart-phone">Phone Number *</label>' +
      '<input type="tel" id="cart-phone" class="cart-phone" placeholder="07XX XXX XXX" autocomplete="tel">' +
      "</div>" +
      "</div>" +
      '<p class="cart-checkout-error" hidden></p>' +
      '<p class="cart-note">Submitting sends your order to the chosen branch on WhatsApp' +
      ' (and by email, once the site owner has connected email notifications).</p>' +
      '<a href="#" class="btn btn--whatsapp btn--block cart-checkout" target="_blank" rel="noopener">' +
      '<svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true"><path d="M16.02 3C9.4 3 4 8.4 4 15.02c0 2.36.66 4.56 1.8 6.44L4 29l7.73-1.75a11.9 11.9 0 0 0 4.29.8h.01c6.62 0 12.02-5.4 12.02-12.03C28.05 8.4 22.65 3 16.02 3z"/></svg>' +
      "Send Order via WhatsApp</a>" +
      '<button type="button" class="cart-clear">Clear cart</button>' +
      "</div>";

    document.body.appendChild(overlayEl);
    document.body.appendChild(drawerEl);

    drawerEl.querySelector(".cart-close").addEventListener("click", closeDrawer);
    drawerEl.querySelector(".cart-clear").addEventListener("click", clearCart);

    itemsEl = drawerEl.querySelector(".cart-items");
    emptyEl = drawerEl.querySelector(".cart-empty");
    footerEl = drawerEl.querySelector(".cart-footer");
    checkoutEl = drawerEl.querySelector(".cart-checkout");

    var branchSelect = drawerEl.querySelector(".cart-branch");
    (CFG.branches || []).forEach(function (b) {
      var opt = document.createElement("option");
      opt.value = b.id;
      opt.textContent = b.name;
      branchSelect.appendChild(opt);
    });

    // Restore previously entered name/phone/branch so returning visitors
    // don't have to retype them every time.
    var saved = loadCheckoutInfo();
    if (saved.branchId) branchSelect.value = saved.branchId;
    if (saved.name) drawerEl.querySelector(".cart-name").value = saved.name;
    if (saved.phone) drawerEl.querySelector(".cart-phone").value = saved.phone;

    checkoutEl.addEventListener("click", handleCheckout);
  }

  function handleCheckout(e) {
    e.preventDefault();
    var branchId = drawerEl.querySelector(".cart-branch").value;
    var custName = drawerEl.querySelector(".cart-name").value.trim();
    var custPhone = drawerEl.querySelector(".cart-phone").value.trim();
    var errorEl = drawerEl.querySelector(".cart-checkout-error");
    var branch = getBranch(branchId);

    if (!branch || !custName || !custPhone) {
      errorEl.textContent = "Please choose a branch and enter your name and phone number.";
      errorEl.hidden = false;
      return;
    }
    errorEl.hidden = true;

    saveCheckoutInfo({ branchId: branchId, name: custName, phone: custPhone });

    var ids = Object.keys(cart);
    var lines = ids
      .map(function (id) {
        var p = getProduct(id);
        return p ? "- " + p.name + " x" + cart[id] : "";
      })
      .filter(Boolean);

    var msg = [
      "Hello Oasis Still Waters (" + branch.name + "), I'd like to place an order.",
      "",
      "Name: " + custName,
      "Phone: " + custPhone,
      "",
      "Order:",
    ]
      .concat(lines)
      .concat(["", "Please confirm availability, pricing and delivery."])
      .join("\n");

    var url = "https://wa.me/" + branch.whatsappIntl + "?text=" + encodeURIComponent(msg);

    if (window.OasisEmail) {
      window.OasisEmail.sendOrderEmail({
        source: "Cart Checkout",
        branch_name: branch.name,
        branch_phone: branch.phoneDisplay,
        customer_name: custName,
        customer_phone: custPhone,
        order_items: lines.join("\n"),
      });
    }

    window.open(url, "_blank", "noopener");
    clearCart();
    closeDrawer();
  }

  function itemRow(id, qty) {
    var p = getProduct(id);
    if (!p) return "";
    return (
      '<div class="cart-item">' +
      '<img src="' + p.image + '" alt="" class="cart-item-thumb" loading="lazy">' +
      '<div class="cart-item-info"><strong>' + p.name + "</strong><span>" + p.size + "</span></div>" +
      '<div class="cart-item-qty">' +
      '<button type="button" class="qty-btn" data-qty-dec="' + id + '" aria-label="Decrease quantity">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M5 12h14"/></svg></button>' +
      '<span aria-live="polite">' + qty + "</span>" +
      '<button type="button" class="qty-btn" data-qty-inc="' + id + '" aria-label="Increase quantity">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M12 5v14M5 12h14"/></svg></button>' +
      "</div>" +
      '<button type="button" class="cart-item-remove" data-remove="' + id + '" aria-label="Remove ' + p.name + '">' +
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

    if (!itemsEl) return;
    var ids = Object.keys(cart);

    if (ids.length === 0) {
      itemsEl.innerHTML = "";
      emptyEl.style.display = "flex";
      footerEl.style.display = "none";
      return;
    }

    emptyEl.style.display = "none";
    footerEl.style.display = "block";
    itemsEl.innerHTML = ids.map(function (id) { return itemRow(id, cart[id]); }).join("");
  }

  function openDrawer() {
    drawerEl.classList.add("is-open");
    overlayEl.classList.add("is-open");
    drawerEl.setAttribute("aria-hidden", "false");
    document.documentElement.classList.add("cart-open");
  }

  function closeDrawer() {
    drawerEl.classList.remove("is-open");
    overlayEl.classList.remove("is-open");
    drawerEl.setAttribute("aria-hidden", "true");
    document.documentElement.classList.remove("cart-open");
  }

  function pulseBadges() {
    document.querySelectorAll(".cart-badge").forEach(function (b) {
      b.classList.remove("pulse");
      void b.offsetWidth; // restart animation
      b.classList.add("pulse");
    });
  }

  /* ---------------------------------------------------------
     Event delegation — works for buttons rendered by other
     scripts (product grid, showcase) with no direct coupling.
     --------------------------------------------------------- */
  document.addEventListener("click", function (e) {
    var addBtn = e.target.closest("[data-add-to-cart]");
    if (addBtn) {
      e.preventDefault();
      addItem(addBtn.getAttribute("data-add-to-cart"), 1);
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
      return;
    }
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && drawerEl && drawerEl.classList.contains("is-open")) {
      closeDrawer();
    }
  });

  document.addEventListener("DOMContentLoaded", function () {
    buildNavButtons();
    buildDrawer();
    render();
  });
})();
