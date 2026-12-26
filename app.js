"use strict";
const G = window.GEO, $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const ROUND = 10;

/* ---------- helyi adatbázis (IndexedDB) ---------- */
let db;
const openDB = () => new Promise((res, rej) => {
  const r = indexedDB.open("vakterkep", 1);
  r.onupgradeneeded = () => {
    r.result.createObjectStore("users", { keyPath: "id" });
    r.result.createObjectStore("games", { keyPath: "id" }).createIndex("user", "userId");
  };
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
function tx(store, mode, fn) {
  return new Promise((res, rej) => {
    const t = db.transaction(store, mode), req = fn(t.objectStore(store));
    t.oncomplete = () => res(req && req.result);
    t.onerror = t.onabort = () => rej(t.error);
  });
}
const getUsers = () => tx("users", "readonly", s => s.getAll());
const gamesOf = id => tx("games", "readonly", s => s.index("user").getAll(id));
const put = (store, v) => tx(store, "readwrite", s => s.put(v));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const pref = {
  get: k => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch {} }
};

/* ---------- beállítások ---------- */
const MODES = { country: "Országok", city: "Városok", state: "USA államok" };
const REGIONS = {
  country: { eu: "Európa", world: "Világ", as: "Ázsia", af: "Afrika", na: "Észak-Amerika", sa: "Dél-Amerika", oc: "Óceánia" },
  city: { eu: "Európa", na: "Észak-Amerika", sa: "Dél-Amerika", us: "USA" },
  state: { us: "USA" }
};
const DIFF = { 1: "Könnyű", 2: "Közepes", 3: "Nehéz" };
const BOUNDS = {
  eu: [-24, 34, 45, 71], world: [-170, -56, 190, 78], as: [26, -11, 150, 60], af: [-20, -36, 52, 38],
  na: [-168, 7, -52, 72], sa: [-83, -56, -34, 13], oc: [110, -48, 200, 5], us: [-126, 21, -66, 50]
};
let cfg = { mode: "country", region: "eu", state: "", diff: 1, borders: true, practice: false };
try { Object.assign(cfg, JSON.parse(pref.get("cfg") || "{}")); } catch {}
let user = null;

/* ---------- menü ---------- */
const chips = (key, map) => `<div class="row">${Object.entries(map).map(([v, l]) =>
  `<button data-k="${key}" data-v="${v}" class="${String(cfg[key]) === v ? "on" : ""}">${l}</button>`).join("")}</div>`;

async function menu() {
  $("#game").hidden = true; const m = $("#menu"); m.hidden = false;
  const users = (await getUsers()).sort((a, b) => a.name.localeCompare(b.name, "hu"));
  user = users.find(u => u.id === pref.get("user")) || users[0] || null;
  if (!REGIONS[cfg.mode][cfg.region]) cfg.region = Object.keys(REGIONS[cfg.mode])[0];
  const stateSel = cfg.mode === "city" && cfg.region === "us"
    ? `<h2>Állam</h2><div class="row"><select id="state"><option value="">Egész USA</option>${[...G.states]
        .sort((a, b) => a.n.localeCompare(b.n, "hu")).map(s => `<option value="${s.c}" ${s.c === cfg.state ? "selected" : ""}>${esc(s.n)}</option>`).join("")}</select></div>` : "";
  m.innerHTML = `<h1>🗺️ Vaktérkép</h1>
  <h2>Játékos</h2>
  ${users.length ? `<div class="row"><select id="user">${users.map(u => `<option value="${u.id}" ${u.id === user.id ? "selected" : ""}>${esc(u.name)}</option>`).join("")}</select><button id="stats">📊 Statisztika</button></div>` : ""}
  <form class="row" id="add" style="margin-top:8px"><input id="name" maxlength="20" placeholder="Új játékos neve" required><button>Hozzáadás</button></form>
  <h2>Mit keresünk?</h2>${chips("mode", MODES)}
  <h2>Terület</h2>${chips("region", REGIONS[cfg.mode])}${stateSel}
  ${cfg.mode === "city" ? `<h2>Nehézség</h2>${chips("diff", DIFF)}` : ""}
  <h2>Egyéb</h2>
  <label class="row"><input type="checkbox" id="borders" ${cfg.borders ? "checked" : ""}> Határok látszanak városkeresésnél</label>
  <label class="row"><input type="checkbox" id="practice" ${cfg.practice ? "checked" : ""}> Gyakorlás: a korábban elrontottak előre</label>
  <button class="primary wide" id="start" ${user ? "" : "disabled"}>${user ? `Indulás` : "Előbb adj hozzá egy játékost"}</button>
  <p class="muted">Minden adat ezen az eszközön, a böngésző helyi adatbázisában tárolódik.<br>Térkép: Natural Earth, US Census. Városok: GeoNames (CC BY 4.0).</p>`;
  const save = () => pref.set("cfg", JSON.stringify(cfg));
  m.querySelectorAll("[data-k]").forEach(b => b.onclick = () => {
    cfg[b.dataset.k] = b.dataset.k === "diff" ? +b.dataset.v : b.dataset.v; save(); menu();
  });
  if ($("#user")) $("#user").onchange = e => { pref.set("user", e.target.value); menu(); };
  if ($("#state")) $("#state").onchange = e => { cfg.state = e.target.value; save(); };
  $("#borders").onchange = e => { cfg.borders = e.target.checked; save(); };
  $("#practice").onchange = e => { cfg.practice = e.target.checked; save(); };
  $("#add").onsubmit = async e => {
    e.preventDefault(); const name = $("#name").value.trim(); if (!name) return;
    const u = users.find(x => x.name.toLowerCase() === name.toLowerCase()) || { id: uid(), name, created: Date.now() };
    await put("users", u); pref.set("user", u.id);
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
    menu();
  };
  if ($("#stats")) $("#stats").onclick = stats;
  $("#start").onclick = start;
}

/* ---------- statisztika ---------- */
const label = g => `${MODES[g.mode]} · ${g.state ? G.states.find(s => s.c === g.state).n : REGIONS[g.mode][g.region]}${g.mode === "city" ? " · " + DIFF[g.diff] : ""}`;
const pct = (a, b) => b ? Math.round(100 * a / b) + "%" : "–";

async function stats() {
  const games = (await gamesOf(user.id)).sort((a, b) => b.date - a.date);
  const items = games.flatMap(g => g.items);
  const byMode = {}, byItem = {};
  for (const g of games) {
    const x = byMode[label(g)] ||= { games: 0, n: 0, ok: 0, best: null };
    x.games++; x.n += g.items.length; x.ok += g.items.filter(i => i.ok).length;
    if (g.items.length === g.total) x.best = Math.max(x.best || 0, g.score);
    for (const i of g.items) { const y = byItem[i.key] ||= { name: i.name, n: 0, miss: 0 }; y.n++; if (!i.ok) y.miss++; }
  }
  const worst = Object.values(byItem).filter(x => x.miss).sort((a, b) => b.miss / b.n - a.miss / a.n || b.miss - a.miss).slice(0, 10);
  $("#menu").innerHTML = `<h1>📊 ${esc(user.name)}</h1>
  <p>${games.length} játék · ${items.length} kérdés · ${pct(items.filter(i => i.ok).length, items.length)} találat</p>
  ${games.length ? `<h2>Módok szerint</h2><table><tr><th>Mód</th><th>Játék</th><th>Találat</th><th>Legjobb</th></tr>
  ${Object.entries(byMode).map(([k, x]) => `<tr><td>${esc(k)}</td><td>${x.games}</td><td>${pct(x.ok, x.n)}</td><td>${x.best ?? "–"}</td></tr>`).join("")}</table>
  ${worst.length ? `<h2>Ezeket érdemes gyakorolni</h2><table><tr><th>Hely</th><th>Hiba</th></tr>${worst.map(x => `<tr><td>${esc(x.name)}</td><td>${x.miss}/${x.n}</td></tr>`).join("")}</table>` : ""}
  <h2>Utolsó játékok</h2><table><tr><th>Mikor / mód</th><th>Találat</th><th>Pont</th></tr>
  ${games.slice(0, 15).map(g => `<tr><td>${new Date(g.date).toLocaleDateString("hu")}<br><span class="muted">${esc(label(g))}</span></td><td>${g.items.filter(i => i.ok).length}/${g.items.length}</td><td>${g.score}</td></tr>`).join("")}</table>` : "<p>Még nincs lejátszott kör.</p>"}
  <h2>Mentés</h2><div class="row"><button id="exp">Exportálás</button><button id="imp">Importálás</button><input type="file" id="file" accept=".json,application/json" hidden><button id="del">Játékos törlése</button></div>
  <button class="primary wide" id="back">Vissza</button>`;
  scrollTo(0, 0);
  $("#back").onclick = menu;
  $("#exp").onclick = async () => {
    const data = { users: await getUsers(), games: await tx("games", "readonly", s => s.getAll()) };
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
    a.download = "vakterkep-mentes.json"; a.click();
  };
  $("#imp").onclick = () => $("#file").click();
  $("#file").onchange = async e => {
    try {
      const d = JSON.parse(await e.target.files[0].text());
      if (!d.users.every(u => /^[a-z0-9]+$/.test(u.id)) || !d.games.every(g => MODES[g.mode] && REGIONS[g.mode][g.region] && Array.isArray(g.items) && Number.isFinite(g.score) && Number.isFinite(g.total))) throw 0;
      for (const u of d.users) await put("users", u);
      for (const g of d.games) await put("games", g);
      alert("Importálás kész."); menu();
    } catch { alert("Ez nem érvényes mentésfájl."); }
  };
  $("#del").onclick = async () => {
    if (!confirm(`Törlöd ${user.name} játékost minden eredményével?`)) return;
    for (const g of games) await tx("games", "readwrite", s => s.delete(g.id));
    await tx("users", "readwrite", s => s.delete(user.id)); menu();
  };
}

/* ---------- vetület ---------- */
const RAD = Math.PI / 180;
const merc = (lon, lat) => [lon, -Math.log(Math.tan(Math.PI / 4 + Math.max(-84, Math.min(84, lat)) * RAD / 2)) / RAD];
const unmerc = (x, y) => [x, (2 * Math.atan(Math.exp(-y * RAD)) - Math.PI / 2) / RAD];
// USA egészének nézetében Alaszka és Hawaii kis betétben jelenik meg
const INSET = {
  AK: { from: merc(-152, 63), to: merc(-117, 26), k: .27, box: [-126, 21.3, -109, 30.3] },
  HI: { from: merc(-157.5, 20.5), to: merc(-104, 24), k: 1, box: [-108.5, 21.3, -99.5, 26.5] }
};
let insets = false;
function proj(lon, lat, st) {
  const p = merc(lon, lat), i = insets && INSET[st];
  return i ? [i.to[0] + (p[0] - i.from[0]) * i.k, i.to[1] + (p[1] - i.from[1]) * i.k] : p;
}
function unproj(x, y) {
  if (insets) for (const i of Object.values(INSET)) {
    const a = merc(i.box[0], i.box[1]), b = merc(i.box[2], i.box[3]);
    if (x >= a[0] && x <= b[0] && y >= b[1] && y <= a[1])
      return unmerc(i.from[0] + (x - i.to[0]) / i.k, i.from[1] + (y - i.to[1]) / i.k);
  }
  return unmerc(x, y);
}

/* ---------- geometria ---------- */
const wrap = (lon, ref) => lon - 360 * Math.round((lon - ref) / 360);
function km(a, b) {
  const s = Math.sin((b[1] - a[1]) * RAD / 2) ** 2 + Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.sin((b[0] - a[0]) * RAD / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(s)));
}
function inRing(x, y, r) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++)
    if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
  return c;
}
const inside = (pt, polys) => polys.some(p => [-360, 0, 360].some(o =>
  inRing(pt[0] + o, pt[1], p[0]) && !p.slice(1).some(h => inRing(pt[0] + o, pt[1], h))));
