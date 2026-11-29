"""Train Straw Lying Now and evaluate it against the pre-registered baselines.

Dev mode (default) evaluates on the 2024 validation season only.
  .venv/bin/python -m scripts.train_eval
Final mode runs the held-out 2025 test ONCE and writes results/results.json.
  .venv/bin/python -m scripts.train_eval --final
"""

from __future__ import annotations

import json
import subprocess
import sys
import time
from pathlib import Path

import lightgbm as lgb
import numpy as np
import pandas as pd

from paraligrid.constants import SEED, TEST_YEAR, VALID_YEAR
from paraligrid.dataset import IMG, ROOT, load_events, region_season
from paraligrid.eval.metrics import classification_report, curve_scores, weekly_curves
from paraligrid.features.build import FEATURES
from paraligrid.grid import catchment_cells
from paraligrid.regions import TRAIN_REGIONS, all_regions

TRAIN_YEARS = [2021, 2022, 2023]
CACHE = ROOT / "data" / "interim" / "datasets"
MODEL_PATH = ROOT / "results" / "model.txt"
PARAMS = {"objective": "binary", "learning_rate": 0.05, "num_leaves": 31, "min_data_in_leaf": 200,
          "feature_fraction": 0.8, "bagging_fraction": 0.8, "bagging_freq": 1, "lambda_l2": 1.0,
          "seed": SEED, "verbose": -1}


def table(region: str, year: int, events: pd.DataFrame) -> pd.DataFrame | None:
    """Cached feature table for one region-season, or None if imagery is missing."""
    path = CACHE / f"{region}_{year}.parquet"
    if path.exists():
        return pd.read_parquet(path)
    if not ((IMG / f"{region}_{year}_s2.parquet").exists() and (IMG / f"{region}_{year}_s1.parquet").exists()):
        return None
    df = region_season(region, year, events)
    path.parent.mkdir(parents=True, exist_ok=True)
    df.to_parquet(path, index=False)
    return df


def gather(years: list[int], events: pd.DataFrame) -> tuple[pd.DataFrame, list[str]]:
    """Concatenate every available region-season for `years`; report what was missing."""
    frames, missing = [], []
    for y in years:
        for r in TRAIN_REGIONS:
            t = table(r, y, events)
            (frames.append(t) if t is not None else missing.append(f"{r}_{y}"))
    return (pd.concat(frames, ignore_index=True) if frames else pd.DataFrame()), missing


def region_events(events: pd.DataFrame, year: int) -> pd.DataFrame:
    """Fire cell-days inside each training region's catchment for `year` (for weekly curves)."""
    ev = events[events["date"].dt.year == year]
    out = []
    for r in TRAIN_REGIONS:
        c = catchment_cells(all_regions()[r])[["ix", "iy"]]
        out.append(ev.merge(c, on=["ix", "iy"]).assign(region=r))
    return pd.concat(out, ignore_index=True)


def evaluate(df: pd.DataFrame, events: pd.DataFrame, year: int, baseline_prev: pd.DataFrame | None) -> dict:
    """Task 1 and Task 2 reports for model and baselines on one season."""
    rep = {name: classification_report(df, col) for name, col in
           [("model", "p"), ("climatology", "clim_rate"), ("persistence", "nbr_fires")]}
    ev = region_events(events, year)
    curves = weekly_curves(df, "p", ev)
    task2 = {"model": curve_scores(curves, "pred")}
    if baseline_prev is not None:
        prev = baseline_prev.copy()
        prev["week_idx"] = prev.groupby("region").cumcount()
        cur = curves.sort_values(["region", "week"]).copy()
        cur["week_idx"] = cur.groupby("region").cumcount()
        cur = cur.merge(prev[["region", "week_idx", "actual"]].rename(columns={"actual": "last_year"}),
                        on=["region", "week_idx"], how="left").fillna({"last_year": 0})
        task2["last_year"] = curve_scores(cur, "last_year")
        curves = cur
    return {"task1": rep, "task2": task2, "curves": curves}


def main(final: bool) -> None:
    t0 = time.time()
    events = load_events(ROOT / "data" / "interim" / "fires.parquet")
    train, miss_tr = gather(TRAIN_YEARS, events)
    valid, miss_va = gather([VALID_YEAR], events)
    print(f"train rows={len(train)} pos={int(train['y'].sum())} missing={miss_tr}")
    print(f"valid rows={len(valid)} pos={int(valid['y'].sum())} missing={miss_va}")
    dtr = lgb.Dataset(train[FEATURES], train["y"])
    dva = lgb.Dataset(valid[FEATURES], valid["y"], reference=dtr)
    booster = lgb.train(PARAMS, dtr, num_boost_round=2000, valid_sets=[dva],
                        callbacks=[lgb.early_stopping(100, verbose=False)])
    MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
    booster.save_model(str(MODEL_PATH))
    valid["p"] = booster.predict(valid[FEATURES], num_iteration=booster.best_iteration)
    prev_curves = weekly_curves(valid, "p", region_events(events, VALID_YEAR))
    rep_va = evaluate(valid, events, VALID_YEAR, None)
    print("VALID 2024:", json.dumps(rep_va["task1"], indent=1), json.dumps(rep_va["task2"], indent=1))
    imp = dict(sorted(zip(FEATURES, booster.feature_importance("gain").round(0).tolist()), key=lambda kv: -kv[1]))
    print("importance:", imp)
    if not final:
        return
    test, miss_te = gather([TEST_YEAR], events)
    test["p"] = booster.predict(test[FEATURES], num_iteration=booster.best_iteration)
    rep = evaluate(test, events, TEST_YEAR, prev_curves)
    commit = subprocess.run(["git", "rev-parse", "--short", "HEAD"], capture_output=True, text=True, cwd=ROOT).stdout.strip()
    t1, t2 = rep["task1"], rep["task2"]
    best_ap = max(t1["climatology"]["ap"], t1["persistence"]["ap"])
    results = {
        "run": {"commit": commit, "seconds": round(time.time() - t0, 1), "best_iteration": booster.best_iteration,
                "train_years": TRAIN_YEARS, "valid_year": VALID_YEAR, "test_year": TEST_YEAR,
                "regions": TRAIN_REGIONS, "missing": {"train": miss_tr, "valid": miss_va, "test": miss_te}},
        "task1_straw_lying_now": t1,
        "task1_pass": bool(t1["model"]["ap"] >= 1.25 * best_ap and t1["model"]["auroc"] > max(
            t1["climatology"]["auroc"], t1["persistence"]["auroc"])),
        "task1_ap_lift_vs_best_baseline": t1["model"]["ap"] / best_ap if best_ap else None,
        "task2_supply_outlook": t2,
        "task2_pass": bool(t2["model"]["mean_corr"] > t2["last_year"]["mean_corr"] and
                           t2["model"]["median_peak_week_error"] <= t2["last_year"]["median_peak_week_error"]),
        "per_region_task1": {r: classification_report(g, "p") for r, g in test.groupby("region")},
        "feature_importance_gain": imp,
        "valid_2024": rep_va["task1"],
    }
    out = ROOT / "results" / "results.json"
    out.write_text(json.dumps(results, indent=1, default=str))
    rep["curves"].assign(week=lambda d: d["week"].astype(str)).to_csv(ROOT / "results" / "weekly_curves_2025.csv", index=False)
    print("TEST 2025:", json.dumps({k: results[k] for k in ["task1_straw_lying_now", "task1_pass", "task2_supply_outlook", "task2_pass"]}, indent=1))


if __name__ == "__main__":
    main("--final" in sys.argv)
