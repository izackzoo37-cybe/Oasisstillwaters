/**
 * OASIS STILL WATERS — API CLIENT
 * ---------------------------------------------------------------
 * Talks to the ordering/blog backend. On the live site Netlify proxies
 * /api/* to the Node server (see netlify.toml), so requests are same-origin.
 *
 * Products: the live catalogue (prices, availability, active/inactive) comes
 * from GET /api/products and replaces window.OASIS.products. If the API can't
 * be reached, the list in js/config.js is used so the site still works —
 * prices then show as "Price on request".
 * ---------------------------------------------------------------
 */
(function () {
  "use strict";
  var CFG = (window.OASIS = window.OASIS || {});

  // Old cart ids (from config.js) → product slugs in the database.
  var LEGACY_IDS = { "1.5l": "1-5l", "Custom Bottle": "custom-bottle", Refills: "refills" };

  function request(method, url, body) {
    var opts = { method: method, headers: { Accept: "application/json" }, credentials: "same-origin" };
    if (body !== undefined) {
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(body);
    }
    return fetch(url, opts).then(function (res) {
      return res
        .json()
        .catch(function () { return {}; })
        .then(function (data) {
          if (!res.ok) {
            var err = new Error(data.error || "Something went wrong. Please try again.");
            err.status = res.status;
            err.fields = data.fields || {};
            throw err;
          }
          return data;
        });
    });
  }

  function fromConfig(p) {
    // Shape config.js products like API products (no price known).
    return {
      id: LEGACY_IDS[p.id] || String(p.id).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
      name: p.name,
      size: p.size,
      category: p.category,
      blurb: p.blurb,
      description: p.blurb,
      image: p.image,
      price: null,
      availability: "in_stock",
    };
  }

  var configProducts = (CFG.products || []).map(fromConfig);
  CFG.products = configProducts;
  CFG.productsSource = "config";

  var productsReady = request("GET", "/api/products")
    .then(function (data) {
      if (data && Array.isArray(data.products) && data.products.length) {
        CFG.products = data.products.map(function (p) {
          p.blurb = p.description;
          return p;
        });
        CFG.productsSource = "api";
      }
      return CFG.products;
    })
    .catch(function () {
      return CFG.products;
    })
    .then(function (list) {
      document.dispatchEvent(new CustomEvent("oasis:products-ready", { detail: list }));
      return list;
    });

  function formatKes(n) {
    if (n === null || n === undefined) return "Price on request";
    return "KES " + Number(n).toLocaleString("en-KE");
  }

  function availabilityLabel(a) {
    return a === "out_of_stock" ? "Out of stock" : a === "limited" ? "Limited stock" : "In stock";
  }

  window.OasisAPI = {
    request: request,
    productsReady: productsReady,
    formatKes: formatKes,
    availabilityLabel: availabilityLabel,
    legacyIds: LEGACY_IDS,
  };
})();
