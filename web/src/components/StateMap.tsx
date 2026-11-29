"use client";
/** Home hero: the 2025 burning season replayed day by day over Madhya Pradesh, with plant catchments. */
import * as maplibregl from "maplibre-gl";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BASEMAP, circle, dayLabel, workerUrl } from "@/lib/basemap";
import { StateFires, type StateFiresT } from "@/lib/types";

type PlantPin = { id: string; name: string; lat: number; lon: number; status?: string };
const SEASON_DAYS = 91;

export default function StateMap({ plants }: { plants: PlantPin[] }) {
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const data = useRef<StateFiresT | null>(null);
  const [day, setDay] = useState(SEASON_DAYS - 1);
  const [playing, setPlaying] = useState(false);
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!box.current) return;
    maplibregl.setWorkerUrl(workerUrl());
    const m = new maplibregl.Map({
      container: box.current,
      style: BASEMAP,
      bounds: [[74.0, 21.0], [82.9, 26.9]],
      fitBoundsOptions: { padding: 20 },
      attributionControl: { compact: true },
      dragRotate: false,
      cooperativeGestures: true,
    });
    map.current = m;
    m.on("load", async () => {
      m.addSource("catch", {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: plants.map((p) => ({
            type: "Feature",
            properties: { id: p.id },
            geometry: { type: "Polygon", coordinates: [circle(p.lon, p.lat, 50)] },
          })),
        },
      });
      m.addLayer({ id: "catch-fill", type: "fill", source: "catch", paint: { "fill-color": "#d4a12a", "fill-opacity": 0.08 } });
      m.addLayer({ id: "catch-line", type: "line", source: "catch", paint: { "line-color": "#d4a12a", "line-width": 1.5, "line-dasharray": [3, 2] } });
      const res = await fetch("/data/state_fires_2025.json");
      const parsed = StateFires.parse(await res.json());
      data.current = parsed;
      m.addSource("fires", {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: parsed.points.map(([lat, lon, d]) => ({ type: "Feature", properties: { d }, geometry: { type: "Point", coordinates: [lon, lat] } })),
        },
      });
      m.addLayer({
        id: "fires",
        type: "circle",
        source: "fires",
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, 0.9, 9, 3],
          "circle-color": "#f97316",
          "circle-opacity": 0.7,
        },
        filter: ["<=", ["get", "d"], SEASON_DAYS - 1],
      });
      m.addSource("plants", {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: plants.map((p) => ({ type: "Feature", properties: { id: p.id, name: p.name }, geometry: { type: "Point", coordinates: [p.lon, p.lat] } })),
        },
      });
      m.addLayer({
        id: "plants",
        type: "circle",
        source: "plants",
        paint: { "circle-radius": 6, "circle-color": "#eef1ea", "circle-stroke-color": "#d4a12a", "circle-stroke-width": 3 },
      });
      m.on("click", "plants", (e) => {
        const id = e.features?.[0]?.properties?.id;
        if (id) router.push(`/plant/${id}?season=2025&play=1`);
      });
      m.on("mouseenter", "plants", () => (m.getCanvas().style.cursor = "pointer"));
      m.on("mouseleave", "plants", () => (m.getCanvas().style.cursor = ""));
      setCount(parsed.points.length);
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!reduce) {
        setDay(0);
        setPlaying(true);
      }
    });
    return () => m.remove();
  }, [plants, router]);

  useEffect(() => {
    const m = map.current;
    if (!m || !m.getLayer("fires")) return;
    m.setFilter("fires", ["<=", ["get", "d"], day]);
    if (data.current) setCount(data.current.points.filter((p) => p[2] <= day).length);
  }, [day]);

  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => {
      setDay((d) => {
        if (d >= SEASON_DAYS - 1) {
          setPlaying(false);
          return d;
        }
        return d + 1;
      });
    }, 70);
    return () => clearInterval(t);
  }, [playing]);

  return (
    <div className="relative h-full w-full">
      <div ref={box} className="h-full w-full" role="img" aria-label="Map of Madhya Pradesh showing 2025 crop fires and biogas plant catchments" />
      <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center gap-3 bg-ink/85 px-3 py-2 text-chalk text-sm sm:right-auto">
        <button
          type="button"
          onClick={() => {
            if (day >= SEASON_DAYS - 1) setDay(0);
            setPlaying((p) => !p);
          }}
          className="flex h-7 w-7 items-center justify-center border border-chalk/40"
          aria-label={playing ? "Pause season replay" : "Play season replay"}
        >
          {playing ? (
            <svg width="10" height="12" viewBox="0 0 10 12" aria-hidden="true"><path d="M0 0h3v12H0zM7 0h3v12H7z" fill="currentColor" /></svg>
          ) : (
            <svg width="10" height="12" viewBox="0 0 10 12" aria-hidden="true"><path d="M0 0l10 6-10 6z" fill="currentColor" /></svg>
          )}
        </button>
        <input
          type="range"
          min={0}
          max={SEASON_DAYS - 1}
          value={day}
          onChange={(e) => {
            setPlaying(false);
            setDay(Number(e.target.value));
          }}
          className="w-40"
          aria-label="Day of the 2025 season"
        />
        <span className="condensed w-16">{dayLabel("2025-09-15", day)} 2025</span>
        <span className="condensed text-chalk/80">
          <span className="text-straw font-semibold">{count.toLocaleString("en-IN")}</span> fire detections so far
        </span>
      </div>
    </div>
  );
}
