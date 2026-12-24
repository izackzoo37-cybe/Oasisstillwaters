"use strict";
/**
 * Order creation. The browser only sends product slugs + quantities; every
 * price, line total, delivery fee and total is recalculated here from the
 * database, inside one transaction.
 */
const crypto = require("crypto");
const { now } = require("../db");

const STATUSES = [
  "pending", "confirmed", "processing", "ready_for_dispatch",
  "out_for_delivery", "delivered", "cancelled", "rejected",
];
const STATUS_LABELS = {
  pending: "Pending",
  confirmed: "Confirmed",
  processing: "Processing",
  ready_for_dispatch: "Ready for Dispatch",
  out_for_delivery: "Out for Delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
  rejected: "Rejected",
};

// No 0/O/1/I/L — references are read out over the phone.
const REF_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
function newReference() {
  const d = new Date();
  const ymd = `${String(d.getUTCFullYear()).slice(2)}${String(d.getUTCMonth() + 1).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}`;
  let rand = "";
  const bytes = crypto.randomBytes(5);
  for (const b of bytes) rand += REF_ALPHABET[b % REF_ALPHABET.length];
  return `OSW-${ymd}-${rand}`;
}

function getSettings(db) {
  const rows = db.prepare("SELECT key, value FROM settings").all();
  const s = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return {
    delivery_fee: Math.max(0, parseInt(s.delivery_fee, 10) || 0),
    delivery_enabled: s.delivery_enabled !== "0",
    collection_enabled: s.collection_enabled !== "0",
  };
}

class OrderError extends Error {
  constructor(message, status = 400, field) {
    super(message);
    this.status = status;
    this.expose = true;
    this.field = field;
  }
}

/**
 * @param input validated payload (see validation schema in routes)
 * @returns { order, duplicate } — duplicate=true when an identical submit was replayed
 */
function createOrder(db, input, branches) {
  const settings = getSettings(db);

  // Same checkout attempt sent twice (double tap, retry after a timeout):
  // return the order that was already created instead of a second one.
  if (input.idempotency_key) {
    const existing = db.prepare("SELECT id FROM orders WHERE idempotency_key = ?").get(input.idempotency_key);
    if (existing) return { order: getOrder(db, existing.id), duplicate: true };
  }

  if (input.delivery_method === "delivery" && !settings.delivery_enabled) {
    throw new OrderError("Delivery isn't available right now — please choose branch collection.", 400, "delivery_method");
  }
  if (input.delivery_method === "collection" && !settings.collection_enabled) {
    throw new OrderError("Branch collection isn't available right now — please choose delivery.", 400, "delivery_method");
  }

  let branchName = null;
  if (input.preferred_branch) {
    const b = branches.find((x) => x.id === input.preferred_branch);
    if (!b) throw new OrderError("Please choose one of our branches.", 400, "preferred_branch");
    branchName = b.name;
  }
  if (input.delivery_method === "collection" && !branchName) {
    throw new OrderError("Choose the branch you'll collect from.", 400, "preferred_branch");
  }

  // Merge repeated lines for the same product.
  const qtyBySlug = new Map();
  for (const it of input.items) qtyBySlug.set(it.product, (qtyBySlug.get(it.product) || 0) + it.quantity);

  const findProduct = db.prepare("SELECT * FROM products WHERE slug = ? AND status = 'active'");
  const lines = [];
  for (const [slug, quantity] of qtyBySlug) {
    if (quantity > 1000) throw new OrderError("For quantities above 1,000 please call us.", 400, "items");
    const p = findProduct.get(slug);
    if (!p) throw new OrderError("One of the products in your cart is no longer available. Please review your cart.", 409, "items");
    if (p.availability === "out_of_stock") {
      throw new OrderError(`${p.name} is currently out of stock. Please remove it from your cart.`, 409, "items");
    }
    lines.push({
      product_id: p.id,
      product_name: p.name,
      product_size: p.size,
      unit_price: p.price,
      quantity,
      line_total: p.price === null ? null : p.price * quantity,
    });
  }

  const subtotal = lines.reduce((s, l) => s + (l.line_total || 0), 0);
  const pricePending = lines.some((l) => l.unit_price === null) ? 1 : 0;
  const deliveryFee = input.delivery_method === "delivery" ? settings.delivery_fee : 0;

  // Duplicate protection without a key: same phone + same basket within 2 minutes.
  const signature = lines.map((l) => `${l.product_id}x${l.quantity}`).sort().join(",");
  const recent = db.prepare(`SELECT o.id FROM orders o WHERE o.customer_phone = ? AND o.created_at > ?
    ORDER BY o.id DESC LIMIT 5`).all(input.customer_phone, new Date(Date.now() - 120000).toISOString());
  for (const r of recent) {
    const sig = db.prepare("SELECT product_id, quantity FROM order_items WHERE order_id = ?").all(r.id)
      .map((l) => `${l.product_id}x${l.quantity}`).sort().join(",");
    if (sig === signature) return { order: getOrder(db, r.id), duplicate: true };
  }

  const insertOrder = db.prepare(`INSERT INTO orders
    (order_reference, idempotency_key, customer_name, customer_phone, customer_email, delivery_method,
     delivery_location, delivery_address, preferred_branch, order_notes, subtotal, delivery_fee, total,
     price_pending, status)
    VALUES (@ref, @key, @name, @phone, @email, @method, @location, @address, @branch, @notes,
     @subtotal, @fee, @total, @pending, 'pending')`);
  const insertItem = db.prepare(`INSERT INTO order_items
    (order_id, product_id, product_name, product_size, unit_price, quantity, line_total)
    VALUES (?, ?, ?, ?, ?, ?, ?)`);
  const insertHistory = db.prepare(
    "INSERT INTO order_status_history (order_id, from_status, to_status, note) VALUES (?, NULL, 'pending', 'Order placed online')"
  );

  const id = db.transaction(() => {
    let ref;
    for (let i = 0; i < 5; i++) {
      ref = newReference();
      if (!db.prepare("SELECT 1 FROM orders WHERE order_reference = ?").get(ref)) break;
    }
    const info = insertOrder.run({
      ref,
      key: input.idempotency_key || null,
      name: input.customer_name,
      phone: input.customer_phone,
      email: input.customer_email || null,
      method: input.delivery_method,
      location: input.delivery_location || null,
      address: input.delivery_address || null,
      branch: branchName,
      notes: input.order_notes || null,
      subtotal,
      fee: deliveryFee,
      total: subtotal + deliveryFee,
      pending: pricePending,
    });
    const orderId = info.lastInsertRowid;
    for (const l of lines) {
      insertItem.run(orderId, l.product_id, l.product_name, l.product_size, l.unit_price, l.quantity, l.line_total);
    }
    insertHistory.run(orderId);
    return orderId;
  }).immediate();

  return { order: getOrder(db, id), duplicate: false };
}

