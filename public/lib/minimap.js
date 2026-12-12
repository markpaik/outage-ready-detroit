// Small "you are here" map for My address: your ZIP filled with its risk color, help sites as dots.
const ML_JS = "https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js";
const ML_CSS = "https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css";
const STYLE = "https://tiles.openfreemap.org/styles/positron";
let geoP, helpP;
function lib() {
  if (window.maplibregl) return Promise.resolve(window.maplibregl);
  return new Promise((res, rej) => {
    if (!document.querySelector("link[data-mlcss]")) { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = ML_CSS; l.dataset.mlcss = "1"; document.head.append(l); }
    const s = document.createElement("script"); s.src = ML_JS; s.onload = () => res(window.maplibregl); s.onerror = () => rej(new Error("map library")); document.head.append(s);
  });
}
const css = (v, d) => getComputedStyle(document.documentElement).getPropertyValue(v).trim() || d;
export async function miniMap(el, { lat, lon, zip, tier }) {
  if (lat == null || lon == null) return;
  const [ml, geo, help] = await Promise.all([lib(), geoP ||= fetch("/data/zips.geojson").then(r => r.json()), helpP ||= fetch("/data/help_seed.json").then(r => r.json())]);
  if (!el.isConnected) return;
  if (el._map) { el._map.remove(); el._map = null; }
  const map = new ml.Map({ container: el, style: STYLE, center: [lon, lat], zoom: 12.3, attributionControl: { compact: true }, scrollZoom: false, pitchWithRotate: false, dragRotate: false });
  el._map = map;
  map.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");
  const fill = tier > 0 ? css(`--rk-${tier}`, "#B04512") : css("--text-3", "#888");
  map.on("load", () => {
    map.addSource("z", { type: "geojson", data: geo });
    map.addLayer({ id: "zf", type: "fill", source: "z", filter: ["==", ["get", "zip"], zip || ""], paint: { "fill-color": fill, "fill-opacity": 0.28 } });
    map.addLayer({ id: "zl", type: "line", source: "z", paint: { "line-color": css("--text", "#111"), "line-width": ["case", ["==", ["get", "zip"], zip || ""], 1.6, 0.4], "line-opacity": ["case", ["==", ["get", "zip"], zip || ""], 0.9, 0.35] } });
    map.addSource("h", { type: "geojson", data: { type: "FeatureCollection", features: help.filter(s => s.lat && s.lon).map(s => ({ type: "Feature", properties: { name: s.name }, geometry: { type: "Point", coordinates: [s.lon, s.lat] } })) } });
    map.addLayer({ id: "hc", type: "circle", source: "h", paint: { "circle-radius": 5, "circle-color": css("--text", "#111"), "circle-stroke-color": css("--bg", "#fff"), "circle-stroke-width": 2 } });
    map.addLayer({ id: "hl", type: "symbol", source: "h", minzoom: 12, layout: { "text-field": ["get", "name"], "text-size": 11, "text-offset": [0, 1.1], "text-anchor": "top", "text-max-width": 9 }, paint: { "text-color": css("--text-2", "#555"), "text-halo-color": css("--bg", "#fff"), "text-halo-width": 1.5 } });
    const you = document.createElement("div"); you.className = "mm-you"; you.setAttribute("aria-hidden", "true");
    new ml.Marker({ element: you }).setLngLat([lon, lat]).addTo(map);
  });
}