function borderKm(pt, polys) {
  let d = 1e9;
  for (const p of polys) for (const v of p[0]) d = Math.min(d, km(pt, v));
  return d;
}

/* ---------- térkép rajzolása ---------- */
const cv = $("#map"), ctx = cv.getContext("2d");
let view = { k: 1, x: 0, y: 0 }, fitK = 1, W = 0, H = 0, layers = [], game = null;

function path(polys, st, off = 0) {
  const P = new Path2D();
  for (const poly of polys) for (const r of poly) {
    r.forEach((v, i) => { const p = proj(v[0] + off, v[1], st); i ? P.lineTo(p[0], p[1]) : P.moveTo(p[0], p[1]); });
    P.closePath();
  }
  return P;
}
function buildLayers() {
  layers = [];
  const usView = game.region === "us", borders = game.mode !== "city" || cfg.borders;
  const land = [];
  for (const c of G.countries) if (!(usView && c.c === "US")) land.push(c.p);
  land.push(G.other);
  for (const off of insets ? [0] : [-360, 0, 360])
    for (const p of land) layers.push({ P: path(p, null, off), fill: usView ? "#d5d9d2" : "#f3efdf", stroke: borders || usView ? "#7c8a80" : "#f3efdf" });
  if (usView) {
    if (insets) for (const i of Object.values(INSET)) {
      const [x0, y0, x1, y1] = i.box;
      layers.push({ P: path([[[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]]]), fill: "#8fc1e3", stroke: "#41708f" });
    }
    for (const s of G.states) layers.push({ P: path(s.p, s.c), fill: "#f3efdf", stroke: borders ? "#7c8a80" : "#f3efdf" });
  }
}
function fit() {
  let pts;
  if (game.state) {
    const s = G.states.find(s => s.c === game.state), ref = s.p[0][0][0][0];
    pts = s.p.flatMap(p => p[0]).map(v => merc(wrap(v[0], ref), v[1]));
  } else {
    const b = BOUNDS[game.region];
    pts = [merc(b[0], b[1]), merc(b[2], b[3])];
  }
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  fitK = Math.min(W / (x1 - x0), H / (y1 - y0)) * .95;
  view = { k: fitK, x: W / 2 - fitK * (x0 + x1) / 2, y: H / 2 - fitK * (y0 + y1) / 2 };
}
const toScreen = p => [p[0] * view.k + view.x, p[1] * view.k + view.y];
function marker(p, color) {
  const [x, y] = toScreen(p);
  ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.fillStyle = color; ctx.fill();
  ctx.lineWidth = 2.5; ctx.strokeStyle = "#fff"; ctx.stroke();
}
function draw() {
  if (!game) return;
  const d = devicePixelRatio || 1;
  ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, W, H);
  ctx.setTransform(d * view.k, 0, 0, d * view.k, d * view.x, d * view.y);
  ctx.lineJoin = "round"; ctx.lineWidth = 1 / view.k;
  for (const l of layers) { ctx.fillStyle = l.fill; ctx.fill(l.P, "evenodd"); ctx.strokeStyle = l.stroke; ctx.stroke(l.P); }
  const t = game.done && game.queue[game.i];
  if (t && t.shape) for (const P of t.paths) {
    ctx.fillStyle = "#3fae5acc"; ctx.fill(P, "evenodd"); ctx.strokeStyle = "#146b2c"; ctx.lineWidth = 2 / view.k; ctx.stroke(P);
  }
  ctx.setTransform(d, 0, 0, d, 0, 0);
  if (game.done && !t.shape && game.tap) {
    ctx.beginPath(); ctx.moveTo(...toScreen(game.tap)); ctx.lineTo(...toScreen(t.at));
    ctx.setLineDash([6, 5]); ctx.lineWidth = 2; ctx.strokeStyle = "#333"; ctx.stroke(); ctx.setLineDash([]);
  }
  if (t) {
    marker(t.at, "#1e8e3e");
    const [x, y] = toScreen(t.at);
    ctx.font = "bold 14px system-ui"; ctx.textAlign = "center"; ctx.lineWidth = 4;
    ctx.strokeStyle = "#fff"; ctx.strokeText(t.name, x, y - 13); ctx.fillStyle = "#111"; ctx.fillText(t.name, x, y - 13);
  }
  if (game.tap) marker(game.tap, "#d93025");
}
function resize() {
  if ($("#game").hidden) return;
  const d = devicePixelRatio || 1, r = cv.getBoundingClientRect(), first = !W;
  const cx = (W / 2 - view.x) / view.k, cy = (H / 2 - view.y) / view.k;
  W = r.width; H = r.height; cv.width = W * d; cv.height = H * d;
  if (first) fit(); else view = { k: view.k, x: W / 2 - cx * view.k, y: H / 2 - cy * view.k };
  draw();
}
new ResizeObserver(resize).observe($("#mapwrap"));

