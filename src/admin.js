// Admin portal: login, cars (prices, availability, photos) and bookings.
// Server-rendered HTML, a small inline script for theme / progress bar / photo uploads.
import { CARS } from "./data/config.js";

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ESC[c]);
const db = (env) => env.jarray_bookings;

// ---------- Shared data helpers (also used by the public API) ----------
// Values saved in the admin override the defaults of src/data/config.js.
export async function loadSettings(env) {
  try {
    const { results } = await db(env).prepare("SELECT id, price, deposit, active FROM car_settings").all();
    return new Map(results.map((r) => [r.id, r]));
  } catch {
    return new Map(); // table not created yet: fall back to the defaults
  }
}
export const merged = (car, set) => ({
  id: car.id,
  price: set ? set.price : car.price,
  deposit: set ? set.deposit : car.deposit,
  active: set ? !!set.active : true,
});
export async function loadImages(env) {
  const map = new Map();
  try {
    const { results } = await db(env).prepare("SELECT id, car_id, src FROM car_images ORDER BY car_id, position, id").all();
    for (const r of results) {
      if (!map.has(r.car_id)) map.set(r.car_id, []);
      map.get(r.car_id).push({ id: r.id, url: r.src || `/media/${r.id}` });
    }
  } catch {}
  return map;
}

// ---------- Session ----------
// Signed cookie; the key is derived from ADMIN_PASSWORD, so changing the password logs everybody out.
const SESSION_DAYS = 30;
const enc = new TextEncoder();
const adminUser = (env) => (env.ADMIN_USER || "admin").toLowerCase();

