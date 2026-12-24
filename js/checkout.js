/**
 * OASIS STILL WATERS — CHECKOUT, CONFIRMATION & ORDER TRACKING
 * ---------------------------------------------------------------
 * checkout.html           — form + live order summary → POST /api/orders
 * order-confirmation.html — reference number, summary, WhatsApp enquiry
 * track-order.html        — reference + phone → POST /api/orders/lookup
 *
 * Prices shown here are for the customer's information only: the server
 * recalculates every total from the database when the order is placed.
 * ---------------------------------------------------------------
 */
(function () {
  "use strict";

  var CFG = window.OASIS || {};
  var API = window.OasisAPI;
  var LAST_ORDER_KEY = "oasis_last_order";
  var INFO_KEY = "oasis_checkout_info_v2";

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function fmt(n) { return API.formatKes(n); }
  function money(n, pending) {
    if (pending && !n) return "To be confirmed";
    return fmt(n) + (pending ? " + TBC" : "");
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function store(key, val) {
    try { sessionStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* ignore */ }
  }
  function read(key, persistent) {
    try { return JSON.parse((persistent ? localStorage : sessionStorage).getItem(key) || "null"); } catch (e) { return null; }
  }
  function randomKey() {
    var a = new Uint8Array(18);
    (window.crypto || window.msCrypto).getRandomValues(a);
    return Array.prototype.map.call(a, function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
  }
  function branchById(id) {
    return (CFG.branches || []).filter(function (b) { return b.id === id; })[0] || null;
  }
  function waUrl(intl, text) {
    return "https://wa.me/" + intl + "?text=" + encodeURIComponent(text);
  }

  /* =========================================================
     CHECKOUT
     ========================================================= */
  function initCheckout() {
    var form = $("#checkout-form");
    if (!form) return;

    var settings = { delivery_fee: 0, delivery_enabled: true, collection_enabled: true, branches: [] };
    var submitting = false;
    // "online": orders go to the ordering system. "whatsapp": it couldn't be
    // reached, so the same form sends the order to a branch on WhatsApp.
    var mode = "online";
    // One key per checkout attempt: resubmitting (double tap, retry after a
    // network error) can never create a second order.
    var idempotencyKey = randomKey();

    function showState(name) {
      $all("[data-checkout-state]").forEach(function (el) {
        el.hidden = el.getAttribute("data-checkout-state") !== name;
      });
    }

    function method() {
      var r = form.querySelector('input[name="delivery_method"]:checked');
      return r ? r.value : "delivery";
    }

    function renderSummary() {
      var t = window.OasisCart.totals();
      if (!t.lines.length) {
        showState("empty");
        return;
      }
      showState("ready");
      $("[data-summary-lines]").innerHTML = t.lines
        .map(function (l) {
          var p = l.product;
          return (
            '<li class="summary-line">' +
            '<img src="' + esc(p.image) + '" alt="" loading="lazy">' +
            '<div class="summary-line-info"><strong>' + esc(p.name) + "</strong>" +
            "<span>" + esc(fmt(p.price)) + (p.price != null ? " each" : "") + "</span>" +
            '<div class="cart-item-qty summary-qty">' +
            '<button type="button" class="qty-btn" data-qty-dec="' + esc(l.id) + '" aria-label="Decrease quantity of ' + esc(p.name) + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M5 12h14"/></svg></button>' +
            "<span>" + l.quantity + "</span>" +
            '<button type="button" class="qty-btn" data-qty-inc="' + esc(l.id) + '" aria-label="Increase quantity of ' + esc(p.name) + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M12 5v14M5 12h14"/></svg></button>' +
            '<button type="button" class="summary-remove" data-remove="' + esc(l.id) + '">Remove</button>' +
            "</div></div>" +
            '<span class="summary-line-total">' + (l.lineTotal == null ? "On request" : esc(fmt(l.lineTotal))) + "</span>" +
            "</li>"
          );
        })
        .join("");
      var fee = method() === "delivery" ? settings.delivery_fee : 0;
      $("[data-summary-subtotal]").textContent = window.OasisCart.money(t.subtotal, t.pricePending);
      $("[data-summary-delivery]").textContent = method() === "collection" ? "Collection" : fee ? fmt(fee) : "Free";
      $("[data-summary-total]").textContent = window.OasisCart.money(t.subtotal + fee, t.pricePending);
      $("[data-summary-pending]").hidden = !t.pricePending;
      var outOfStock = t.lines.filter(function (l) { return l.product.availability === "out_of_stock"; });
      setError(outOfStock.length ? outOfStock[0].product.name + " is out of stock — please remove it to continue." : "");
    }

    function applyMethod() {
      var m = method();
      $all("[data-show-for]").forEach(function (el) {
        el.hidden = el.getAttribute("data-show-for") !== m;
      });
      $all(".choice").forEach(function (el) {
        el.classList.toggle("is-selected", el.getAttribute("data-method") === m);
      });
      $("[data-branch-label]").textContent = m === "collection"
        ? "Branch to collect from *"
        : mode === "whatsapp" ? "Branch to send your order to *" : "Nearest branch";
      $("[data-branch-optional]").hidden = m === "collection" || mode === "whatsapp";
      renderSummary();
    }

    function setFieldError(name, msg) {
      var map = {
        customer_name: "co-name", customer_phone: "co-phone", customer_email: "co-email",
        delivery_location: "co-location", delivery_address: "co-address", preferred_branch: "co-branch",
        delivery_method: "co-method",
      };
      var id = map[name];
      if (!id) return;
      var err = document.getElementById(id + "-err");
      var input = document.getElementById(id);
      if (err) err.textContent = msg || "";
      if (input && input.setAttribute) {
        if (msg) input.setAttribute("aria-invalid", "true");
        else input.removeAttribute("aria-invalid");
      }
    }
    function clearErrors() {
      $all(".field-error").forEach(function (e) { e.textContent = ""; });
      $all("[aria-invalid]").forEach(function (e) { e.removeAttribute("aria-invalid"); });
      setError("");
    }
    function setError(msg) {
      var el = $("[data-checkout-error]");
      el.textContent = msg || "";
      el.hidden = !msg;
    }

    function validateClient(data) {
      var errors = {};
      if (!data.customer_name || data.customer_name.length < 2) errors.customer_name = "Please enter your full name.";
      var digits = (data.customer_phone || "").replace(/[\s\-().+]/g, "");
      if (!/^(0[17]\d{8}|254[17]\d{8}|[17]\d{8})$/.test(digits)) errors.customer_phone = "Enter a valid Kenyan phone number, e.g. 0712 345 678.";
      if (data.customer_email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(data.customer_email)) errors.customer_email = "Enter a valid email address, or leave it blank.";
      if (data.delivery_method === "delivery") {
        if (!data.delivery_location) errors.delivery_location = "Tell us your delivery area or town.";
        if (!data.delivery_address) errors.delivery_address = "Add your address or directions so our rider can find you.";
      } else if (!data.preferred_branch) {
        errors.preferred_branch = "Choose the branch you'll collect from.";
      }
      if (mode === "whatsapp" && !data.preferred_branch && !errors.preferred_branch) {
        errors.preferred_branch = "Choose the branch that should receive your order.";
      }
      return errors;
    }

    function collect() {
      var fd = new FormData(form);
      var val = function (k) { return String(fd.get(k) || "").trim(); };
      var data = {
        idempotency_key: idempotencyKey,
        customer_name: val("customer_name"),
        customer_phone: val("customer_phone"),
        customer_email: val("customer_email") || undefined,
        delivery_method: method(),
        delivery_location: method() === "delivery" ? val("delivery_location") || undefined : undefined,
        delivery_address: method() === "delivery" ? val("delivery_address") || undefined : undefined,
        preferred_branch: val("preferred_branch") || undefined,
        order_notes: val("order_notes") || undefined,
        website: val("website") || undefined,
        items: window.OasisCart.totals().lines.map(function (l) {
          return { product: String(l.id), quantity: l.quantity };
        }),
      };
      return data;
    }

    function saveInfo(d) {
      try {
        localStorage.setItem(INFO_KEY, JSON.stringify({
          customer_name: d.customer_name, customer_phone: d.customer_phone, customer_email: d.customer_email,
          delivery_location: d.delivery_location, delivery_address: d.delivery_address,
          preferred_branch: d.preferred_branch, delivery_method: d.delivery_method,
        }));
      } catch (e) { /* ignore */ }
    }

    function restoreInfo() {
      var saved = read(INFO_KEY, true) || {};
      ["customer_name", "customer_phone", "customer_email", "delivery_location", "delivery_address"].forEach(function (k) {
        if (saved[k] && form.elements[k]) form.elements[k].value = saved[k];
      });
      if (saved.preferred_branch) form.elements.preferred_branch.value = saved.preferred_branch;
      if (saved.delivery_method) {
        var r = form.querySelector('input[name="delivery_method"][value="' + saved.delivery_method + '"]');
        if (r && !r.disabled) r.checked = true;
      }
    }

    var WA_ICON = '<svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true"><path d="M16.02 3C9.4 3 4 8.4 4 15.02c0 2.36.66 4.56 1.8 6.44L4 29l7.73-1.75a11.9 11.9 0 0 0 4.29.8h.01c6.62 0 12.02-5.4 12.02-12.03C28.05 8.4 22.65 3 16.02 3z"/></svg>';

    function whatsappMessage(d, branch) {
      var t = window.OasisCart.totals();
      var lines = t.lines.map(function (l) {
        var p = l.product;
        return "- " + p.name + " x" + l.quantity + (p.price != null ? " (" + fmt(p.price) + " each)" : "");
      });
      var out = ["Hello Oasis Still Waters" + (branch ? " (" + branch.name + ")" : "") + ", I'd like to place an order.", ""];
      if (d.customer_name) out.push("Name: " + d.customer_name);
      if (d.customer_phone) out.push("Phone: " + d.customer_phone);
      if (d.customer_email) out.push("Email: " + d.customer_email);
      out.push("");
      if (d.delivery_method === "collection") {
        out.push("Collection from: " + (branch ? branch.name : "the branch"));
      } else if (d.delivery_location || d.delivery_address) {
        out.push("Delivery to: " + [d.delivery_location, d.delivery_address].filter(Boolean).join(", "));
      }
      out.push("", "Order:");
      out = out.concat(lines);
      if (t.subtotal && !t.pricePending) out.push("", "Total shown on the website: " + fmt(t.subtotal));
      if (d.order_notes) out.push("", "Notes: " + d.order_notes);
      out.push("", "Please confirm availability, pricing and delivery.");
      return out.join("\n");
    }

    function whatsappTarget(d) {
      var branch = branchById(d.preferred_branch) || (CFG.branches || [])[0] || null;
      var intl = branch ? branch.whatsappIntl : CFG.business && CFG.business.whatsappIntl;
      return { branch: branch, url: waUrl(intl, whatsappMessage(d, branch)) };
    }

    function enterWhatsAppMode(why) {
      var btn = $("[data-submit]");
      submitting = false;
      btn.disabled = false;
      btn.classList.remove("is-loading", "btn--gold");
      btn.classList.add("btn--whatsapp");
      btn.innerHTML = WA_ICON + "Send Order via WhatsApp";
      var note = $("[data-offline-note]");
      $("[data-offline-why]", note).textContent = why;
      note.hidden = false;
      $("[data-summary-note]").textContent = "Your order goes to the branch you choose. No payment is taken now; they'll reply to confirm availability, delivery and payment.";
      $("[data-whatsapp-order]").hidden = true;
      if (mode === "whatsapp") return;
      mode = "whatsapp";
      form.classList.add("is-whatsapp-mode");
      applyMethod();
    }

    function sendViaWhatsApp(d) {
      var target = whatsappTarget(d);
      saveInfo(d);
      window.open(target.url, "_blank", "noopener");
      $("[data-sent-branch]").textContent = target.branch ? target.branch.name : "our team";
      $("[data-sent-again]").href = target.url;
      mode = "sent";
      window.OasisCart.clear();
      showState("whatsapp-sent");
      var sentEl = $("[data-checkout-state='whatsapp-sent']");
      var heading = $("h2", sentEl);
      heading.setAttribute("tabindex", "-1");
      heading.focus({ preventScroll: true });
      var top = sentEl.getBoundingClientRect().top + window.pageYOffset - 120;
      window.scrollTo({ top: Math.max(0, top), behavior: "instant" });
    }

    form.addEventListener("change", function (e) {
      if (e.target.name === "delivery_method") applyMethod();
    });
    form.addEventListener("input", function (e) {
      if (e.target.name) setFieldError(e.target.name, "");
    });
    document.addEventListener("oasis:cart-changed", function () {
      if (!$("[data-checkout-state='loading']").hidden || mode === "sent") return;
      renderSummary();
    });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (submitting) return;
      clearErrors();
      var data = collect();
      if (!data.items.length) return renderSummary();
      var errors = validateClient(data);
      var keys = Object.keys(errors);
      if (keys.length) {
        keys.forEach(function (k) { setFieldError(k, errors[k]); });
        setError("Please check the highlighted fields.");
        var first = document.querySelector("[aria-invalid='true']");
        if (first) first.focus();
        return;
      }
      if (mode === "whatsapp") return sendViaWhatsApp(data);
      submitting = true;
      var btn = $("[data-submit]");
      btn.disabled = true;
      btn.classList.add("is-loading");
      btn.textContent = "Placing your order…";

      API.request("POST", "/api/orders", data)
        .then(function (res) {
          saveInfo(data);
          store(LAST_ORDER_KEY, {
            order: res.order,
            branch: data.preferred_branch || null,
            customer_name: data.customer_name,
          });
          window.OasisCart.clear();
          window.location.href = "order-confirmation.html?ref=" + encodeURIComponent(res.order.reference);
        })
        .catch(function (err) {
          if (err.offline || err.status >= 500) {
            enterWhatsAppMode("We couldn't reach our online ordering just now, so this order will go to the branch on WhatsApp. Your details are kept: choose a branch if needed and tap the green button.");
            var branchSel = form.elements.preferred_branch;
            (branchSel.value ? btn : branchSel).focus();
            return;
          }
          submitting = false;
          btn.disabled = false;
          btn.classList.remove("is-loading");
          btn.textContent = "Place Order";
          if (err.fields) {
            Object.keys(err.fields).forEach(function (k) { setFieldError(k, err.fields[k]); });
          }
          if (err.status === 409) {
            // Product availability changed — refresh live data before retrying.
            API.request("GET", "/api/products").then(function (d) {
              if (d.products) {
                CFG.products = d.products.map(function (p) { p.blurb = p.description; return p; });
                renderSummary();
              }
            }).catch(function () {});
          }
          setError(err.message);
        });
    });

    // The WhatsApp route stays available as an alternative at all times.
    $("[data-whatsapp-order]").addEventListener("click", function (e) {
      e.preventDefault();
      window.open(whatsappTarget(collect()).url, "_blank", "noopener");
    });

    // Load settings + products, then show the form.
    Promise.all([
      API.request("GET", "/api/checkout-settings").catch(function () { return null; }),
      API.productsReady,
    ]).then(function (res) {
      var s = res[0];
      if (s) settings = s;
      else enterWhatsAppMode("Online ordering isn't available right now, so your order will be sent to the branch on WhatsApp instead. Fill in your details as usual.");

      var branches = (s && s.branches) || (CFG.branches || []).map(function (b) { return { id: b.id, name: b.name }; });
      var select = form.elements.preferred_branch;
      branches.forEach(function (b) {
        var o = document.createElement("option");
        o.value = b.id;
        o.textContent = b.name;
        select.appendChild(o);
      });
      (CFG.areasServed || []).forEach(function (a) {
        var o = document.createElement("option");
        o.value = a;
        $("#co-areas").appendChild(o);
      });
      var del = form.querySelector('input[value="delivery"]');
      var col = form.querySelector('input[value="collection"]');
      del.disabled = !settings.delivery_enabled;
      col.disabled = !settings.collection_enabled;
      del.closest(".choice").hidden = !settings.delivery_enabled;
      col.closest(".choice").hidden = !settings.collection_enabled;
      if (!settings.delivery_enabled) col.checked = true;
      $("[data-delivery-fee-label]").textContent = settings.delivery_fee
        ? "Delivery fee " + fmt(settings.delivery_fee)
        : "Free delivery, 7 days a week";
      restoreInfo();
      applyMethod();
    });
  }

  /* =========================================================
     CONFIRMATION
     ========================================================= */
  function initConfirmation() {
    var refEl = $("[data-confirm-ref]");
    if (!refEl) return;
    var params = new URLSearchParams(location.search);
    var ref = (params.get("ref") || "").toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 20);
    var last = read(LAST_ORDER_KEY);
    var order = last && last.order && last.order.reference === ref ? last.order : null;
    refEl.textContent = ref || "—";

    var branch = branchById(last && last.branch) || null;
    var intl = branch ? branch.whatsappIntl : CFG.business && CFG.business.whatsappIntl;
    var waText = "Hello Oasis Still Waters" + (branch ? " (" + branch.name + ")" : "") +
      ", I have a question about my order " + (ref || "") + ".";
    $("[data-confirm-whatsapp]").href = waUrl(intl, waText);
    if (ref) $("[data-confirm-track]").href = "track-order.html?ref=" + encodeURIComponent(ref);

    if (order) {
      $("[data-confirm-summary]").innerHTML = orderSummaryHTML(order);
    }
  }

  function orderSummaryHTML(o) {
    var rows = o.items.map(function (i) {
      return "<tr><td>" + esc(i.name) + (i.size ? ' <span class="muted">' + esc(i.size) + "</span>" : "") + "</td>" +
        '<td class="num">' + i.quantity + "</td>" +
        '<td class="num">' + (i.line_total == null ? "On request" : esc(fmt(i.line_total))) + "</td></tr>";
    }).join("");
    return (
      '<table class="order-table"><thead><tr><th>Item</th><th class="num">Qty</th><th class="num">Amount</th></tr></thead>' +
      "<tbody>" + rows + "</tbody>" +
      '<tfoot><tr><td colspan="2">Subtotal</td><td class="num">' + esc(money(o.subtotal, o.price_pending)) + "</td></tr>" +
      '<tr><td colspan="2">' + (o.delivery_method === "collection" ? "Branch collection" + (o.preferred_branch ? " — " + esc(o.preferred_branch) : "") : "Delivery") + "</td>" +
      '<td class="num">' + (o.delivery_method === "collection" ? "—" : o.delivery_fee ? esc(fmt(o.delivery_fee)) : "Free") + "</td></tr>" +
      '<tr class="order-total"><td colspan="2">Total</td><td class="num">' + esc(money(o.total, o.price_pending)) + "</td></tr></tfoot></table>" +
      (o.price_pending ? '<p class="summary-pending">Some items are priced on request — we\'ll confirm the final total with you.</p>' : "")
    );
  }

  /* =========================================================
     TRACK ORDER
     ========================================================= */
  var STEPS = ["pending", "confirmed", "processing", "ready_for_dispatch", "out_for_delivery", "delivered"];
  var STEP_LABELS = {
    pending: "Received", confirmed: "Confirmed", processing: "Processing",
    ready_for_dispatch: "Ready", out_for_delivery: "On the way", delivered: "Delivered",
  };

  function initTrack() {
    var form = $("#track-form");
    if (!form) return;
    var status = $("[data-track-status]");
    var result = $("[data-track-result]");
    var ref = new URLSearchParams(location.search).get("ref");
    if (ref) form.elements.reference.value = ref.slice(0, 20);
    var saved = read(INFO_KEY, true);
    if (saved && saved.customer_phone) form.elements.phone.value = saved.customer_phone;

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var reference = form.elements.reference.value.trim().toUpperCase();
      var phone = form.elements.phone.value.trim();
      if (!reference || !phone) {
        status.textContent = "Enter both your order reference and phone number.";
        status.className = "form-status error";
        return;
      }
      status.textContent = "Checking…";
      status.className = "form-status";
      result.innerHTML = "";
      API.request("POST", "/api/orders/lookup", { reference: reference, phone: phone })
        .then(function (res) {
          status.textContent = "";
          result.innerHTML = trackResultHTML(res.order);
        })
        .catch(function (err) {
          if (err.offline || err.status >= 500) {
            var intl = CFG.business && CFG.business.whatsappIntl;
            status.innerHTML = "Order tracking isn't available right now. For an update on order " + esc(reference) +
              ', <a href="' + esc(waUrl(intl, "Hello Oasis Still Waters, could I have an update on my order " + reference + "?")) +
              '" target="_blank" rel="noopener">message us on WhatsApp</a> or call your branch.';
          } else {
            status.textContent = err.message;
          }
          status.className = "form-status error";
        });
    });
  }

  function trackResultHTML(o) {
    var stopped = o.status === "cancelled" || o.status === "rejected";
    var steps = (o.delivery_method === "collection"
      ? STEPS.filter(function (s) { return s !== "out_for_delivery"; })
      : STEPS);
    var idx = steps.indexOf(o.status);
    var stepper = stopped
      ? '<p class="track-stopped">This order was <strong>' + esc(o.status_label.toLowerCase()) + "</strong>. Please call or WhatsApp us if you have questions.</p>"
      : '<ol class="track-steps">' + steps.map(function (s, i) {
          var label = s === "delivered" && o.delivery_method === "collection" ? "Collected" : STEP_LABELS[s];
          return '<li class="' + (i < idx ? "is-done" : i === idx ? "is-current" : "") + '"' + (i === idx ? ' aria-current="step"' : "") + "><span></span>" + esc(label) + "</li>";
        }).join("") + "</ol>";
    return (
      '<div class="form-card track-card">' +
      '<div class="track-head"><div><p class="confirm-ref-label">Order</p><p class="track-ref">' + esc(o.reference) + "</p></div>" +
      '<span class="status-pill status-pill--' + esc(o.status) + '">' + esc(o.status_label) + "</span></div>" +
      stepper +
      '<p class="muted">Placed ' + esc(new Date(o.created_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })) + "</p>" +
      orderSummaryHTML(o) +
      "</div>"
    );
  }

  document.addEventListener("DOMContentLoaded", function () {
    if (!API) return;
    initCheckout();
    initConfirmation();
    initTrack();
  });
})();
