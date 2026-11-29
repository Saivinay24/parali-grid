"""Statewide VIIRS fire cell-days for one season, compact, for the home-page map."""

import json
import sys
from pathlib import Path

import pandas as pd

from paraligrid.constants import CELL_DEG
from paraligrid.dataset import ROOT, load_events

if __name__ == "__main__":
    year = int(sys.argv[1]) if len(sys.argv) > 1 else 2025
    ev = load_events(ROOT / "data" / "interim" / "fires.parquet")
    ev = ev[ev["date"].dt.year == year]
    start = pd.Timestamp(year, 9, 15)
    ev = ev[(ev["date"] >= start) & (ev["date"] < pd.Timestamp(year, 12, 15))]
    rows = [[round((iy + 0.5) * CELL_DEG, 3), round((ix + 0.5) * CELL_DEG, 3), int((d - start).days)]
            for ix, iy, d in zip(ev["ix"], ev["iy"], ev["date"])]
    out = {"season": year, "start": start.strftime("%Y-%m-%d"), "points": rows}
    Path(ROOT / "web" / "public" / "data" / f"state_fires_{year}.json").write_text(json.dumps(out, separators=(",", ":")))
    print(year, len(rows))