function zoomAt(f, x = W / 2, y = H / 2) {
  const k = Math.max(fitK * .7, Math.min(fitK * 60, view.k * f)), r = k / view.k;
  view = { k, x: x - (x - view.x) * r, y: y - (y - view.y) * r }; draw();
}
const pointers = new Map(); let moved = 0, multi = false;
const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
cv.onpointerdown = e => {
  cv.setPointerCapture(e.pointerId);
  if (!pointers.size) { moved = 0; multi = false; } else multi = true;
  pointers.set(e.pointerId, pos(e));
};
cv.onpointermove = e => {
  const old = pointers.get(e.pointerId); if (!old) return;
  const p = pos(e); moved += Math.hypot(p[0] - old[0], p[1] - old[1]);
  if (pointers.size === 1) { view.x += p[0] - old[0]; view.y += p[1] - old[1]; pointers.set(e.pointerId, p); draw(); return; }
  const two = () => { const [a, b] = [...pointers.values()]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(a[0] - b[0], a[1] - b[1])]; };
  const a = two(); pointers.set(e.pointerId, p); const b = two();
  view.x += b[0] - a[0]; view.y += b[1] - a[1]; zoomAt(a[2] ? b[2] / a[2] : 1, b[0], b[1]);
};
cv.onpointerup = e => {
  if (!pointers.delete(e.pointerId) || multi || moved > 8 || game.done) return;
  const [x, y] = pos(e);
  game.tap = [(x - view.x) / view.k, (y - view.y) / view.k];
  $("#ok").disabled = false; $("#fb").textContent = "Jó helyen van a jelölő?"; draw();
};
cv.onpointercancel = e => pointers.delete(e.pointerId);
cv.onwheel = e => { e.preventDefault(); zoomAt(e.deltaY < 0 ? 1.25 : .8, ...pos(e)); };
document.querySelectorAll("#zoom button").forEach(b => b.onclick = () => {
  if (+b.dataset.z) zoomAt(+b.dataset.z); else { fit(); draw(); }
});

