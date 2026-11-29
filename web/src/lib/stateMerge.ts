/** Build a plant season file for any location in Madhya Pradesh from the statewide 2026 tiles. */
import { km } from "./dispatch";
import type { SeasonFileT } from "./types";

type Tile = { cells: number[][]; dates: string[]; ps: [number, number][][]; fires: Record<string, number[]> };
export type StateIndex = { season: number; date: string | null; tiles: Record<string, { bbox: [number, number, number, number]; cells: number }> };

const HORIZON_DAYS = 10;

/** Tiles whose bbox comes within `radiusKm` of the point. */
function tilesNear(index: StateIndex, lat: number, lon: number, radiusKm: number): string[] {
  const dLat = radiusKm / 111;
  const dLon = radiusKm / (111 * Math.cos((lat * Math.PI) / 180));
  return Object.entries(index.tiles)
    .filter(([, t]) => t.cells > 0 && t.bbox[0] <= lon + dLon && t.bbox[2] >= lon - dLon && t.bbox[1] <= lat + dLat && t.bbox[3] >= lat - dLat)
    .map(([id]) => id);
}

export async function loadStateCatchment(index: StateIndex, lat: number, lon: number, radiusKm = 50): Promise<SeasonFileT> {
  const ids = tilesNear(index, lat, lon, radiusKm);
  if (!ids.length) throw new Error("This point is outside the area we have satellite coverage for.");
  const tiles: Tile[] = await Promise.all(ids.map((id) => fetch(`/data/state/${id}.json`).then((r) => r.json())));
  const dates = tiles.find((t) => t.dates.length)?.dates ?? [];
  const cells: SeasonFileT["cells"] = [];
  const p: number[][] = dates.map(() => []);
  const fires: Record<string, number[]> = {};
  for (const t of tiles) {
    const remap = new Map<number, number>();
    t.cells.forEach(([la, lo, crop, straw], i) => {
      const d = km(lat, lon, la, lo);
      if (d > radiusKm) return;
      remap.set(i, cells.length);
      cells.push([la, lo, crop, straw, Math.round(d * 10) / 10]);
    });
    const dense = t.ps.map(() => new Map<number, number>());
    t.ps.forEach((row, di) => row.forEach(([i, v]) => dense[di].set(i, v)));
    for (let di = 0; di < dates.length; di++) {
      for (const [i, j] of remap) p[di][j] = dense[di]?.get(i) ?? 0;
    }
    for (const [d, idx] of Object.entries(t.fires)) {
      for (const i of idx) {
        const j = remap.get(i);
        if (j !== undefined) (fires[d] ??= []).push(j);
      }
    }
  }
  if (!cells.length) throw new Error("There is no cropland within this catchment, so there is no straw to plan for.");
  for (const row of p) for (let j = 0; j < cells.length; j++) row[j] ??= 0;
  const series = dates.map((d, di) => {
    const t0 = Date.parse(d);
    let fn = 0;
    for (const [fd, idx] of Object.entries(fires)) {
      const t = Date.parse(fd);
      if (t > t0 && t <= t0 + HORIZON_DAYS * 864e5) fn += idx.length;
    }
    return { date: d, straw_at_risk_t: Math.round(cells.reduce((s, c, j) => s + (p[di][j] / 100) * c[3], 0)), fires_next_10d: fn };
  });
  return { region: `custom_${lat.toFixed(3)}_${lon.toFixed(3)}`, season: index.season, cells, dates, p, fires, series };
}
