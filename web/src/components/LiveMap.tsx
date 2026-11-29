"use client";
/** Live fire detections from NASA FIRMS over Madhya Pradesh, refreshed from our server route. */
import * as maplibregl from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { BASEMAP, circle, workerUrl } from "@/lib/basemap";

type Pin = { id: string; lat: number; lon: number };
type Live = { days: number; fetched: string; count: number; points: { lat: number; lon: number; date: string; frp: number }[] } | { error: string };

export default function LiveMap({ plants }: { plants: Pin[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [info, setInfo] = useState<string>("Asking NASA FIRMS for the latest passes");
  useEffect(() => {
    if (!box.current) return;
    maplibregl.setWorkerUrl(workerUrl());
    const m = new maplibregl.Map({ container: box.current, style: BASEMAP, bounds: [[74.0, 21.0], [82.9, 26.9]], attributionControl: { compact: true }, dragRotate: false, cooperativeGestures: true });
    m.on("load", async () => {
      m.addSource("catch", { type: "geojson", data: { type: "FeatureCollection", features: plants.map((p) => ({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: circle(p.lon, p.lat, 50) } })) } });
      m.addLayer({ id: "catch", type: "line", source: "catch", paint: { "line-color": "#d4a12a", "line-width": 1.5, "line-dasharray": [3, 2] } });
      const j: Live = await fetch("/api/live?days=3").then((r) => r.json()).catch(() => ({ error: "Could not reach the server." }));
      if ("error" in j) {
        setInfo(`Live data unavailable: ${j.error}`);
        return;
      }
      setInfo(`${j.count.toLocaleString("en-IN")} fires in the last ${j.days} days. Fetched ${new Date(j.fetched).toLocaleString("en-IN")}.`);
      m.addSource("live", { type: "geojson", data: { type: "FeatureCollection", features: j.points.map((p) => ({ type: "Feature", properties: { frp: p.frp }, geometry: { type: "Point", coordinates: [p.lon, p.lat] } })) } });
      m.addLayer({ id: "live", type: "circle", source: "live", paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, 2, 10, 6], "circle-color": "#f97316", "circle-stroke-color": "#fff7ed", "circle-stroke-width": 0.5 } });
    });
    return () => m.remove();
  }, [plants]);
  return (
    <div>
      <div ref={box} className="h-[520px] w-full border border-rule" role="img" aria-label="Live fire detections over Madhya Pradesh" />
      <p className="mt-2 text-sm text-ink-2" aria-live="polite">{info}</p>
    </div>
  );
}
