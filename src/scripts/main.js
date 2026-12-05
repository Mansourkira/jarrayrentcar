import { AGENCY, LOCATIONS, CARS, RENTAL } from "../data/config.js";
import { getSource } from "./tracking.js";
import { enhanceSelects } from "./select.js";
import { EN, AR, DYN } from "../data/i18n.js";

(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  const LANGS = ["fr", "en", "ar"];
  let lang = "fr";
  try { const l = localStorage.getItem("lang"); if (LANGS.includes(l)) lang = l; } catch {}
  const t = () => DYN[lang];
  const GL = { fr: { photos: "photos" }, en: { photos: "photos" }, ar: { photos: "صور" } };
  const carById = (id) => CARS.find((c) => c.id === id);
  const root = document.documentElement;
  let hero = null; // 3D hero controls (theme / direction), set once the scene has loaded

  // ---------- i18n ----------
  const original = new Map();
  $$("[data-i18n]").forEach((el) => original.set(el, el.innerHTML));
  const DICT = { fr: null, en: EN, ar: AR };

  function applyLang(animate = false) {
    root.lang = lang;
    root.dir = lang === "ar" ? "rtl" : "ltr";
    $$("#langs button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === lang)));
    const dict = DICT[lang];
    original.forEach((html, el) => {
      const key = el.dataset.i18n;
      el.innerHTML = dict && dict[key] ? dict[key] : html;
    });
    renderCars();
    fillCarSelect();
    updateSummary();
    renderRules();
    setContactLinks();
    if (hero) hero.setRtl(lang === "ar");
    if (animate) playSwapAnimation();
  }

  // Text slides/blurs in after a language switch; the headline animates word by word
  let swapTimer = 0;
  function playSwapAnimation() {
    const h1 = $(".hero h1");
    h1.innerHTML = h1.textContent.trim().split(/\s+/).map((w, i) => `<span class="w" style="--i:${i}">${w}</span>`).join(" ");
    const els = [...$$("[data-i18n]"), ...$$("#rules .rule")].filter((el) => el !== h1);
    els.forEach((el, i) => { el.style.setProperty("--d", Math.min(i * 14, 420) + "ms"); el.classList.add("swap-in"); });
    h1.classList.add("swap-in");
    clearTimeout(swapTimer);
    swapTimer = setTimeout(() => {
      els.forEach((el) => { el.classList.toggle("swap-in", false); el.style.removeProperty("--d"); });
      h1.classList.toggle("swap-in", false);
    }, 1500);
  }

  $("#langs").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-lang]");
    if (!b || b.dataset.lang === lang) return;
    lang = b.dataset.lang;
    try { localStorage.setItem("lang", lang); } catch {}
    applyLang(true);
  });

  // ---------- Light / dark theme ----------
  function setTheme(next, animate = true) {
    if (animate) {
      root.classList.add("theme-fade");
      setTimeout(() => root.classList.toggle("theme-fade", false), 900);
    }
    root.dataset.theme = next;
    try { localStorage.setItem("theme", next); } catch {}
    if (hero) hero.setTheme(next, animate);
  }
  $("#themeToggle").addEventListener("click", () => setTheme(root.dataset.theme === "light" ? "dark" : "light"));

  // ---------- Agency info ----------
  const waLink = (text = "") => `https://wa.me/${AGENCY.whatsapp}${text ? "?text=" + encodeURIComponent(text) : ""}`;
  // Contact buttons prefill a greeting tagged with the visitor's source
  function setContactLinks() {
    const href = waLink(`${t().hello} (${getSource()})`);
    $$(".js-whatsapp").forEach((a) => (a.href = href));
  }

  // ---------- Rental conditions (values from RENTAL in config.js) ----------
  function renderRules() {
    const d = t();
    const money = (v) => (String(v).startsWith("[") ? v : String(v) === "0" ? d.free : `${v} ${AGENCY.currency}`);
    $("#rules").innerHTML = d.rules(RENTAL, money)
      .map((r) => `<div class="rule"><h3>${r.t}</h3><p>${r.p}</p></div>`).join("");
  }
  $$(".js-phone").forEach((a) => { a.href = "tel:" + AGENCY.phone.replace(/\s/g, ""); a.textContent = AGENCY.phone; });
  $$(".js-email").forEach((a) => { a.href = "mailto:" + AGENCY.email; a.textContent = AGENCY.email; });
  $$(".js-address").forEach((el) => (el.textContent = AGENCY.address));
  $(".js-fb").href = AGENCY.facebook;
  $(".js-ig").href = AGENCY.instagram;
  $("#map").src = `https://maps.google.com/maps?q=${encodeURIComponent(AGENCY.mapQuery)}&z=13&output=embed`;
  $("#year").textContent = new Date().getFullYear();

  enhanceSelects();

  // ---------- Locations & dates ----------
  $$(".js-locations").forEach((sel) => {
    sel.innerHTML = LOCATIONS.map((l) => `<option>${l}</option>`).join("");
  });
  const iso = (d) => d.toISOString().slice(0, 10);
  const today = new Date();
  const plus = (n) => { const d = new Date(today); d.setDate(d.getDate() + n); return iso(d); };
  $$('input[name="pickupDate"]').forEach((i) => { i.min = iso(today); i.value = plus(1); });
  $$('input[name="returnDate"]').forEach((i) => { i.min = iso(today); i.value = plus(4); });

  // ---------- Cars ----------
  let filter = "all";
  const form = $("#bookingForm");

  function renderCars() {
    const d = t();
    const list = CARS.filter((c) => c.active !== false && (filter === "all" || c.category === filter));
    $("#carCount").textContent = `${list.length} ${d.cars}`;
    $("#carGrid").innerHTML = list.map((c, i) => {
      const on = c.id === form.car.value;
      const n = (c.gallery || []).length;
      return `
      <article class="car${on ? " is-selected" : ""}" style="animation-delay:${i * 50}ms">
        <div class="car__img${n > 0 ? " has-gallery" : ""}"${n > 0 ? ` data-gallery="${c.id}" role="button" tabindex="0" aria-label="${GL[lang].photos} — ${c.name}"` : ""}>
          <img src="${c.image}" alt="${c.name}" loading="lazy">
          <span class="car__tag">${d.cat[c.category]}</span>
          ${n > 1 ? `<span class="car__photos">📷 ${n} ${GL[lang].photos}</span>` : ""}
        </div>
        <div class="car__body">
          <h3>${c.name}</h3>
          <div class="specs">
            <span>${c.seats} ${d.seats}</span><span>${d[c.gearbox]}</span><span>${d.deposit} ${c.deposit} ${AGENCY.currency}</span>${c.fuel ? `<span>${d[c.fuel]}</span>` : ""}${c.ac ? `<span>${d.ac}</span>` : ""}
          </div>
          <div class="car__foot">
            <div class="price"><b>${c.price}</b> <span>${AGENCY.currency} ${d.perDay}</span></div>
            <button class="pick" data-book="${c.id}">${on ? d.selected : d.choose}</button>
          </div>
        </div>
      </article>`;
    }).join("");
  }

  $("#filters").addEventListener("click", (e) => {
    const chip = e.target.closest(".chip");
    if (!chip) return;
    $$(".chip").forEach((c) => c.classList.toggle("is-active", c === chip));
    filter = chip.dataset.filter;
    renderCars();
  });

  function selectCar(id) {
    form.car.value = id;
    renderCars();
    updateSummary();
    const panel = $("#booking");
    const r = panel.getBoundingClientRect();
    // Only scroll when the panel isn't already visible
    if (r.top > innerHeight - 120 || r.bottom < 120) panel.scrollIntoView({ behavior: "smooth", block: "start" });
    panel.classList.remove("flash");
    void panel.offsetWidth;
    panel.classList.add("flash");
  }

  $("#carGrid").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-book]");
    if (btn) return selectCar(btn.dataset.book);
    const g = e.target.closest("[data-gallery]");
    if (g) openGallery(g.dataset.gallery);
  });
  $("#carGrid").addEventListener("keydown", (e) => {
    const g = e.target.closest("[data-gallery]");
    if (g && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); openGallery(g.dataset.gallery); }
  });

  // ---------- Photo gallery dialog ----------
  const dlg = document.createElement("dialog");
  dlg.className = "gallery";
  dlg.innerHTML = `<button class="gallery__x" type="button" data-x aria-label="Close">×</button>
    <h3 class="gallery__title"></h3>
    <div class="gallery__stage"><button class="gallery__nav prev" type="button" data-prev aria-label="Previous">‹</button>
      <img class="gallery__img" alt=""><button class="gallery__nav next" type="button" data-next aria-label="Next">›</button></div>
    <div class="gallery__thumbs"></div>`;
  document.body.append(dlg);
  let gCar = null, gIdx = 0;
  function showPhoto(i) {
    const list = gCar.gallery;
    gIdx = (i + list.length) % list.length;
    const img = $(".gallery__img", dlg);
    img.src = list[gIdx];
    img.alt = `${gCar.name} ${gIdx + 1}/${list.length}`;
    $$(".gallery__thumbs button", dlg).forEach((b, k) => b.classList.toggle("is-on", k === gIdx));
  }
  function openGallery(id) {
    gCar = carById(id);
    if (!gCar) return;
    $(".gallery__title", dlg).textContent = gCar.name;
    $(".gallery__thumbs", dlg).innerHTML = gCar.gallery
      .map((src, k) => `<button type="button" data-i="${k}"><img src="${src}" alt="" loading="lazy"></button>`).join("");
    dlg.dir = root.dir;
    showPhoto(0);
    dlg.showModal();
  }
  dlg.addEventListener("click", (e) => {
    if (e.target === dlg || e.target.closest("[data-x]")) return dlg.close();
    if (e.target.closest("[data-prev]")) return showPhoto(gIdx - 1);
    if (e.target.closest("[data-next]")) return showPhoto(gIdx + 1);
    const th = e.target.closest("[data-i]");
    if (th) showPhoto(+th.dataset.i);
  });
  dlg.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") showPhoto(gIdx + (root.dir === "rtl" ? 1 : -1));
    if (e.key === "ArrowRight") showPhoto(gIdx + (root.dir === "rtl" ? -1 : 1));
  });

  // ---------- Live prices (set by the owner in the admin) ----------
  fetch("/api/cars").then((r) => (r.ok ? r.json() : null)).then((data) => {
    if (!data) return;
    data.cars.forEach((l) => {
      const c = carById(l.id);
      if (c) Object.assign(c, { price: l.price, deposit: l.deposit, active: l.active }, l.gallery ? { gallery: l.gallery, image: l.gallery[0] } : {});
    });
    renderCars(); fillCarSelect(); updateSummary();
  }).catch(() => {});

  function fillCarSelect() {
    const current = form.car.value;
    form.car.innerHTML = `<option value="">${t().select}</option>` +
      CARS.filter((c) => c.active !== false).map((c) => `<option value="${c.id}">${c.name} — ${c.price} ${AGENCY.currency}</option>`).join("");
    form.car.value = current;
  }

  // ---------- Quick search -> booking ----------
  $("#quickSearch").addEventListener("submit", (e) => {
    e.preventDefault();
    const q = e.target;
    form.pickupLoc.value = q.pickupLoc.value;
    form.returnLoc.value = q.pickupLoc.value;
    form.pickupDate.value = q.pickupDate.value;
    form.returnDate.value = q.returnDate.value;
    updateSummary();
    $("#fleet").scrollIntoView({ behavior: "smooth" });
  });

  // ---------- Summary ----------
  function getDays() {
    const a = new Date(`${form.pickupDate.value}T${form.pickupTime.value || "10:00"}`);
    const b = new Date(`${form.returnDate.value}T${form.returnTime.value || "10:00"}`);
    const h = (b - a) / 36e5;
    return h > 0 ? Math.max(1, Math.ceil(h / 24)) : 0;
  }

  function updateSummary() {
    const car = carById(form.car.value);
    const days = getDays();
    const d = t();
    const cur = AGENCY.currency;
    $("#sumName").textContent = car ? car.name : d.noCar;
    $("#sumMeta").textContent = car ? `${d.cat[car.category]} · ${d[car.gearbox]}${car.fuel ? ` · ${d[car.fuel]}` : ""} · ${d.deposit} ${car.deposit} ${AGENCY.currency}` : "";
    $("#sumLine").textContent = car && days ? `${car.price} ${cur} × ${days} ${days > 1 ? d.days : d.day}` : "—";
    $("#sumSub").textContent = car && days ? `${car.price * days} ${cur}` : "—";
    $("#sumTotal").textContent = car && days ? `${car.price * days} ${cur}` : "—";
  }
  form.addEventListener("input", updateSummary);
  form.addEventListener("change", (e) => {
    updateSummary();
    if (e.target === form.car) renderCars();
  });

  // ---------- Submit ----------
  function validate() {
    const err = $("#formError");
    let ok = true;
    $$("[required]", form).forEach((el) => {
      const bad = !el.value.trim();
      el.classList.toggle("invalid", bad);
      if (bad) ok = false;
    });
    if (!ok) { err.textContent = t().errRequired; err.hidden = false; return false; }
    if (!getDays()) { err.textContent = t().errDates; err.hidden = false; form.returnDate.classList.add("invalid"); return false; }
    err.hidden = true;
    return true;
  }

  const showDone = (ref) => {
    const d = t();
    form.hidden = true;
    $("#doneTitle").textContent = d.doneTitle;
    $("#doneText").textContent = d.doneText;
    $("#doneRefLabel").textContent = d.doneRef;
    $("#doneRef").textContent = ref;
    $("#doneAgain").textContent = d.doneAgain;
    $("#bookingDone").hidden = false;
    $("#booking").scrollIntoView({ behavior: "smooth", block: "start" });
  };
  $("#doneAgain").addEventListener("click", () => {
    $("#bookingDone").hidden = true;
    form.hidden = false;
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!validate()) return;
    const btn = $("#submitBtn"), err = $("#formError");
    const label = btn.textContent;
    btn.disabled = true; btn.textContent = t().sending;
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          car: form.car.value,
          pickupLoc: form.pickupLoc.value, returnLoc: form.returnLoc.value,
          pickupAt: `${form.pickupDate.value}T${form.pickupTime.value}`,
          returnAt: `${form.returnDate.value}T${form.returnTime.value}`,
          name: form.name.value, phone: form.phone.value,
          email: form.email.value, notes: form.notes.value,
          website: form.website.value, // honeypot
          source: getSource(), lang,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || "server");
      form.reset();
      form.pickupTime.value = form.returnTime.value = "10:00";
      showDone(data.ref);
      updateSummary();
    } catch {
      err.textContent = `${t().errServer} ${AGENCY.phone}.`;
      err.hidden = false;
    } finally {
      btn.disabled = false; btn.textContent = label;
    }
  });

  // ---------- Header, menu ----------
  const bar = $("#bar");
  const onScroll = () => bar.classList.toggle("is-scrolled", scrollY > 10);
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  const burger = $("#burger"), nav = $("#nav");
  const toggleMenu = (open) => {
    nav.classList.toggle("is-open", open);
    burger.classList.toggle("is-open", open);
  };
  burger.addEventListener("click", () => toggleMenu(!nav.classList.contains("is-open")));
  $$("a", nav).forEach((a) => a.addEventListener("click", () => toggleMenu(false)));

  applyLang();
  // ---------- Hero 3D road scene (loaded after the page is interactive) ----------
  const startHero = async () => {
    const canvas = $("#heroCanvas");
    try {
      const { createHeroScene } = await import("./hero3d.js");
      hero = createHeroScene(canvas, $("#top"), $(".perks"), { theme: root.dataset.theme, rtl: lang === "ar" });
      canvas.classList.add("is-ready");
    } catch (err) {
      console.warn("3D hero disabled:", err);
      canvas.remove();
    }
  };
  if ("requestIdleCallback" in window) requestIdleCallback(startHero, { timeout: 2500 }); else setTimeout(startHero, 800);
})();
