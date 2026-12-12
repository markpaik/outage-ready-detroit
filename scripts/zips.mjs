import fs from "node:fs";
const root = new URL("../", import.meta.url).pathname;
const LIST = "48201 48202 48203* 48204 48205 48206 48207 48208 48209 48210 48211 48212* 48213 48214 48215 48216 48217 48219 48221 48223 48224 48226 48227 48228 48234 48235 48238 48239* 48243".split(" ");
const only = process.argv.slice(2);
const gaz = Object.fromEntries(fs.readFileSync(root + "scripts/.cache/gaz/2020_Gaz_zcta_national.txt", "utf8").split("\n").slice(1).map((l) => l.split("\t").map((x) => x.trim())).filter((c) => c[0]).map((c) => [c[0], { lat: +c[5], lon: +c[6] }]));
const UA = { "User-Agent": "OutageReadyDetroit (contact@example.com)", Accept: "application/geo+json" };
const get = async (u) => { for (let i = 0; i < 2; i++) { try { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(20000) }); if (r.ok) return r.json(); } catch {} } return null; };
const out = [];
let emp = {};
try { emp = JSON.parse(fs.readFileSync(root + "scripts/.cache/empower.json")); } catch {}
for (const z of LIST.filter((z) => !only.length || only.includes(z.replace("*", "")))) {
  const zip = z.replace("*", ""), c = gaz[zip];
  let grid_url = null, forecast_zone = null;
  if (c) {
    const p = await get(`https://api.weather.gov/points/${c.lat.toFixed(4)},${c.lon.toFixed(4)}`);
    grid_url = p?.properties?.forecastGridData ?? null;
    forecast_zone = p?.properties?.forecastZone?.split("/").pop() ?? null;
  }
  const e = emp[zip] ?? null;
  out.push({ zip, name: "", partial: z.endsWith("*"), lat: c?.lat ?? null, lon: c?.lon ?? null, grid_url, forecast_zone, empower: e?.empower ?? null, empower_rate: e?.rate ?? null, svi: null });
}
fs.writeFileSync(root + "public/data/zips.json", JSON.stringify(out, null, 1));
console.log(out.length, "zips;", out.filter((z) => z.grid_url).length, "with grid;", out.filter((z) => z.lat == null).length, "missing centroid;", out.filter((z) => z.empower != null).length, "with empower");
