/** Typed contracts for the static data the engine exports (validated with zod at the boundary). */
import { z } from "zod";

export const SeasonSummary = z.object({
  cells: z.number(),
  cropland_straw_potential_t: z.number(),
  peak_straw_at_risk_t: z.number(),
  fire_cell_days: z.number(),
  last_date: z.string(),
  eval: z
    .object({ auroc: z.number(), ap: z.number(), precision_at_1pct: z.number(), n: z.number(), positives: z.number() })
    .optional(),
});

export const Region = z.object({
  id: z.string(),
  name: z.string(),
  lat: z.number(),
  lon: z.number(),
  kind: z.enum(["plant", "burn_belt"]),
  status: z.string().optional(),
  feed_tpd: z.number().nullable().optional(),
  cbg_tpd: z.number().nullable().optional(),
  in_training: z.boolean(),
  seasons: z.record(z.string(), SeasonSummary),
});

export const RegionsFile = z.object({
  generated: z.string(),
  cbg_kg_per_t_straw: z.number(),
  regions: z.array(Region),
});

/** cells: [lat, lon, croplandShare, collectableStrawTonnes, distanceKm] */
export const SeasonFile = z.object({
  region: z.string(),
  season: z.number(),
  cells: z.array(z.tuple([z.number(), z.number(), z.number(), z.number(), z.number()])),
  dates: z.array(z.string()),
  p: z.array(z.array(z.number())),
  fires: z.record(z.string(), z.array(z.number())),
  series: z.array(z.object({ date: z.string(), straw_at_risk_t: z.number(), fires_next_10d: z.number() })),
});

export const StateFires = z.object({
  season: z.number(),
  start: z.string(),
  points: z.array(z.tuple([z.number(), z.number(), z.number()])),
});

export type RegionT = z.infer<typeof Region>;
export type RegionsFileT = z.infer<typeof RegionsFile>;
export type SeasonFileT = z.infer<typeof SeasonFile>;
export type StateFiresT = z.infer<typeof StateFires>;

/** Latest-pass snapshot for the home map (scripts/export_today.py). cells: [lat, lon, p0to100] */
export const Today = z.object({
  date: z.string(),
  threshold: z.number(),
  cells: z.array(z.tuple([z.number(), z.number(), z.number()])),
  peak_cells: z.array(z.tuple([z.number(), z.number(), z.number()])),
  plants: z.record(
    z.string(),
    z.object({ date: z.string(), flagged: z.number(), tonnes: z.number(), season_peak_flagged: z.number(), season_peak_date: z.string() }),
  ),
});
export type TodayT = z.infer<typeof Today>;
