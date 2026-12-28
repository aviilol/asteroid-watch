// Asteroid Watch — app.js
// Fetches this week's near-Earth asteroids from NASA's NeoWs API and shows:
//   1. a spotlight on the closest approach
//   2. summary numbers
//   3. a distance chart
//   4. a sortable, filterable list
// Sections are numbered below so they're easy to find.

// ---------- 1. Settings ----------
// NASA_API_KEY comes from config.js. Without it, NASA's shared DEMO_KEY is used.
const API_KEY = typeof NASA_API_KEY !== "undefined" ? NASA_API_KEY : "DEMO_KEY";

// Familiar things to compare sizes against (lengths in meters), smallest first.
const COMPARISONS = [
  { meters: 4.5, name: "a car" },
  { meters: 12, name: "a school bus" },
  { meters: 30, name: "a blue whale" },
  { meters: 110, name: "a football field" },
  { meters: 227, name: "the Golden Gate Bridge's towers" },
  { meters: 326, name: "Salesforce Tower" },
  { meters: 828, name: "the Burj Khalifa" },
  { meters: 2737, name: "the Golden Gate Bridge (end to end)" },
];

// Page state: the full list from NASA, plus the user's current choices.
const state = { all: [], sort: "soonest", hazardOnly: false, search: "" };

// Short helper to grab elements by id.
const $ = (id) => document.getElementById(id);

// ---------- 2. Small helpers ----------
// "YYYY-MM-DD" using the viewer's local date (NASA's expected format).
function formatDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

// Makes text from NASA safe to put inside HTML.
function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

const fmt = (n) => Math.round(n).toLocaleString();

function sizeComparison(meters) {
  if (meters < COMPARISONS[0].meters) return "Smaller than a car";
  let ref = COMPARISONS[0];
  for (const c of COMPARISONS) if (meters >= c.meters) ref = c;
  const times = meters / ref.meters;
  if (times < 1.15) return `About the size of ${ref.name}`;
  return `About ${times < 10 ? times.toFixed(1) : Math.round(times)}× the length of ${ref.name}`;
}

// ---------- 3. Load data from NASA ----------
async function loadAsteroids() {
  $("error").hidden = true;

  const start = new Date();
  const end = new Date();
  end.setDate(start.getDate() + 6); // NeoWs allows up to 7 days per request
  const startDate = formatDate(start);
  const endDate = formatDate(end);

  const url = feedUrl(startDate, endDate);

  try {
    // Use a saved copy if we fetched this week's data in the last 3 hours.
    // This keeps us well under NASA's hourly request limit.
    const cacheKey = `asteroid-watch-${startDate}`;
    let data = readCache(cacheKey);
    if (!data) {
      const response = await fetch(url);
      if (response.status === 429) throw new Error("NASA's request limit was reached for now. Please try again in a little while.");
      if (!response.ok) throw new Error(`NASA returned error ${response.status}. Please try again later.`);
      data = await response.json();
      writeCache(cacheKey, data);
    }

    // NASA groups asteroids by date; flatten them into one list and simplify each.
    state.all = Object.values(data.near_earth_objects).flat().map(simplifyAsteroid);

    $("updated").textContent = `Live from NASA · ${startDate} to ${endDate}`;
    document.querySelector(".live").classList.remove("down");
    renderAll();
    loadTrends(); // past weeks load after the main page is showing
  } catch (error) {
    $("updated").textContent = "Couldn't reach NASA";
    document.querySelector(".live").classList.add("down");
    $("error-text").textContent = error.message.includes("fetch") ? "Couldn't connect to NASA. Check your internet connection." : error.message;
    $("error").hidden = false;
  }
}

// The NeoWs "feed" address for a date range (max 7 days).
function feedUrl(startDate, endDate) {
  return `https://api.nasa.gov/neo/rest/v1/feed?start_date=${startDate}&end_date=${endDate}&api_key=${API_KEY}`;
}

