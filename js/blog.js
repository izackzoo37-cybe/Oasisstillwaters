/**
 * OASIS STILL WATERS — BLOG PAGE HELPERS (loaded on /blog pages only)
 * "Copy link" share button; works without inline scripts (CSP friendly).
 */
(function () {
  "use strict";
  document.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-copy-link]");
    if (!btn) return;
    var url = btn.getAttribute("data-copy-link");
    var done = function () {
      var old = btn.textContent;
      btn.textContent = "Link copied ✓";
      setTimeout(function () { btn.textContent = old; }, 2000);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done, function () { window.prompt("Copy this link:", url); });
    } else {
      window.prompt("Copy this link:", url);
    }
  });
})();