function safeEqual(x, y) {
  const a = enc.encode(String(x)), b = enc.encode(String(y));
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a[i] || 0) ^ (b[i] || 0);
  return d === 0;
}
async function sign(env, msg) {
  const key = await crypto.subtle.importKey("raw", enc.encode("jrc-session:" + env.ADMIN_PASSWORD), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(msg));
  return btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/[+/=]/g, (c) => ({ "+": "-", "/": "_", "=": "" }[c]));
}
async function authorized(request, env) {
  if (!env.ADMIN_PASSWORD) return false;
  const m = (request.headers.get("cookie") || "").match(/(?:^|;\s*)jrc_admin=([^;]+)/);
  if (!m) return false;
  const [exp, sig] = m[1].split(".");
  if (!exp || !sig || Date.now() > Number(exp)) return false;
  return safeEqual(sig, await sign(env, exp));
}
const cookie = (value, maxAge) => `jrc_admin=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
const redirect = (url, request) => Response.redirect(new URL(url, request.url).href, 303);
const html = (body, status = 200, extra = {}) =>
  new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", ...extra } });

// ---------- Styles & client script ----------
const CSS = `
:root{--bg:#f3f5f8;--panel:#fff;--panel2:#f7f9fb;--ink:#0d1b26;--muted:#62717e;--line:#e3e8ee;--accent:#0a8a94;--accent2:#0ca0ab;--accentSoft:#e0f4f5;
--side:#0b1620;--sideInk:#c9d6df;--danger:#d64550;--ok:#1f9d55;--warn:#d98a00;--shadow:0 1px 2px rgba(16,30,45,.05),0 8px 24px rgba(16,30,45,.06)}
html[data-theme=dark]{--bg:#0a141d;--panel:#0f1e2b;--panel2:#132634;--ink:#e6eef4;--muted:#8ea3b3;--line:#1f3546;--accentSoft:#0d3a40;--side:#07101a;--shadow:0 1px 2px rgba(0,0,0,.3),0 10px 30px rgba(0,0,0,.25)}
*{box-sizing:border-box}body{margin:0;font:14px/1.5 "Inter",system-ui,-apple-system,"Segoe UI",sans-serif;background:var(--bg);color:var(--ink)}
a{color:inherit;text-decoration:none}button,input,select{font:inherit;color:inherit}
#progress{position:fixed;top:0;left:0;height:3px;width:0;background:linear-gradient(90deg,var(--accent),#5fd0d8);z-index:100;box-shadow:0 0 10px #5fd0d8;opacity:0;transition:width .25s,opacity .3s}
#progress.run{opacity:1;animation:prog 8s cubic-bezier(.1,.7,.2,1) forwards}@keyframes prog{0%{width:0}20%{width:45%}100%{width:92%}}
.spin{width:16px;height:16px;border:2px solid rgba(255,255,255,.35);border-top-color:#fff;border-radius:50%;animation:sp .7s linear infinite;display:none}@keyframes sp{to{transform:rotate(360deg)}}
.is-loading .spin{display:inline-block}.is-loading{pointer-events:none;opacity:.85}
.app{display:grid;grid-template-columns:250px 1fr;min-height:100vh}
.side{background:var(--side);color:var(--sideInk);padding:22px 14px;display:flex;flex-direction:column;gap:6px;position:sticky;top:0;height:100vh}
.brand{display:flex;align-items:center;gap:10px;padding:4px 10px 22px;color:#fff;font-weight:800;font-size:15px}.brand img{width:38px;height:38px;border-radius:10px;object-fit:cover}
.brand small{display:block;font-weight:500;color:#7f97a8;font-size:12px}
.nav{display:flex;align-items:center;gap:12px;padding:11px 12px;border-radius:10px;font-weight:600;transition:background .15s,color .15s}
.nav:hover{background:rgba(255,255,255,.06);color:#fff}.nav.on{background:linear-gradient(90deg,rgba(10,138,148,.35),rgba(10,138,148,.12));color:#fff;box-shadow:inset 3px 0 0 #5fd0d8}
.nav svg{width:19px;height:19px;flex:none}.nav .count{margin-left:auto;background:#5fd0d8;color:#06222a;border-radius:999px;font-size:11px;font-weight:800;padding:1px 8px}
.side .sep{flex:1}.side .foot{font-size:12px;color:#6c8394;padding:10px 12px}
.top{display:flex;align-items:center;gap:14px;padding:14px 28px;background:var(--panel);border-bottom:1px solid var(--line);position:sticky;top:0;z-index:10}
.top h1{font-size:18px;margin:0;flex:1}
.iconbtn{width:38px;height:38px;display:grid;place-items:center;border-radius:10px;border:1px solid var(--line);background:var(--panel2);cursor:pointer}
.iconbtn svg{width:18px;height:18px}.iconbtn .sun{display:none}html[data-theme=dark] .iconbtn .sun{display:block}html[data-theme=dark] .iconbtn .moon{display:none}
.profile{display:flex;align-items:center;gap:10px;padding:4px 12px 4px 4px;border:1px solid var(--line);border-radius:999px;background:var(--panel2)}
.avatar{width:32px;height:32px;border-radius:50%;display:grid;place-items:center;background:linear-gradient(135deg,var(--accent),#5fd0d8);color:#fff;font-weight:800}
.profile b{display:block;font-size:13px;line-height:1.1}.profile small{color:var(--muted);font-size:11px}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;border:0;border-radius:10px;padding:9px 16px;font-weight:700;cursor:pointer;background:var(--accent);color:#fff;transition:background .15s,transform .1s}
.btn:hover{background:var(--accent2)}.btn:active{transform:translateY(1px)}.btn.ghost{background:transparent;border:1px solid var(--line);color:var(--ink)}.btn.ghost:hover{background:var(--panel2)}
.btn.sm{padding:7px 12px;font-size:13px}.btn.danger{background:transparent;color:var(--danger);border:1px solid var(--line)}.btn.danger:hover{background:rgba(214,69,80,.1)}
main{padding:26px 28px 40px;max-width:1300px;width:100%}
.lead{color:var(--muted);margin:0 0 18px}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:14px;margin-bottom:20px}
.stat{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:16px 18px;box-shadow:var(--shadow)}.stat small{color:var(--muted);font-weight:600}.stat b{display:block;font-size:24px;margin-top:2px}
.card{background:var(--panel);border:1px solid var(--line);border-radius:16px;box-shadow:var(--shadow);overflow:hidden}
.card-head{display:flex;align-items:center;gap:10px;padding:14px 18px;border-bottom:1px solid var(--line);flex-wrap:wrap}.card-head h2{font-size:15px;margin:0;flex:1}
.tbl{width:100%;border-collapse:separate;border-spacing:0}
.tbl th{font-size:11.5px;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);font-weight:700;text-align:left;padding:12px 16px;background:var(--panel2);border-bottom:1px solid var(--line);white-space:nowrap}
.tbl td{padding:14px 16px;border-bottom:1px solid var(--line);vertical-align:middle}.tbl tr:last-child td{border-bottom:0}
.tbl tbody tr{transition:background .15s}.tbl tbody tr:hover{background:var(--panel2)}
.carcell{display:flex;align-items:center;gap:14px}.carcell img{width:84px;height:54px;border-radius:10px;object-fit:cover;background:var(--panel2)}
.carcell b{display:block}.muted{color:var(--muted);font-size:12.5px}
.field{display:flex;align-items:center;border:1.5px solid var(--line);border-radius:10px;background:var(--panel);overflow:hidden;width:130px;transition:border-color .15s}
.field:focus-within{border-color:var(--accent)}.field input{border:0;outline:0;background:transparent;padding:8px 10px;width:100%;min-width:0}.field span{padding:0 10px;color:var(--muted);font-size:12px;font-weight:700}
.switch{position:relative;display:inline-flex;align-items:center;gap:10px;cursor:pointer;user-select:none}.switch input{position:absolute;opacity:0}
.switch i{width:40px;height:22px;border-radius:999px;background:#c5ced6;position:relative;transition:background .2s}html[data-theme=dark] .switch i{background:#2c4556}
.switch i::after{content:"";position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:#fff;transition:transform .2s;box-shadow:0 1px 3px rgba(0,0,0,.25)}
.switch input:checked+i{background:var(--ok)}.switch input:checked+i::after{transform:translateX(18px)}.switch input:focus-visible+i{outline:2px solid var(--accent);outline-offset:2px}
.pill{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:700}.pill::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor}
.pill.new{background:rgba(10,138,148,.12);color:var(--accent)}.pill.confirmed{background:rgba(31,157,85,.12);color:var(--ok)}.pill.cancelled{background:rgba(214,69,80,.1);color:var(--danger)}
.saved{color:var(--ok);font-weight:700;font-size:12px;animation:fade 3s forwards}@keyframes fade{70%{opacity:1}to{opacity:0}}
.tabs{display:flex;gap:4px;background:var(--panel2);padding:4px;border-radius:12px;border:1px solid var(--line)}
.tabs a{padding:7px 14px;border-radius:9px;font-weight:600;color:var(--muted);font-size:13px}.tabs a.on{background:var(--panel);color:var(--ink);box-shadow:var(--shadow)}.tabs a em{font-style:normal;opacity:.6;margin-left:4px}
.statusSel{padding:7px 10px;border-radius:9px;border:1.5px solid var(--line);background:var(--panel);cursor:pointer}
.pager{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 18px;border-top:1px solid var(--line);flex-wrap:wrap}
.pager .pages{display:flex;gap:4px}.pager a,.pager span.cur{min-width:34px;height:34px;display:grid;place-items:center;border-radius:9px;border:1px solid var(--line);font-weight:600;padding:0 10px}
.pager a:hover{background:var(--panel2)}.pager span.cur{background:var(--accent);border-color:var(--accent);color:#fff}.pager .dis{opacity:.35;pointer-events:none}
.empty{padding:50px 20px;text-align:center;color:var(--muted)}
dialog.photos{border:0;padding:0;border-radius:18px;width:min(860px,94vw);background:var(--panel);color:var(--ink);box-shadow:0 30px 80px rgba(0,0,0,.4)}
dialog.photos::backdrop{background:rgba(5,12,18,.6);backdrop-filter:blur(3px)}
.dlg-head{display:flex;align-items:center;gap:10px;padding:16px 20px;border-bottom:1px solid var(--line)}.dlg-head h3{margin:0;flex:1;font-size:16px}
.dlg-body{padding:20px;max-height:70vh;overflow:auto}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:14px}
.ph{position:relative;border-radius:12px;overflow:hidden;border:1px solid var(--line);background:var(--panel2)}.ph img{display:block;width:100%;aspect-ratio:16/10;object-fit:cover}
.ph .bar{display:flex;gap:6px;padding:8px}.ph .bar form{flex:1}.ph .bar .btn{width:100%}
.ph .cover{position:absolute;top:8px;left:8px;background:var(--accent);color:#fff;font-size:11px;font-weight:800;padding:3px 9px;border-radius:999px}
.drop{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;border:2px dashed var(--line);border-radius:12px;min-height:150px;cursor:pointer;color:var(--muted);text-align:center;padding:14px;transition:border-color .15s,background .15s}
.drop:hover,.drop.over{border-color:var(--accent);background:var(--accentSoft);color:var(--ink)}.drop svg{width:28px;height:28px}.drop input{display:none}
.menu{display:none}
@media (max-width:900px){.app{grid-template-columns:1fr}.side{position:fixed;inset:0 auto 0 0;width:250px;z-index:50;transform:translateX(-100%);transition:transform .25s}
body.nav-open .side{transform:none;box-shadow:0 0 0 100vmax rgba(0,0,0,.45)}.menu{display:grid}.top{padding:12px 16px}main{padding:18px 14px}.profile div{display:none}
.tbl thead{display:none}.tbl,.tbl tbody,.tbl tr,.tbl td{display:block;width:100%}.tbl tr{border-bottom:1px solid var(--line);padding:8px 0}.tbl td{border:0;padding:6px 16px}
.tbl td[data-l]::before{content:attr(data-l);display:block;font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);font-weight:700;margin-bottom:3px}}`;

const THEME_HEAD = `<script>try{document.documentElement.dataset.theme=localStorage.getItem("adminTheme")||(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light")}catch(e){}</script>`;

// Runs in the browser
const CLIENT = `(() => {
const bar = document.getElementById("progress");
const go = () => { bar.classList.remove("run"); void bar.offsetWidth; bar.classList.add("run"); };
addEventListener("pageshow", () => { bar.classList.remove("run"); document.querySelectorAll(".is-loading").forEach((b) => b.classList.remove("is-loading")); });
document.addEventListener("click", (e) => {
  const a = e.target.closest("a[href]");
  if (a && !a.target && !a.hasAttribute("download") && a.origin === location.origin && !e.ctrlKey && !e.metaKey && !a.href.endsWith(".csv")) go();
});
document.addEventListener("submit", (e) => {
  if (e.defaultPrevented) return;
  const f = e.target;
  if (f.dataset.confirm && !confirm(f.dataset.confirm)) return e.preventDefault();
  go();
  const b = e.submitter || f.querySelector("button[type=submit]") || document.querySelector('button[form="' + f.id + '"]');
  if (b) b.classList.add("is-loading");
});
const t = document.getElementById("themeBtn");
if (t) t.onclick = () => { const n = document.documentElement.dataset.theme === "dark" ? "light" : "dark"; document.documentElement.dataset.theme = n; try { localStorage.setItem("adminTheme", n); } catch (e) {} };
const m = document.getElementById("menuBtn");
if (m) { m.onclick = () => document.body.classList.toggle("nav-open"); document.addEventListener("click", (e) => { if (document.body.classList.contains("nav-open") && !e.target.closest(".side,#menuBtn")) document.body.classList.remove("nav-open"); }); }
document.querySelectorAll(".switch input").forEach((i) => i.addEventListener("change", () => { i.parentNode.querySelector(".muted").textContent = i.checked ? "Visible" : "Cachée"; }));
document.querySelectorAll("select[data-auto]").forEach((s) => s.addEventListener("change", () => s.form.requestSubmit()));

// Photos dialogs
document.querySelectorAll("[data-open]").forEach((b) => (b.onclick = () => document.getElementById(b.dataset.open).showModal()));
document.querySelectorAll("dialog.photos").forEach((d) => d.addEventListener("click", (e) => { if (e.target === d || e.target.closest("[data-close]")) d.close(); }));
const open = new URLSearchParams(location.search).get("photos");
if (open) { const d = document.getElementById("ph-" + open); if (d) d.showModal(); }

// Upload: resize in the browser (max 1600px, JPEG) then send one by one
function resize(file) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1600 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      c.toBlob((b) => (b ? res(b) : rej(new Error("resize"))), "image/jpeg", 0.85);
    };
    img.onerror = () => rej(new Error("Image illisible"));
    img.src = URL.createObjectURL(file);
  });
}
async function upload(drop, files) {
  const car = drop.dataset.car, label = drop.querySelector("b");
  files = [...files].filter((f) => f.type.startsWith("image/"));
  if (!files.length) return;
  go(); drop.classList.add("is-loading");
  try {
    for (let i = 0; i < files.length; i++) {
      label.textContent = "Envoi " + (i + 1) + " / " + files.length + "…";
      const fd = new FormData();
      fd.append("car", car);
      fd.append("file", await resize(files[i]), "photo.jpg");
      const r = await fetch("/admin/images", { method: "POST", body: fd });
      if (!r.ok) throw new Error(await r.text());
    }
    const u = new URL(location.href); u.searchParams.set("photos", car); location.href = u.href;
  } catch (err) {
    alert("Échec de l'envoi : " + err.message);
    location.reload();
  }
}
document.querySelectorAll(".drop").forEach((drop) => {
  const input = drop.querySelector("input");
  input.onchange = () => upload(drop, input.files);
  drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("over"); });
  drop.addEventListener("dragleave", () => drop.classList.remove("over"));
  drop.addEventListener("drop", (e) => { e.preventDefault(); drop.classList.remove("over"); upload(drop, e.dataTransfer.files); });
});
})();`;

const ICON = {
  car: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 17h14M3 13l2-6a2 2 0 0 1 2-1.5h10A2 2 0 0 1 19 7l2 6v4a1 1 0 0 1-1 1h-1M3 13v4a1 1 0 0 0 1 1h1M3 13h18"/><circle cx="7.5" cy="17" r="1.8"/><circle cx="16.5" cy="17" r="1.8"/></svg>',
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4.5" width="18" height="16.5" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/></svg>',
  dl: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m0 0-4.5-4.5M12 15l4.5-4.5M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>',
  site: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>',
  out: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H3"/></svg>',
  moon: '<svg class="moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>',
  sun: '<svg class="sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg>',
  img: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.8"/><path d="m21 15-5-5L5 21"/></svg>',
  up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg>',
};

function page({ title, active, env, body, newCount = 0 }) {
  const user = adminUser(env);
  const name = user.charAt(0).toUpperCase() + user.slice(1);
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${esc(title)} — Jarray Rent Car</title>${THEME_HEAD}<style>${CSS}</style></head>
<body><div id="progress"></div><div class="app">
<aside class="side">
  <div class="brand"><img src="/images/logo.jpg" alt=""><div>Jarray Rent Car<small>Administration</small></div></div>
  <a class="nav${active === "cars" ? " on" : ""}" href="/admin/cars">${ICON.car}Voitures</a>
  <a class="nav${active === "bookings" ? " on" : ""}" href="/admin/bookings">${ICON.cal}Réservations${newCount ? `<span class="count">${newCount}</span>` : ""}</a>
  <a class="nav" href="/admin.csv" download>${ICON.dl}Exporter CSV</a>
  <a class="nav" href="/" target="_blank" rel="noopener">${ICON.site}Voir le site</a>
  <div class="sep"></div><div class="foot">© ${new Date().getFullYear()} Jarray Rent Car</div>
</aside>
<div>
  <header class="top">
    <button class="iconbtn menu" id="menuBtn" type="button" aria-label="Menu">${ICON.menu}</button>
    <h1>${esc(title)}</h1>
    <button class="iconbtn" id="themeBtn" type="button" aria-label="Mode clair / sombre" title="Mode clair / sombre">${ICON.moon}${ICON.sun}</button>
    <div class="profile"><span class="avatar">${esc(name.charAt(0))}</span><div><b>${esc(name)}</b><small>Administrateur</small></div></div>
    <a class="btn ghost sm" href="/admin/logout" title="Déconnexion">${ICON.out.replace("<svg", '<svg width="16" height="16"')}<span>Déconnexion</span></a>
  </header>
  <main>${body}</main>
</div></div><script>${CLIENT}</script></body></html>`;
}

function pager(base, pageNo, pages, total, per, extra = {}) {
  if (total === 0) return "";
  const href = (p) => { const q = new URLSearchParams({ ...extra, page: p }); return `${base}?${q}`; };
  const from = (pageNo - 1) * per + 1, to = Math.min(total, pageNo * per);
  const nums = [];
  for (let p = 1; p <= pages; p++) {
    if (p === 1 || p === pages || Math.abs(p - pageNo) <= 1) nums.push(p);
    else if (nums[nums.length - 1] !== "…") nums.push("…");
  }
  return `<div class="pager"><span class="muted">${from}–${to} sur ${total}</span><div class="pages">
    <a class="${pageNo <= 1 ? "dis" : ""}" href="${href(pageNo - 1)}" aria-label="Précédent">‹</a>
    ${nums.map((p) => (p === "…" ? '<span class="muted" style="padding:0 4px;align-self:center">…</span>' : p === pageNo ? `<span class="cur">${p}</span>` : `<a href="${href(p)}">${p}</a>`)).join("")}
    <a class="${pageNo >= pages ? "dis" : ""}" href="${href(pageNo + 1)}" aria-label="Suivant">›</a></div></div>`;
}
const pageParam = (url) => Math.max(1, parseInt(url.searchParams.get("page"), 10) || 1);
const newCount = async (env) => (await db(env).prepare("SELECT COUNT(*) n FROM bookings WHERE status = 'new'").first()).n;

// ---------- Login ----------
function loginPage(error = "", status = 200) {
  return html(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>Connexion — Jarray Rent Car</title><style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;font:15px system-ui,-apple-system,"Segoe UI",sans-serif;
background:radial-gradient(1200px 600px at 20% 0%,#123a4f,transparent),radial-gradient(900px 500px at 100% 100%,#0a4a52,transparent),#08121b;color:#fff;padding:20px}
#progress{position:fixed;top:0;left:0;height:3px;width:0;background:linear-gradient(90deg,#0a8a94,#5fd0d8);box-shadow:0 0 12px #5fd0d8;opacity:0}
#progress.run{opacity:1;animation:prog 6s cubic-bezier(.1,.7,.2,1) forwards}@keyframes prog{0%{width:0}25%{width:50%}100%{width:92%}}
.card{width:100%;max-width:400px;background:rgba(16,34,49,.75);backdrop-filter:blur(14px);border:1px solid rgba(95,208,216,.15);border-radius:22px;padding:36px 30px;box-shadow:0 30px 80px rgba(0,0,0,.5);animation:in .5s ease-out}
@keyframes in{from{opacity:0;transform:translateY(14px)}}
.logo{width:68px;height:68px;border-radius:16px;object-fit:cover;display:block;margin:0 auto 16px;box-shadow:0 8px 24px rgba(0,0,0,.4)}
h1{margin:0 0 4px;font-size:1.4rem;text-align:center}p.sub{margin:0 0 26px;text-align:center;color:#8ea4b5}
label{display:block;font-weight:600;margin:0 0 6px;font-size:.88rem;color:#c9d6df}
input{width:100%;padding:13px 14px;border-radius:12px;border:1.5px solid #24435a;background:rgba(8,18,27,.7);color:#fff;font:inherit;margin-bottom:16px;transition:border-color .15s,box-shadow .15s}
input:focus{outline:0;border-color:#5fd0d8;box-shadow:0 0 0 4px rgba(95,208,216,.15)}
button{width:100%;display:flex;align-items:center;justify-content:center;gap:10px;padding:14px;border:0;border-radius:12px;background:linear-gradient(135deg,#0a8a94,#0ca0ab);color:#fff;font-weight:800;font-size:1rem;cursor:pointer;margin-top:6px;transition:filter .15s}
button:hover{filter:brightness(1.1)}button[disabled]{opacity:.8;cursor:progress}
.spin{width:18px;height:18px;border:2.5px solid rgba(255,255,255,.35);border-top-color:#fff;border-radius:50%;animation:sp .7s linear infinite;display:none}@keyframes sp{to{transform:rotate(360deg)}}
button[disabled] .spin{display:block}
.err{background:rgba(214,69,80,.15);border:1px solid rgba(214,69,80,.5);color:#ffb3bc;padding:10px 12px;border-radius:10px;margin-bottom:16px;font-size:.9rem;animation:shake .4s}
@keyframes shake{20%,60%{transform:translateX(-6px)}40%,80%{transform:translateX(6px)}}
</style></head><body><div id="progress"></div><form class="card" method="post" action="/admin/login" id="f">
<img class="logo" src="/images/logo.jpg" alt=""><h1>Jarray Rent Car</h1><p class="sub">Espace administration</p>
${error ? `<div class="err">${esc(error)}</div>` : ""}
<label for="u">Identifiant</label><input id="u" name="username" autocomplete="username" required autofocus>
<label for="p">Mot de passe</label><input id="p" name="password" type="password" autocomplete="current-password" required>
<button type="submit"><span class="spin"></span><span class="lbl">Se connecter</span></button></form>
<script>document.getElementById("f").addEventListener("submit",function(){var b=this.querySelector("button");setTimeout(function(){b.disabled=true},0);b.querySelector(".lbl").textContent="Connexion…";document.getElementById("progress").classList.add("run")});
addEventListener("pageshow",function(){var b=document.querySelector("button");b.disabled=false;b.querySelector(".lbl").textContent="Se connecter";document.getElementById("progress").classList.remove("run")});</script>
</body></html>`, status);
}

async function login(request, env) {
  const f = await request.formData();
  const okUser = safeEqual(String(f.get("username") || "").trim().toLowerCase(), adminUser(env));
  const okPass = env.ADMIN_PASSWORD && safeEqual(String(f.get("password") || ""), env.ADMIN_PASSWORD);
  if (!okUser || !okPass) {
    await new Promise((r) => setTimeout(r, 800)); // slow down guessing
    return loginPage("Identifiant ou mot de passe incorrect.", 401);
  }
  const exp = String(Date.now() + SESSION_DAYS * 864e5);
  return new Response(null, { status: 303, headers: { location: "/admin/cars", "set-cookie": cookie(`${exp}.${await sign(env, exp)}`, SESSION_DAYS * 86400) } });
}

// ---------- Cars ----------
const GEARBOX = { manual: "Manuelle", auto: "Automatique" };
const CARS_PER_PAGE = 8;
const MAX_PHOTOS = 20;

async function carsPage(env, url) {
  const [settings, images, nNew] = await Promise.all([loadSettings(env), loadImages(env), newCount(env)]);
  const saved = url.searchParams.get("saved");
  const total = CARS.length, pages = Math.max(1, Math.ceil(total / CARS_PER_PAGE));
  const pageNo = Math.min(pageParam(url), pages);
  const list = CARS.slice((pageNo - 1) * CARS_PER_PAGE, pageNo * CARS_PER_PAGE);
  const all = CARS.map((c) => merged(c, settings.get(c.id)));
  const prices = all.map((c) => c.price);

  const rows = list.map((c) => {
    const m = merged(c, settings.get(c.id));
    const imgs = images.get(c.id) || [];
    const cover = imgs[0]?.url || c.image;
    const f = `f-${esc(c.id)}`;
    return `<tr>
      <td data-l="Voiture"><div class="carcell"><img src="${esc(cover)}" alt="" loading="lazy"><div><b>${esc(c.name)}</b><span class="muted">${esc(GEARBOX[c.gearbox] || c.gearbox)} · ${c.seats} places</span></div></div></td>
      <td data-l="Prix / jour"><label class="field"><input form="${f}" type="number" name="price" min="1" max="5000" required value="${m.price}"><span>DT</span></label></td>
      <td data-l="Caution"><label class="field"><input form="${f}" type="number" name="deposit" min="0" max="20000" required value="${m.deposit}"><span>DT</span></label></td>
      <td data-l="Sur le site"><label class="switch"><input form="${f}" type="checkbox" name="active" value="1"${m.active ? " checked" : ""}><i></i><span class="muted">${m.active ? "Visible" : "Cachée"}</span></label></td>
      <td data-l="Photos"><button class="btn ghost sm" type="button" data-open="ph-${esc(c.id)}">${ICON.img.replace("<svg", '<svg width="16" height="16"')} ${imgs.length}</button></td>
      <td><form id="${f}" method="post" action="/admin/cars"><input type="hidden" name="id" value="${esc(c.id)}"><input type="hidden" name="page" value="${pageNo}"></form>
        <button class="btn sm" form="${f}" type="submit"><span class="spin"></span>Enregistrer</button> ${saved === c.id ? '<span class="saved">✓ Enregistré</span>' : ""}</td>
    </tr>`;
  }).join("");

  const dialogs = list.map((c) => {
    const imgs = images.get(c.id) || [];
    const back = `<input type="hidden" name="page" value="${pageNo}">`;
    return `<dialog class="photos" id="ph-${esc(c.id)}"><div class="dlg-head"><h3>Photos · ${esc(c.name)} <span class="muted">(${esc(GEARBOX[c.gearbox] || "")})</span></h3>
      <button class="iconbtn" type="button" data-close aria-label="Fermer">✕</button></div><div class="dlg-body">
      <p class="lead">La première photo est la photo principale de la carte. Les visiteurs voient toutes ces photos en cliquant sur la voiture.</p>
      <div class="grid">
      ${imgs.map((im, i) => `<div class="ph"><img src="${esc(im.url)}" alt="" loading="lazy">${i === 0 ? '<span class="cover">Principale</span>' : ""}
        <div class="bar">${i > 0 ? `<form method="post" action="/admin/images/cover"><input type="hidden" name="id" value="${im.id}">${back}<button class="btn ghost sm" type="submit"><span class="spin" style="border-top-color:var(--accent)"></span>★ Principale</button></form>` : ""}
        <form method="post" action="/admin/images/delete" data-confirm="Supprimer cette photo ?"><input type="hidden" name="id" value="${im.id}">${back}<button class="btn danger sm" type="submit">Supprimer</button></form></div></div>`).join("")}
      ${imgs.length < MAX_PHOTOS ? `<label class="drop" data-car="${esc(c.id)}">${ICON.up}<b>Ajouter des photos</b><span class="muted">Cliquez ou glissez des images ici</span><input type="file" accept="image/*" multiple></label>` : ""}
      </div></div></dialog>`;
  }).join("");

  const body = `<p class="lead">Modifiez les prix, la caution, la visibilité et les photos de chaque voiture. Les changements apparaissent sur le site en quelques secondes.</p>
  <div class="stats">
    <div class="stat"><small>Voitures</small><b>${total}</b></div>
    <div class="stat"><small>Visibles sur le site</small><b>${all.filter((c) => c.active).length}</b></div>
    <div class="stat"><small>Prix / jour</small><b>${Math.min(...prices)} – ${Math.max(...prices)} DT</b></div>
    <div class="stat"><small>Nouvelles réservations</small><b>${nNew}</b></div>
  </div>
  <div class="card"><div class="card-head"><h2>Flotte</h2></div>
  <table class="tbl"><thead><tr><th>Voiture</th><th>Prix / jour</th><th>Caution</th><th>Sur le site</th><th>Photos</th><th></th></tr></thead><tbody>${rows}</tbody></table>
  ${pager("/admin/cars", pageNo, pages, total, CARS_PER_PAGE)}</div>${dialogs}`;
  return html(page({ title: "Voitures", active: "cars", env, body, newCount: nNew }));
}

async function saveCar(request, env) {
  const f = await request.formData();
  const id = String(f.get("id") || "");
  const price = parseInt(f.get("price"), 10), deposit = parseInt(f.get("deposit"), 10);
  const active = f.get("active") ? 1 : 0;
  const pg = parseInt(f.get("page"), 10) || 1;
  if (!CARS.some((c) => c.id === id) || !(price >= 1 && price <= 5000) || !(deposit >= 0 && deposit <= 20000)) {
    return new Response("Valeurs invalides", { status: 400 });
  }
  await db(env).prepare(
    `INSERT INTO car_settings (id, price, deposit, active, updated_at) VALUES (?,?,?,?, datetime('now'))
     ON CONFLICT(id) DO UPDATE SET price = excluded.price, deposit = excluded.deposit, active = excluded.active, updated_at = excluded.updated_at`
  ).bind(id, price, deposit, active).run();
  return redirect(`/admin/cars?page=${pg}&saved=${encodeURIComponent(id)}`, request);
}

// ---------- Photos ----------
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 1_800_000; // D1 rows are limited to ~2 MB; the browser resizes before sending

async function uploadImage(request, env) {
  const f = await request.formData();
  const car = String(f.get("car") || ""), file = f.get("file");
  if (!CARS.some((c) => c.id === car)) return new Response("Voiture inconnue", { status: 400 });
  if (!file || typeof file === "string" || !IMAGE_TYPES.includes(file.type)) return new Response("Format d'image non pris en charge", { status: 400 });
  if (file.size > MAX_BYTES) return new Response("Image trop lourde", { status: 413 });
  const { n, last } = await db(env).prepare("SELECT COUNT(*) n, COALESCE(MAX(position), -1) last FROM car_images WHERE car_id = ?").bind(car).first();
  if (n >= MAX_PHOTOS) return new Response(`Maximum ${MAX_PHOTOS} photos par voiture`, { status: 400 });
  await db(env).prepare("INSERT INTO car_images (car_id, mime, data, position) VALUES (?,?,?,?)")
    .bind(car, file.type, await file.arrayBuffer(), last + 1).run();
  return new Response("ok");
}

async function imageAction(request, env, action) {
  const f = await request.formData();
  const id = parseInt(f.get("id"), 10), pg = parseInt(f.get("page"), 10) || 1;
  const row = id && (await db(env).prepare("SELECT car_id FROM car_images WHERE id = ?").bind(id).first());
  if (!row) return redirect(`/admin/cars?page=${pg}`, request);
  if (action === "delete") {
    await db(env).prepare("DELETE FROM car_images WHERE id = ?").bind(id).run();
  } else {
    await db(env).prepare("UPDATE car_images SET position = (SELECT COALESCE(MIN(position), 0) - 1 FROM car_images WHERE car_id = ?) WHERE id = ?").bind(row.car_id, id).run();
  }
  return redirect(`/admin/cars?page=${pg}&photos=${encodeURIComponent(row.car_id)}`, request);
}

// ---------- Bookings ----------
const STATUS_LABEL = { new: "Nouvelle", confirmed: "Confirmée", cancelled: "Annulée" };
const BOOKINGS_PER_PAGE = 12;

async function bookingsPage(env, url) {
  const status = STATUS_LABEL[url.searchParams.get("status")] ? url.searchParams.get("status") : "";
  const { results: counts } = await db(env).prepare("SELECT status, COUNT(*) n FROM bookings GROUP BY status").all();
  const by = Object.fromEntries(counts.map((r) => [r.status, r.n]));
  const all = counts.reduce((s, r) => s + r.n, 0);
  const total = status ? by[status] || 0 : all;
  const pages = Math.max(1, Math.ceil(total / BOOKINGS_PER_PAGE));
  const pageNo = Math.min(pageParam(url), pages);
  const where = status ? "WHERE status = ?" : "";
  const stmt = db(env).prepare(`SELECT * FROM bookings ${where} ORDER BY id DESC LIMIT ? OFFSET ?`);
  const args = [...(status ? [status] : []), BOOKINGS_PER_PAGE, (pageNo - 1) * BOOKINGS_PER_PAGE];
  const { results } = await stmt.bind(...args).all();
  const { rev } = await db(env).prepare("SELECT COALESCE(SUM(total), 0) rev FROM bookings WHERE status = 'confirmed'").first();
  const back = `/admin/bookings?${new URLSearchParams({ ...(status ? { status } : {}), page: pageNo })}`;
  const fmt = (s) => esc(String(s).replace("T", " · "));

  const rows = results.map((r) => `<tr>
    <td data-l="Reçue"><b>${esc(r.ref)}</b><span class="muted" style="display:block">${esc(r.created_at)}</span></td>
    <td data-l="Client"><b>${esc(r.name)}</b><a class="muted" style="display:block" href="tel:${esc(r.phone)}">${esc(r.phone)}</a>${r.email ? `<span class="muted">${esc(r.email)}</span>` : ""}</td>
    <td data-l="Voiture">${esc(r.car_name)}</td>
    <td data-l="Départ">${fmt(r.pickup_at)}<span class="muted" style="display:block">${esc(r.pickup_loc)}</span></td>
    <td data-l="Retour">${fmt(r.return_at)}<span class="muted" style="display:block">${esc(r.return_loc)}</span></td>
    <td data-l="Total"><b>${r.total} DT</b><span class="muted" style="display:block">${r.days} jour${r.days > 1 ? "s" : ""}</span></td>
    <td data-l="Message">${r.notes ? esc(r.notes) : '<span class="muted">—</span>'}${r.source ? `<span class="muted" style="display:block">via ${esc(r.source)}</span>` : ""}</td>
    <td data-l="Statut"><span class="pill ${esc(r.status)}">${STATUS_LABEL[r.status] || esc(r.status)}</span>
      <form method="post" action="/admin/status" style="margin-top:6px"><input type="hidden" name="id" value="${r.id}"><input type="hidden" name="back" value="${esc(back)}">
      <select class="statusSel" name="status" data-auto aria-label="Changer le statut">${Object.keys(STATUS_LABEL).map((s) => `<option value="${s}"${s === r.status ? " selected" : ""}>${STATUS_LABEL[s]}</option>`).join("")}</select></form></td>
  </tr>`).join("");

  const tab = (s, label, n) => `<a class="${status === s ? "on" : ""}" href="/admin/bookings${s ? `?status=${s}` : ""}">${label}<em>${n}</em></a>`;
  const body = `<div class="stats">
    <div class="stat"><small>Total réservations</small><b>${all}</b></div>
    <div class="stat"><small>Nouvelles (à traiter)</small><b style="color:var(--accent)">${by.new || 0}</b></div>
    <div class="stat"><small>Confirmées</small><b style="color:var(--ok)">${by.confirmed || 0}</b></div>
    <div class="stat"><small>Chiffre confirmé</small><b>${rev} DT</b></div>
  </div>
  <div class="card"><div class="card-head"><h2>Demandes de réservation</h2>
    <nav class="tabs">${tab("", "Toutes", all)}${tab("new", "Nouvelles", by.new || 0)}${tab("confirmed", "Confirmées", by.confirmed || 0)}${tab("cancelled", "Annulées", by.cancelled || 0)}</nav></div>
  ${results.length ? `<table class="tbl"><thead><tr><th>Réf.</th><th>Client</th><th>Voiture</th><th>Départ</th><th>Retour</th><th>Total</th><th>Message</th><th>Statut</th></tr></thead><tbody>${rows}</tbody></table>`
    : '<div class="empty">Aucune réservation ici pour le moment.</div>'}
  ${pager("/admin/bookings", pageNo, pages, total, BOOKINGS_PER_PAGE, status ? { status } : {})}</div>`;
  return html(page({ title: "Réservations", active: "bookings", env, body, newCount: by.new || 0 }));
}

async function setStatus(request, env) {
  const f = await request.formData();
  const id = parseInt(f.get("id"), 10), status = f.get("status");
  const back = String(f.get("back") || "");
  if (id && STATUS_LABEL[status]) await db(env).prepare("UPDATE bookings SET status = ? WHERE id = ?").bind(status, id).run();
  return redirect(back.startsWith("/admin/bookings") ? back : "/admin/bookings", request);
}

async function exportCsv(env) {
  const { results } = await db(env).prepare("SELECT * FROM bookings ORDER BY id DESC").all();
  const cols = ["ref", "created_at", "status", "car_name", "pickup_loc", "pickup_at", "return_loc", "return_at", "days", "total", "name", "phone", "email", "notes", "source", "lang"];
  // prefix risky leading characters so spreadsheets don't run client-supplied formulas
  const cell = (v) => {
    let s = String(v ?? "");
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  };
  const csv = "﻿" + [cols.join(","), ...results.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\n");
  return new Response(csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="reservations.csv"', "cache-control": "no-store" } });
}

// ---------- Router ----------
export async function handleAdmin(request, env, url) {
  const { pathname } = url, method = request.method;
  // CSRF guard: forms must come from this same origin
  const origin = request.headers.get("origin");
  if (method === "POST" && origin && origin !== url.origin) return new Response("Forbidden", { status: 403 });

  if (pathname === "/admin/login") return method === "POST" ? login(request, env) : redirect("/admin", request);
  if (pathname === "/admin/logout") return new Response(null, { status: 303, headers: { location: "/admin", "set-cookie": cookie("", 0) } });

  const ok = await authorized(request, env);
  if (!ok) {
    if (method === "GET" && (pathname === "/admin" || pathname === "/admin/cars" || pathname === "/admin/bookings")) return loginPage();
    if (method === "POST" && pathname === "/admin/images") return new Response("Session expirée, reconnectez-vous", { status: 401 });
    return redirect("/admin", request);
  }

  if (method === "GET") {
    if (pathname === "/admin") return redirect("/admin/cars", request);
    if (pathname === "/admin/cars") return carsPage(env, url);
    if (pathname === "/admin/bookings") return bookingsPage(env, url);
    if (pathname === "/admin.csv") return exportCsv(env);
  }
  if (method === "POST") {
    if (pathname === "/admin/cars") return saveCar(request, env);
    if (pathname === "/admin/status") return setStatus(request, env);
    if (pathname === "/admin/images") return uploadImage(request, env);
    if (pathname === "/admin/images/delete") return imageAction(request, env, "delete");
    if (pathname === "/admin/images/cover") return imageAction(request, env, "cover");
  }
  return new Response("Not found", { status: 404 });
}
