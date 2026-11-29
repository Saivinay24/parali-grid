/**
 * Baler dispatch: pick the cells with the most straw expected to be lying today and
 * route each baler crew through them nearest-first from the plant. Pure and deterministic.
 */

export type Cell = { i: number; lat: number; lon: number; strawT: number; p: number };
export type Route = { crew: number; stops: Cell[]; tonnes: number; km: number };

/** Tonnes a square-baler crew can collect in a day (conservative field figure). */
export const CREW_TONNES_PER_DAY = 15;
/** Days a crew has before flagged straw is likely burned (the model's label horizon). */
export const WINDOW_DAYS = 10;
/** Probability above which a cell counts as "straw lying now" on the map and in dispatch. */
export const STRAW_NOW_THRESHOLD = 0.35;

const R = 6371;

/** Great-circle distance in km. */
export function km(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const p1 = (aLat * Math.PI) / 180;
  const p2 = (bLat * Math.PI) / 180;
  const dp = p2 - p1;
  const dl = ((bLon - aLon) * Math.PI) / 180;
  const h = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Expected collectable tonnes in a cell today = probability straw is lying x collectable straw. */
export function expectedTonnes(c: Cell): number {
  return c.p * c.strawT;
}

/** Plan each crew field sequence for the burn window, starting at the plant. */
export function planDispatch(cells: Cell[], plant: { lat: number; lon: number }, crews: number): Route[] {
  const pool = cells
    .filter((c) => c.p >= STRAW_NOW_THRESHOLD)
    .sort((a, b) => expectedTonnes(b) - expectedTonnes(a));
  const taken = new Set<number>();
  const routes: Route[] = [];
  for (let crew = 1; crew <= crews; crew++) {
    let at = { lat: plant.lat, lon: plant.lon };
    const route: Route = { crew, stops: [], tonnes: 0, km: 0 };
    while (route.tonnes < CREW_TONNES_PER_DAY * WINDOW_DAYS) {
      let best: Cell | undefined;
      let bestScore = -1;
      for (const c of pool.slice(0, 400)) {
        if (taken.has(c.i)) continue;
        const score = expectedTonnes(c) / (1 + km(at.lat, at.lon, c.lat, c.lon));
        if (score > bestScore) {
          bestScore = score;
          best = c;
        }
      }
      if (!best) break;
      taken.add(best.i);
      route.km += km(at.lat, at.lon, best.lat, best.lon);
      route.tonnes += Math.min(expectedTonnes(best), CREW_TONNES_PER_DAY * WINDOW_DAYS - route.tonnes);
      route.stops.push(best);
      at = { lat: best.lat, lon: best.lon };
    }
    if (route.stops.length) routes.push(route);
  }
  return routes;
}