// Saved copies of NASA's data in this browser (localStorage).
// Wrapped in try/catch because some browsers block storage.
const CACHE_HOURS = 3;
function readCache(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (saved && Date.now() - saved.time < CACHE_HOURS * 3600 * 1000) return saved.data;
  } catch (e) { /* no saved copy */ }
  return null;
}
function writeCache(key, data) {
  try { localStorage.setItem(key, JSON.stringify({ time: Date.now(), data })); } catch (e) { /* storage full or blocked */ }
}

// Keep only the facts the page uses.
function simplifyAsteroid(a) {
  const approach = a.close_approach_data[0];
  const size = a.estimated_diameter.meters;
  return {
    name: a.name.replace(/[()]/g, ""),
    link: a.nasa_jpl_url,
    hazardous: a.is_potentially_hazardous_asteroid,
    sizeMeters: (size.estimated_diameter_min + size.estimated_diameter_max) / 2,
    time: approach.epoch_date_close_approach,
    date: approach.close_approach_date_full,      // e.g. "2026-Dec-28 14:05"
    day: approach.close_approach_date_full.slice(0, 11),
    missKm: Number(approach.miss_distance.kilometers),
    missLunar: Number(approach.miss_distance.lunar), // 1 = Earth-Moon distance
    speedKmh: Number(approach.relative_velocity.kilometers_per_hour),
  };
}

// ---------- 4. Draw everything ----------
function renderAll() {
  renderHero();
  renderStats();
  renderChart();
  renderList();
}

// Spotlight: the closest approach of the week.
function renderHero() {
  const c = state.all.reduce((a, b) => (a.missKm < b.missKm ? a : b));
  $("hero-title").textContent = c.name;
  $("hero-sub").textContent =
    `Passes ${c.missLunar.toFixed(1)}× the Moon's distance from Earth (${fmt(c.missKm)} km) on ${c.date} UTC.`;
  $("hero-facts").innerHTML = [
    c.hazardous ? `<span class="chip haz">Potentially hazardous</span>` : "",
    `<span class="chip">~${fmt(c.sizeMeters)} m wide</span>`,
    `<span class="chip">${fmt(c.speedKmh)} km/h</span>`,
    `<span class="chip">${escapeHtml(sizeComparison(c.sizeMeters))}</span>`,
  ].join("");
  $("hero-figure").innerHTML = heroFigure(c);
}

// A simple diagram: Earth, the Moon's distance, and where this asteroid passes.
function heroFigure(c) {
  const w = 460, h = 220, earthX = 60, y = 110;
  const maxLD = Math.max(c.missLunar * 1.25, 3);
  // Log scale so the Moon and the asteroid both fit, whatever the distance.
  const x = (ld) => earthX + 30 + (Math.log10(1 + ld) / Math.log10(1 + maxLD)) * (w - earthX - 70);
  const moonX = x(1), astX = x(c.missLunar);
  const color = c.hazardous ? "#ff6b6b" : "#5b8cff";
  return `
    <svg viewBox="0 0 ${w} ${h}" role="img">
      <defs>
        <radialGradient id="earth" cx="35%" cy="35%"><stop offset="0" stop-color="#7fb0ff"/><stop offset="1" stop-color="#1d4ed8"/></radialGradient>
      </defs>
      <line x1="${earthX}" y1="${y}" x2="${astX}" y2="${y}" stroke="#2c3a63" stroke-dasharray="3 5"/>
      <circle cx="${earthX}" cy="${y}" r="26" fill="url(#earth)"/>
      <text x="${earthX}" y="${y + 48}" text-anchor="middle">Earth</text>
      <circle cx="${moonX}" cy="${y}" r="7" fill="#d9dce6"/>
      <text x="${moonX}" y="${y - 18}" text-anchor="middle">Moon</text>
      <circle cx="${astX}" cy="${y}" r="9" fill="${color}"/>
      <circle cx="${astX}" cy="${y}" r="16" fill="none" stroke="${color}" stroke-opacity="0.4"/>
      <text x="${astX}" y="${y - 26}" text-anchor="middle" style="fill:#eef1f8;font-weight:600">${escapeHtml(c.name)}</text>
      <text x="${astX}" y="${y + 40}" text-anchor="middle">${c.missLunar.toFixed(1)}× Moon distance</text>
    </svg>`;
}

