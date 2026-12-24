"use strict";
const { z } = require("zod");
const { normalizeKenyanPhone } = require("./phone");

const clean = (v) => (typeof v === "string" ? v.replace(/\u0000/g, "").trim() || undefined : v);

/** Optional trimmed string; "" becomes undefined. */
const text = (max) => z.preprocess(clean, z.string().max(max).optional());

/** Required trimmed string with a friendly message. */
const reqText = (max, message, min = 1) =>
  z.preprocess(clean, z.string({ error: message }).min(min, message).max(max));

const phone = z.preprocess(
  (v) => (typeof v === "string" ? normalizeKenyanPhone(v) || "__invalid__" : v),
  z.string().regex(/^254[17]\d{8}$/, "Enter a valid Kenyan phone number, e.g. 0712 345 678.")
);

const email = z.preprocess(
  (v) => (typeof v === "string" ? v.trim().toLowerCase() || undefined : v),
  z.string().email("Enter a valid email address, or leave it blank.").max(160)
);

/** Express helper: validate req.body (or another source) or reply 400 with field errors. */
function validate(schema, source = "body") {
  return (req, res, next) => {
    const result = schema.safeParse(req[source] || {});
    if (!result.success) {
      const fields = {};
      for (const issue of result.error.issues) {
        const key = issue.path.join(".") || "_";
        if (!fields[key]) fields[key] = issue.message;
      }
      const first = Object.values(fields)[0];
      return res.status(400).json({ error: first || "Please check the form and try again.", fields });
    }
    req.valid = result.data;
    next();
  };
}

const orderSchema = z
  .object({
    idempotency_key: z.string().regex(/^[A-Za-z0-9_-]{16,64}$/).optional(),
    customer_name: reqText(80, "Please enter your full name.", 2),
    customer_phone: phone,
    customer_email: email.optional(),
    delivery_method: z.enum(["delivery", "collection"], { message: "Choose delivery or branch collection." }),
    delivery_location: text(120).optional(),
    delivery_address: text(500).optional(),
    preferred_branch: text(40).optional(),
    order_notes: text(1000).optional(),
    website: z.string().max(200).optional(), // honeypot — must stay empty
    items: z
      .array(
        z.object({
          product: z.string().regex(/^[a-z0-9-]{1,80}$/, "Unknown product."),
          quantity: z.number().int("Quantities must be whole numbers.").min(1).max(1000),
        }).strict()
      )
      .min(1, "Your cart is empty.")
      .max(30, "Too many different products in one order — please call us."),
  })
  .strict()
  .superRefine((o, ctx) => {
    if (o.delivery_method === "delivery") {
      if (!o.delivery_location) ctx.addIssue({ code: "custom", path: ["delivery_location"], message: "Tell us your delivery area or town." });
      if (!o.delivery_address) ctx.addIssue({ code: "custom", path: ["delivery_address"], message: "Add your address or directions so our rider can find you." });
    }
  });

const lookupSchema = z.object({
  reference: z.preprocess((v) => (typeof v === "string" ? v.trim().toUpperCase() : v),
    z.string().regex(/^OSW-\d{6}-[A-Z0-9]{5}$/, "Enter the order reference, e.g. OSW-261223-AB3CD.")),
  phone,
}).strict();

module.exports = { z, text, reqText, phone, email, validate, orderSchema, lookupSchema };
