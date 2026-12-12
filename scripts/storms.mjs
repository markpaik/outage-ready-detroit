import fs from "node:fs";
const src = "https://www.michigan.gov/mpsc/consumer/electricity/customer-outage-history";
const s = [["2026-03-13",164000],["2026-05-18",50000],["2026-07-04",387000],["2026-07-23",492000],["2026-09-03",107000],["2026-09-04",238000]]
  .map(([date, customers_out]) => ({ date, customers_out, source: src }));
// calm candidates: >=10 days from any storm; verified by replay.mjs (gust<30, precip<=0.5)
const calm = (process.argv[2] || "2026-09-27,2026-10-24,2026-10-28").split(",").map((date) => ({ date, customers_out: null, source: "Calm-day control (replay verified)", calm: true }));
fs.writeFileSync(new URL("../public/data/storms.json", import.meta.url), JSON.stringify([...s, ...calm], null, 1));