function renderStats() {
  const list = state.all;
  const hazardous = list.filter((a) => a.hazardous).length;
  const biggest = list.reduce((a, b) => (a.sizeMeters > b.sizeMeters ? a : b));
  const fastest = list.reduce((a, b) => (a.speedKmh > b.speedKmh ? a : b));
  const stat = (num, label, cls = "") =>
    `<div class="stat"><div class="stat-num ${cls}">${num}</div><div class="stat-label">${label}</div></div>`;
  $("stats").innerHTML = [
    stat(list.length, "asteroids passing this week"),
    stat(hazardous, "flagged potentially hazardous", hazardous ? "haz" : ""),
    stat(`${fmt(biggest.sizeMeters)} m`, `largest: ${escapeHtml(biggest.name)}`),
    stat(fmt(fastest.speedKmh), `km/h, fastest: ${escapeHtml(fastest.name)}`),
  ].join("");
}

// ---------- 5. Distance chart (SVG, no libraries) ----------
// One row per day. Left to right = miss distance in Moon distances, on a LOG
// scale so both 1× and 200× fit. Dot size grows with asteroid size.
function renderChart() {
  const list = state.all;
  const box = $("chart");
  const width = Math.max(box.clientWidth, 320);
  const narrow = width < 560;
  const left = narrow ? 64 : 104, right = 16, top = 34, rowH = narrow ? 40 : 46;

  // Days in date order (NASA doesn't guarantee the order).
  const days = [...new Set([...list].sort((a, b) => a.time - b.time).map((a) => a.day))];
  const height = top + days.length * rowH + 34;

  const minX = Math.min(1, ...list.map((a) => a.missLunar)) * 0.7;
  const maxX = Math.max(...list.map((a) => a.missLunar)) * 1.3;
  const x = (d) => left + ((Math.log10(d) - Math.log10(minX)) / (Math.log10(maxX) - Math.log10(minX))) * (width - left - right);

  const maxSize = Math.max(...list.map((a) => a.sizeMeters));
  const r = (m) => 3.5 + 11 * Math.sqrt(m / maxSize);

  let svg = `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Miss distance of each asteroid by day">`;

  const ticks = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].filter((t) => t >= minX && t <= maxX);
  for (const t of ticks) {
    svg += `<line x1="${x(t)}" x2="${x(t)}" y1="${top - 6}" y2="${height - 28}" stroke="#1a2340"/>`;
    svg += `<text x="${x(t)}" y="${height - 10}" text-anchor="middle">${t}×</text>`;
  }
  svg += `<line x1="${x(1)}" x2="${x(1)}" y1="${top - 6}" y2="${height - 28}" stroke="#c9d1e6" stroke-dasharray="4 4"/>`;
  svg += `<text class="moon-label" x="${x(1)}" y="${top - 14}" text-anchor="middle">Moon</text>`;

  days.forEach((day, i) => {
    const y = top + i * rowH + rowH / 2;
    const label = narrow ? day.slice(5) : day; // "Dec-28" on phones
    svg += `<text x="0" y="${y + 4}">${label}</text>`;
    svg += `<line x1="${left}" x2="${width - right}" y1="${y}" y2="${y}" stroke="#141c36"/>`;
    list
      .map((a, idx) => ({ a, idx }))
      .filter(({ a }) => a.day === day)
      .sort((p, q) => q.a.sizeMeters - p.a.sizeMeters) // big ones underneath
      .forEach(({ a, idx }) => {
        const color = a.hazardous ? "#ff6b6b" : "#5b8cff";
        svg += `<circle data-i="${idx}" cx="${x(a.missLunar)}" cy="${y}" r="${r(a.sizeMeters)}" fill="${color}" fill-opacity="0.8" stroke="#070b16"/>`;
      });
  });
  svg += `</svg>`;
  box.innerHTML = svg;
}

