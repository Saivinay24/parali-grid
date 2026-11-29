"""Export model outputs as compact static JSON for the web app (web/public/data/).

Per region and season: the catchment's cropland cells, the model's Straw Lying Now
probability per sample date (0 to 100), the real VIIRS fires per day, and weekly curves.
Run after training:  .venv/bin/python -m scripts.export_web
"""

from __future__ import annotations

import datetime as dt
import json
import shutil
from pathlib import Path

import lightgbm as lgb
import numpy as np
import pandas as pd

from paraligrid.dataset import IMG, ROOT, load_events, region_season
from paraligrid.eval.metrics import classification_report
from paraligrid.features.build import FEATURES
from paraligrid.grid import catchment_cells
from paraligrid.regions import BURN_BELT, PLANTS, TRAIN_REGIONS, all_regions
from paraligrid.supply import CBG_KG_PER_T_STRAW, collectable_straw_t

OUT = ROOT / "web" / "public" / "data"
CACHE = ROOT / "data" / "interim" / "datasets"


def season_table(region: str, year: int, events: pd.DataFrame, live: bool) -> pd.DataFrame | None:
    """Feature table for a region-season (cached), or None if imagery is missing."""
    path = CACHE / f"{region}_{year}{'_live' if live else ''}.parquet"
    if path.exists():
        return pd.read_parquet(path)
    if not ((IMG / f"{region}_{year}_s2.parquet").exists() and (IMG / f"{region}_{year}_s1.parquet").exists()):
        return None
    df = region_season(region, year, events, today=dt.date.today() if live else None, with_labels=not live)
    path.parent.mkdir(parents=True, exist_ok=True)
    df.to_parquet(path, index=False)
    return df


def export_region(region: str, year: int, df: pd.DataFrame, events: pd.DataFrame, booster: lgb.Booster) -> dict:
    """Write one region-season JSON and return its summary."""
    df = df.copy()
    df["p"] = booster.predict(df[FEATURES], num_iteration=booster.best_iteration)
    cells = df[["ix", "iy", "lat", "lon", "cropland", "dist_km"]].drop_duplicates(["ix", "iy"]).reset_index(drop=True)
    cells["straw_t"] = collectable_straw_t(cells["lat"].to_numpy(), cells["cropland"].to_numpy())
    idx = {(a, b): i for i, (a, b) in enumerate(zip(cells["ix"], cells["iy"]))}
    dates = sorted(df["date"].unique())
    grid = np.zeros((len(dates), len(cells)), dtype=np.uint8)
    for di, d in enumerate(dates):
        g = df[df["date"] == d]
        grid[di, [idx[(a, b)] for a, b in zip(g["ix"], g["iy"])]] = np.clip(np.round(g["p"] * 100), 0, 100)
    c = catchment_cells(all_regions()[region])[["ix", "iy"]]
    ev = events[events["date"].dt.year == year].merge(c, on=["ix", "iy"])
    ev = ev[ev.set_index(["ix", "iy"]).index.isin(list(idx))]
    fires = {}
    for d, g in ev.groupby("date"):
        fires[pd.Timestamp(d).strftime("%Y-%m-%d")] = [idx[(a, b)] for a, b in zip(g["ix"], g["iy"])]
    weekly = []
    for di, d in enumerate(dates):
        exp_t = float((grid[di] / 100.0 * cells["straw_t"].to_numpy()).sum())
        nxt = [k for k in fires if pd.Timestamp(d) < pd.Timestamp(k) <= pd.Timestamp(d) + pd.Timedelta(days=10)]
        weekly.append({"date": pd.Timestamp(d).strftime("%Y-%m-%d"), "straw_at_risk_t": round(exp_t),
                       "fires_next_10d": int(sum(len(fires[k]) for k in nxt))})
    payload = {"region": region, "season": year,
               "cells": cells[["lat", "lon", "cropland", "straw_t", "dist_km"]].round(4).values.tolist(),
               "dates": [pd.Timestamp(d).strftime("%Y-%m-%d") for d in dates],
               "p": grid.tolist(), "fires": fires, "series": weekly}
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / f"{region}_{year}.json").write_text(json.dumps(payload, separators=(",", ":")))
    summary = {"cells": len(cells), "cropland_straw_potential_t": round(float(cells["straw_t"].sum())),
               "peak_straw_at_risk_t": max(w["straw_at_risk_t"] for w in weekly),
               "fire_cell_days": int(len(ev)), "last_date": payload["dates"][-1]}
    if "y" in df.columns and df["y"].sum() > 0:
        summary["eval"] = classification_report(df, "p")
    return summary


def main() -> None:
    events = load_events(ROOT / "data" / "interim" / "fires.parquet")
    booster = lgb.Booster(model_file=str(ROOT / "results" / "model.txt"))
    regions = [dict(r, kind="plant") for r in PLANTS] + [dict(r, kind="burn_belt") for r in BURN_BELT]
    for r in regions:
        r["in_training"] = r["id"] in TRAIN_REGIONS
        r["seasons"] = {}
        for year, live in [(2025, False), (2026, True)]:
            t = season_table(r["id"], year, events, live)
            if t is None:
                continue
            r["seasons"][str(year)] = export_region(r["id"], year, t, events, booster)
            print(r["id"], year, r["seasons"][str(year)].get("eval", {}).get("ap"), flush=True)
    meta = {"generated": dt.datetime.now().isoformat(timespec="minutes"), "cbg_kg_per_t_straw": CBG_KG_PER_T_STRAW,
            "regions": regions}
    (OUT / "regions.json").write_text(json.dumps(meta, indent=1))
    shutil.copy(ROOT / "results" / "results.json", OUT / "results.json")
    if (ROOT / "results" / "live_2026.json").exists():
        shutil.copy(ROOT / "results" / "live_2026.json", OUT / "live_2026.json")
    shutil.copy(ROOT / "results" / "weekly_curves_2025.csv", OUT / "weekly_curves_2025.csv")
    print("exported to", OUT)


if __name__ == "__main__":
    main()
