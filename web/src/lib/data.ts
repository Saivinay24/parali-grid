/** Server-side loaders for the engine's static exports in public/data. */
import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { RegionsFile, Today, type RegionsFileT, type TodayT } from "./types";

const DATA_DIR = path.join(process.cwd(), "public", "data");

/** All regions (plants and burn-belt districts) with per-season summaries. */
export async function loadRegions(): Promise<RegionsFileT> {
  const raw = await readFile(path.join(DATA_DIR, "regions.json"), "utf8");
  return RegionsFile.parse(JSON.parse(raw));
}

export type Results = {
  run: { commit: string; train_years: number[]; valid_year: number; test_year: number; regions: string[] };
  task1_straw_lying_now: Record<"model" | "climatology" | "persistence", { auroc: number; ap: number; precision_at_1pct: number; n: number; positives: number }>;
  task1_pass: boolean;
  task1_ap_lift_vs_best_baseline: number;
  task2_supply_outlook: Record<"model" | "last_year", { mean_corr: number; median_peak_week_error: number; regions: number }>;
  task2_pass: boolean;
  feature_importance_gain: Record<string, number>;
};

/** The held-out evaluation written by scripts/train_eval.py --final. */
export async function loadResults(): Promise<Results> {
  const raw = await readFile(path.join(DATA_DIR, "results.json"), "utf8");
  return JSON.parse(raw) as Results;
}

export type LiveCheck = {
  fires_observed_until: string;
  dates: [string, string];
} & Record<"model" | "climatology" | "persistence", { auroc: number; ap: number; precision_at_1pct: number; n: number; positives: number }>;

/** Out-of-time check on the 2026 season so far (scripts/live_check.py); null if not run. */
export async function loadLiveCheck(): Promise<LiveCheck | null> {
  try {
    return JSON.parse(await readFile(path.join(DATA_DIR, "live_2026.json"), "utf8")) as LiveCheck;
  } catch {
    return null;
  }
}

/** Latest-pass snapshot per plant catchment. */
export async function loadToday(): Promise<TodayT> {
  return Today.parse(JSON.parse(await readFile(path.join(DATA_DIR, "today.json"), "utf8")));
}