// Tooltip for chart dots (works with mouse hover and tapping).
function showTooltip(circle) {
  const a = state.all[Number(circle.dataset.i)];
  const tip = $("tooltip");
  tip.innerHTML = `<strong>${escapeHtml(a.name)}</strong>
    <span>${a.date} UTC</span><br>
    ${a.missLunar.toFixed(1)}× Moon distance · ~${fmt(a.sizeMeters)} m<br>
    ${a.hazardous ? '<span style="color:#ffb3b3">Potentially hazardous</span>' : '<span>Not hazardous</span>'}`;
  tip.hidden = false;
  const panel = tip.parentElement.getBoundingClientRect();
  const dot = circle.getBoundingClientRect();
  let left = dot.left - panel.left + dot.width / 2 + 12;
  if (left + 240 > panel.width) left = dot.left - panel.left - 252;
  tip.style.left = `${Math.max(8, left)}px`;
  tip.style.top = `${dot.top - panel.top - 10}px`;
  document.querySelectorAll(".chart circle.active").forEach((c) => c.classList.remove("active"));
  circle.classList.add("active");
}

// ---------- 6. List with sort, filter and search ----------
const SORTS = {
  soonest: (a, b) => a.time - b.time,
  closest: (a, b) => a.missKm - b.missKm,
  largest: (a, b) => b.sizeMeters - a.sizeMeters,
  fastest: (a, b) => b.speedKmh - a.speedKmh,
};

function renderList() {
  const q = state.search.trim().toLowerCase();
  const shown = state.all
    .filter((a) => !state.hazardOnly || a.hazardous)
    .filter((a) => !q || a.name.toLowerCase().includes(q))
    .sort(SORTS[state.sort]);

  $("count").textContent = `Showing ${shown.length} of ${state.all.length}`;
  $("empty").hidden = shown.length > 0;
  $("list").innerHTML = shown.map(row).join("");
}

function row(a) {
  return `
    <article class="row ${a.hazardous ? "hazardous" : ""}">
      <div class="title">
        <div class="name"><a href="${a.link}" target="_blank" rel="noopener">${escapeHtml(a.name)}</a>${a.hazardous ? '<span class="badge">Hazardous</span>' : ""}</div>
        <div class="compare">${escapeHtml(sizeComparison(a.sizeMeters))}</div>
      </div>
      <div class="cell"><span>Closest approach</span><strong>${a.date}</strong></div>
      <div class="cell"><span>Size</span><strong>~${fmt(a.sizeMeters)} m</strong></div>
      <div class="cell"><span>Miss distance</span><strong>${a.missLunar.toFixed(1)}× Moon</strong></div>
      <div class="cell"><span>Speed</span><strong>${fmt(a.speedKmh)} km/h</strong></div>
    </article>`;
}

// ---------- 7. Trends: past weeks saved in IndexedDB ----------
// IndexedDB is a NoSQL database built into every browser. It stores
// JavaScript objects ("records") by a key, a bit like a document database.
// Each past week is downloaded from NASA once, boiled down to a small summary
// record, and saved under its start date. Past weeks never change, so the
// next visit reads them straight from the database instead of asking NASA.
const TREND_WEEKS = 8;

