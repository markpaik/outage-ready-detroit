import fs from "node:fs";
const root = new URL("../", import.meta.url).pathname;
const cool = "https://detroitmi.gov/node/107466", hubs = "https://detroitmi.gov/government/mayors-office/office-sustainability/resilience-and-adaptation/resilience-hubs-detroit";
const S = [
 ["Adams Butzel Complex","10500 Lyndon St","rec_center",cool],["Northwest Activities Center","18100 Meyers Rd","rec_center",cool],
 ["Heilmann Recreation Center","19601 Crusade St","rec_center",cool],["Helen Moore Recreation Center","11825 Dexter Ave","rec_center",cool],
 ["Crowell Recreation Center","16630 Lahser Rd","rec_center",cool],["Coleman A. Young Recreation Center","2751 Robert Bradby Dr","rec_center",cool],
 ["Community Center at A.B. Ford Park","100 Lenox St","resilience_hub",hubs],["Williams Recreation Center","8431 Rosa Parks Blvd","rec_center",cool],
 ["Kemeny Recreation Center","2260 S Fort St","rec_center",cool],["Lasky Recreation Center","13200 Fenelon St","rec_center",cool],
 ["Patton Recreation Center","2301 Woodmere St","rec_center",cool],["Eastside Community Network at The Stoudamire","4401 Conner St","resilience_hub",hubs],
];
const out = [];
for (const [name, a, type, source_url] of S) {
  const address = a + ", Detroit, MI";
  let m = null;
  try {
    const r = await fetch("https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?benchmark=Public_AR_Current&format=json&address=" + encodeURIComponent(address), { signal: AbortSignal.timeout(20000) });
    m = (await r.json()).result.addressMatches[0] ?? null;
  } catch {}
  if (!m) { console.log("no geocode:", name); continue; }
  out.push({ name, address: m.matchedAddress, lat: m.coordinates.y, lon: m.coordinates.x, type, source_url, note: "Hours vary — call before you go" });
}
out.push({ name: "Detroit Public Library (branch list)", address: "Citywide, see branch list", lat: 42.3589, lon: -83.0689, type: "library", source_url: "https://detroitpubliclibrary.org/locations", note: "Hours vary — call before you go" });
fs.writeFileSync(root + "public/data/help_seed.json", JSON.stringify(out, null, 1));
console.log(out.length);
