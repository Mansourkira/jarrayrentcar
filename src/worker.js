// Cloudflare Worker:
//  - GET  /api/cars       live prices / availability (edited in the admin page)
//  - POST /api/bookings   stores a booking request in D1
//  - /admin ...           password-protected admin: prices + bookings (works on admin.<domain> too)
// Everything else is served from the static site (env.ASSETS).
import { CARS, LOCATIONS } from "./data/config.js";

const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...extra } });

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ESC[c]);
const str = (v, max) => String(v ?? "").trim().slice(0, max);

function makeRef() {
  const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const b = crypto.getRandomValues(new Uint8Array(6));
  return "JRC-" + [...b].map((x) => a[x % a.length]).join("");
}

// ---------- Live prices ----------
// Values saved in the admin (table car_settings) override the defaults of src/data/config.js.
async function loadSettings(env) {
  try {
    const { results } = await env.jarray_bookings.prepare("SELECT id, price, deposit, active FROM car_settings").all();
    return new Map(results.map((r) => [r.id, r]));
  } catch {
    return new Map(); // table not created yet: fall back to the defaults
  }
}
const merged = (car, set) => ({
  id: car.id,
  price: set ? set.price : car.price,
  deposit: set ? set.deposit : car.deposit,
  active: set ? !!set.active : true,
});

async function listCars(env) {
  const settings = await loadSettings(env);
  return json({ cars: CARS.map((c) => merged(c, settings.get(c.id))) }, 200, { "cache-control": "public, max-age=15" });
}

// ---------- Bookings ----------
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

// ---------- Admin ----------
function authorized(request, env) {
  if (!env.ADMIN_PASSWORD) return false;
  const h = request.headers.get("authorization") || "";
  if (!h.startsWith("Basic ")) return false;
  let pass = "";
  try { pass = atob(h.slice(6)).split(":").slice(1).join(":"); } catch { return false; }
  const a = new TextEncoder().encode(pass), b = new TextEncoder().encode(env.ADMIN_PASSWORD);
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}
const deny = () =>
  new Response("Mot de passe requis", { status: 401, headers: { "www-authenticate": 'Basic realm="Jarray Rent Car admin"' } });

const STATUS_LABEL = { new: "Nouvelle", confirmed: "Confirmée", cancelled: "Annulée" };
const GEARBOX = { manual: "Manuelle", auto: "Automatique" };

const PAGE_CSS = `body{font:14px system-ui,sans-serif;margin:0;background:#f3f4f1;color:#0b1620}
header{background:#0b1620;color:#fff;padding:14px 20px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
header a{color:#5fd0d8}main{padding:16px;overflow-x:auto;max-width:1400px;margin:auto}h2{margin:22px 0 10px}
table{border-collapse:collapse;width:100%;background:#fff;border-radius:10px;overflow:hidden}
th,td{padding:10px 12px;text-align:left;vertical-align:middle;border-bottom:1px solid #e1e4e0}th{background:#e9ece8;font-size:12px;text-transform:uppercase;letter-spacing:.04em}
tr.new td:first-child{border-left:4px solid #0a6b73}tr.confirmed td:first-child{border-left:4px solid #1f9d55}tr.cancelled{opacity:.5}small{color:#4a5763}select{padding:6px}
input[type=number]{width:90px;padding:7px;border:1.5px solid #cfd6d2;border-radius:8px;font:inherit}
button.save{background:#0a6b73;color:#fff;border:0;border-radius:8px;padding:8px 14px;font-weight:700;cursor:pointer}
.ok{color:#1f9d55;font-weight:700}.off td{opacity:.55}.hint{color:#4a5763;margin:0 0 10px}
img.thumb{width:72px;height:45px;object-fit:cover;border-radius:6px;display:block}`;

