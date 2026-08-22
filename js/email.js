/**
 * OASIS STILL WATERS — AUTOMATIC ORDER EMAIL NOTIFICATIONS
 * ---------------------------------------------------------------
 * This site has no backend, so a browser can't send SMTP email on
 * its own. This module uses EmailJS (https://www.emailjs.com) — a
 * service built exactly for this: it lets a static site send real
 * email straight from the visitor's browser, no server required.
 *
 * Until js/config.js → emailNotifications has a serviceId, templateId
 * and publicKey filled in, sendOrderEmail() quietly does nothing and
 * logs a one-line reminder — it NEVER blocks or breaks the WhatsApp
 * ordering flow, which is the primary way orders reach the business.
 *
 * See README.md → "Automatic order emails" for the 5-minute setup.
 * ---------------------------------------------------------------
 */
(function () {
  "use strict";

  var CFG = window.OASIS || {};
  var sdkPromise = null;

  function isConfigured() {
    var e = CFG.emailNotifications;
    return !!(e && e.serviceId && e.templateId && e.publicKey);
  }

  function loadSDK() {
    if (sdkPromise) return sdkPromise;
    sdkPromise = new Promise(function (resolve, reject) {
      if (window.emailjs) {
        resolve(window.emailjs);
        return;
      }
      var script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/@emailjs/browser@4/dist/email.min.js";
      script.onload = function () {
        try {
          window.emailjs.init({ publicKey: CFG.emailNotifications.publicKey });
        } catch (e) {
          /* init errors surface again on send() — nothing to do here */
        }
        resolve(window.emailjs);
      };
      script.onerror = function () {
        reject(new Error("EmailJS SDK failed to load"));
      };
      document.head.appendChild(script);
    });
    return sdkPromise;
  }

  /**
   * Fire-and-forget: sends an order notification email.
   * `params` keys become template variables in your EmailJS template —
   * see README for the full recommended variable list.
   */
  function sendOrderEmail(params) {
    if (!isConfigured()) {
      console.info(
        "[Oasis] Automatic order emails aren't set up yet (see README → " +
          "'Automatic order emails'). The order still went through via WhatsApp."
      );
      return;
    }

    var payload = Object.assign(
      {
        to_email: (CFG.business && CFG.business.email) || "",
        order_time: new Date().toLocaleString("en-KE", {
          timeZone: "Africa/Nairobi",
          dateStyle: "medium",
          timeStyle: "short",
        }),
      },
      params
    );

    loadSDK()
      .then(function (emailjs) {
        var e = CFG.emailNotifications;
        return emailjs.send(e.serviceId, e.templateId, payload);
      })
      .catch(function (err) {
        // Never interrupt the customer's order over an email hiccup —
        // WhatsApp already has (or is about to have) the order.
        console.warn("[Oasis] Order email failed to send:", err);
      });
  }

  window.OasisEmail = {
    sendOrderEmail: sendOrderEmail,
    isConfigured: isConfigured,
  };
})();
