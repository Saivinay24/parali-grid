"use client";
/** One plant's catchment: Straw Lying Now cells on a date, real fires, the season curve and baler dispatch. */
import * as maplibregl from "maplibre-gl";
import { useEffect, useMemo, useRef, useState } from "react";
import SeriesChart from "@/components/SeriesChart";
import { BASEMAP, circle, workerUrl } from "@/lib/basemap";
import { CREW_TONNES_PER_DAY, STRAW_NOW_THRESHOLD, WINDOW_DAYS, planDispatch, type Cell } from "@/lib/dispatch";
import { SeasonFile, type SeasonFileT } from "@/lib/types";

type Props = { id: string; name: string; lat: number; lon: number; feedTpd: number | null; seasons: string[] };
const CREW_COLORS = ["#2b6f77", "#7c3aed", "#0f766e", "#be185d", "#1d4ed8", "#a16207"];

function fmtDate(iso: string) {
  return new Date(iso + "T00:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

export default function PlantView({ id, name, lat, lon, feedTpd, seasons }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const [ready, setReady] = useState(false);
  const [season, setSeason] = useState(seasons.includes("2025") ? "2025" : seasons[0]);
  const [data, setData] = useState<SeasonFileT | null>(null);
  const [di, setDi] = useState(0);
  const [crews, setCrews] = useState(10);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    setData(null);
    fetch(`/data/${id}_${season}.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`No ${season} data for this plant yet.`);
        return r.json();
      })
      .then((j) => {
        if (!live) return;
        const d = SeasonFile.parse(j);
        setData(d);
        const peak = d.series.reduce((b, s, i, a) => (s.straw_at_risk_t > a[b].straw_at_risk_t ? i : b), 0);
        // Live season: open on the strongest of the last ~3 weeks of passes, not the quiet tail.
        const recent = d.series.map((x, i) => ({ i, t: x.straw_at_risk_t })).slice(-7);
        setDi(season === "2025" ? peak : recent.reduce((b, x) => (x.t > b.t ? x : b)).i);
      })
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [id, season]);

  const cells: Cell[] = useMemo(() => {
    if (!data) return [];
    const p = data.p[di] ?? [];
    return data.cells.map(([la, lo, , st], i) => ({ i, lat: la, lon: lo, strawT: st, p: (p[i] ?? 0) / 100 }));
  }, [data, di]);

  const routes = useMemo(() => planDispatch(cells, { lat, lon }, crews), [cells, lat, lon, crews]);
  const hot = cells.filter((c) => c.p >= STRAW_NOW_THRESHOLD);
  const hotTonnes = hot.reduce((s, c) => s + c.strawT, 0);
  const date = data?.dates[di];
  const firesNext = useMemo(() => {
    if (!data || !date) return new Set<number>();
    const t0 = Date.parse(date);
    const out = new Set<number>();
    for (const [d, idx] of Object.entries(data.fires)) {
      const t = Date.parse(d);
      if (t > t0 && t <= t0 + 10 * 864e5) idx.forEach((i) => out.add(i));
    }
    return out;
  }, [data, date]);
  const caught = hot.filter((c) => firesNext.has(c.i)).length;
  const lastFire = data ? Object.keys(data.fires).sort().at(-1) : undefined;
  const outcomeKnown = !!(date && lastFire && Date.parse(date) + 10 * 864e5 <= Date.parse(lastFire));

  useEffect(() => {
    if (!box.current) return;
    maplibregl.setWorkerUrl(workerUrl());
    const m = new maplibregl.Map({
      container: box.current,
      style: BASEMAP,
      center: [lon, lat],
      zoom: 8.2,
      attributionControl: { compact: true },
      dragRotate: false,
      cooperativeGestures: true,
    });
    map.current = m;
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    m.on("load", () => {
      m.addSource("ring", { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: circle(lon, lat, 50) } } });
      m.addLayer({ id: "ring", type: "line", source: "ring", paint: { "line-color": "#d4a12a", "line-width": 1.5, "line-dasharray": [3, 2] } });
      for (const s of ["cells", "fires", "routes", "plant"]) m.addSource(s, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      m.addLayer({
        id: "cells",
        type: "circle",
        source: "cells",
        paint: {
          "circle-radius": ["interpolate", ["exponential", 2], ["zoom"], 7, 1.6, 10, 6.5, 12, 26],
          "circle-color": ["interpolate", ["linear"], ["get", "p"], 0.35, "#fde68a", 0.7, "#facc15", 0.9, "#fffbeb"],
          "circle-opacity": ["interpolate", ["linear"], ["get", "p"], 0.35, 0.55, 0.9, 0.95],
        },
      });
      m.addLayer({
        id: "fires",
        type: "circle",
        source: "fires",
        paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 7, 2, 11, 6], "circle-color": "rgba(0,0,0,0)", "circle-stroke-color": "#ef4444", "circle-stroke-width": 1.5 },
      });
      m.addLayer({ id: "routes", type: "line", source: "routes", paint: { "line-color": ["get", "color"], "line-width": 2.5 } });
      m.addLayer({ id: "plant", type: "circle", source: "plant", paint: { "circle-radius": 7, "circle-color": "#eef1ea", "circle-stroke-color": "#17251d", "circle-stroke-width": 3 } });
      (m.getSource("plant") as maplibregl.GeoJSONSource).setData({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [lon, lat] } });
      setReady(true);
    });
    return () => m.remove();
  }, [lat, lon]);

  useEffect(() => {
    const m = map.current;
    if (!m || !ready || !data) return;
    (m.getSource("cells") as maplibregl.GeoJSONSource).setData({
      type: "FeatureCollection",
      features: hot.map((c) => ({ type: "Feature", properties: { p: c.p }, geometry: { type: "Point", coordinates: [c.lon, c.lat] } })),
    });
    (m.getSource("fires") as maplibregl.GeoJSONSource).setData({
      type: "FeatureCollection",
      features: [...firesNext].map((i) => ({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [data.cells[i][1], data.cells[i][0]] } })),
    });
    (m.getSource("routes") as maplibregl.GeoJSONSource).setData({
      type: "FeatureCollection",
      features: routes.map((r, k) => ({
        type: "Feature",
        properties: { color: CREW_COLORS[k % CREW_COLORS.length] },
        geometry: { type: "LineString", coordinates: [[lon, lat], ...r.stops.map((s) => [s.lon, s.lat])] },
      })),
    });
  }, [ready, data, hot, firesNext, routes, lat, lon]);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
      <aside className="flex flex-col gap-6">
        <div>
          <h1 className="display text-3xl sm:text-4xl">{name}</h1>
          <p className="mt-2 text-ink-2">{feedTpd ? `Needs about ${feedTpd} tonnes of straw a day.` : "Feedstock need not announced yet."} The dashed ring is its 50 km catchment.</p>
        </div>
        <div className="flex gap-0 border border-ink text-sm" role="group" aria-label="Season">
          {seasons.map((s) => (
            <button key={s} type="button" onClick={() => setSeason(s)} aria-pressed={season === s} className={`flex-1 px-3 py-2 font-semibold ${season === s ? "bg-ink text-chalk" : "hover:bg-chalk-2"}`}>
              {s === "2026" ? "This season (2026)" : `${s} replay`}
            </button>
          ))}
        </div>
        {error && <p className="border-l-4 border-ember pl-3 text-sm">{error} Pick the other season to continue.</p>}
        {data && date && (
          <>
            <div>
              <label htmlFor="date" className="text-sm text-muted">Satellite view as of</label>
              <div className="display text-2xl">{fmtDate(date)}</div>
              <input id="date" type="range" min={0} max={data.dates.length - 1} value={di} onChange={(e) => setDi(Number(e.target.value))} className="mt-2 w-full" />
            </div>
            <dl className="grid grid-cols-2 gap-px border border-rule bg-rule text-sm">
              <div className="bg-chalk p-3">
                <dt className="text-muted">Fields with straw lying now</dt>
                <dd className="display text-2xl">{hot.length.toLocaleString("en-IN")}</dd>
              </div>
              <div className="bg-chalk p-3">
                <dt className="text-muted">Straw in them (estimate)</dt>
                <dd className="display text-2xl">{Math.round(hotTonnes).toLocaleString("en-IN")} t</dd>
              </div>
              {outcomeKnown && (
                <div className="col-span-2 bg-chalk p-3">
                  <dt className="text-muted">Of the flagged fields, burned within 10 days (NASA fires)</dt>
                  <dd className="display text-2xl">
                    {caught.toLocaleString("en-IN")} <span className="text-base font-normal text-ink-2">of {hot.length.toLocaleString("en-IN")} flagged, {firesNext.size.toLocaleString("en-IN")} fire cells in total</span>
                  </dd>
                </div>
              )}
            </dl>
            <div>
              <div className="flex items-baseline justify-between">
                <h2 className="text-lg font-bold">Baler plan for the next {WINDOW_DAYS} days</h2>
                <label className="text-sm text-ink-2">
                  Crews{" "}
                  <select value={crews} onChange={(e) => setCrews(Number(e.target.value))} className="border border-rule bg-chalk px-1">
                    {[5, 10, 20, 40].map((n) => <option key={n}>{n}</option>)}
                  </select>
                </label>
              </div>
              <p className="mt-1 text-sm text-ink-2">
                Each crew bales about {CREW_TONNES_PER_DAY} t a day, richest and nearest fields first, before the straw is likely burned.
                {feedTpd ? ` The plant needs ${(feedTpd * WINDOW_DAYS).toLocaleString("en-IN")} t over these ${WINDOW_DAYS} days; ${crews} crews bring in ${Math.round(routes.reduce((a, r) => a + r.tonnes, 0)).toLocaleString("en-IN")} t.` : ""}
              </p>
              <ul className="mt-3 max-h-72 overflow-y-auto divide-y divide-rule border-y border-rule text-sm">
                {routes.map((r, k) => (
                  <li key={r.crew} className="flex items-center gap-3 py-2">
                    <span className="inline-block h-3 w-3" style={{ background: CREW_COLORS[k % CREW_COLORS.length] }} aria-hidden="true" />
                    <span className="font-semibold">Crew {r.crew}</span>
                    <span className="text-ink-2">{r.stops.length} {r.stops.length === 1 ? "field" : "fields"}</span>
                    <span className="ml-auto">{Math.round(r.tonnes)} t, {Math.round(r.km)} km</span>
                  </li>
                ))}
                {routes.length === 0 && <li className="py-2 text-ink-2">No fields above the straw threshold on this date. Move the date toward the season peak.</li>}
              </ul>
            </div>
          </>
        )}
      </aside>
      <div className="flex flex-col gap-4">
        <div className="relative h-[480px] border border-rule sm:h-[600px]">
          <div ref={box} className="h-full w-full" role="img" aria-label={`Map of the ${name} catchment`} />
          <div className="absolute left-3 top-3 flex flex-col gap-1 bg-ink/85 px-3 py-2 text-xs text-chalk">
            <span className="flex items-center gap-2"><span className="inline-block h-2.5 w-2.5 rounded-full bg-yellow-300" />Straw lying now (model)</span>
            <span className="flex items-center gap-2"><span className="inline-block h-2.5 w-2.5 rounded-full border-2 border-red-500" />{outcomeKnown ? "Fire seen in the next 10 days" : "Fire seen since this date"}</span>
            <span className="flex items-center gap-2"><span className="inline-block h-0.5 w-3 bg-radar" />Baler route</span>
          </div>
          {!data && !error && <div className="absolute inset-0 grid place-items-center bg-chalk/60 text-sm">Loading satellite season</div>}
        </div>
        {data && <SeriesChart series={data.series} at={di} onPick={setDi} />}
      </div>
    </div>
  );
}
