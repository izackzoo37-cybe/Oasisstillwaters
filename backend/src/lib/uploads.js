"use strict";
/**
 * Secure image uploads.
 *  - Max 5 MB, one file, held in memory (never written as-sent).
 *  - The bytes are decoded by sharp: anything that isn't a real JPEG, PNG,
 *    WebP or GIF image is rejected, whatever its name or claimed type.
 *  - The image is re-encoded to WebP (max 1600px wide), which strips
 *    metadata (GPS location in phone photos) and any embedded payload.
 *  - Saved under a random name; the client never chooses the path.
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");
const sharp = require("sharp");

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_FORMATS = new Set(["jpeg", "png", "webp", "gif"]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 1, fields: 5 },
});

class UploadError extends Error {
  constructor(message) {
    super(message);
    this.status = 400;
    this.expose = true;
  }
}

async function processImage(buffer, uploadDir) {
  let meta;
  try {
    meta = await sharp(buffer, { limitInputPixels: 40e6 }).metadata();
  } catch (_) {
    throw new UploadError("That file isn't a valid image. Please upload a JPG, PNG or WebP photo.");
  }
  if (!ALLOWED_FORMATS.has(meta.format)) {
    throw new UploadError("Only JPG, PNG, WebP or GIF images can be uploaded.");
  }
  const name = `${new Date().toISOString().slice(0, 7)}-${crypto.randomBytes(9).toString("hex")}.webp`;
  fs.mkdirSync(uploadDir, { recursive: true });
  const out = await sharp(buffer, { limitInputPixels: 40e6 })
    .rotate() // honour EXIF orientation before metadata is dropped
    .resize({ width: 1600, withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer({ resolveWithObject: true });
  fs.writeFileSync(path.join(uploadDir, name), out.data);
  return { url: `/uploads/${name}`, width: out.info.width, height: out.info.height, bytes: out.info.size };
}

/** Express handler factory: POST multipart field "image" → { url, width, height }. */
function imageUploadHandler(cfg) {
  return [
    (req, res, next) =>
      upload.single("image")(req, res, (err) => {
        if (!err) return next();
        const msg = err.code === "LIMIT_FILE_SIZE" ? "Images must be 5 MB or smaller." : "Upload failed. Please try again.";
        res.status(400).json({ error: msg });
      }),
    async (req, res, next) => {
      try {
        if (!req.file) return res.status(400).json({ error: "Choose an image to upload." });
        res.status(201).json(await processImage(req.file.buffer, cfg.uploadDir));
      } catch (err) {
        next(err);
      }
    },
  ];
}

module.exports = { imageUploadHandler, processImage, UploadError, MAX_BYTES };
