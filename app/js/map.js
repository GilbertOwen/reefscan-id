// Peta: a map of Indonesia drawn from Natural Earth 1:50m (public domain; built by tools/make_map.py into
// data/map-indonesia.json), with HTML pins on top. No tiles, no third-party requests: it works offline on a boat.
// The projection is equirectangular, so a view is a lon/lat box and pins are placed by percentage.
import { catOf, esc } from "./charts.js";

let uid = 0;

// The whole map, or a zoomed box: { west, north, span } with span in degrees of longitude
export function fullView(geo) {
  return { west: geo.bounds.west, north: geo.bounds.north, span: geo.bounds.east - geo.bounds.west };
}

function viewHeight(geo, view) {
  return view.span * (geo.height / geo.width);
}

// A box of the given span around a point, kept inside the map
export function zoomView(geo, lat, lon, factor = 4) {
  const full = fullView(geo);
  const span = full.span / factor;
  const height = viewHeight(geo, { span });
  const west = Math.min(Math.max(lon - span / 2, geo.bounds.west), geo.bounds.east - span);
  const north = Math.max(Math.min(lat + height / 2, geo.bounds.north), geo.bounds.south + height);
  return { west, north, span };
}

export function inBounds(geo, lat, lon) {
  const b = geo.bounds;
  return Number.isFinite(lat) && Number.isFinite(lon) && lat >= b.south && lat <= b.north && lon >= b.west && lon <= b.east;
}

// Percent position of a point inside a view (outside the view gives values below 0 or above 100)
export function position(geo, view, lat, lon) {
  return { x: ((lon - view.west) / view.span) * 100, y: ((view.north - lat) / viewHeight(geo, view)) * 100 };
}

// A click on the map box back to lat/lon
export function fromClick(geo, view, rect, clientX, clientY) {
  const fx = (clientX - rect.left) / rect.width;
  const fy = (clientY - rect.top) / rect.height;
  return { lat: view.north - fy * viewHeight(geo, view), lon: view.west + fx * view.span };
}

const LABELS = [["Sumatra", -0.6, 101.4], ["Kalimantan", -0.2, 113.9], ["Jawa", -7.25, 110.0], ["Sulawesi", -2.35, 120.25],
  ["Papua", -4.3, 138.7], ["Maluku", -2.95, 128.3], ["Laut Jawa", -4.9, 112.2], ["Samudra Hindia", -10.2, 104.0], ["Laut Banda", -6.0, 126.8]];

function mapSvg(geo, view, { labels = true } = {}) {
  const k = geo.k;
  const zoom = (geo.bounds.east - geo.bounds.west) / view.span;
  const x0 = (view.west - geo.bounds.west) * k;
  const y0 = (geo.bounds.north - view.north) * k;
  const w = view.span * k;
  const h = viewHeight(geo, view) * k;
  const id = "msea" + uid++;
  const s = (v) => (v / zoom).toFixed(2);   // sizes that should stay the same on screen when zoomed
  let grid = "";
  for (let lon = 95; lon < geo.bounds.east; lon += 5) {
    const x = (lon - geo.bounds.west) * k;
    grid += `<path d="M${x.toFixed(1)} 0V${geo.height}"/>`;
  }
  for (let lat = -10; lat <= 5; lat += 5) {
    if (lat === 0) continue;
    const y = (geo.bounds.north - lat) * k;
    grid += `<path d="M0 ${y.toFixed(1)}H${geo.width}"/>`;
  }
  const eqY = geo.bounds.north * k;
  const names = labels ? LABELS.map(([name, lat, lon]) => {
    const sea = name.startsWith("Laut") || name.startsWith("Samudra");
    return `<text x="${((lon - geo.bounds.west) * k).toFixed(1)}" y="${((geo.bounds.north - lat) * k).toFixed(1)}" font-size="${s(sea ? 12 : 13)}" ${sea ? 'font-style="italic" fill="#5F87A0"' : 'fill="#7B93A3" font-weight="600" letter-spacing=".06em"'} text-anchor="middle">${name}</text>`;
  }).join("") : "";
  return `<svg class="map-svg" viewBox="${x0.toFixed(1)} ${y0.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" stop-color="#EAF7FC"/><stop offset=".6" stop-color="#D6EEF7"/><stop offset="1" stop-color="#C2E3F0"/></linearGradient></defs>
    <rect x="0" y="0" width="${geo.width}" height="${geo.height}" fill="url(#${id})"/>
    <g stroke="#FFFFFF" stroke-opacity=".7" stroke-width="1" vector-effect="non-scaling-stroke" fill="none">${grid}</g>
    <path d="M0 ${eqY.toFixed(1)}H${geo.width}" stroke="#8FB7CC" stroke-width="1" stroke-dasharray="6 5" vector-effect="non-scaling-stroke"/>
    ${labels ? `<text x="${(x0 + 8 / zoom).toFixed(1)}" y="${(eqY - 5 / zoom).toFixed(1)}" font-size="${s(11)}" fill="#5F87A0">Khatulistiwa</text>` : ""}
    <path d="${geo.land.other}" fill="#EDF2F5" stroke="#C3D2DC" stroke-width=".8" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
    <path d="${geo.land.idn}" fill="#FFFFFF" stroke="#7FA6BC" stroke-width="1" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
    ${names}
  </svg>`;
}

// pins: [{ id, lat, lon, value, category, label, demo, current, selected, interactive }]
export function mapFigure(geo, { view = fullView(geo), pins = [], labels = true, pickId = null, extraClass = "" } = {}) {
  const pinHtml = pins.map((p) => {
    const { x, y } = position(geo, view, p.lat, p.lon);
    if (x < 0 || x > 100 || y < 0 || y > 100) return "";
    const c = p.category ? catOf(p.category) : null;
    const text = Number.isFinite(p.value) ? `${Math.round(p.value)}%` : "";
    const cls = ["mpin", p.demo ? "mpin-demo" : "", p.current ? "mpin-now" : "", p.selected ? "on" : "", text ? "" : "mpin-dot"].join(" ");
    const style = `left:${x.toFixed(2)}%;top:${y.toFixed(2)}%;${c ? `--pin-bg:${c.bg};--pin-fg:${c.fg};` : ""}`;
    return p.interactive
      ? `<button class="${cls}" style="${style}" data-action="map-site" data-id="${esc(p.id)}" aria-pressed="${!!p.selected}" aria-label="${esc(p.label)}">${text}</button>`
      : `<span class="${cls}" style="${style}" role="img" aria-label="${esc(p.label)}">${text}</span>`;
  }).join("");
  const ratio = `${(view.span * geo.k).toFixed(1)} / ${(viewHeight(geo, view) * geo.k).toFixed(1)}`;
  return `<div class="mapbox ${extraClass}"${pickId ? ` id="${pickId}"` : ""} style="aspect-ratio:${ratio}">${mapSvg(geo, view, { labels })}${pinHtml}</div>`;
}

export function mapLegend({ demo = true, current = false } = {}) {
  const cats = ["Buruk", "Sedang", "Baik", "Baik sekali"].map((name) => {
    const c = catOf(name);
    return `<span class="ml-i"><span class="ml-sw" style="background:${c.bg}"></span>${name}</span>`;
  }).join("");
  return `<div class="mlegend">${cats}${demo ? '<span class="ml-i"><span class="ml-sw ml-demo"></span>Data contoh (fiktif)</span>' : ""}${current ? '<span class="ml-i"><span class="ml-sw ml-now"></span>Sesi ini</span>' : ""}</div>`;
}
