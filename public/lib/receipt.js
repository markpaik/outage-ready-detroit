// Outage receipts: kept only in localStorage. Outage watch uses the Battery API.
const KEY = "receipts", PKEY = "pending_outage";
const subs = new Set();
let armed = false, batt = null, wake = null;
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const notify = () => subs.forEach(f => f());
export const subscribe = f => { subs.add(f); return () => subs.delete(f); };
export const supported = () => typeof navigator !== "undefined" && "getBattery" in navigator;
export const loadReceipts = () => read(KEY, []);
const save = l => { localStorage.setItem(KEY, JSON.stringify(l)); notify(); };
export const pending = () => read(PKEY, null);
const setPending = p => { p ? localStorage.setItem(PKEY, JSON.stringify(p)) : localStorage.removeItem(PKEY); notify(); };
export const isArmed = () => armed;
export const hoursOf = r => (new Date(r.end) - new Date(r.start)) / 36e5;
const uid = () => Math.random().toString(36).slice(2, 10);

export function startOutage(zip, source = "manual", at) {
  if (pending()) return;
  setPending({ id: uid(), start: (at ? new Date(at) : new Date()).toISOString(), source, zip });
}
// end an active outage; device-sourced ones wait for confirmation, manual ones are kept at once
export function endOutage(at) {
  const p = pending(); if (!p || p.end) return;
  const end = at ? new Date(at) : new Date();
  if (end < new Date(p.start)) throw new Error("The end time is before the start time. Pick a later time.");
  p.end = end.toISOString();
  if (p.source === "device") setPending(p); else { confirmPending(true, p); }
}
export function confirmPending(yes, p = pending()) {
  if (!p) return;
  if (yes) save([...loadReceipts(), { id: p.id, start: p.start, end: p.end, source: p.source, zip: p.zip, confirmed: true }]);
  setPending(null);
}
export function addSample(zip, start, hours = 18) {
  const s = new Date(start);
  save([...loadReceipts(), { id: uid(), start: s.toISOString(), end: new Date(+s + hours * 36e5).toISOString(), source: "sample", zip, confirmed: true, sample: true }]);
}
export const remove = id => save(loadReceipts().filter(r => r.id !== id));

export async function arm(zip) {
  if (!supported()) return false;
  batt = batt || await navigator.getBattery();
  if (!batt.charging) throw new Error("Plug in your device first, then turn on Outage watch.");
  armed = true;
  batt.onchargingchange = () => {
    if (!armed) return;
    if (!batt.charging) startOutage(zip, "device"); else endOutage();
  };
  notify(); return true;
}
export function disarm() { armed = false; if (batt) batt.onchargingchange = null; releaseWake(); notify(); }
export async function keepAwake(on) {
  if (!on) return releaseWake();
  if (!("wakeLock" in navigator)) throw new Error("Keep-awake isn't supported here.");
  wake = await navigator.wakeLock.request("screen");
}
function releaseWake() { try { wake && wake.release(); } catch {} wake = null; }

export function summary(list = loadReceipts()) {
  const cut = Date.now() - 365 * 864e5;
  const real = list.filter(r => +new Date(r.end) >= cut);
  return { count_12mo: real.length, longest_hours: real.reduce((m, r) => Math.max(m, hoursOf(r)), 0) };
}
export function toCSV(list) {
  const q = s => `"${String(s ?? "").replace(/"/g, '""')}"`;
  return ["start,end,hours,zip,source", ...list.map(r => [q(r.start), q(r.end), hoursOf(r).toFixed(2), q(r.zip), q(r.sample ? "sample (demo)" : r.source)].join(","))].join("\n");
}
