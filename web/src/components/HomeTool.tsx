"use client";
/** Home: the tool's front door. Plant list on the left, Madhya Pradesh straw map on the right. */
import * as maplibregl from "maplibre-gl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BASEMAP, circle, workerUrl } from "@/lib/basemap";
import type { TodayT } from "@/lib/types";

type Plant = { id: string; name: string; lat: number; lon: number; status?: string; feedTpd: number | null };
type Layer = "now" | "peak" | "fires";

const short = (iso: string) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

function points(cells: [number, number, number][]): GeoJSON.FeatureCollection {
  return { type: "FeatureCollection", features: cells.map(([la, lo, p]) => ({ type: "Feature", properties: { p: p / 100 }, geometry: { type: "Point", coordinates: [lo, la] } })) };
}

export default function HomeTool({ plants, today, lift }: { plants: Plant[]; today: TodayT; lift: number }) {
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const [ready, setReady] = useState(false);
  const [layer, setLayer] = useState<Layer>("peak");
  const [hover, setHover] = useState<string | null>(null);
  const [fireInfo, setFireInfo] = useState<string | null>(null);
  const [state, setState] = useState<{ date: string; cells: [number, number, number][]; peak_cells: [number, number, number][] } | null>(null);
  const [placing, setPlacing] = useState(false);
  const placingRef = useRef(false);
  const [pin, setPin] = useState<{ lat: number; lon: number } | null>(null);
  const [need, setNeed] = useState(200);
  const pinMarker = useRef<maplibregl.Marker | null>(null);

  useEffect(() => {
    if (!box.current) return;
    maplibregl.setWorkerUrl(workerUrl());
    const m = new maplibregl.Map({ container: box.current, style: BASEMAP, bounds: [[74.0, 21.0], [82.9, 26.9]], fitBoundsOptions: { padding: 24 }, attributionControl: { compact: true }, dragRotate: false });
    map.current = m;
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    m.on("load", () => {
      m.addSource("catch", { type: "geojson", data: { type: "FeatureCollection", features: plants.map((p, i) => ({ type: "Feature", id: i, properties: { id: p.id }, geometry: { type: "Polygon", coordinates: [circle(p.lon, p.lat, 50)] } })) } });
      m.addLayer({ id: "catch-fill", type: "fill", source: "catch", paint: { "fill-color": "#d4a12a", "fill-opacity": ["case", ["boolean", ["feature-state", "hover"], false], 0.16, 0.05] } });
      m.addLayer({ id: "catch-line", type: "line", source: "catch", paint: { "line-color": "#d4a12a", "line-width": 1.5, "line-dasharray": [3, 2] } });
      m.addSource("straw", { type: "geojson", data: points(today.peak_cells) });
      m.addLayer({ id: "straw", type: "circle", source: "straw", paint: { "circle-radius": ["interpolate", ["exponential", 2], ["zoom"], 6, 1.3, 9, 4, 12, 26], "circle-color": ["interpolate", ["linear"], ["get", "p"], 0.35, "#fde68a", 0.7, "#facc15", 0.9, "#fffbeb"], "circle-opacity": 0.85 } });
      m.addSource("fires", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      m.addLayer({ id: "fires", type: "circle", source: "fires", layout: { visibility: "none" }, paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, 1.8, 10, 6], "circle-color": "#f97316", "circle-stroke-color": "#fff7ed", "circle-stroke-width": 0.5 } });
      m.addSource("plants", { type: "geojson", data: { type: "FeatureCollection", features: plants.map((p) => ({ type: "Feature", id: plants.indexOf(p), properties: { id: p.id, name: p.name }, geometry: { type: "Point", coordinates: [p.lon, p.lat] } })) } });
      m.addLayer({ id: "plants", type: "circle", source: "plants", paint: { "circle-radius": 7, "circle-color": "#eef1ea", "circle-stroke-color": "#17251d", "circle-stroke-width": 3 } });
      m.on("click", "plants", (e) => {
        const id = e.features?.[0]?.properties?.id;
        if (id) router.push(`/plant/${id}`);
      });
      m.on("mouseenter", "plants", (e) => {
        m.getCanvas().style.cursor = "pointer";
        setHover((e.features?.[0]?.properties?.id as string) ?? null);
      });
      m.on("mouseleave", "plants", () => {
        m.getCanvas().style.cursor = "";
        setHover(null);
      });
      m.on("click", (e) => {
        if (!placingRef.current) return;
        const { lat, lng } = e.lngLat;
        if (lat < 21 || lat > 26.9 || lng < 74 || lng > 82.9) return;
        setPin({ lat, lon: lng });
        pinMarker.current?.remove();
        const el = document.createElement("div");
        el.style.cssText = "width:16px;height:16px;border-radius:9999px;background:#eef1ea;border:4px solid #c2410c";
        pinMarker.current = new maplibregl.Marker({ element: el }).setLngLat([lng, lat]).addTo(m);
      });
      fetch("/data/state_today.json")
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          if (j?.date) setState({ date: j.date, cells: j.cells, peak_cells: j.peak_cells });
        })
        .catch(() => undefined);
      setReady(true);
    });
    return () => m.remove();
  }, [plants, today, router]);

  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    plants.forEach((p, i) => m.setFeatureState({ source: "catch", id: i }, { hover: p.id === hover }));
  }, [hover, ready, plants]);

  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    m.setLayoutProperty("straw", "visibility", layer === "fires" ? "none" : "visible");
    m.setLayoutProperty("fires", "visibility", layer === "fires" ? "visible" : "none");
    const src = state ?? today;
    if (layer !== "fires") (m.getSource("straw") as maplibregl.GeoJSONSource).setData(points(layer === "now" ? src.cells : src.peak_cells));
  }, [layer, ready, today, state]);

  function loadFires() {
    const m = map.current;
    if (!m || fireInfo !== null) return;
    setFireInfo("Asking NASA FIRMS for the latest passes");
    fetch("/api/live?days=3")
      .then((r) => r.json())
      .then((j) => {
        if (j.error) return setFireInfo(`Live fires unavailable: ${j.error}`);
        (m.getSource("fires") as maplibregl.GeoJSONSource).setData({ type: "FeatureCollection", features: j.points.map((p: { lat: number; lon: number }) => ({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [p.lon, p.lat] } })) });
        setFireInfo(`${j.count.toLocaleString("en-IN")} fires detected in the last ${j.days} days`);
      })
      .catch(() => setFireInfo("Live fires unavailable: the server could not reach NASA FIRMS."));
  }

  function togglePlacing() {
    const next = !placing;
    placingRef.current = next;
    setPlacing(next);
    if (map.current) map.current.getCanvas().style.cursor = next ? "crosshair" : "";
    if (!next) {
      pinMarker.current?.remove();
      setPin(null);
    }
  }

  const legend: Record<Layer, string> = {
    now: state ? `Fields with straw lying across the state, latest pass (${short(state.date)})` : `Fields with straw lying, latest pass (${short(today.date)})`,
    peak: state ? "Fields that held straw at any point this season, across the state" : "Fields with straw lying, each catchment's busiest pass this season",
    fires: fireInfo ?? "",
  };

  return (
    <main className="grid flex-1 lg:grid-cols-[400px_minmax(0,1fr)]">
      <aside className="flex flex-col border-rule px-5 py-6 lg:h-[calc(100dvh-49px)] lg:overflow-y-auto lg:border-r">
        <h1 className="display text-3xl">Find the straw around your plant before it burns.</h1>
        <p className="mt-3 text-ink-2 leading-relaxed">
          Satellites show which fields in Madhya Pradesh hold cut paddy straw right now. Pick a plant to see its catchment and plan
          collection.
        </p>
        {state && (
          <div className="mt-5 border border-ink p-4">
            {!placing ? (
              <>
                <p className="text-sm text-ink-2">Planning a new plant, or yours is not listed?</p>
                <button type="button" onClick={togglePlacing} className="mt-3 w-full bg-ink px-4 py-2.5 font-semibold text-chalk hover:bg-ink-2">Place a plant on the map</button>
              </>
            ) : pin ? (
              <>
                <p className="font-semibold">New plant at {pin.lat.toFixed(3)}, {pin.lon.toFixed(3)}</p>
                <label className="mt-3 flex items-center justify-between gap-3 text-sm">
                  <span className="text-ink-2">Straw need, tonnes a day</span>
                  <input type="number" min={10} max={2000} step={10} value={need} onChange={(e) => setNeed(Math.max(10, Number(e.target.value) || 10))} className="w-24 border border-rule bg-chalk px-2 py-1 font-semibold" />
                </label>
                <div className="mt-3 flex gap-2">
                  <Link href={`/plant/new?lat=${pin.lat.toFixed(4)}&lon=${pin.lon.toFixed(4)}&need=${need}`} className="flex-1 bg-ink px-4 py-2.5 text-center font-semibold text-chalk hover:bg-ink-2">Open its console</Link>
                  <button type="button" onClick={togglePlacing} className="border border-ink px-3 py-2.5 text-sm font-semibold hover:bg-chalk-2">Cancel</button>
                </div>
              </>
            ) : (
              <>
                <p className="font-semibold">Click anywhere in Madhya Pradesh on the map.</p>
                <p className="mt-1 text-sm text-ink-2">We will build its 50 km catchment from this season&apos;s satellite passes.</p>
                <button type="button" onClick={togglePlacing} className="mt-3 border border-ink px-3 py-2 text-sm font-semibold hover:bg-chalk-2">Cancel</button>
              </>
            )}
          </div>
        )}
        <h2 className="mt-6 text-sm font-semibold text-muted">Plants in Madhya Pradesh</h2>
        <ul className="mt-1 divide-y divide-rule border-y border-rule">
          {plants.map((p) => {
            const t = today.plants[p.id];
            return (
              <li key={p.id}>
                <Link
                  href={`/plant/${p.id}`}
                  onMouseEnter={() => setHover(p.id)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover(p.id)}
                  onBlur={() => setHover(null)}
                  className={`flex items-start gap-3 py-3 ${hover === p.id ? "bg-chalk-2" : ""}`}
                >
                  <span className="mt-1.5 inline-block h-3 w-3 shrink-0 rounded-full border-[3px] border-ink bg-chalk" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold leading-snug">{p.name}</span>
                    <span className="block text-sm text-ink-2"><span className="capitalize">{p.status}</span>{p.feedTpd ? `, needs ${p.feedTpd} t a day` : ""}</span>
                    {t && (
                      <span className="mt-1 block text-sm">
                        {t.season_peak_flagged === 0 ? (
                          <span className="text-ember">No paddy straw seen in this catchment this season</span>
                        ) : (
                          <>
                            <span className="font-semibold">{t.flagged.toLocaleString("en-IN")}</span> fields now,{" "}
                            <span className="font-semibold">{t.season_peak_flagged.toLocaleString("en-IN")}</span> at the {short(t.season_peak_date)} peak
                          </>
                        )}
                      </span>
                    )}
                  </span>
                  <svg className="mt-1.5 shrink-0" width="8" height="12" viewBox="0 0 8 12" aria-hidden="true"><path d="M1 1l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>
                </Link>
              </li>
            );
          })}
        </ul>
        <Link href="/accuracy" className="mt-6 block border border-rule p-4 hover:bg-chalk-2">
          <span className="display text-2xl">{lift.toFixed(2)}x</span>
          <span className="mt-1 block text-sm text-ink-2">better than the best simple method at finding straw about to burn, tested on a season the model never saw.</span>
        </Link>
      </aside>
      <section className="relative h-[70vh] lg:h-[calc(100dvh-49px)]">
        <div ref={box} className="h-full w-full" role="img" aria-label="Map of Madhya Pradesh with plant catchments and fields holding straw" />
        <div className="absolute left-3 top-3 flex flex-col gap-2">
          <div className="flex border border-ink bg-chalk text-sm" role="group" aria-label="Map layer">
            {([["peak", "Season peak"], ["now", "Latest pass"], ["fires", "Live fires"]] as [Layer, string][]).map(([k, label]) => (
              <button key={k} type="button" onClick={() => { setLayer(k); if (k === "fires") loadFires(); }} aria-pressed={layer === k} className={`px-3 py-1.5 font-semibold ${layer === k ? "bg-ink text-chalk" : "hover:bg-chalk-2"}`}>
                {label}
              </button>
            ))}
          </div>
          <p className="max-w-xs bg-ink/85 px-3 py-2 text-xs text-chalk" aria-live="polite">
            <span className={`mr-2 inline-block h-2.5 w-2.5 rounded-full align-middle ${layer === "fires" ? "bg-orange-500" : "bg-yellow-300"}`} aria-hidden="true" />
            {legend[layer]}
          </p>
        </div>
      </section>
    </main>
  );
}
