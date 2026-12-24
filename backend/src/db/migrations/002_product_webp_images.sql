-- 002 — product photos moved from ~2 MB PNGs to ~70–120 KB WebP versions
-- (same images, resized to 760px tall). Only rows still pointing at the
-- original seeded PNGs are changed; photos uploaded by staff are untouched.
UPDATE products
   SET image = substr(image, 1, length(image) - 4) || '.webp',
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
 WHERE image IN (
   'images/products/500ml.png', 'images/products/1L.png', 'images/products/1_5L.png',
   'images/products/500ml_custom.png', 'images/products/5L.png', 'images/products/10L.png',
   'images/products/20L.png', 'images/products/20L_refill.png'
 );
