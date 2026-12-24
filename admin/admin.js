/**
 * OASIS STILL WATERS — ADMIN DASHBOARD
 * Single-page app (hash routes) on top of /api/admin/*.
 * Every write sends the session's CSRF token; the server re-checks
 * the user's role on every request, so hiding a menu item here is only
 * a convenience, never the security boundary.
 */
(function () {
  "use strict";

  /* ================================================================
     core helpers
     ================================================================ */
  var state = { user: null, csrf: "", statuses: [], categories: null, dirty: false };
  var view = document.getElementById("view");
  var titleEl = document.getElementById("page-title");

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function kes(n) { return n == null ? "On request" : "KES " + Number(n).toLocaleString("en-KE"); }
  function money(n, pending) {
    if (pending && !n) return "To be confirmed";
    return kes(n) + (pending ? " + TBC" : "");
  }
  function dt(iso, opts) {
    if (!iso) return "—";
    return new Date(iso).toLocaleString("en-GB", opts || { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  }
  function d(iso) { return dt(iso, { day: "numeric", month: "short", year: "numeric" }); }
  function isAdmin() { return state.user && state.user.role === "admin"; }
  function $(sel, root) { return (root || view).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || view).querySelectorAll(sel)); }

  function api(method, url, body, isForm) {
    var opts = { method: method, credentials: "same-origin", headers: { Accept: "application/json" } };
    if (method !== "GET") opts.headers["X-CSRF-Token"] = state.csrf;
    if (isForm) opts.body = body;
    else if (body !== undefined) {
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(body);
    }
    return fetch(url, opts).then(function (res) {
      if (res.status === 401) {
        location.href = "/admin/login.html?next=" + encodeURIComponent(location.hash || "");
        return new Promise(function () {});
      }
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) {
          var e = new Error(data.error || "Request failed (" + res.status + ").");
          e.status = res.status;
          e.fields = data.fields || {};
          throw e;
        }
        return data;
      });
    }, function () {
      throw new Error("Can't reach the server. Check your connection and try again.");
    });
  }

  var toastTimer;
  function toast(msg, isError) {
    var t = document.getElementById("toast");
    t.textContent = msg;
    t.className = "toast" + (isError ? " is-error" : "");
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, isError ? 6000 : 3000);
  }
  function fail(e) { toast(e.message || "Something went wrong.", true); }

  function setTitle(t) {
    titleEl.textContent = t;
    document.title = t + " | Oasis Admin";
  }
  function loading() { view.innerHTML = '<div class="empty"><div class="spin" style="margin:0 auto"></div></div>'; }
  function errorView(e) {
    view.innerHTML = '<div class="card"><p class="alert alert--error">' + esc(e.message) + '</p><button class="b b--ghost" data-retry>Try again</button></div>';
    $("[data-retry]").addEventListener("click", route);
  }
  function pill(cls, label) { return '<span class="pill pill--' + esc(cls) + '">' + esc(label) + "</span>"; }
  function pager(p, onPage) {
    if (!p.pages || p.pages <= 1) return "";
    setTimeout(function () {
      $all("[data-page]").forEach(function (b) {
        b.addEventListener("click", function () { onPage(parseInt(b.getAttribute("data-page"), 10)); });
      });
    });
    return '<div class="pager"><span>Page ' + p.page + " of " + p.pages + " · " + p.total + ' total</span><div class="b-row">' +
      '<button class="b b--ghost b--sm" data-page="' + (p.page - 1) + '"' + (p.page <= 1 ? " disabled" : "") + ">← Previous</button>" +
      '<button class="b b--ghost b--sm" data-page="' + (p.page + 1) + '"' + (p.page >= p.pages ? " disabled" : "") + ">Next →</button></div></div>";
  }
  function qs(obj) {
    var out = [];
    Object.keys(obj).forEach(function (k) {
      if (obj[k] !== "" && obj[k] != null) out.push(encodeURIComponent(k) + "=" + encodeURIComponent(obj[k]));
    });
    return out.length ? "?" + out.join("&") : "";
  }
  function uploadImage(file) {
    var fd = new FormData();
    fd.append("image", file);
    return api("POST", "/api/admin/uploads", fd, true);
  }
  function pickFile(cb) {
    var input = document.createElement("input");
    input.type = "file";
    input.accept = "image/jpeg,image/png,image/webp,image/gif";
    input.addEventListener("change", function () { if (input.files[0]) cb(input.files[0]); });
    input.click();
  }
  function confirmLeave() {
    return !state.dirty || window.confirm("You have unsaved changes. Leave without saving?");
  }

  /* ================================================================
     router
     ================================================================ */
  var routes = [
    [/^#\/dashboard$/, dashboard, "dashboard"],
    [/^#\/orders$/, orders, "orders"],
    [/^#\/orders\/(\d+)$/, orderDetail, "orders"],
    [/^#\/products$/, products, "products"],
    [/^#\/products\/(new|\d+)$/, productForm, "products"],
    [/^#\/blog$/, function () { blogList(false); }, "blog"],
    [/^#\/blog\/deleted$/, function () { blogList(true); }, "blog-deleted"],
    [/^#\/blog\/categories$/, categories, "blog-categories"],
    [/^#\/blog\/new$/, function () { blogEditor(null); }, "blog-new"],
    [/^#\/blog\/(\d+)$/, function (id) { blogEditor(id); }, "blog"],
    [/^#\/settings$/, settings, "settings"],
  ];
  var lastHash = location.hash;

  function route() {
    var hash = location.hash || (isAdmin() ? "#/dashboard" : "#/blog");
    if (hash === "#/dashboard" && !isAdmin()) hash = "#/blog";
    var path = hash.split("?")[0];
    for (var i = 0; i < routes.length; i++) {
      var m = path.match(routes[i][0]);
      if (m) {
        state.dirty = false;
        $all("[data-nav]", document).forEach(function (a) {
          a.classList.toggle("is-active", a.getAttribute("data-nav") === routes[i][2]);
        });
        document.getElementById("side").classList.remove("is-open");
        window.scrollTo(0, 0);
        routes[i][1](m[1]);
        view.focus({ preventScroll: true });
        lastHash = hash;
        return;
      }
    }
    location.hash = isAdmin() ? "#/dashboard" : "#/blog";
  }
  window.addEventListener("hashchange", function () {
    if (state.dirty && !window.confirm("You have unsaved changes. Leave without saving?")) {
      history.replaceState(null, "", lastHash);
      return;
    }
    state.dirty = false;
    route();
  });
  window.addEventListener("beforeunload", function (e) {
    if (state.dirty) { e.preventDefault(); e.returnValue = ""; }
  });

  /* ================================================================
     DASHBOARD
     ================================================================ */
  function dashboard() {
    setTitle("Dashboard");
    loading();
    api("GET", "/api/admin/dashboard").then(function (data) {
      var o = data.orders, b = data.blog;
      view.innerHTML =
        '<div class="stats">' +
        stat("Total orders", o.total, "", "#/orders") +
        stat("Pending", o.pending, "Waiting for a call", "#/orders?status=pending", true) +
        stat("Confirmed", o.confirmed, o.in_progress + " in progress overall", "#/orders?status=confirmed") +
        stat("Completed", o.completed, "Delivered / collected", "#/orders?status=delivered") +
        stat("Cancelled", o.cancelled, o.rejected + " rejected", "#/orders?status=cancelled") +
        stat("Order value", kes(o.order_value), "Placed orders — not money received" + (o.price_pending ? "; " + o.price_pending + " with prices TBC" : "")) +
        "</div>" +
        '<div class="grid grid-3">' +
        '<section class="card"><div class="card-head"><h2>Latest orders</h2><a href="#/orders" class="b b--ghost b--sm">All orders</a></div>' +
        (data.recent_orders.length
          ? '<div class="table-wrap"><table class="t"><thead><tr><th>Reference</th><th>Customer</th><th>Status</th><th class="num">Total</th></tr></thead><tbody>' +
            data.recent_orders.map(function (r) {
              return '<tr class="is-link" data-href="#/orders/' + r.id + '"><td class="t-strong">' + esc(r.order_reference) + '<br><span class="muted small">' + esc(dt(r.created_at)) + "</span></td><td>" + esc(r.customer_name) + "</td><td>" + pill(r.status, r.status_label) + '</td><td class="num">' + esc(money(r.total, r.price_pending)) + "</td></tr>";
            }).join("") + "</tbody></table></div>"
          : '<div class="empty"><strong>No orders yet</strong>Orders placed on the website appear here.</div>') +
        "</section>" +
        '<section class="card"><div class="card-head"><h2>Blog</h2><a href="#/blog/new" class="b b--gold b--sm">New article</a></div>' +
        '<div class="stats" style="grid-template-columns:repeat(3,minmax(0,1fr));margin-bottom:14px">' +
        stat("Articles", b.total, "", "#/blog") + stat("Published", b.published, "", "#/blog?status=published") + stat("Drafts", b.drafts, "", "#/blog?status=draft") +
        "</div><h3>Recently updated</h3>" + recentPosts(b.recent) + "</section></div>";
      bindRowLinks();
    }, errorView);
  }
  function stat(label, value, sub, href, accent) {
    var tag = href ? "a" : "div";
    return "<" + tag + ' class="stat' + (accent ? " stat--accent" : "") + '"' + (href ? ' href="' + href + '"' : "") + "><span>" + esc(label) + "</span><strong>" + esc(value) + "</strong>" + (sub ? "<small>" + esc(sub) + "</small>" : "") + "</" + tag + ">";
  }
  function recentPosts(list) {
    if (!list.length) return '<p class="muted">No articles yet.</p>';
    return '<ul style="list-style:none;padding:0;margin:0">' + list.map(function (p) {
      return '<li style="padding:8px 0;border-bottom:1px solid var(--line-2)"><a href="#/blog/' + p.id + '">' + esc(p.title) + "</a> " + pill(p.status, p.status === "published" ? "Published" : "Draft") + '<br><span class="muted small">Updated ' + esc(dt(p.updated_at)) + "</span></li>";
    }).join("") + "</ul>";
  }
  function bindRowLinks() {
    $all("tr[data-href]").forEach(function (tr) {
      tr.addEventListener("click", function (e) {
        if (e.target.closest("a,button,input,select")) return;
        location.hash = tr.getAttribute("data-href");
      });
    });
  }

  function hashParams() {
    var q = (location.hash.split("?")[1] || "");
    return new URLSearchParams(q);
  }

  /* ================================================================
     ORDERS
     ================================================================ */
  var orderFilters = { q: "", status: "", from: "", to: "", page: 1 };

  function orders() {
    setTitle("Orders");
    var hp = hashParams();
    if (hp.get("status") !== null) orderFilters = { q: "", status: hp.get("status"), from: "", to: "", page: 1 };
    view.innerHTML =
      '<form class="filters card" id="of" style="padding:16px">' +
      '<label class="f f--grow"><span>Search</span><input type="search" name="q" placeholder="Reference, customer name or phone" value="' + esc(orderFilters.q) + '"></label>' +
      '<label class="f"><span>Status</span><select name="status"><option value="">All statuses</option></select></label>' +
      '<label class="f"><span>From</span><input type="date" name="from" value="' + esc(orderFilters.from) + '"></label>' +
      '<label class="f"><span>To</span><input type="date" name="to" value="' + esc(orderFilters.to) + '"></label>' +
      '<div class="b-row"><button class="b b--primary">Apply</button><button type="button" class="b b--ghost" data-reset>Reset</button></div>' +
      "</form><div id=\"ol\"></div>";
    var form = $("#of");
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      orderFilters = { q: form.q.value.trim(), status: form.status.value, from: form.from.value, to: form.to.value, page: 1 };
      loadOrders();
    });
    $("[data-reset]").addEventListener("click", function () {
      orderFilters = { q: "", status: "", from: "", to: "", page: 1 };
      form.reset();
      form.q.value = ""; form.from.value = ""; form.to.value = "";
      loadOrders();
    });
    loadOrders();
  }

  function loadOrders() {
    var box = $("#ol");
    box.innerHTML = '<div class="empty"><div class="spin" style="margin:0 auto"></div></div>';
    api("GET", "/api/admin/orders" + qs(orderFilters)).then(function (data) {
      state.statuses = data.statuses;
      var sel = $("#of").status;
      if (sel.options.length === 1) {
        data.statuses.forEach(function (s) { sel.add(new Option(s.label, s.value)); });
      }
      sel.value = orderFilters.status;
      if (!data.orders.length) {
        box.innerHTML = '<div class="card empty"><strong>No orders found</strong>' + (orderFilters.q || orderFilters.status || orderFilters.from || orderFilters.to ? "Try different filters." : "Orders placed on the website will appear here.") + "</div>";
        return;
      }
      box.innerHTML = '<div class="table-wrap"><table class="t"><thead><tr><th>Reference</th><th>Placed</th><th>Customer</th><th>Delivery</th><th class="num">Items</th><th class="num">Total</th><th>Status</th></tr></thead><tbody>' +
        data.orders.map(function (o) {
          return '<tr class="is-link" data-href="#/orders/' + o.id + '"><td class="t-strong"><a href="#/orders/' + o.id + '">' + esc(o.order_reference) + "</a></td>" +
            "<td>" + esc(dt(o.created_at)) + "</td>" +
            "<td>" + esc(o.customer_name) + '<br><span class="muted small">' + esc(o.customer_phone_display) + "</span></td>" +
            "<td>" + (o.delivery_method === "delivery" ? "Delivery" + (o.delivery_location ? '<br><span class="muted small">' + esc(o.delivery_location) + "</span>" : "") : "Collection" + (o.preferred_branch ? '<br><span class="muted small">' + esc(o.preferred_branch) + "</span>" : "")) + "</td>" +
            '<td class="num">' + (o.item_count || 0) + '</td><td class="num">' + esc(money(o.total, o.price_pending)) + "</td><td>" + pill(o.status, o.status_label) + "</td></tr>";
        }).join("") + "</tbody></table></div>" +
        pager(data, function (p) { orderFilters.page = p; loadOrders(); });
      bindRowLinks();
    }, function (e) { box.innerHTML = '<p class="alert alert--error">' + esc(e.message) + "</p>"; });
  }

  function orderDetail(id) {
    setTitle("Order");
    loading();
    api("GET", "/api/admin/orders/" + id).then(function (data) { renderOrder(data.order, data.statuses); }, errorView);
  }

  function renderOrder(o, statuses) {
    setTitle("Order " + o.order_reference);
    var waNumber = o.customer_phone;
    var waText = "Hello " + o.customer_name.split(" ")[0] + ", this is Oasis Still Waters about your order " + o.order_reference + ".";
    var terminal = o.status === "rejected" || o.status === "cancelled" || o.status === "delivered";
    view.innerHTML =
      '<a href="#/orders" class="back no-print">← All orders</a>' +
      '<div class="print-only"><h2>Oasis Still Waters Ltd — Order ' + esc(o.order_reference) + "</h2><p>Printed " + esc(dt(new Date().toISOString())) + "</p></div>" +
      '<div class="card"><div class="card-head"><div><h2 style="font-size:1.3rem">' + esc(o.order_reference) + " " + pill(o.status, o.status_label) + '</h2><span class="muted">Placed ' + esc(dt(o.created_at)) + " · last updated " + esc(dt(o.updated_at)) + "</span></div>" +
      '<div class="b-row no-print">' +
      (o.status === "pending" ? '<button class="b b--ok" data-quick="confirmed">Confirm order</button><button class="b b--danger" data-quick="rejected">Reject</button>' : "") +
      '<button class="b b--ghost" data-print>Print</button></div></div>' +
      '<p class="alert alert--warn" style="margin:0">Not paid online. Confirm availability, delivery and payment with the customer.' + (o.price_pending ? " Some items have no set price — agree the final amount on the call." : "") + "</p></div>" +
      '<div class="grid grid-3" style="margin-top:18px"><div>' +
      '<section class="card"><h2>Items</h2><div class="table-wrap"><table class="t"><thead><tr><th>Product</th><th class="num">Unit price</th><th class="num">Qty</th><th class="num">Line total</th></tr></thead><tbody>' +
      o.items.map(function (i) {
        return "<tr><td class=\"t-strong\">" + esc(i.product_name) + (i.product_size ? ' <span class="muted small">' + esc(i.product_size) + "</span>" : "") + '</td><td class="num">' + esc(kes(i.unit_price)) + '</td><td class="num">' + i.quantity + '</td><td class="num">' + esc(kes(i.line_total)) + "</td></tr>";
      }).join("") +
      '</tbody><tfoot><tr><td colspan="3">Subtotal</td><td class="num">' + esc(money(o.subtotal, o.price_pending)) + "</td></tr>" +
      '<tr><td colspan="3">' + (o.delivery_method === "delivery" ? "Delivery fee" : "Branch collection") + '</td><td class="num">' + esc(kes(o.delivery_fee)) + "</td></tr>" +
      '<tr><td colspan="3" class="t-strong">Order total</td><td class="num t-strong">' + esc(money(o.total, o.price_pending)) + "</td></tr></tfoot></table></div></section>" +
      '<section class="card"><h2>Customer &amp; delivery</h2><dl class="kv">' +
      "<dt>Name</dt><dd>" + esc(o.customer_name) + "</dd>" +
      '<dt>Phone</dt><dd><a href="tel:+' + esc(o.customer_phone) + '">' + esc(o.customer_phone_display) + '</a> · <a class="no-print" href="https://wa.me/' + esc(waNumber) + "?text=" + encodeURIComponent(waText) + '" target="_blank" rel="noopener">WhatsApp</a></dd>' +
      "<dt>Email</dt><dd>" + (o.customer_email ? '<a href="mailto:' + esc(o.customer_email) + '">' + esc(o.customer_email) + "</a>" : "—") + "</dd>" +
      "<dt>Method</dt><dd>" + (o.delivery_method === "delivery" ? "Home / business delivery" : "Branch collection") + "</dd>" +
      "<dt>Branch</dt><dd>" + esc(o.preferred_branch || "—") + "</dd>" +
      (o.delivery_method === "delivery" ? "<dt>Area</dt><dd>" + esc(o.delivery_location || "—") + "</dd><dt>Address</dt><dd style=\"white-space:pre-line\">" + esc(o.delivery_address || "—") + "</dd>" : "") +
      '<dt>Customer notes</dt><dd style="white-space:pre-line">' + esc(o.order_notes || "—") + "</dd>" +
      "</dl></section></div><div>" +
      '<section class="card no-print"><h2>Update status</h2><form id="sf"><label class="f"><span>New status</span><select name="status">' +
      statuses.map(function (s) { return '<option value="' + s.value + '"' + (s.value === o.status ? " selected" : "") + ">" + esc(s.label) + "</option>"; }).join("") +
      '</select></label><label class="f"><span>Note <small>(optional, internal)</small></span><input type="text" name="note" maxlength="500" placeholder="e.g. Called customer, delivering at 3pm"></label>' +
      (terminal ? '<p class="alert alert--info">This order is ' + esc(o.status_label.toLowerCase()) + ". Change it only to correct a mistake.</p>" : "") +
      '<button class="b b--primary b--block">Save status</button></form></section>' +
      '<section class="card"><h2>Internal notes</h2><form id="nf"><label class="f"><span class="print-only">Notes</span><textarea name="admin_notes" maxlength="4000" placeholder="Only staff can see these notes">' + esc(o.admin_notes || "") + '</textarea></label><button class="b b--ghost b--block no-print">Save notes</button></form></section>' +
      '<section class="card"><h2>History</h2><ul class="timeline">' +
      o.history.map(function (h) {
        return "<li><strong>" + esc(h.to_label) + "</strong>" + (h.from_label ? ' <span class="muted">from ' + esc(h.from_label) + "</span>" : "") + '<br><span class="muted small">' + esc(dt(h.created_at)) + (h.changed_by ? " · " + esc(h.changed_by) : "") + "</span>" + (h.note ? "<br>" + esc(h.note) : "") + "</li>";
      }).join("") + "</ul></section></div></div>";

    $("[data-print]").addEventListener("click", function () { window.print(); });
    $all("[data-quick]").forEach(function (b) {
      b.addEventListener("click", function () {
        var to = b.getAttribute("data-quick");
        var note = "";
        if (to === "rejected") {
          note = window.prompt("Reject this order? Add a reason for the record (optional):", "");
          if (note === null) return;
        }
        setStatus(o.id, to, note || (to === "confirmed" ? "Confirmed with customer" : ""));
      });
    });
    $("#sf").addEventListener("submit", function (e) {
      e.preventDefault();
      var f = e.target;
      if (f.status.value === o.status && !f.note.value) return toast("Choose a different status.");
      setStatus(o.id, f.status.value, f.note.value.trim());
    });
    $("#nf").addEventListener("submit", function (e) {
      e.preventDefault();
      var btn = e.target.querySelector("button");
      btn.disabled = true;
      api("PATCH", "/api/admin/orders/" + o.id + "/notes", { admin_notes: e.target.admin_notes.value }).then(function () {
        btn.disabled = false;
        toast("Notes saved.");
      }, function (err) { btn.disabled = false; fail(err); });
    });
  }

  function setStatus(id, status, note) {
    var body = { status: status };
    if (note) body.note = note;
    api("PATCH", "/api/admin/orders/" + id + "/status", body).then(function (data) {
      toast("Status updated to " + data.order.status_label + ".");
      renderOrder(data.order, state.statuses.length ? state.statuses : [
        { value: "pending", label: "Pending" }, { value: "confirmed", label: "Confirmed" }, { value: "processing", label: "Processing" },
        { value: "ready_for_dispatch", label: "Ready for Dispatch" }, { value: "out_for_delivery", label: "Out for Delivery" },
        { value: "delivered", label: "Delivered" }, { value: "cancelled", label: "Cancelled" }, { value: "rejected", label: "Rejected" },
      ]);
      refreshPending();
    }, fail);
  }

  function refreshPending() {
    if (!isAdmin()) return;
    api("GET", "/api/admin/orders?status=pending&limit=5").then(function (d2) {
      var el = document.getElementById("pending-count");
      el.textContent = d2.total;
      el.hidden = !d2.total;
    }, function () {});
  }

  /* ================================================================
     PRODUCTS
     ================================================================ */
  var AVAIL = { in_stock: "In stock", limited: "Limited stock", out_of_stock: "Out of stock" };

  function products() {
    setTitle("Products");
    loading();
    api("GET", "/api/admin/products").then(function (data) {
      var noPrice = data.products.filter(function (p) { return p.price == null && p.status === "active"; }).length;
      view.innerHTML =
        '<div class="card-head"><p class="muted" style="margin:0">Prices here are what customers see and what orders are calculated with. Leave a price empty to show “Price on request”.</p><a class="b b--gold" href="#/products/new">Add product</a></div>' +
        (noPrice ? '<p class="alert alert--warn">' + noPrice + " active product" + (noPrice > 1 ? "s have" : " has") + " no price yet — customers see “Price on request”.</p>" : "") +
        '<div class="table-wrap"><table class="t"><thead><tr><th></th><th>Product</th><th>Category</th><th class="num">Price</th><th>Availability</th><th>Status</th><th></th></tr></thead><tbody>' +
        data.products.map(function (p) {
          return '<tr class="is-link" data-href="#/products/' + p.id + '"><td><img class="thumb" src="' + esc(imgUrl(p.image)) + '" alt=""></td><td class="t-strong">' + esc(p.name) + '<br><span class="muted small">' + esc(p.size) + "</span></td><td>" + esc(p.category) + '</td><td class="num">' + esc(kes(p.price)) + "</td><td>" + pill(p.availability, AVAIL[p.availability]) + "</td><td>" + pill(p.status, p.status === "active" ? "Active" : "Inactive") + '</td><td><a class="b b--ghost b--sm" href="#/products/' + p.id + '">Edit</a></td></tr>';
        }).join("") + "</tbody></table></div>";
      bindRowLinks();
    }, errorView);
  }
  function imgUrl(p) { return !p ? "/images/logo.png" : /^(https?:|\/)/.test(p) ? p : "/" + p; }

  function productForm(id) {
    var isNew = id === "new";
    setTitle(isNew ? "Add product" : "Edit product");
    loading();
    (isNew ? Promise.resolve({ products: [] }) : api("GET", "/api/admin/products")).then(function (data) {
      var p = isNew ? { name: "", slug: "", category: "", size: "", description: "", image: "", price: null, availability: "in_stock", status: "active", sort_order: "" }
        : data.products.filter(function (x) { return String(x.id) === String(id); })[0];
      if (!p) throw new Error("Product not found.");
      var cats = {};
      data.products.forEach(function (x) { if (x.category) cats[x.category] = 1; });
      view.innerHTML =
        '<a href="#/products" class="back">← All products</a>' +
        '<form class="grid grid-3" id="pf" novalidate><section class="card">' +
        '<label class="f"><span>Product name *</span><input type="text" name="name" required maxlength="80" value="' + esc(p.name) + '"></label>' +
        '<div class="f-row"><label class="f"><span>Size</span><input type="text" name="size" maxlength="40" placeholder="e.g. 500ml, 20L" value="' + esc(p.size) + '"></label>' +
        '<label class="f"><span>Category</span><input type="text" name="category" maxlength="80" list="cats" value="' + esc(p.category) + '"><datalist id="cats">' + Object.keys(cats).map(function (c) { return '<option value="' + esc(c) + '">'; }).join("") + "</datalist></label></div>" +
        '<label class="f"><span>Description</span><textarea name="description" maxlength="600">' + esc(p.description) + "</textarea></label>" +
        '<div class="f-row"><label class="f"><span>Price (KES)</span><input type="number" name="price" min="0" step="1" inputmode="numeric" placeholder="Leave empty = price on request" value="' + (p.price == null ? "" : p.price) + '"><small>Whole shillings, per unit as sold (e.g. per bale or bottle).</small></label>' +
        '<label class="f"><span>Availability</span><select name="availability">' + Object.keys(AVAIL).map(function (k) { return '<option value="' + k + '"' + (p.availability === k ? " selected" : "") + ">" + AVAIL[k] + "</option>"; }).join("") + "</select></label></div>" +
        '<div class="f-row"><label class="f"><span>Status</span><select name="status"><option value="active"' + (p.status === "active" ? " selected" : "") + '>Active — shown on the website</option><option value="inactive"' + (p.status === "inactive" ? " selected" : "") + '>Inactive — hidden</option></select></label>' +
        '<label class="f"><span>Display order</span><input type="number" name="sort_order" min="0" step="10" value="' + esc(p.sort_order) + '"><small>Lower numbers show first.</small></label></div>' +
        '<label class="f"><span>URL name</span><input type="text" name="slug" maxlength="80" value="' + esc(p.slug) + '" placeholder="made from the name if empty"><small>Changing this empties customers\' saved carts for this product.</small></label>' +
        '<p class="field-err" id="pf-err"></p><div class="b-row"><button class="b b--primary">' + (isNew ? "Create product" : "Save changes") + '</button><a class="b b--ghost" href="#/products">Cancel</a></div>' +
        "</section>" +
        '<section class="card"><h2>Product photo</h2><div class="img-drop"><img id="pimg" src="' + esc(imgUrl(p.image)) + '" alt=""><button type="button" class="b b--ghost b--sm" data-upload>Upload new photo</button><p class="muted small">JPG, PNG or WebP up to 5 MB. Use a real photo of the product.</p></div><input type="hidden" name="image" value="' + esc(p.image) + '"></section></form>';
      var form = $("#pf");
      form.addEventListener("input", function () { state.dirty = true; });
      $("[data-upload]").addEventListener("click", function () {
        pickFile(function (file) {
          toast("Uploading…");
          uploadImage(file).then(function (r) {
            form.image.value = r.url;
            $("#pimg").src = r.url;
            state.dirty = true;
            toast("Photo uploaded — save to apply it.");
          }, fail);
        });
      });
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var body = {
          name: form.name.value.trim(),
          size: form.size.value.trim(),
          category: form.category.value.trim(),
          description: form.description.value.trim(),
          price: form.price.value === "" ? null : Math.round(Number(form.price.value)),
          availability: form.availability.value,
          status: form.status.value,
          image: form.image.value,
        };
        if (form.slug.value.trim()) body.slug = form.slug.value.trim();
        if (form.sort_order.value !== "") body.sort_order = parseInt(form.sort_order.value, 10);
        if (!body.name) { $("#pf-err").textContent = "Enter a product name."; return; }
        if (body.price != null && (isNaN(body.price) || body.price < 0)) { $("#pf-err").textContent = "Price must be a positive whole number."; return; }
        var btn = form.querySelector("button.b--primary");
        btn.disabled = true;
        api(isNew ? "POST" : "PUT", "/api/admin/products" + (isNew ? "" : "/" + p.id), body).then(function () {
          state.dirty = false;
          toast(isNew ? "Product created." : "Product saved.");
          location.hash = "#/products";
        }, function (err) {
          btn.disabled = false;
          $("#pf-err").textContent = err.message;
        });
      });
    }).catch(errorView);
  }

  /* ================================================================
     BLOG — list, deleted list
     ================================================================ */
  var blogFilters = { q: "", status: "", category: "", page: 1 };

  function loadCategories(force) {
    if (state.categories && !force) return Promise.resolve(state.categories);
    return api("GET", "/api/admin/blog/categories").then(function (d2) { state.categories = d2.categories; return d2.categories; });
  }

  function blogList(deleted) {
    setTitle(deleted ? "Deleted articles" : "All articles");
    var hp = hashParams();
    if (!deleted && hp.get("status") !== null) blogFilters = { q: "", status: hp.get("status"), category: "", page: 1 };
    view.innerHTML =
      (deleted
        ? '<p class="alert alert--info">Deleted articles are hidden from the website. ' + (isAdmin() ? "Restoring one brings it back as a draft." : "Ask an administrator to restore one.") + "</p>"
        : "") +
      '<form class="filters card" id="bf" style="padding:16px">' +
      '<label class="f f--grow"><span>Search</span><input type="search" name="q" placeholder="Title, excerpt or tag" value="' + esc(blogFilters.q) + '"></label>' +
      (deleted ? "" : '<label class="f"><span>Status</span><select name="status"><option value="">All</option><option value="published">Published</option><option value="draft">Drafts</option></select></label>') +
      '<label class="f"><span>Category</span><select name="category"><option value="">All categories</option></select></label>' +
      '<div class="b-row"><button class="b b--primary">Apply</button>' + (deleted ? "" : '<a class="b b--gold" href="#/blog/new">New article</a>') + "</div></form><div id=\"bl\"></div>";
    var form = $("#bf");
    if (form.status) form.status.value = blogFilters.status;
    loadCategories().then(function (cats) {
      cats.forEach(function (c) { form.category.add(new Option(c.name, c.id)); });
      form.category.value = blogFilters.category;
    }, function () {});
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      blogFilters = { q: form.q.value.trim(), status: form.status ? form.status.value : "", category: form.category.value, page: 1 };
      loadPosts(deleted);
    });
    loadPosts(deleted);
  }

  function loadPosts(deleted) {
    var box = $("#bl");
    box.innerHTML = '<div class="empty"><div class="spin" style="margin:0 auto"></div></div>';
    var params = { q: blogFilters.q, category: blogFilters.category, page: blogFilters.page };
    if (deleted) params.deleted = 1; else params.status = blogFilters.status;
    api("GET", "/api/admin/blog" + qs(params)).then(function (data) {
      if (!data.posts.length) {
        box.innerHTML = '<div class="card empty"><strong>' + (deleted ? "No deleted articles" : "No articles found") + "</strong>" + (deleted ? "" : '<a class="b b--gold" style="margin-top:12px" href="#/blog/new">Write an article</a>') + "</div>";
        return;
      }
      box.innerHTML = '<div class="table-wrap"><table class="t"><thead><tr><th>Title</th><th>Status</th><th>Category</th><th>' + (deleted ? "Deleted" : "Published") + "</th><th>Updated</th><th></th></tr></thead><tbody>" +
        data.posts.map(function (p) {
          var actions = deleted
            ? (isAdmin() ? '<button class="b b--ghost b--sm" data-restore="' + p.id + '">Restore</button>' : "")
            : '<a class="b b--ghost b--sm" href="#/blog/' + p.id + '">Edit</a> ' +
              '<a class="b b--ghost b--sm" href="/api/admin/blog/' + p.id + '/preview" target="_blank" rel="noopener">Preview</a> ' +
              (p.status === "published"
                ? '<button class="b b--ghost b--sm" data-pub="' + p.id + '" data-to="0">Unpublish</button> '
                : '<button class="b b--ghost b--sm" data-pub="' + p.id + '" data-to="1">Publish</button> ') +
              '<button class="b b--danger b--sm" data-del="' + p.id + '" data-title="' + esc(p.title) + '">Delete</button>';
          return "<tr" + (deleted ? "" : ' class="is-link" data-href="#/blog/' + p.id + '"') + '><td class="t-strong">' + esc(p.title) + (p.status === "published" && !deleted ? '<br><a class="small" href="/blog/' + esc(p.slug) + '" target="_blank" rel="noopener">/blog/' + esc(p.slug) + "</a>" : "") + "</td>" +
            "<td>" + (deleted ? pill("deleted", "Deleted") : pill(p.status, p.status === "published" ? (new Date(p.published_at) > new Date() ? "Scheduled" : "Published") : "Draft")) + "</td>" +
            "<td>" + esc(p.category ? p.category.name : "—") + "</td>" +
            "<td>" + esc(deleted ? d(p.deleted_at) : p.status === "published" ? d(p.published_at) : "—") + "</td>" +
            "<td>" + esc(dt(p.updated_at)) + '</td><td><div class="b-row" style="flex-wrap:nowrap">' + actions + "</div></td></tr>";
        }).join("") + "</tbody></table></div>" + pager(data, function (pg) { blogFilters.page = pg; loadPosts(deleted); });
      bindRowLinks();
      $all("[data-pub]").forEach(function (b) {
        b.addEventListener("click", function () {
          var publish = b.getAttribute("data-to") === "1";
          api("PATCH", "/api/admin/blog/" + b.getAttribute("data-pub") + "/publish", { published: publish }).then(function () {
            toast(publish ? "Article published." : "Article unpublished — it's now a draft.");
            loadPosts(false);
          }, fail);
        });
      });
      $all("[data-del]").forEach(function (b) {
        b.addEventListener("click", function () {
          if (!window.confirm('Delete "' + b.getAttribute("data-title") + '"? It will be removed from the website. An administrator can restore it later.')) return;
          api("DELETE", "/api/admin/blog/" + b.getAttribute("data-del")).then(function () {
            toast("Article deleted.");
            loadPosts(false);
          }, fail);
        });
      });
      $all("[data-restore]").forEach(function (b) {
        b.addEventListener("click", function () {
          api("PATCH", "/api/admin/blog/" + b.getAttribute("data-restore") + "/restore").then(function () {
            toast("Article restored as a draft.");
            loadPosts(true);
          }, fail);
        });
      });
    }, function (e) { box.innerHTML = '<p class="alert alert--error">' + esc(e.message) + "</p>"; });
  }

  /* ================================================================
     BLOG — editor
     ================================================================ */
  function toLocalInput(iso) {
    if (!iso) return "";
    var dd = new Date(iso);
    var pad = function (n) { return ("0" + n).slice(-2); };
    return dd.getFullYear() + "-" + pad(dd.getMonth() + 1) + "-" + pad(dd.getDate()) + "T" + pad(dd.getHours()) + ":" + pad(dd.getMinutes());
  }
  function slugify(s) {
    return String(s || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
  }

  function blogEditor(id) {
    setTitle(id ? "Edit article" : "Create article");
    loading();
    Promise.all([id ? api("GET", "/api/admin/blog/" + id) : Promise.resolve({ post: null }), loadCategories(true)]).then(function (res) {
      var p = res[0].post || {
        title: "", slug: "", excerpt: "", content: "", featured_image: null, featured_image_alt: "", featured_image_caption: "",
        category_id: null, tags: [], author_name: state.user.display_name, meta_title: "", meta_description: "", status: "draft", published_at: null,
      };
      if (p.deleted_at) {
        view.innerHTML = '<div class="card"><p class="alert alert--warn">This article is deleted.</p><a class="b b--ghost" href="#/blog/deleted">Go to deleted articles</a></div>';
        return;
      }
      var cats = res[1];
      var slugTouched = !!id;
      view.innerHTML =
        '<a href="#/blog" class="back">← All articles</a>' +
        '<form class="editor-grid" id="ef" novalidate><div>' +
        '<section class="card">' +
        '<label class="f"><span>Title *</span><input class="title-input" type="text" name="title" maxlength="160" required value="' + esc(p.title) + '" placeholder="Article title"></label>' +
        '<div class="slug-row"><span>oasisstillwaters.co.ke/blog/</span><input type="text" name="slug" maxlength="90" value="' + esc(p.slug) + '" aria-label="URL slug"></div>' +
        '<label class="f"><span>Short description / excerpt</span><textarea name="excerpt" maxlength="400" rows="2" placeholder="One or two sentences shown on the blog listing. Left empty, the start of the article is used.">' + esc(p.excerpt) + '</textarea><span class="counter" data-count="excerpt" data-max="400"></span></label>' +
        '<div class="f"><span>Article content</span><div id="editor"></div></div>' +
        "</section>" +
        '<section class="card"><h2>Search engines &amp; sharing</h2>' +
        '<label class="f"><span>SEO title</span><input type="text" name="meta_title" maxlength="70" value="' + esc(p.meta_title || "") + '" placeholder="Defaults to the article title"><span class="counter" data-count="meta_title" data-max="60"></span></label>' +
        '<label class="f"><span>SEO description</span><textarea name="meta_description" maxlength="170" rows="2" placeholder="Defaults to the excerpt">' + esc(p.meta_description || "") + '</textarea><span class="counter" data-count="meta_description" data-max="160"></span></label>' +
        "</section></div>" +
        '<aside class="editor-side"><section class="card">' +
        '<div class="card-head"><h2>Publish</h2>' + pill(p.status, p.status === "published" ? "Published" : "Draft") + "</div>" +
        '<label class="f"><span>Status</span><select name="status"><option value="draft">Draft — not public</option><option value="published">Published</option></select></label>' +
        '<label class="f"><span>Publication date</span><input type="datetime-local" name="published_at" value="' + esc(toLocalInput(p.published_at)) + '"><small>Empty = now when you publish. A future date schedules it.</small></label>' +
        '<p class="field-err" id="ef-err" role="alert"></p>' +
        '<div class="b-row" style="flex-direction:column;align-items:stretch">' +
        '<button type="button" class="b b--gold" data-save="published">' + (p.status === "published" ? "Update" : "Publish") + "</button>" +
        '<button type="button" class="b b--ghost" data-save="draft">' + (p.status === "published" ? "Unpublish &amp; save as draft" : "Save draft") + "</button>" +
        '<button type="button" class="b b--ghost" data-preview>Preview</button></div>' +
        (p.id && p.status === "published" ? '<p class="small" style="margin:10px 0 0"><a href="/blog/' + esc(p.slug) + '" target="_blank" rel="noopener">View on website ↗</a></p>' : "") +
        "</section>" +
        '<section class="card"><h2>Featured image</h2><div class="img-drop" id="fimg">' + (p.featured_image ? '<img src="' + esc(imgUrl(p.featured_image)) + '" alt="">' : "") +
        '<div class="b-row" style="justify-content:center"><button type="button" class="b b--ghost b--sm" data-fupload>' + (p.featured_image ? "Replace" : "Upload image") + "</button>" + (p.featured_image ? '<button type="button" class="linkbtn linkbtn--danger" data-fremove>Remove</button>' : "") + "</div></div>" +
        '<input type="hidden" name="featured_image" value="' + esc(p.featured_image || "") + '">' +
        '<label class="f" style="margin-top:12px"><span>Image description (alt text)</span><input type="text" name="featured_image_alt" maxlength="200" value="' + esc(p.featured_image_alt || "") + '" placeholder="Describe the photo for screen readers"></label>' +
        '<label class="f"><span>Caption</span><input type="text" name="featured_image_caption" maxlength="200" value="' + esc(p.featured_image_caption || "") + '"></label></section>' +
        '<section class="card"><h2>Details</h2>' +
        '<label class="f"><span>Category</span><select name="category_id"><option value="">Uncategorised</option>' + cats.map(function (c) { return '<option value="' + c.id + '">' + esc(c.name) + "</option>"; }).join("") + '</select><a class="small" href="#/blog/categories">Manage categories</a></label>' +
        '<label class="f"><span>Tags</span><input type="text" name="tags" value="' + esc((p.tags || []).join(", ")) + '" placeholder="events, homa bay, sponsorship"><small>Separate with commas.</small></label>' +
        '<label class="f"><span>Author</span><input type="text" name="author_name" maxlength="80" value="' + esc(p.author_name || "") + '"></label>' +
        "</section></aside></form>";

      var form = $("#ef");
      form.status.value = p.status;
      form.category_id.value = p.category_id || "";

      // Rich-text editor
      var quill = new window.Quill("#editor", {
        theme: "snow",
        placeholder: "Write your article…",
        modules: {
          toolbar: {
            container: [
              [{ header: [2, 3, false] }],
              ["bold", "italic", "underline", "strike"],
              ["link", "blockquote"],
              [{ list: "ordered" }, { list: "bullet" }],
              [{ align: [] }],
              ["image"],
              ["clean"],
            ],
            handlers: {
              image: function () {
                pickFile(function (file) {
                  toast("Uploading image…");
                  uploadImage(file).then(function (r) {
                    var range = quill.getSelection(true);
                    quill.insertEmbed(range.index, "image", r.url, "user");
                    quill.setSelection(range.index + 1);
                    toast("Image added.");
                  }, fail);
                });
              },
            },
          },
        },
      });
      if (p.content) quill.clipboard.dangerouslyPasteHTML(p.content);
      quill.history.clear();
      quill.on("text-change", function (_d, _o, source) { if (source === "user") markDirty(); });

      function markDirty() { state.dirty = true; }
      form.addEventListener("input", function (e) {
        markDirty();
        if (e.target.name === "title" && !slugTouched) form.slug.value = slugify(form.title.value);
        if (e.target.name === "slug") slugTouched = true;
        counters();
      });
      form.addEventListener("change", markDirty);
      function counters() {
        $all("[data-count]").forEach(function (c) {
          var name = c.getAttribute("data-count"), max = +c.getAttribute("data-max");
          var len = form[name].value.length;
          c.textContent = len + " / " + max + (name === "meta_title" || name === "meta_description" ? " recommended" : "");
          c.classList.toggle("is-over", len > max);
        });
      }
      counters();

      function setFeatured(url) {
        form.featured_image.value = url || "";
        var box = $("#fimg");
        box.innerHTML = (url ? '<img src="' + esc(imgUrl(url)) + '" alt="">' : "") +
          '<div class="b-row" style="justify-content:center"><button type="button" class="b b--ghost b--sm" data-fupload>' + (url ? "Replace" : "Upload image") + "</button>" + (url ? '<button type="button" class="linkbtn linkbtn--danger" data-fremove>Remove</button>' : "") + "</div>";
        bindFeatured();
        markDirty();
      }
      function bindFeatured() {
        var up = $("[data-fupload]");
        if (up) up.addEventListener("click", function () {
          pickFile(function (file) {
            toast("Uploading…");
            uploadImage(file).then(function (r) { setFeatured(r.url); toast("Image uploaded."); }, fail);
          });
        });
        var rm = $("[data-fremove]");
        if (rm) rm.addEventListener("click", function () { setFeatured(""); });
      }
      bindFeatured();

      function payload(status) {
        var html = quill.root.innerHTML;
        if (quill.getText().trim() === "" && html.indexOf("<img") === -1) html = "";
        var body = {
          title: form.title.value.trim(),
          slug: form.slug.value.trim() || undefined,
          excerpt: form.excerpt.value.trim(),
          content: html,
          featured_image: form.featured_image.value || null,
          featured_image_alt: form.featured_image_alt.value.trim(),
          featured_image_caption: form.featured_image_caption.value.trim(),
          category_id: form.category_id.value ? parseInt(form.category_id.value, 10) : null,
          tags: form.tags.value.split(",").map(function (t) { return t.trim(); }).filter(Boolean),
          author_name: form.author_name.value.trim(),
          meta_title: form.meta_title.value.trim(),
          meta_description: form.meta_description.value.trim(),
          status: status,
          published_at: form.published_at.value ? new Date(form.published_at.value).toISOString() : null,
        };
        return body;
      }

      function save(status, then) {
        var err = $("#ef-err");
        err.textContent = "";
        var body = payload(status);
        if (body.title.length < 3) { err.textContent = "Give the article a title."; form.title.focus(); return; }
        if (status === "published" && !body.content) { err.textContent = "Add some content before publishing."; return; }
        $all("[data-save],[data-preview]").forEach(function (b) { b.disabled = true; });
        return api(p.id ? "PUT" : "POST", "/api/admin/blog" + (p.id ? "/" + p.id : ""), body).then(function (r) {
          state.dirty = false;
          var wasNew = !p.id;
          p = r.post;
          if (then) return then(r.post);
          toast(status === "published" ? (new Date(p.published_at) > new Date() ? "Scheduled for " + dt(p.published_at) + "." : "Published.") : "Draft saved.");
          if (wasNew) location.hash = "#/blog/" + p.id;
          else blogEditor(p.id);
        }, function (e) {
          $all("[data-save],[data-preview]").forEach(function (b) { b.disabled = false; });
          err.textContent = e.message;
        });
      }
      $all("[data-save]").forEach(function (b) {
        b.addEventListener("click", function () { save(b.getAttribute("data-save")); });
      });
      $("[data-preview]").addEventListener("click", function () {
        // Open the tab now (popup blockers allow it on click), then point it at the saved preview.
        var w = window.open("about:blank", "_blank");
        var status = p.id ? p.status : "draft";
        save(status, function (post) {
          $all("[data-save],[data-preview]").forEach(function (b) { b.disabled = false; });
          if (w) w.location.href = "/api/admin/blog/" + post.id + "/preview";
          if (!location.hash.match(/\/\d+$/)) { state.dirty = false; location.hash = "#/blog/" + post.id; }
          toast("Saved. Preview opened in a new tab.");
        });
      });
    }).catch(errorView);
  }

  /* ================================================================
     BLOG — categories
     ================================================================ */
  function categories() {
    setTitle("Categories");
    loading();
    loadCategories(true).then(function (cats) {
      view.innerHTML =
        '<div class="grid grid-3"><section class="card"><h2>Categories</h2>' +
        (cats.length
          ? '<div class="table-wrap"><table class="t"><thead><tr><th>Name</th><th>URL</th><th class="num">Articles</th><th></th></tr></thead><tbody>' +
            cats.map(function (c) {
              return '<tr><td class="t-strong">' + esc(c.name) + (c.description ? '<br><span class="muted small">' + esc(c.description) + "</span>" : "") + '</td><td><a href="/blog/category/' + esc(c.slug) + '" target="_blank" rel="noopener">/blog/category/' + esc(c.slug) + '</a></td><td class="num">' + c.post_count + '</td><td><div class="b-row" style="flex-wrap:nowrap"><button class="b b--ghost b--sm" data-edit="' + c.id + '">Edit</button><button class="b b--danger b--sm" data-delc="' + c.id + '">Delete</button></div></td></tr>';
            }).join("") + "</tbody></table></div>"
          : '<div class="empty"><strong>No categories yet</strong></div>') +
        '</section><section class="card"><h2 id="cf-h">Add category</h2><form id="cf"><input type="hidden" name="id">' +
        '<label class="f"><span>Name *</span><input type="text" name="name" maxlength="60" required></label>' +
        '<label class="f"><span>Description</span><textarea name="description" maxlength="300" rows="3"></textarea></label>' +
        '<p class="field-err" id="cf-err"></p><div class="b-row"><button class="b b--primary">Save category</button><button type="button" class="b b--ghost" data-cancel hidden>Cancel</button></div></form></section></div>';
      var form = $("#cf");
      $all("[data-edit]").forEach(function (b) {
        b.addEventListener("click", function () {
          var c = cats.filter(function (x) { return String(x.id) === b.getAttribute("data-edit"); })[0];
          form.id.value = c.id; form.name.value = c.name; form.description.value = c.description || "";
          $("#cf-h").textContent = "Edit category";
          $("[data-cancel]").hidden = false;
          form.name.focus();
        });
      });
      $("[data-cancel]").addEventListener("click", categories);
      $all("[data-delc]").forEach(function (b) {
        b.addEventListener("click", function () {
          var c = cats.filter(function (x) { return String(x.id) === b.getAttribute("data-delc"); })[0];
          if (!window.confirm('Delete the category "' + c.name + '"?' + (c.post_count ? " Its " + c.post_count + " article(s) will become uncategorised — they are not deleted." : ""))) return;
          api("DELETE", "/api/admin/blog/categories/" + c.id).then(function () { toast("Category deleted."); categories(); }, fail);
        });
      });
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var body = { name: form.name.value.trim(), description: form.description.value.trim() };
        if (body.name.length < 2) { $("#cf-err").textContent = "Enter a category name."; return; }
        api(form.id.value ? "PUT" : "POST", "/api/admin/blog/categories" + (form.id.value ? "/" + form.id.value : ""), body)
          .then(function () { toast("Category saved."); categories(); }, function (err) { $("#cf-err").textContent = err.message; });
      });
    }, errorView);
  }

  /* ================================================================
     SETTINGS (delivery, password, users)
     ================================================================ */
  function settings() {
    setTitle("Settings");
    loading();
    Promise.all([
      isAdmin() ? api("GET", "/api/admin/settings") : Promise.resolve(null),
      isAdmin() ? api("GET", "/api/admin/users") : Promise.resolve(null),
    ]).then(function (res) {
      var s = res[0] && res[0].settings;
      var users = res[1] && res[1].users;
      view.innerHTML =
        '<div class="grid grid-2">' +
        (s
          ? '<section class="card"><h2>Ordering</h2><form id="stf">' +
            '<label class="check"><input type="checkbox" name="delivery_enabled"' + (s.delivery_enabled !== "0" ? " checked" : "") + "> Offer home / business delivery</label>" +
            '<label class="check"><input type="checkbox" name="collection_enabled"' + (s.collection_enabled !== "0" ? " checked" : "") + "> Offer branch collection</label>" +
            '<label class="f"><span>Delivery fee (KES)</span><input type="number" name="delivery_fee" min="0" step="1" value="' + esc(s.delivery_fee) + '"><small>0 = free delivery (as advertised on the website). Added to delivery orders only.</small></label>' +
            '<p class="field-err" id="stf-err"></p><button class="b b--primary">Save ordering settings</button></form></section>'
          : "") +
        '<section class="card"><h2>Change my password</h2><form id="pwf" autocomplete="on">' +
        '<input type="email" name="username" value="' + esc(state.user.email) + '" autocomplete="username" hidden>' +
        '<label class="f"><span>Current password</span><input type="password" name="current_password" autocomplete="current-password" required></label>' +
        '<label class="f"><span>New password</span><input type="password" name="new_password" autocomplete="new-password" minlength="10" required><small>At least 10 characters. Other devices will be signed out.</small></label>' +
        '<p class="field-err" id="pwf-err"></p><button class="b b--primary">Change password</button></form></section></div>' +
        (users
          ? '<section class="card" style="margin-top:18px"><div class="card-head"><h2>Staff accounts</h2></div>' +
            '<p class="muted">Administrators manage everything. Editors can only write and publish blog articles.</p>' +
            '<div class="table-wrap"><table class="t"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Last sign-in</th><th></th></tr></thead><tbody>' +
            users.map(function (u) {
              var me = u.id === state.user.id;
              return '<tr><td class="t-strong">' + esc(u.display_name) + (me ? ' <span class="muted small">(you)</span>' : "") + "</td><td>" + esc(u.email) + "</td>" +
                '<td><select data-role-for="' + u.id + '"' + (me ? " disabled" : "") + '><option value="admin"' + (u.role === "admin" ? " selected" : "") + '>Administrator</option><option value="editor"' + (u.role === "editor" ? " selected" : "") + ">Editor</option></select></td>" +
                "<td>" + pill(u.is_active ? "active" : "inactive", u.is_active ? "Active" : "Disabled") + "</td><td>" + esc(u.last_login_at ? dt(u.last_login_at) : "Never") + "</td>" +
                "<td>" + (me ? "" : '<div class="b-row" style="flex-wrap:nowrap"><button class="b b--ghost b--sm" data-reset-pw="' + u.id + '">Reset password</button><button class="b ' + (u.is_active ? "b--danger" : "b--ghost") + ' b--sm" data-toggle="' + u.id + '" data-active="' + (u.is_active ? 1 : 0) + '">' + (u.is_active ? "Disable" : "Enable") + "</button></div>") + "</td></tr>";
            }).join("") + "</tbody></table></div>" +
            '<h3 style="margin-top:22px">Add a staff account</h3><form id="uf" class="f-row" style="align-items:end">' +
            '<label class="f"><span>Name</span><input type="text" name="display_name" maxlength="80" required></label>' +
            '<label class="f"><span>Email</span><input type="email" name="email" maxlength="160" required></label>' +
            '<label class="f"><span>Role</span><select name="role"><option value="editor">Editor (blog only)</option><option value="admin">Administrator</option></select></label>' +
            '<label class="f"><span>Temporary password</span><input type="password" name="password" minlength="10" autocomplete="new-password" required></label>' +
            '<div class="f"><button class="b b--primary">Add account</button></div></form><p class="field-err" id="uf-err"></p></section>'
          : "");

      var stf = $("#stf");
      if (stf) stf.addEventListener("submit", function (e) {
        e.preventDefault();
        var fee = parseInt(stf.delivery_fee.value || "0", 10);
        api("PUT", "/api/admin/settings", { delivery_fee: isNaN(fee) ? 0 : fee, delivery_enabled: stf.delivery_enabled.checked, collection_enabled: stf.collection_enabled.checked })
          .then(function () { $("#stf-err").textContent = ""; toast("Ordering settings saved."); }, function (err) { $("#stf-err").textContent = err.message; });
      });
      $("#pwf").addEventListener("submit", function (e) {
        e.preventDefault();
        var f = e.target;
        api("PUT", "/api/admin/me/password", { current_password: f.current_password.value, new_password: f.new_password.value })
          .then(function () { f.reset(); $("#pwf-err").textContent = ""; toast("Password changed."); }, function (err) { $("#pwf-err").textContent = err.message; });
      });
      if (users) {
        $all("[data-role-for]").forEach(function (sel) {
          sel.addEventListener("change", function () {
            api("PATCH", "/api/admin/users/" + sel.getAttribute("data-role-for"), { role: sel.value }).then(function () { toast("Role updated."); }, function (err) { fail(err); settings(); });
          });
        });
        $all("[data-toggle]").forEach(function (b) {
          b.addEventListener("click", function () {
            var active = b.getAttribute("data-active") === "1";
            if (active && !window.confirm("Disable this account? They will be signed out immediately.")) return;
            api("PATCH", "/api/admin/users/" + b.getAttribute("data-toggle"), { is_active: !active }).then(function () { toast(active ? "Account disabled." : "Account enabled."); settings(); }, fail);
          });
        });
        $all("[data-reset-pw]").forEach(function (b) {
          b.addEventListener("click", function () {
            var pw = window.prompt("New temporary password for this account (at least 10 characters):");
            if (!pw) return;
            api("PATCH", "/api/admin/users/" + b.getAttribute("data-reset-pw"), { password: pw }).then(function () { toast("Password reset. Share it with them privately."); }, fail);
          });
        });
        $("#uf").addEventListener("submit", function (e) {
          e.preventDefault();
          var f = e.target;
          api("POST", "/api/admin/users", { display_name: f.display_name.value.trim(), email: f.email.value.trim(), role: f.role.value, password: f.password.value })
            .then(function () { toast("Account created."); settings(); }, function (err) { $("#uf-err").textContent = err.message; });
        });
      }
    }, errorView);
  }

  /* ================================================================
     boot
     ================================================================ */
  document.getElementById("logout").addEventListener("click", function () {
    if (!confirmLeave()) return;
    state.dirty = false;
    api("POST", "/api/admin/logout").then(function () { location.href = "/admin/login.html"; }, function () { location.href = "/admin/login.html"; });
  });
  document.getElementById("menu-btn").addEventListener("click", function () {
    var side = document.getElementById("side");
    var open = side.classList.toggle("is-open");
    this.setAttribute("aria-expanded", String(open));
  });

  api("GET", "/api/admin/me").then(function (data) {
    state.user = data.user;
    state.csrf = data.csrf;
    document.getElementById("side-user").innerHTML = "<strong>" + esc(data.user.display_name) + "</strong>" + esc(data.user.role === "admin" ? "Administrator" : "Editor");
    if (!isAdmin()) {
      $all('[data-role="admin"]', document).forEach(function (a) { a.hidden = true; });
    }
    document.getElementById("boot").hidden = true;
    document.getElementById("app").hidden = false;
    route();
    refreshPending();
    setInterval(refreshPending, 60000);
  }, function (e) {
    document.getElementById("boot").innerHTML = '<div class="card" style="max-width:420px"><p class="alert alert--error">' + esc(e.message) + '</p><a class="b b--primary" href="/admin/login.html">Sign in</a></div>';
  });
})();