async function adminPage(env, url) {
  const settings = await loadSettings(env);
  const saved = url.searchParams.get("saved");
  const carRows = CARS.map((c) => {
    const m = merged(c, settings.get(c.id));
    return `<tr class="${m.active ? "" : "off"}"><form method="post" action="/admin/cars">
      <input type="hidden" name="id" value="${esc(c.id)}">
      <td><img class="thumb" src="${esc(c.image)}" alt=""></td>
      <td><b>${esc(c.name)}</b><br><small>${esc(GEARBOX[c.gearbox] || c.gearbox)}</small></td>
      <td><input type="number" name="price" min="1" max="5000" value="${m.price}"> DT</td>
      <td><input type="number" name="deposit" min="0" max="20000" value="${m.deposit}"> DT</td>
      <td><label><input type="checkbox" name="active" value="1"${m.active ? " checked" : ""}> Disponible</label></td>
      <td><button class="save" type="submit">Enregistrer</button>${saved === c.id ? ' <span class="ok">✓ enregistré</span>' : ""}</td>
    </form></tr>`;
  }).join("");

  const { results } = await env.jarray_bookings.prepare("SELECT * FROM bookings ORDER BY id DESC LIMIT 500").all();
  const rows = results.map((r) => `
    <tr class="${esc(r.status)}">
      <td>${esc(r.created_at)}<br><b>${esc(r.ref)}</b></td>
      <td><b>${esc(r.name)}</b><br><a href="tel:${esc(r.phone)}">${esc(r.phone)}</a>${r.email ? `<br>${esc(r.email)}` : ""}</td>
      <td>${esc(r.car_name)}</td>
      <td>${esc(r.pickup_at.replace("T", " "))}<br>${esc(r.pickup_loc)}</td>
      <td>${esc(r.return_at.replace("T", " "))}<br>${esc(r.return_loc)}</td>
      <td>${r.days} j · <b>${r.total} DT</b></td>
      <td>${esc(r.notes)}<br><small>${esc(r.source)}</small></td>
      <td><form method="post" action="/admin/status"><input type="hidden" name="id" value="${r.id}">
        <select name="status" onchange="this.form.submit()">
          ${Object.keys(STATUS_LABEL).map((s) => `<option value="${s}"${s === r.status ? " selected" : ""}>${STATUS_LABEL[s]}</option>`).join("")}
        </select></form></td>
    </tr>`).join("");

  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>Admin — Jarray Rent Car</title><style>${PAGE_CSS}</style></head>
<body><header><b>Jarray Rent Car · Administration</b><span><a href="#prix">Prix</a> · <a href="#resa">Réservations (${results.length})</a> · <a href="/admin.csv">Exporter CSV</a></span></header>
<main>
<h2 id="prix">Prix et disponibilité des voitures</h2>
<p class="hint">Les changements apparaissent sur le site en quelques secondes. « Disponible » décoché = la voiture est cachée du site.</p>
<table><thead><tr><th></th><th>Voiture</th><th>Prix / jour</th><th>Caution</th><th>Site</th><th></th></tr></thead><tbody>${carRows}</tbody></table>
<h2 id="resa">Réservations</h2>
<table><thead><tr><th>Reçue</th><th>Client</th><th>Voiture</th><th>Départ</th><th>Retour</th><th>Durée / total</th><th>Message / source</th><th>Statut</th></tr></thead>
<tbody>${rows || '<tr><td colspan="8">Aucune réservation pour le moment.</td></tr>'}</tbody></table></main></body></html>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}

async function adminCsv(env) {
  const { results } = await env.jarray_bookings.prepare("SELECT * FROM bookings ORDER BY id DESC").all();
  const cols = ["ref", "created_at", "status", "car_name", "pickup_loc", "pickup_at", "return_loc", "return_at", "days", "total", "name", "phone", "email", "notes", "source", "lang"];
  // prefix risky leading characters so spreadsheets don't run client-supplied formulas
  const cell = (v) => {
    let s = String(v ?? "");
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  };
  const csv = "﻿" + [cols.join(","), ...results.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\n");
  return new Response(csv, {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="reservations.csv"', "cache-control": "no-store" },
  });
}

async function adminStatus(request, env) {
  const f = await request.formData();
  const id = parseInt(f.get("id"), 10), status = f.get("status");
  if (id && STATUS_LABEL[status]) {
    await env.jarray_bookings.prepare("UPDATE bookings SET status = ? WHERE id = ?").bind(status, id).run();
  }
  return Response.redirect(new URL("/admin#resa", request.url).href, 303);
}

async function adminCars(request, env) {
  const f = await request.formData();
  const id = String(f.get("id") || "");
  const price = parseInt(f.get("price"), 10), deposit = parseInt(f.get("deposit"), 10);
  const active = f.get("active") ? 1 : 0;
  if (!CARS.some((c) => c.id === id) || !(price >= 1 && price <= 5000) || !(deposit >= 0 && deposit <= 20000)) {
    return new Response("Valeurs invalides", { status: 400 });
  }
  await env.jarray_bookings.prepare(
    `INSERT INTO car_settings (id, price, deposit, active, updated_at) VALUES (?,?,?,?, datetime('now'))
     ON CONFLICT(id) DO UPDATE SET price = excluded.price, deposit = excluded.deposit, active = excluded.active, updated_at = excluded.updated_at`
  ).bind(id, price, deposit, active).run();
  return Response.redirect(new URL(`/admin?saved=${encodeURIComponent(id)}#prix`, request.url).href, 303);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname === "/api/cars" && request.method === "GET") return listCars(env);
    if (pathname === "/api/bookings" && request.method === "POST") return createBooking(request, env);

    // admin.<domain>: the root goes straight to the admin page
    if (url.hostname.startsWith("admin.") && pathname === "/") return Response.redirect(new URL("/admin", request.url).href, 302);

    if (pathname === "/admin" || pathname === "/admin.csv" || pathname === "/admin/status" || pathname === "/admin/cars") {
      if (!authorized(request, env)) return deny();
      if (request.method === "GET" && pathname === "/admin") return adminPage(env, url);
      if (request.method === "GET" && pathname === "/admin.csv") return adminCsv(env);
      if (request.method === "POST") {
        // CSRF guard: forms must come from this same origin
        const o = request.headers.get("origin");
        if (o && o !== url.origin) return new Response("Forbidden", { status: 403 });
        if (pathname === "/admin/status") return adminStatus(request, env);
        if (pathname === "/admin/cars") return adminCars(request, env);
      }
      return new Response("Not found", { status: 404 });
    }
    return env.ASSETS.fetch(request);
  },
};
