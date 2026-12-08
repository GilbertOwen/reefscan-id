// Small SVG/HTML charts of the wireframe: KepMenLH scale, bleaching waffle, composition bar.
import { CLASS, LABEL_KEYS, marker } from "./icons.js";

export const CATS = [
  { name: "Buruk", range: "0–24,9", bg: "#E4EEF3", fg: "#0F2233", low: 0, high: 25 },
  { name: "Sedang", range: "25–49,9", bg: "#9CCFE0", fg: "#0F2233", low: 25, high: 50 },
  { name: "Baik", range: "50–74,9", bg: "#23779C", fg: "#FFFFFF", low: 50, high: 75 },
  { name: "Baik sekali", range: "75–100", bg: "#0B5F86", fg: "#FFFFFF", low: 75, high: 100 },
];
export const catOf = (name) => CATS.find((c) => c.name === name) || CATS[0];

export const pct = (v, digits = 0) => (Number.isFinite(v) ? v.toLocaleString("id-ID", { maximumFractionDigits: digits, minimumFractionDigits: digits }) + "%" : "—");
// Live cover beside a KepMenLH band: rounding must not move the shown number into the next band (24,9 not 25)
const bandIndex = (v) => (v < 25 ? 0 : v < 50 ? 1 : v < 75 ? 2 : 3);
export const pctLive = (v) => {
  if (!Number.isFinite(v) || bandIndex(Math.round(v)) === bandIndex(v)) return pct(v);
  return pct(Math.floor(v * 10) / 10, 1);
};
export const num = (v) => v.toLocaleString("id-ID");
// fixed decimals with the Indonesian comma and a true minus sign
export const dec = (v, d = 1) => (v < 0 ? "−" : "") + Math.abs(v).toLocaleString("id-ID", { minimumFractionDigits: d, maximumFractionDigits: d });
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function badge(category) {
  if (!category) return "";
  const c = catOf(category);
  return `<span class="badge-cat" style="background:${c.bg};color:${c.fg}">${esc(c.name)}</span>`;
}

export function catScale(value, { dark = false } = {}) {
  const segs = CATS.map((c) => `<div class="cseg${Number.isFinite(value) && value >= c.low && (value < c.high || c.high === 100) ? " on" : ""}" style="background:${c.bg};color:${c.fg}">${c.name}</div>`).join("");
  const markColour = dark ? "#FFFFFF" : "#0F2233";
  const mark = Number.isFinite(value)
    ? `<div class="cmark" style="left:${Math.min(100, Math.max(0, value))}%"><svg width="18" height="12" viewBox="0 0 18 12" aria-hidden="true"><path d="M9 12L0 0h18z" fill="${markColour}"/></svg></div>` : "";
  const ticks = [0, 25, 50, 75, 100].map((v) => `<span class="ctick" style="left:${v}%">${v}</span>`).join("");
  return `<div class="cscale" role="img" aria-label="Skala KepMenLH, nilai ${pct(value)}">${mark}<div class="csegs">${segs}</div><div class="cticks">${ticks}</div></div>`;
}

// distance to the nearest band edge (25, 50, 75), for the "dekat batas" note
export function nearEdge(value) {
  if (!Number.isFinite(value)) return null;
  const edges = [25, 50, 75];
  let best = edges[0];
  for (const e of edges) if (Math.abs(value - e) < Math.abs(value - best)) best = e;
  return { edge: best, distance: Math.abs(value - best) };
}

export function waffle(percent, cells = 25) {
  const on = Number.isFinite(percent) ? Math.round((percent / 100) * cells) : 0;
  return `<div class="waffle" role="img" aria-label="${on} dari ${cells} kotak karang hidup sedang bleaching">${Array.from({ length: cells }, (_, i) =>
    `<span class="wf" style="background:${i < on ? CLASS.bleached.colour : CLASS.healthy.colour}"></span>`).join("")}</div>`;
}

// counts: [healthy, bleached, dead, substrate, other]; the bar and legend use seabed points only
export function composition(counts) {
  const seabed = counts[0] + counts[1] + counts[2] + counts[3];
  const bar = LABEL_KEYS.slice(0, 4).map((k, i) => seabed ? `<div style="width:${(counts[i] / seabed) * 100}%;background:${CLASS[k].colour}"></div>` : "").join("");
  const rows = LABEL_KEYS.slice(0, 4).map((k, i) => `<div class="lrow">${marker(k, { size: 18, light: true })}<span>${CLASS[k].name}</span>
    <span class="lval">${num(counts[i])} titik</span><span class="lpct">${seabed ? pct((counts[i] / seabed) * 100) : "—"}</span></div>`).join("");
  return `<div class="cbar">${bar}</div><div class="legend">${rows}</div>`;
}

// 7x7 CAM -> RGBA image (inferno-like colormap), values normalised to the map's maximum after ReLU
const STOPS = [[0, 0, 4], [87, 16, 110], [188, 55, 84], [249, 142, 9], [252, 255, 164]];
export function camImage(values) {
  const max = Math.max(1e-6, ...values.map((v) => Math.max(0, v)));
  const out = new Uint8ClampedArray(values.length * 4);
  values.forEach((v, i) => {
    const t = Math.max(0, v) / max;
    const s = Math.min(STOPS.length - 2, Math.floor(t * (STOPS.length - 1)));
    const f = t * (STOPS.length - 1) - s;
    for (let c = 0; c < 3; c++) out[i * 4 + c] = STOPS[s][c] + (STOPS[s + 1][c] - STOPS[s][c]) * f;
    out[i * 4 + 3] = 255;
  });
  return out;
}
