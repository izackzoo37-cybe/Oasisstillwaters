(function () {
  "use strict";
  var form = document.getElementById("login-form");
  var err = document.getElementById("login-error");
  var next = new URLSearchParams(location.search).get("next") || "";
  // Only ever return to a route inside the dashboard.
  if (!/^#\/[a-z0-9/_-]*$/i.test(next)) next = "";

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    err.hidden = true;
    var btn = form.querySelector("button");
    btn.disabled = true;
    btn.textContent = "Signing in…";
    fetch("/api/admin/login", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ email: form.email.value.trim(), password: form.password.value }),
    })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (d) {
          if (!res.ok) throw new Error(d.error || "Sign-in failed.");
          location.href = "/admin/" + next;
        });
      })
      .catch(function (e2) {
        err.textContent = e2.message === "Failed to fetch" ? "Can't reach the server. Check your connection." : e2.message;
        err.hidden = false;
        btn.disabled = false;
        btn.textContent = "Sign in";
        form.password.value = "";
        form.password.focus();
      });
  });
})();
