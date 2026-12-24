"use strict";
/**
 * Optional new-order email to the office. Only runs when SMTP_* and
 * ORDER_NOTIFY_EMAIL are set; failures are logged, never shown to customers.
 * Contains the order link for staff — not the customer's full details — so
 * personal data stays in the protected dashboard.
 */
const { formatKes } = require("./text");

let transporter = null;

async function notifyNewOrder(cfg, order) {
  const s = cfg.smtp;
  if (!s.host || !s.to || !s.from) return false;
  try {
    if (!transporter) {
      const nodemailer = require("nodemailer");
      transporter = nodemailer.createTransport({
        host: s.host,
        port: s.port,
        secure: s.port === 465,
        auth: s.user ? { user: s.user, pass: s.pass } : undefined,
      });
    }
    const lines = order.items.map((i) => `• ${i.product_name} × ${i.quantity}`).join("\n");
    await transporter.sendMail({
      from: s.from,
      to: s.to,
      subject: `New order ${order.order_reference} — ${order.delivery_method === "delivery" ? "Delivery" : "Collection"}`,
      text:
        `A new order was placed on the website.\n\n` +
        `Reference: ${order.order_reference}\n${lines}\n` +
        `Total: ${formatKes(order.total)}${order.price_pending ? " (some prices to be confirmed)" : ""}\n` +
        (order.preferred_branch ? `Branch: ${order.preferred_branch}\n` : "") +
        `\nOpen it in the dashboard: ${cfg.siteUrl}/admin/#/orders/${order.id}\n` +
        `Payment has NOT been taken — call the customer to confirm.`,
    });
    return true;
  } catch (err) {
    console.warn("[mail] order notification failed:", err.message);
    return false;
  }
}

module.exports = { notifyNewOrder };