function getOrder(db, id) {
  const order = db.prepare("SELECT * FROM orders WHERE id = ?").get(id);
  if (!order) return null;
  order.items = db.prepare("SELECT * FROM order_items WHERE order_id = ? ORDER BY id").all(id);
  order.status_label = STATUS_LABELS[order.status];
  return order;
}

/** What a customer may see about their own order (no notes, no internal ids). */
function publicOrderView(order) {
  return {
    reference: order.order_reference,
    status: order.status,
    status_label: STATUS_LABELS[order.status],
    created_at: order.created_at,
    updated_at: order.updated_at,
    delivery_method: order.delivery_method,
    preferred_branch: order.preferred_branch,
    items: order.items.map((i) => ({
      name: i.product_name,
      size: i.product_size,
      unit_price: i.unit_price,
      quantity: i.quantity,
      line_total: i.line_total,
    })),
    subtotal: order.subtotal,
    delivery_fee: order.delivery_fee,
    total: order.total,
    price_pending: !!order.price_pending,
  };
}

function updateStatus(db, id, toStatus, userId, note) {
  if (!STATUSES.includes(toStatus)) throw new OrderError("Unknown status.", 400, "status");
  return db.transaction(() => {
    const o = db.prepare("SELECT status FROM orders WHERE id = ?").get(id);
    if (!o) throw new OrderError("Order not found.", 404);
    if (o.status === toStatus) return getOrder(db, id);
    db.prepare("UPDATE orders SET status = ?, updated_at = ? WHERE id = ?").run(toStatus, now(), id);
    db.prepare("INSERT INTO order_status_history (order_id, from_status, to_status, changed_by, note) VALUES (?, ?, ?, ?, ?)")
      .run(id, o.status, toStatus, userId, note || null);
    return getOrder(db, id);
  })();
}

module.exports = {
  STATUSES, STATUS_LABELS, createOrder, getOrder, publicOrderView, updateStatus, getSettings, OrderError, newReference,
};