// Open (or create) the database with one "weeks" store, keyed by start date.
function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("asteroid-watch", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("weeks", { keyPath: "start" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// Read one week's record (or undefined if it isn't saved yet).
function dbGet(db, start) {
  return new Promise((resolve, reject) => {
    const request = db.transaction("weeks").objectStore("weeks").get(start);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// Save one week's record.
function dbPut(db, record) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("weeks", "readwrite");
    tx.objectStore("weeks").put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// Boil a week of asteroids down to the few numbers the trend chart needs.
function summarizeWeek(start, end, list) {
  return {
    start,
    end,
    count: list.length,
    hazardous: list.filter((a) => a.hazardous).length,
    closestLunar: list.length ? Math.min(...list.map((a) => a.missLunar)) : null,
  };
}

// Past weeks run Sunday to Saturday, so their start dates never change
// (which is what lets them be saved and reused).
function pastWeekRanges() {
  const lastSunday = new Date();
  lastSunday.setDate(lastSunday.getDate() - lastSunday.getDay());
  const ranges = [];
  for (let k = 1; k <= TREND_WEEKS; k++) {
    const start = new Date(lastSunday);
    start.setDate(lastSunday.getDate() - 7 * k);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    ranges.push({ start: formatDate(start), end: formatDate(end) });
  }
  return ranges;
}

async function loadTrends() {
  const status = $("trend-status");
  const weeks = [];

  let db = null;
  try { db = await openDB(); } catch (e) { /* no IndexedDB: download without saving */ }

  for (const [i, range] of pastWeekRanges().entries()) {
    status.textContent = `Loading week ${i + 1} of ${TREND_WEEKS}…`;
    let record = db ? await dbGet(db, range.start).catch(() => undefined) : undefined;

    if (!record) {
      try {
        const response = await fetch(feedUrl(range.start, range.end));
        if (!response.ok) break; // e.g. request limit reached: show what we have
        const data = await response.json();
        const list = Object.values(data.near_earth_objects).flat().map(simplifyAsteroid);
        record = summarizeWeek(range.start, range.end, list);
        if (db) await dbPut(db, record).catch(() => {});
      } catch (e) {
        break; // offline: show what we have
      }
    }
    weeks.push(record);
    renderTrends(weeks);
  }

  status.textContent = weeks.length === TREND_WEEKS ? "" : `Showing ${weeks.length} of ${TREND_WEEKS} weeks; the rest will load on a later visit.`;
}

// Short label like "Dec 13–19" or "Dec 27 – Jan 2".
function weekLabel(start, end) {
  const s = new Date(`${start}T12:00`), e = new Date(`${end}T12:00`);
  const month = (d) => d.toLocaleString("en-US", { month: "short" });
  return s.getMonth() === e.getMonth()
    ? `${month(s)} ${s.getDate()}–${e.getDate()}`
    : `${month(s)} ${s.getDate()} – ${month(e)} ${e.getDate()}`;
}

// Horizontal bars, newest week first. Blue = not hazardous, red = hazardous.
function renderTrends(weeks) {
  if (!weeks.length) return;
  const max = Math.max(...weeks.map((w) => w.count), 1);
  $("trends").innerHTML = weeks
    .map((w) => {
      const safePct = ((w.count - w.hazardous) / max) * 100;
      const hazPct = (w.hazardous / max) * 100;
      return `
        <div class="trend-row" title="${w.count} asteroids, ${w.hazardous} potentially hazardous">
          <span class="week">${weekLabel(w.start, w.end)}</span>
          <div class="bar"><div class="safe" style="width:${safePct}%"></div><div class="haz" style="width:${hazPct}%"></div></div>
          <span class="num">${w.count}</span>
        </div>`;
    })
    .join("");

  const avg = weeks.reduce((sum, w) => sum + w.count, 0) / weeks.length;
  const totalHaz = weeks.reduce((sum, w) => sum + w.hazardous, 0);
  $("trend-average").textContent =
    `Average: ${avg.toFixed(1)} asteroids a week, ${totalHaz} potentially hazardous in total over ${weeks.length} weeks. This week: ${state.all.length}.`;
}

// ---------- 8. Wire up the controls ----------
document.querySelectorAll(".segmented button").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".segmented button").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    state.sort = btn.dataset.sort;
    renderList();
  });
});
$("hazard-only").addEventListener("change", (e) => { state.hazardOnly = e.target.checked; renderList(); });
$("search").addEventListener("input", (e) => { state.search = e.target.value; renderList(); });
$("retry").addEventListener("click", loadAsteroids);

$("chart").addEventListener("mouseover", (e) => { if (e.target.tagName === "circle") showTooltip(e.target); });
$("chart").addEventListener("click", (e) => { if (e.target.tagName === "circle") showTooltip(e.target); });
$("chart").addEventListener("mouseleave", () => { $("tooltip").hidden = true; });

// Redraw the chart when the window is resized, so it always fits.
let resizeTimer;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { if (state.all.length) renderChart(); }, 150);
});

// ---------- 9. Start ----------
loadAsteroids();
