-- Photos per car, managed from the admin. src = static file, data = uploaded image.
CREATE TABLE IF NOT EXISTS car_images (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  car_id TEXT NOT NULL,
  src TEXT,
  mime TEXT,
  data BLOB,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS car_images_car ON car_images (car_id, position);

-- Start from the photos already on the site
INSERT INTO car_images (car_id, src, position) VALUES ('picanto-bm', '/cars/picanto-bm.jpg', 0);
INSERT INTO car_images (car_id, src, position) VALUES ('picanto-bm', '/cars/gallery/picanto-bm-2.jpg', 1);
INSERT INTO car_images (car_id, src, position) VALUES ('picanto-bm', '/cars/gallery/picanto-bm-3.jpg', 2);
INSERT INTO car_images (car_id, src, position) VALUES ('picanto-bo', '/cars/picanto-bo.jpg', 0);
INSERT INTO car_images (car_id, src, position) VALUES ('picanto-bo', '/cars/gallery/picanto-bo-2.jpg', 1);
INSERT INTO car_images (car_id, src, position) VALUES ('picanto-bo', '/cars/gallery/picanto-bo-3.jpg', 2);
INSERT INTO car_images (car_id, src, position) VALUES ('clio5-bm', '/cars/clio5-bm.jpg', 0);
INSERT INTO car_images (car_id, src, position) VALUES ('clio5-bm', '/cars/gallery/clio5-bm-2.jpg', 1);
INSERT INTO car_images (car_id, src, position) VALUES ('clio5-bm', '/cars/gallery/clio5-bm-3.jpg', 2);
INSERT INTO car_images (car_id, src, position) VALUES ('clio5-bm', '/cars/gallery/clio5-bm-4.jpg', 3);
INSERT INTO car_images (car_id, src, position) VALUES ('clio5-bm', '/cars/gallery/clio5-bm-5.jpg', 4);
INSERT INTO car_images (car_id, src, position) VALUES ('clio5-bm', '/cars/gallery/clio5-bm-6.jpg', 5);
INSERT INTO car_images (car_id, src, position) VALUES ('shine-bm', '/cars/shine-bm.jpg', 0);
INSERT INTO car_images (car_id, src, position) VALUES ('shine-bm', '/cars/gallery/shine-bm-2.jpg', 1);
INSERT INTO car_images (car_id, src, position) VALUES ('shine-bm', '/cars/gallery/shine-bm-3.jpg', 2);
INSERT INTO car_images (car_id, src, position) VALUES ('shine-bo', '/cars/shine-bo.jpg', 0);
INSERT INTO car_images (car_id, src, position) VALUES ('shine-bo', '/cars/gallery/shine-bo-2.jpg', 1);
INSERT INTO car_images (car_id, src, position) VALUES ('emgrand-bm', '/cars/emgrand-bm.jpg', 0);
INSERT INTO car_images (car_id, src, position) VALUES ('emgrand-bm', '/cars/gallery/emgrand-bm-2.jpg', 1);
INSERT INTO car_images (car_id, src, position) VALUES ('emgrand-bm', '/cars/gallery/emgrand-bm-3.jpg', 2);
