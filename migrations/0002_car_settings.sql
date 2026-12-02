-- Prices and availability edited from the admin page. Cars without a row use the defaults in src/data/config.js.
CREATE TABLE IF NOT EXISTS car_settings (
  id          TEXT PRIMARY KEY,
  price       INTEGER NOT NULL,
  deposit     INTEGER NOT NULL,
  active      INTEGER NOT NULL DEFAULT 1,
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
