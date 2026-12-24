-- 001_init — ordering + blog CMS schema for Oasis Still Waters Ltd.
-- Money is stored as whole Kenya Shillings (INTEGER). A NULL price means
-- "price on request": the product can still be ordered and staff confirm
-- the price when they call the customer.

CREATE TABLE users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display_name  TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('admin', 'editor')),
  is_active     INTEGER NOT NULL DEFAULT 1,
  last_login_at TEXT,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE sessions (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  token_hash  TEXT NOT NULL UNIQUE,      -- SHA-256 of the cookie token; raw token never stored
  csrf_token  TEXT NOT NULL,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at  TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_sessions_user ON sessions(user_id);

CREATE TABLE products (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  name         TEXT NOT NULL,
  slug         TEXT NOT NULL UNIQUE,
  category     TEXT NOT NULL DEFAULT '',
  size         TEXT NOT NULL DEFAULT '',
  description  TEXT NOT NULL DEFAULT '',
  image        TEXT NOT NULL DEFAULT '',
  price        INTEGER CHECK (price IS NULL OR price >= 0),
  availability TEXT NOT NULL DEFAULT 'in_stock'
               CHECK (availability IN ('in_stock', 'limited', 'out_of_stock')),
  status       TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  sort_order   INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE orders (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  order_reference   TEXT NOT NULL UNIQUE,
  idempotency_key   TEXT UNIQUE,          -- one key per checkout attempt; blocks double submits
  customer_name     TEXT NOT NULL,
  customer_phone    TEXT NOT NULL,        -- normalised 2547XXXXXXXX / 2541XXXXXXXX
  customer_email    TEXT,
  delivery_method   TEXT NOT NULL CHECK (delivery_method IN ('delivery', 'collection')),
  delivery_location TEXT,
  delivery_address  TEXT,
  preferred_branch  TEXT,
  order_notes       TEXT,
  subtotal          INTEGER NOT NULL DEFAULT 0,
  delivery_fee      INTEGER NOT NULL DEFAULT 0,
  total             INTEGER NOT NULL DEFAULT 0,
  price_pending     INTEGER NOT NULL DEFAULT 0, -- 1 when an item had no set price (confirmed by phone)
  status            TEXT NOT NULL DEFAULT 'pending' CHECK (status IN (
                      'pending', 'confirmed', 'processing', 'ready_for_dispatch',
                      'out_for_delivery', 'delivered', 'cancelled', 'rejected')),
  admin_notes       TEXT,
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_orders_status ON orders(status);
CREATE INDEX idx_orders_created ON orders(created_at);
CREATE INDEX idx_orders_phone ON orders(customer_phone);

CREATE TABLE order_items (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id     INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id   INTEGER REFERENCES products(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,          -- snapshot
  product_size TEXT NOT NULL DEFAULT '',
  unit_price   INTEGER,                -- snapshot; NULL = price on request
  quantity     INTEGER NOT NULL CHECK (quantity > 0),
  line_total   INTEGER
);
CREATE INDEX idx_order_items_order ON order_items(order_id);

-- Who changed an order's status and when (justified: staff accountability
-- and a timeline on the order screen).
CREATE TABLE order_status_history (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id   INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  from_status TEXT,
  to_status  TEXT NOT NULL,
  changed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  note       TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_order_history_order ON order_status_history(order_id);

CREATE TABLE blog_categories (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL UNIQUE COLLATE NOCASE,
  slug        TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE blog_posts (
  id                     INTEGER PRIMARY KEY AUTOINCREMENT,
  title                  TEXT NOT NULL,
  slug                   TEXT NOT NULL UNIQUE,
  excerpt                TEXT NOT NULL DEFAULT '',
  content                TEXT NOT NULL DEFAULT '',  -- sanitised HTML
  featured_image         TEXT,
  featured_image_alt     TEXT,
  featured_image_caption TEXT,
  author_id              INTEGER REFERENCES users(id) ON DELETE SET NULL,
  author_name            TEXT NOT NULL DEFAULT 'Oasis Still Waters Team',
  category_id            INTEGER REFERENCES blog_categories(id) ON DELETE SET NULL,
  tags                   TEXT NOT NULL DEFAULT '',  -- comma-separated
  meta_title             TEXT,
  meta_description       TEXT,
  status                 TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  published_at           TEXT,
  deleted_at             TEXT,                       -- soft delete
  created_at             TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at             TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_blog_public ON blog_posts(status, deleted_at, published_at);
CREATE INDEX idx_blog_category ON blog_posts(category_id);

CREATE TABLE settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
INSERT INTO settings (key, value) VALUES
  ('delivery_fee', '0'),               -- KES; the site advertises free delivery
  ('collection_enabled', '1'),
  ('delivery_enabled', '1');
