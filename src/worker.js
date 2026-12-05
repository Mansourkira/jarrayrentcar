// Cloudflare Worker:
//  - GET  /api/cars       live prices, availability and photos (edited in the admin)
//  - POST /api/bookings   stores a booking request in D1
//  - GET  /media/:id      photos uploaded from the admin
//  - /admin ...           admin portal (src/admin.js), also served on admin.<domain>
// Everything else is served from the static site (env.ASSETS).
import { CARS, LOCATIONS } from "./data/config.js";
import { handleAdmin, loadSettings, loadImages, merged } from "./admin.js";

const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...extra } });
const str = (v, max) => String(v ?? "").trim().slice(0, max);

function makeRef() {
  const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const b = crypto.getRandomValues(new Uint8Array(6));
  return "JRC-" + [...b].map((x) => a[x % a.length]).join("");
}

async function listCars(env) {
  const [settings, images] = await Promise.all([loadSettings(env), loadImages(env)]);
  const cars = CARS.map((c) => {
    const m = merged(c, settings.get(c.id));
    const imgs = images.get(c.id);
    return { ...m, gallery: imgs && imgs.length ? imgs.map((i) => i.url) : null };
  });
  return json({ cars }, 200, { "cache-control": "public, max-age=15" });
}

async function media(env, id) {
  const row = await env.jarray_bookings.prepare("SELECT mime, data FROM car_images WHERE id = ? AND data IS NOT NULL").bind(id).first();
  if (!row) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(row.data), {
    headers: { "content-type": row.mime || "image/jpeg", "cache-control": "public, max-age=31536000, immutable" },
  });
}

async function createBooking(request, env) {
  let b;
  try { b = await request.json(); } catch { return json({ error: "bad_request" }, 400); }
  if (b.website) return json({ ok: true, ref: "JRC-000000" }); // honeypot: bots fill this hidden field

  const base = CARS.find((c) => c.id === b.car);
  const pickupAt = str(b.pickupAt, 16), returnAt = str(b.returnAt, 16);
  const pa = new Date(pickupAt), ra = new Date(returnAt);
  const name = str(b.name, 100), phone = str(b.phone, 30);
  const pickupLoc = str(b.pickupLoc, 100), returnLoc = str(b.returnLoc, 100);

  if (!base || !name || phone.replace(/\D/g, "").length < 8 ||
      !LOCATIONS.includes(pickupLoc) || !LOCATIONS.includes(returnLoc) ||
      isNaN(pa) || isNaN(ra) || ra <= pa) return json({ error: "invalid" }, 400);

  const car = merged(base, (await loadSettings(env)).get(base.id));
  if (!car.active) return json({ error: "unavailable" }, 400);

  const days = Math.max(1, Math.ceil((ra - pa) / 864e5));
  if (days > 90) return json({ error: "invalid" }, 400);
  const total = days * car.price; // computed server-side from the live price
  const lang = b.lang === "en" || b.lang === "ar" ? b.lang : "fr";

  for (let i = 0; i < 3; i++) {
    const ref = makeRef();
    try {
      await env.jarray_bookings.prepare(
        `INSERT INTO bookings (ref, car_id, car_name, pickup_loc, pickup_at, return_loc, return_at, days, total, name, phone, email, notes, source, lang)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
      ).bind(ref, base.id, base.name, pickupLoc, pickupAt, returnLoc, returnAt, days, total, name, phone,
             str(b.email, 120) || null, str(b.notes, 1000) || null, str(b.source, 60) || null, lang).run();
      return json({ ok: true, ref });
    } catch (e) {
      if (!String(e).includes("UNIQUE")) return json({ error: "server" }, 500);
    }
  }
  return json({ error: "server" }, 500);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname === "/api/cars" && request.method === "GET") return listCars(env);
    if (pathname === "/api/bookings" && request.method === "POST") return createBooking(request, env);
    const m = pathname.match(/^\/media\/(\d+)$/);
    if (m && request.method === "GET") return media(env, +m[1]);

    // admin.<domain>: the root goes straight to the admin
    if (url.hostname.startsWith("admin.") && pathname === "/") return Response.redirect(new URL("/admin", request.url).href, 302);
    if (pathname === "/admin" || pathname === "/admin.csv" || pathname.startsWith("/admin/")) return handleAdmin(request, env, url);

    return env.ASSETS.fetch(request);
  },
};