/* ---------- játékmenet ---------- */
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const countryName = k => (G.countries.find(c => c.c === k) || {}).n || k;

function pool() {
  if (cfg.mode === "state") return G.states.map(s => ({ key: "s:" + s.c, name: s.n, st: s.c, shape: s.p }));
  if (cfg.mode === "country") return G.countries.filter(c => c.q && (cfg.region === "world" || c.r.includes(cfg.region)))
    .map(c => ({ key: "c:" + c.c, name: c.n, shape: c.p }));
  let list = G.cities.filter(c => c.r === cfg.region);
  if (cfg.region === "us" && cfg.state) {
    list = list.filter(c => c.s === cfg.state).sort((a, b) => b.pop - a.pop).slice(0, [5, 10, 15][cfg.diff - 1]);
  } else {
    const min = { eu: [700e3, 250e3, 0], na: [1e6, 350e3, 0], sa: [1e6, 350e3, 0], us: [400e3, 150e3, 60e3] }[cfg.region][cfg.diff - 1];
    list = list.filter(c => c.pop >= min || (c.cap && cfg.region !== "us"));
  }
  return list.map(c => ({
    key: `v:${c.k}:${c.s || ""}:${c.n}`, name: c.n, st: c.s, lonlat: [c.x, c.y],
    sub: c.s ? G.states.find(s => s.c === c.s)?.n : countryName(c.k)
  }));
}

