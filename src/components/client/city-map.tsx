"use client";

import { useEffect, useRef, useState } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Map as MLMap, GeoJSONSource } from "maplibre-gl";

/**
 * Free map stack: MapLibre GL (BSD) + OpenFreeMap vector tiles (no API key, no usage limits),
 * OpenStreetMap data (ODbL). Landmarks help people orient themselves: HSG campus and main station.
 */
export interface MapPoint {
  id: string;
  name: string;
  label: string; // e.g. "CHF 680"
  lat: number;
  lng: number;
  precision: "street" | "area";
  href: string;
  photo?: string | null;
  sub?: string;
}
export interface Landmark {
  id: string;
  name: string;
  short: string;
  lat: number;
  lng: number;
  icon: "university" | "station";
}

const STYLE = "https://tiles.openfreemap.org/styles/positron";
const AREA_RADIUS_M = 220;

function circle(lat: number, lng: number, radiusM: number, steps = 48): [number, number][] {
  const out: [number, number][] = [];
  const dLat = radiusM / 111320;
  const dLng = radiusM / (111320 * Math.cos((lat * Math.PI) / 180));
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * 2 * Math.PI;
    out.push([lng + dLng * Math.cos(a), lat + dLat * Math.sin(a)]);
  }
  return out;
}

function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371;
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const ICONS = {
  university:
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10 12 5 2 10l10 5 10-5Z"/><path d="M6 12v5c3 2 9 2 12 0v-5"/></svg>',
  station:
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3" width="14" height="13" rx="3"/><path d="M5 10h14M9 20l-2 2M15 20l2 2M8 16h.01M16 16h.01"/></svg>',
};

export function CityMap({
  points,
  landmarks,
  focusId,
  showDistances,
  className,
  label = "Map of St.Gallen",
}: {
  points: MapPoint[];
  landmarks: Landmark[];
  focusId?: string;
  showDistances?: boolean;
  className?: string;
  label?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<MapPoint | null>(null);

  useEffect(() => {
    let cancelled = false;
    let map: MLMap | null = null;
    (async () => {
      const maplibre = (await import("maplibre-gl")).default;
      if (cancelled || !ref.current) return;
      const all = [...points.map((p) => [p.lng, p.lat] as [number, number]), ...landmarks.map((l) => [l.lng, l.lat] as [number, number])];
      const bounds = all.reduce((b, c) => b.extend(c), new maplibre.LngLatBounds(all[0], all[0]));
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      map = new maplibre.Map({
        container: ref.current,
        style: STYLE,
        bounds,
        fitBoundsOptions: { padding: 60, maxZoom: 15 },
        attributionControl: { compact: true },
        cooperativeGestures: true,
        fadeDuration: reduce ? 0 : 300,
      });
      mapRef.current = map;
      map.addControl(new maplibre.NavigationControl({ showCompass: false }), "top-right");
      map.on("error", (e) => {
        if (String(e.error?.message ?? "").includes("Failed to fetch")) setFailed(true);
      });

      map.on("load", () => {
        if (!map) return;
        // Approximate areas
        map.addSource("areas", {
          type: "geojson",
          data: {
            type: "FeatureCollection",
            features: points
              .filter((p) => p.precision === "area")
              .map((p) => ({ type: "Feature", properties: { id: p.id }, geometry: { type: "Polygon", coordinates: [circle(p.lat, p.lng, AREA_RADIUS_M)] } })),
          },
        });
        map.addLayer({ id: "areas-fill", type: "fill", source: "areas", paint: { "fill-color": "#2453ff", "fill-opacity": 0.07 } });
        map.addLayer({ id: "areas-line", type: "line", source: "areas", paint: { "line-color": "#2453ff", "line-width": 1.5, "line-dasharray": [2, 2] } });

        // Lines from the focused flat to the landmarks
        const focus = points.find((p) => p.id === focusId);
        if (showDistances && focus) {
          map.addSource("legs", {
            type: "geojson",
            data: {
              type: "FeatureCollection",
              features: landmarks.map((l) => ({
                type: "Feature",
                properties: { label: `${km(focus, l).toFixed(1)} km` },
                geometry: { type: "LineString", coordinates: [[focus.lng, focus.lat], [l.lng, l.lat]] },
              })),
            },
          });
          map.addLayer({ id: "legs-line", type: "line", source: "legs", paint: { "line-color": "#0b1220", "line-width": 2, "line-dasharray": [1.5, 1.5], "line-opacity": 0.6 } });
          map.addLayer({
            id: "legs-label",
            type: "symbol",
            source: "legs",
            layout: { "symbol-placement": "line-center", "text-field": ["get", "label"], "text-size": 12, "text-font": ["Noto Sans Bold"] },
            paint: { "text-color": "#0b1220", "text-halo-color": "#ffffff", "text-halo-width": 2 },
          });
        }
      });

      // Landmark markers
      for (const l of landmarks) {
        const el = document.createElement("div");
        el.className = "hf-landmark";
        el.setAttribute("role", "img");
        el.setAttribute("aria-label", l.name);
        el.innerHTML = `<span class="hf-landmark-icon">${ICONS[l.icon]}</span><span class="hf-landmark-text">${l.short}</span>`;
        new maplibre.Marker({ element: el, anchor: "left", offset: [-14, 0] }).setLngLat([l.lng, l.lat]).addTo(map);
      }
      // Flat markers (price pills)
      for (const p of points) {
        const el = document.createElement("button");
        el.type = "button";
        el.className = `hf-pin${p.id === focusId ? " hf-pin-focus" : ""}${p.precision === "area" ? " hf-pin-area" : ""}`;
        el.textContent = p.label;
        el.setAttribute("aria-label", `${p.name}, ${p.label}${p.precision === "area" ? ", approximate area" : ""}`);
        el.addEventListener("click", (e) => {
          e.stopPropagation();
          setSelected(p);
        });
        new maplibre.Marker({ element: el, anchor: p.id === focusId ? "bottom" : "center", offset: p.id === focusId ? [0, -4] : [0, 0] }).setLngLat([p.lng, p.lat]).addTo(map);
      }
      map.on("click", () => setSelected(null));
    })().catch(() => setFailed(true));
    return () => {
      cancelled = true;
      map?.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(points.map((p) => p.id)), focusId]);

  return (
    <div className={`relative overflow-hidden rounded-3xl bg-paper-2 ring-1 ring-line ${className ?? ""}`}>
      <div ref={ref} className="h-full w-full" role="region" aria-label={label} />
      {failed && (
        <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-ink-2">
          The map couldn&apos;t load (no connection to the free map tiles). The list still shows every place.
        </div>
      )}
      {selected && !focusId && (
        <a
          href={selected.href}
          className="absolute right-3 bottom-3 left-3 z-10 flex items-center gap-3 rounded-2xl bg-card p-2.5 shadow-[var(--shadow-lift)] ring-1 ring-line sm:right-auto sm:w-80"
        >
          {selected.photo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={selected.photo} alt="" className="size-16 shrink-0 rounded-xl object-cover" />
          )}
          <span className="min-w-0">
            <span className="block truncate font-bold">{selected.name}</span>
            <span className="block truncate text-sm text-ink-2">{selected.sub}</span>
            <span className="block text-sm font-black">{selected.label} / month</span>
          </span>
        </a>
      )}
    </div>
  );
}
