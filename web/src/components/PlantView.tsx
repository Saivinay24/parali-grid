"use client";
/**
 * Plant console: the tool a CBG plant uses. Inputs (date, daily need, crews, catchment radius) drive
 * three outputs: straw lying now, the supply outlook, and a baler dispatch plan with a downloadable sheet.
 */
import * as maplibregl from "maplibre-gl";
import { useEffect, useMemo, useRef, useState } from "react";
import SeriesChart from "@/components/SeriesChart";
import { BASEMAP, circle, workerUrl } from "@/lib/basemap";
import { CREW_TONNES_PER_DAY, STRAW_NOW_THRESHOLD, WINDOW_DAYS, planDispatch, type Cell, type Route } from "@/lib/dispatch";
import { SeasonFile, type SeasonFileT } from "@/lib/types";

type Props = {
  id: string;
  name: string;
  lat: number;
  lon: number;
  feedTpd: number | null;
  seasons: string[];
  initialSeason?: string;
  autoplay?: boolean;
  loader?: (season: string) => Promise<SeasonFileT>;
};
type Tab = "now" | "outlook" | "dispatch";
const CREW_COLORS = ["#2b6f77", "#7c3aed", "#0f766e", "#be185d", "#1d4ed8", "#a16207"];

const fmtDate = (iso: string) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const n0 = (v: number) => Math.round(v).toLocaleString("en-IN");

function dispatchCsv(routes: Route[], plantName: string, date: string): string {
  const head = "crew,stop,latitude,longitude,expected_tonnes,km_from_previous,google_maps";
  const rows: string[] = [];
  for (const r of routes) {
    let prev: { lat: number; lon: number } | null = null;
    r.stops.forEach((s, k) => {
      const km = prev ? Math.hypot((s.lat - prev.lat) * 111, (s.lon - prev.lon) * 111 * Math.cos((s.lat * Math.PI) / 180)) : 0;
      rows.push([r.crew, k + 1, s.lat.toFixed(4), s.lon.toFixed(4), (s.p * s.strawT).toFixed(0), km.toFixed(1), `https://www.google.com/maps?q=${s.lat.toFixed(4)},${s.lon.toFixed(4)}`].join(","));
      prev = s;
    });
  }
  return `# Parali Grid baler dispatch, ${plantName}, satellite pass of ${date}, next ${WINDOW_DAYS} days\n${head}\n${rows.join("\n")}\n`;
}

