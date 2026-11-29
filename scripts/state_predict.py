"""Score every cropland cell in Madhya Pradesh for the 2026 season, tile by tile, with the frozen model.

Writes web/public/data/state/<tile>.json (same shape as a plant season file, dist_km = 0, filled in by the
browser for any pin) and web/public/data/state_today.json (season-peak and latest-pass cells for the home map).
  .venv/bin/python -m scripts.state_predict
"""

from __future__ import annotations

import datetime as dt
import json

import lightgbm as lgb
import numpy as np
import pandas as pd

from paraligrid.constants import LIVE_YEAR
from paraligrid.dataset import MIN_CROPLAND, ROOT, load_events, sample_dates
from paraligrid.features.build import FEATURES, build_features
from paraligrid.grid import cell_centre
from paraligrid.supply import collectable_straw_t
from scripts.pull_state import OUT as STATE_IN, tiles

OUT = ROOT / "web" / "public" / "data" / "state"
THRESHOLD = 35
SPARSE_MIN = 5  # scores below 5% are stored as 0 (dense p is rebuilt in the browser)


def tile_season(tid: str, events: pd.DataFrame, booster: lgb.Booster) -> dict | None:
    paths = [STATE_IN / f"{tid}_cropland.parquet", STATE_IN / f"{tid}_{LIVE_YEAR}_s1.parquet", STATE_IN / f"{tid}_{LIVE_YEAR}_s2.parquet"]
    if not all(p.exists() for p in paths):
        return None
    crop = pd.read_parquet(paths[0])
    crop = crop[crop["cropland"] >= MIN_CROPLAND].reset_index(drop=True)
    if crop.empty:
        return {"cells": [], "dates": [], "ps": [], "fires": {}}
    lat, lon = cell_centre(crop["ix"].to_numpy(), crop["iy"].to_numpy())
    crop["lat"], crop["lon"] = lat, lon
    dates = sample_dates(LIVE_YEAR, dt.date.today())
    samples = crop.assign(_k=1).merge(pd.DataFrame({"date": dates, "_k": 1}), on="_k").drop(columns="_k")
    s1, s2 = pd.read_parquet(paths[1]), pd.read_parquet(paths[2])
    for t in (s1, s2):
        t["date"] = pd.to_datetime(t["date"])
    feats = build_features(samples, s2, s1, events, pd.Timestamp(LIVE_YEAR, 9, 1), list(range(2014, LIVE_YEAR)))
    feats["p"] = booster.predict(feats[FEATURES], num_iteration=booster.best_iteration)
    idx = {(a, b): i for i, (a, b) in enumerate(zip(crop["ix"], crop["iy"]))}
    grid = np.zeros((len(dates), len(crop)), dtype=np.uint8)
    for di, d in enumerate(dates):
        g = feats[feats["date"] == d]
        grid[di, [idx[(a, b)] for a, b in zip(g["ix"], g["iy"])]] = np.clip(np.round(g["p"] * 100), 0, 100)
    straw = collectable_straw_t(crop["lat"].to_numpy(), crop["cropland"].to_numpy())
    ev = events[events["date"].dt.year == LIVE_YEAR]
    ev = ev[ev.set_index(["ix", "iy"]).index.isin(list(idx))]
    fires = {pd.Timestamp(d).strftime("%Y-%m-%d"): [idx[(a, b)] for a, b in zip(g["ix"], g["iy"])] for d, g in ev.groupby("date")}
    cells = np.column_stack([crop["lat"].round(4), crop["lon"].round(4), crop["cropland"].round(3), straw.round(1), np.zeros(len(crop))])
    sparse = [[[int(i), int(row[i])] for i in np.where(row >= SPARSE_MIN)[0]] for row in grid]
    return {"cells": cells.tolist(), "dates": [pd.Timestamp(d).strftime("%Y-%m-%d") for d in dates], "ps": sparse, "fires": fires}


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    events = load_events(ROOT / "data" / "interim" / "fires.parquet")
    booster = lgb.Booster(model_file=str(ROOT / "results" / "model.txt"))
    index, peak_cells, now_cells, last_date = {}, [], [], None
    for tid, bbox in tiles():
        path = OUT / f"{tid}.json"
        if path.exists():
            t = json.loads(path.read_text())
        else:
            t = tile_season(tid, events, booster)
            if t is None:
                print(tid, "imagery missing", flush=True)
                continue
            path.write_text(json.dumps({"region": tid, "season": LIVE_YEAR, **t}, separators=(",", ":")))
        index[tid] = {"bbox": bbox, "cells": len(t["cells"])}
        if t["cells"]:
            p = np.zeros((len(t["dates"]), len(t["cells"])), dtype=np.uint8)
            for di, row in enumerate(t["ps"]):
                for i, v in row:
                    p[di, i] = v
            last_date = t["dates"][-1]
            pmax = p.max(axis=0)
            for i in np.where(pmax >= THRESHOLD)[0]:
                peak_cells.append([t["cells"][i][0], t["cells"][i][1], int(pmax[i])])
            for i in np.where(p[-1] >= THRESHOLD)[0]:
                now_cells.append([t["cells"][i][0], t["cells"][i][1], int(p[-1][i])])
        print(tid, len(t["cells"]), flush=True)
    meta = {"season": LIVE_YEAR, "date": last_date, "tiles": index, "peak_cells": peak_cells, "cells": now_cells}
    (ROOT / "web" / "public" / "data" / "state_today.json").write_text(json.dumps(meta, separators=(",", ":")))
    print("tiles", len(index), "peak cells", len(peak_cells), "latest-pass cells", len(now_cells))


if __name__ == "__main__":
    main()
