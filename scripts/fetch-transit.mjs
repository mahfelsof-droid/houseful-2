/**
 * Builds data/transit.json: typical public-transport times from each Space to the HSG campus.
 *
 * Source: transport.opendata.ch (free, no key; Swiss public transport timetable data).
 * For each Space we take its map point (street centre or approximate area, see data/geo.ts),
 * find the nearest stops, and query real connections to the three university stops for a
 * typical weekday lecture morning. We keep the fastest door-to-campus option.
 *
 *   node scripts/fetch-transit.mjs            (≈ 100 requests, paced; the API allows 1000/day)
 */
import fs from "node:fs";
import path from "node:path";

const API = "https://transport.opendata.ch/v1";
const DATE = process.env.TRANSIT_DATE ?? "2026-11-30"; // a Monday during the semester
const TIME = process.env.TRANSIT_TIME ?? "07:45"; // arrive for an 08:15 lecture
const WALK_M_PER_MIN = 80; // ≈ 4.8 km/h
const DETOUR = 1.3; // streets aren't straight lines (St.Gallen is hilly)
const UNI_STOPS = [
  { id: "8589575", name: "St. Gallen, Uni/Gatterstrasse" },
  { id: "8589637", name: "St. Gallen, Uni/Dufourstrasse" },
  { id: "8502517", name: "St. Gallen, Uni/Curtistrasse" },
];
const HSG = { lat: 47.43, lng: 9.37222 };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url) {
  for (let i = 0; i < 4; i++) {
    const res = await fetch(url, { headers: { "User-Agent": "HousefulDemo/0.1 (university project)" } });
    if (res.ok) return res.json();
    await sleep(2000 * (i + 1));
  }
  throw new Error(`Failed: ${url}`);
}
const km = (a, b) => {
  const R = 6371, r = (d) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
const minutes = (dur) => {
  const m = /(\d+)d(\d+):(\d+):(\d+)/.exec(dur);
  return m ? Number(m[1]) * 1440 + Number(m[2]) * 60 + Number(m[3]) : null;
};

// Read coordinates from data/geo.ts without a TS toolchain
const geoSrc = fs.readFileSync(path.join(process.cwd(), "data/geo.ts"), "utf8");
const points = [...geoSrc.matchAll(/"([a-z0-9-]+)":\s*(street|area)\(([\d.]+),\s*([\d.]+)/g)].map((m) => ({ slug: m[1], precision: m[2], lat: Number(m[3]), lng: Number(m[4]) }));

const out = {};
for (const p of points) {
  const near = await get(`${API}/locations?x=${p.lat}&y=${p.lng}&type=station`);
  await sleep(400);
  const stops = (near.stations ?? []).filter((s) => s.id && s.distance != null).slice(0, 2);
  let best = null;
  for (const stop of stops) {
    const walkToStop = Math.max(1, Math.round((stop.distance * DETOUR) / WALK_M_PER_MIN));
    for (const uni of UNI_STOPS) {
      if (stop.id === uni.id) continue;
      const res = await get(`${API}/connections?from=${stop.id}&to=${uni.id}&date=${DATE}&time=${TIME}&limit=4`);
      await sleep(400);
      for (const c of res.connections ?? []) {
        const ride = minutes(c.duration);
        if (ride == null) continue;
        const legs = c.sections.filter((s) => s.journey);
        const total = walkToStop + ride;
        if (!best || total < best.totalMin) {
          best = {
            fromStop: stop.name,
            walkToStopMin: walkToStop,
            toStop: uni.name,
            rideMin: ride,
            totalMin: total,
            lines: legs.map((s) => `${s.journey.category}${s.journey.number}`),
            transfers: Math.max(0, legs.length - 1),
            departuresInQuery: (res.connections ?? []).filter((x) => x.sections.some((s) => s.journey)).length,
            firstDeparture: c.from.departure?.slice(11, 16) ?? null,
          };
        }
      }
    }
  }
  const walkOnlyMin = Math.round((km(p, HSG) * 1000 * DETOUR) / WALK_M_PER_MIN);
  out[p.slug] = { ...(best ?? { totalMin: null }), walkOnlyMin, precision: p.precision };
  console.log(p.slug.padEnd(26), best ? `${best.totalMin} min (${best.walkToStopMin} walk + ${best.rideMin} ${best.lines.join("→")}) from ${best.fromStop}` : "no connection", `| walk ${walkOnlyMin} min`);
}

const file = {
  source: "transport.opendata.ch (Swiss public transport timetable)",
  queriedOn: new Date().toISOString().slice(0, 10),
  timetableFor: `${DATE} ${TIME}`,
  assumptions: `Walking ${WALK_M_PER_MIN} m/min with a ${DETOUR}× detour factor; walk to the nearest stop is estimated from straight-line distance.`,
  spaces: out,
};
fs.writeFileSync(path.join(process.cwd(), "data/transit.json"), JSON.stringify(file, null, 1) + "\n");
console.log(`Wrote data/transit.json for ${Object.keys(out).length} Spaces`);