export default function PlantView({ id, name, lat, lon, feedTpd, seasons, initialSeason, autoplay, loader }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const [ready, setReady] = useState(false);
  const [season, setSeason] = useState(initialSeason && seasons.includes(initialSeason) ? initialSeason : seasons.includes("2026") ? "2026" : seasons[0]);
  const [data, setData] = useState<SeasonFileT | null>(null);
  const [di, setDi] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [tab, setTab] = useState<Tab>("now");
  const [need, setNeed] = useState(feedTpd ?? 200);
  const [crews, setCrews] = useState(10);
  const [radius, setRadius] = useState(50);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    (loader
      ? loader(season)
      : fetch(`/data/${id}_${season}.json`).then((r) => {
          if (!r.ok) throw new Error(`No ${season} satellite data for this plant yet.`);
          return r.json();
        }))
      .then((j) => {
        if (!live) return;
        const d = SeasonFile.parse(j);
        setData(d);
        if (autoplay && season === initialSeason) {
          setDi(0);
          if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPlaying(true);
          return;
        }
        const peak = d.series.reduce((b, s, i, a) => (s.straw_at_risk_t > a[b].straw_at_risk_t ? i : b), 0);
        const recent = d.series.map((x, i) => ({ i, t: x.straw_at_risk_t })).slice(-7);
        setDi(season === "2026" ? recent.reduce((b, x) => (x.t > b.t ? x : b)).i : peak);
      })
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [id, season, autoplay, initialSeason, loader]);

  useEffect(() => {
    if (!playing || !data) return;
    const t = setInterval(() => {
      setDi((d) => {
        if (d >= data.dates.length - 1) {
          setPlaying(false);
          return d;
        }
        return d + 1;
      });
    }, 650);
    return () => clearInterval(t);
  }, [playing, data]);

  const cells: Cell[] = useMemo(() => {
    if (!data) return [];
    const p = data.p[di] ?? [];
    return data.cells.flatMap(([la, lo, , st, dk], i) => (dk <= radius ? [{ i, lat: la, lon: lo, strawT: st, p: (p[i] ?? 0) / 100 }] : []));
  }, [data, di, radius]);

  const routes = useMemo(() => planDispatch(cells, { lat, lon }, crews), [cells, lat, lon, crews]);
  const hot = useMemo(() => cells.filter((c) => c.p >= STRAW_NOW_THRESHOLD), [cells]);
  const hotTonnes = hot.reduce((s, c) => s + c.strawT, 0);
  const collected = routes.reduce((a, r) => a + r.tonnes, 0);
  const needWindow = need * WINDOW_DAYS;
  const crewsToMeet = Math.ceil(needWindow / (CREW_TONNES_PER_DAY * WINDOW_DAYS));
  const date = data?.dates[di];
  const lastFire = data ? Object.keys(data.fires).sort().at(-1) : undefined;
  const outcomeKnown = !!(date && lastFire && Date.parse(date) + WINDOW_DAYS * 864e5 <= Date.parse(lastFire));
  const firesNext = useMemo(() => {
    if (!data || !date) return new Set<number>();
    const t0 = Date.parse(date);
    const out = new Set<number>();
    for (const [d, idx] of Object.entries(data.fires)) {
      const t = Date.parse(d);
      if (t > t0 && t <= t0 + WINDOW_DAYS * 864e5) idx.forEach((i) => data.cells[i][4] <= radius && out.add(i));
    }
    return out;
  }, [data, date, radius]);
  const caught = hot.filter((c) => firesNext.has(c.i)).length;

  useEffect(() => {
    if (!box.current) return;
    maplibregl.setWorkerUrl(workerUrl());
    const m = new maplibregl.Map({ container: box.current, style: BASEMAP, center: [lon, lat], zoom: 8.3, attributionControl: { compact: true }, dragRotate: false });
    map.current = m;
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    m.on("load", () => {
      for (const s of ["ring", "cells", "fires", "routes", "plant"]) m.addSource(s, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      m.addLayer({ id: "ring", type: "line", source: "ring", paint: { "line-color": "#d4a12a", "line-width": 1.5, "line-dasharray": [3, 2] } });
      m.addLayer({
        id: "cells",
        type: "circle",
        source: "cells",
        paint: {
          "circle-radius": ["interpolate", ["exponential", 2], ["zoom"], 7, 1.6, 10, 6.5, 12, 26],
          "circle-color": ["interpolate", ["linear"], ["get", "p"], 0.35, "#fde68a", 0.7, "#facc15", 0.9, "#fffbeb"],
          "circle-opacity": ["interpolate", ["linear"], ["get", "p"], 0.35, 0.6, 0.9, 0.95],
        },
      });
      m.addLayer({ id: "fires", type: "circle", source: "fires", paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 7, 2, 11, 6], "circle-color": "rgba(0,0,0,0)", "circle-stroke-color": "#ef4444", "circle-stroke-width": 1.5 } });
      m.addLayer({ id: "routes", type: "line", source: "routes", paint: { "line-color": ["get", "color"], "line-width": 2.5 } });
      m.addLayer({ id: "plant", type: "circle", source: "plant", paint: { "circle-radius": 7, "circle-color": "#eef1ea", "circle-stroke-color": "#17251d", "circle-stroke-width": 3 } });
      (m.getSource("plant") as maplibregl.GeoJSONSource).setData({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [lon, lat] } });
      setReady(true);
    });
    return () => m.remove();
  }, [lat, lon]);

  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    (m.getSource("ring") as maplibregl.GeoJSONSource).setData({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: circle(lon, lat, radius) } });
    if (!data) return;
    (m.getSource("cells") as maplibregl.GeoJSONSource).setData({ type: "FeatureCollection", features: hot.map((c) => ({ type: "Feature", properties: { p: c.p }, geometry: { type: "Point", coordinates: [c.lon, c.lat] } })) });
    (m.getSource("fires") as maplibregl.GeoJSONSource).setData({ type: "FeatureCollection", features: [...firesNext].map((i) => ({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [data.cells[i][1], data.cells[i][0]] } })) });
    (m.getSource("routes") as maplibregl.GeoJSONSource).setData({
      type: "FeatureCollection",
      features: (tab === "dispatch" ? routes : []).map((r, k) => ({ type: "Feature", properties: { color: CREW_COLORS[k % CREW_COLORS.length] }, geometry: { type: "LineString", coordinates: [[lon, lat], ...r.stops.map((s) => [s.lon, s.lat])] } })),
    });
  }, [ready, data, hot, firesNext, routes, lat, lon, radius, tab]);

  function download() {
    if (!date) return;
    const blob = new Blob([dispatchCsv(routes, name, date)], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `parali-grid-dispatch-${id}-${date}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const supplyShare = needWindow ? Math.min(1, collected / needWindow) : 0;

  return (
    <main className="grid flex-1 lg:grid-cols-[420px_minmax(0,1fr)]">
      <aside className="flex flex-col gap-5 border-rule px-5 py-5 lg:h-[calc(100dvh-49px)] lg:overflow-y-auto lg:border-r">
        <div>
          <h1 className="display text-2xl sm:text-3xl">{name}</h1>
          <div className="mt-3 flex border border-ink text-sm" role="group" aria-label="Season">
            {seasons.map((s) => (
              <button key={s} type="button" onClick={() => { if (s === season) return; setPlaying(false); setData(null); setError(null); setSeason(s); }} aria-pressed={season === s} className={`flex-1 px-3 py-1.5 font-semibold ${season === s ? "bg-ink text-chalk" : "hover:bg-chalk-2"}`}>
                {s === "2026" ? "This season (2026)" : `${s} replay`}
              </button>
            ))}
          </div>
        </div>

        {error && <p className="border-l-4 border-ember pl-3 text-sm">{error} Pick the other season.</p>}

        {data && date && (
          <>
            <div>
              <div className="flex items-end justify-between gap-3">
                <div>
                  <label htmlFor="date" className="text-sm text-muted">Satellite pass</label>
                  <div className="display text-xl">{fmtDate(date)}</div>
                </div>
                <button
                  type="button"
                  onClick={() => { if (di >= data.dates.length - 1) setDi(0); setPlaying((p) => !p); }}
                  className="flex items-center gap-2 border border-ink px-3 py-1.5 text-sm font-semibold hover:bg-chalk-2"
                >
                  {playing ? (
                    <svg width="10" height="12" viewBox="0 0 10 12" aria-hidden="true"><path d="M0 0h3v12H0zM7 0h3v12H7z" fill="currentColor" /></svg>
                  ) : (
                    <svg width="10" height="12" viewBox="0 0 10 12" aria-hidden="true"><path d="M0 0l10 6-10 6z" fill="currentColor" /></svg>
                  )}
                  {playing ? "Pause" : "Play season"}
                </button>
              </div>
              <input id="date" type="range" min={0} max={data.dates.length - 1} value={di} onChange={(e) => { setPlaying(false); setDi(Number(e.target.value)); }} className="mt-2 w-full" />
            </div>

            <fieldset className="grid grid-cols-3 gap-3 text-sm">
              <legend className="sr-only">Plant inputs</legend>
              <label className="flex flex-col gap-1">
                <span className="text-muted">Straw need, t/day</span>
                <input type="number" min={10} max={2000} step={10} value={need} onChange={(e) => setNeed(Math.max(0, Number(e.target.value) || 0))} className="border border-rule bg-chalk px-2 py-1.5 font-semibold" />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-muted">Baler crews</span>
                <input type="number" min={1} max={60} value={crews} onChange={(e) => setCrews(Math.min(60, Math.max(1, Number(e.target.value) || 1)))} className="border border-rule bg-chalk px-2 py-1.5 font-semibold" />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-muted">Catchment, km</span>
                <select value={radius} onChange={(e) => setRadius(Number(e.target.value))} className="border border-rule bg-chalk px-2 py-1.5 font-semibold">
                  {[20, 30, 40, 50].map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </label>
            </fieldset>

            <div className="flex border-b border-rule text-sm" role="tablist" aria-label="Plant outputs">
              {([["now", "Straw now"], ["outlook", "Season outlook"], ["dispatch", "Baler plan"]] as [Tab, string][]).map(([k, label]) => (
                <button key={k} role="tab" type="button" aria-selected={tab === k} onClick={() => setTab(k)} className={`-mb-px border-b-2 px-3 py-2 font-semibold ${tab === k ? "border-ink" : "border-transparent text-ink-2 hover:text-ink"}`}>
                  {label}
                </button>
              ))}
            </div>

            {tab === "now" && (
              <div role="tabpanel" className="flex flex-col gap-4">
                <dl className="grid grid-cols-2 gap-px border border-rule bg-rule text-sm">
                  <div className="bg-chalk p-3">
                    <dt className="text-muted">Fields with straw lying</dt>
                    <dd className="display text-2xl">{n0(hot.length)}</dd>
                  </div>
                  <div className="bg-chalk p-3">
                    <dt className="text-muted" title="Assumes each flagged field is harvested paddy at the state average yield">Straw in them (upper estimate)</dt>
                    <dd className="display text-2xl">{n0(hotTonnes)} t</dd>
                  </div>
                  <div className="col-span-2 bg-chalk p-3">
                    <dt className="text-muted">Against your need for the next {WINDOW_DAYS} days</dt>
                    <dd className="display text-2xl">
                      {needWindow ? (hotTonnes / needWindow > 10 ? "More than 10x" : `${(hotTonnes / needWindow).toFixed(1)}x`) : "n/a"}{" "}
                      <span className="text-base font-normal text-ink-2">of {n0(needWindow)} t is lying in the catchment</span>
                    </dd>
                  </div>
                  {outcomeKnown && (
                    <div className="col-span-2 bg-chalk p-3">
                      <dt className="text-muted">What happened next (NASA fire satellites)</dt>
                      <dd className="mt-1 text-ink-2">
                        <span className="display text-2xl text-ink">{n0(caught)}</span> of the {n0(hot.length)} flagged fields were burned within {WINDOW_DAYS} days. That straw was lost to smoke.
                      </dd>
                    </div>
                  )}
                </dl>
                {hot.length === 0 && <p className="text-sm text-ink-2">No fields above the straw threshold on this pass. Press Play season or move the slider toward the peak.</p>}
              </div>
            )}

            {tab === "outlook" && (
              <div role="tabpanel" className="flex flex-col gap-3">
                <p className="text-sm text-ink-2">Straw the model expects lying in the catchment on each pass, with the fires that followed. Click the chart to jump to a pass.</p>
                <SeriesChart series={data.series} at={di} onPick={(i) => { setPlaying(false); setDi(i); }} />
              </div>
            )}

            {tab === "dispatch" && (
              <div role="tabpanel" className="flex flex-col gap-3">
                <div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted">{crews} crews collect over {WINDOW_DAYS} days</span>
                    <span className="font-semibold">{n0(collected)} of {n0(needWindow)} t needed</span>
                  </div>
                  <div className="mt-1 h-2 bg-chalk-2" aria-hidden="true"><div className="h-2 bg-straw-deep" style={{ width: `${supplyShare * 100}%` }} /></div>
                  {collected < needWindow && hotTonnes >= needWindow && (
                    <p className="mt-2 text-sm text-ink-2">Enough straw is lying in the catchment. You need about <span className="font-semibold text-ink">{crewsToMeet} crews</span> to bring in your full need.</p>
                  )}
                  {hotTonnes < needWindow && hot.length > 0 && <p className="mt-2 text-sm text-ink-2">The catchment holds less straw than you need on this pass. Widen the catchment or plan storage from the peak.</p>}
                </div>
                <ul className="divide-y divide-rule border-y border-rule text-sm">
                  {routes.map((r, k) => (
                    <li key={r.crew} className="flex items-center gap-3 py-2">
                      <span className="inline-block h-3 w-3" style={{ background: CREW_COLORS[k % CREW_COLORS.length] }} aria-hidden="true" />
                      <span className="font-semibold">Crew {r.crew}</span>
                      <span className="text-ink-2">{r.stops.length} {r.stops.length === 1 ? "field" : "fields"}</span>
                      <span className="ml-auto">{n0(r.tonnes)} t, {n0(r.km)} km</span>
                    </li>
                  ))}
                  {routes.length === 0 && <li className="py-2 text-ink-2">No fields to send crews to on this pass.</li>}
                </ul>
                <button type="button" onClick={download} disabled={!routes.length} className="bg-ink px-4 py-2.5 font-semibold text-chalk hover:bg-ink-2 disabled:opacity-40">
                  Download dispatch sheet (CSV)
                </button>
                <p className="text-xs text-muted">One row per field: crew, order, coordinates, expected tonnes and a Google Maps link to send to the crew lead.</p>
              </div>
            )}
          </>
        )}
      </aside>

      <section className="relative h-[70vh] lg:h-[calc(100dvh-49px)]">
        <div ref={box} className="h-full w-full" role="img" aria-label={`Map of the ${name} catchment`} />
        <div className="absolute left-3 top-3 flex flex-col gap-1 bg-ink/85 px-3 py-2 text-xs text-chalk">
          <span className="flex items-center gap-2"><span className="inline-block h-2.5 w-2.5 rounded-full bg-yellow-300" />Straw lying now (model)</span>
          <span className="flex items-center gap-2"><span className="inline-block h-2.5 w-2.5 rounded-full border-2 border-red-500" />{outcomeKnown ? `Fire seen in the next ${WINDOW_DAYS} days` : "Fire seen since this pass"}</span>
          {tab === "dispatch" && <span className="flex items-center gap-2"><span className="inline-block h-0.5 w-3 bg-radar" />Crew routes</span>}
        </div>
        {!data && !error && <div className="absolute inset-0 grid place-items-center bg-chalk/60 text-sm">Loading the satellite season</div>}
      </section>
    </main>
  );
}
