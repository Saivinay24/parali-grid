import type { StyleSpecification } from "maplibre-gl";

/** Sentinel-2 cloudless imagery, desaturated so the data layers carry the colour. */
export const BASEMAP: StyleSpecification = {
  version: 8,
  sources: {
    s2: {
      type: "raster",
      tiles: ["https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2020_3857/default/g/{z}/{y}/{x}.jpg"],
      tileSize: 256,
      maxzoom: 14,
      attribution: "Sentinel-2 cloudless 2020 by EOX (contains modified Copernicus Sentinel data)",
    },
  },
  layers: [
    {
      id: "s2",
      type: "raster",
      source: "s2",
      paint: { "raster-saturation": -0.75, "raster-brightness-max": 0.62, "raster-contrast": 0.05 },
    },
  ],
};

/** A 64-point circle polygon of `km` radius around a point (for catchment rings). */
export function circle(lon: number, lat: number, km: number): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * 2 * Math.PI;
    pts.push([lon + (km / (111.32 * Math.cos((lat * Math.PI) / 180))) * Math.cos(a), lat + (km / 110.57) * Math.sin(a)]);
  }
  return pts;
}

/** Date `days` after an ISO date, as a short label like "14 Nov". */
export function dayLabel(startIso: string, days: number): string {
  const d = new Date(startIso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
}

/** The bundler moves MapLibre's chunk away from its worker file, so point MapLibre at the copy in public/. */
export function workerUrl(): string {
  return new URL("/maplibre-gl-worker.mjs", window.location.origin).href;
}