async function start() {
  let list = shuffle(pool());
  if (cfg.practice) {
    const miss = {};
    for (const g of (await gamesOf(user.id)).sort((a, b) => a.date - b.date)) for (const i of g.items) miss[i.key] = !i.ok;
    list.sort((a, b) => !!miss[b.key] - !!miss[a.key]);
  }
  const state = cfg.mode === "city" && cfg.region === "us" ? cfg.state : "";
  const queue = shuffle(list.slice(0, ROUND));
  game = {
    id: uid(), userId: user.id, date: Date.now(), mode: cfg.mode, region: cfg.region, state,
    diff: cfg.diff, total: queue.length, score: 0, items: [], queue, i: 0
  };
  insets = game.region === "us" && !state;
  $("#menu").hidden = true; $("#game").hidden = false; W = 0;
  buildLayers(); ask(); resize();
}

function ask() {
  const t = game.queue[game.i];
  game.tap = null; game.done = false;
  $("#q").innerHTML = `<small>${game.mode === "city" ? "Hol van ez a város?" : game.mode === "state" ? "Melyik az az állam?" : "Melyik az az ország?"}</small>${esc(t.name)}`;
  $("#progress").textContent = `${game.i + 1}/${game.total}`;
  $("#fb").textContent = "Koppints a térképre!";
  $("#ok").textContent = "Tipp leadása"; $("#ok").disabled = true;
  draw();
}

