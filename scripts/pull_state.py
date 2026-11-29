"""Pull 2026 Sentinel-1, Sentinel-2 and cropland for all of Madhya Pradesh in 1-degree tiles.

Lets any plant location in the state get a catchment, not just the nine we trained and replay on.
Worker k of n takes every n-th tile; every tile is cached, so re-running resumes.
  .venv/bin/python -m scripts.pull_state 0 9
"""

from __future__ import annotations

import datetime as dt
import sys
import time
from pathlib import Path

import numpy as np

from paraligrid.constants import LIVE_YEAR, MP_BBOX
from paraligrid.ingest.imagery import cached, sentinel1_backscatter, sentinel2_ndvi, worldcover_cropland

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "interim" / "state"


def tiles() -> list[tuple[str, tuple[float, float, float, float]]]:
    x0, y0, x1, y1 = MP_BBOX
    out = []
    for lon in np.arange(np.floor(x0), np.ceil(x1), 1.0):
        for lat in np.arange(np.floor(y0), np.ceil(y1), 1.0):
            out.append((f"t{int(lon)}_{int(lat)}", (float(lon), float(lat), float(lon) + 1.0, float(lat) + 1.0)))
    return out


def main(k: int, n: int) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    start, end = dt.date(LIVE_YEAR, 9, 1), dt.date.today()
    for i, (tid, bbox) in enumerate(tiles()):
        if i % n != k:
            continue
        t0 = time.time()
        cached(OUT / f"{tid}_cropland.parquet", worldcover_cropland, bbox)
        cached(OUT / f"{tid}_{LIVE_YEAR}_s1.parquet", sentinel1_backscatter, bbox, start, end)
        cached(OUT / f"{tid}_{LIVE_YEAR}_s2.parquet", sentinel2_ndvi, bbox, start, end)
        print(f"{tid} done in {time.time() - t0:.0f}s", flush=True)


if __name__ == "__main__":
    main(int(sys.argv[1]), int(sys.argv[2]))