function judge() {
  const t = game.queue[game.i], ll = unproj(...game.tap);
  ll[0] = wrap(ll[0], 0);
  let ok, d = 0, pts;
  if (t.shape) {
    ok = inside(ll, t.shape);
    if (!ok) {
      d = borderKm(ll, t.shape);
      // apró országoknál ujjnyi tűrés
      const near = t.shape.some(p => p[0].some(v => { const s = toScreen(proj(wrap(v[0], unproj(...game.tap)[0]), v[1], t.st)), m = toScreen(game.tap); return Math.hypot(s[0] - m[0], s[1] - m[1]) < 14; }));
      const xs = t.shape.flatMap(p => p[0].map(v => toScreen(proj(v[0], v[1], t.st))));
      const size = Math.max(...xs.map(s => s[0])) - Math.min(...xs.map(s => s[0]));
      if (near && size < 30) { ok = true; d = 0; }
    }
    pts = ok ? 1000 : Math.max(0, Math.round(500 * (1 - d / 1000)));
    t.paths = [...(insets ? [0] : [-360, 0, 360])].map(o => path(t.shape, t.st, o));
    // felirat helye: a legnagyobb sokszög középpontja
    const big = t.shape.reduce((a, b) => b[0].length > a[0].length ? b : a)[0];
    const xx = big.map(v => v[0]), yy = big.map(v => v[1]);
    t.at = proj(wrap((Math.min(...xx) + Math.max(...xx)) / 2, unproj(...game.tap)[0]), (Math.min(...yy) + Math.max(...yy)) / 2, t.st);
  } else {
    d = km(ll, t.lonlat);
    const thr = game.state ? 30 : { eu: 100, na: 200, sa: 200, us: 150 }[game.region];
    ok = d <= thr;
    pts = d <= thr / 4 ? 1000 : Math.round(1000 * Math.exp(-(d - thr / 4) / (thr * 3)));
    t.at = proj(wrap(t.lonlat[0], unproj(...game.tap)[0]), t.lonlat[1], t.st);
  }
  return { t, ok, d: Math.round(d), pts };
}

$("#ok").onclick = async () => {
  if (game.finished) { game = null; return menu(); }
  if (game.done) {
    if (++game.i < game.total) return ask();
    const good = game.items.filter(i => i.ok).length;
    game.finished = true; game.i--;
    $("#q").innerHTML = `<small>Vége a körnek</small>${good}/${game.total} találat`;
    $("#fb").textContent = `${game.score} pont a ${game.total * 1000}-ből`;
    $("#ok").textContent = "Menü";
    return;
  }
  const { t, ok, d, pts } = judge();
  game.done = true; game.score += pts;
  game.items.push({ key: t.key, name: t.name, ok, d, pts });
  $("#fb").innerHTML = `<b>${ok ? "✅ Talált!" : "❌ Nem egészen."}</b> ${t.shape ? (ok ? "" : `kb. ${d} km-re. `) : `${d} km. `}+${pts} pont${t.sub ? `<br><span class="muted">${esc(t.name)}: ${esc(t.sub)}</span>` : ""}`;
  $("#ok").textContent = game.i + 1 < game.total ? "Tovább" : "Eredmény";
  draw();
  const { queue, tap, done, finished, i, ...record } = game;
  try { await put("games", record); } catch { $("#fb").append(" (A mentés nem sikerült.)"); }
};
$("#quit").onclick = () => { game = null; menu(); };

openDB().then(d => { db = d; menu(); }).catch(() => {
  $("#menu").innerHTML = "<p>A böngésző nem engedi a helyi adatbázist (privát mód?). Nyisd meg normál ablakban.</p>";
});
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js");
