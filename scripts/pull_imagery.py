"""Pull Sentinel-1 and Sentinel-2 cell features for one region and its years.

Run one process per region in parallel:
  .venv/bin/python -m scripts.pull_imagery sheopur 2021,2022,2023,2024,2025,2026
Each (region, year, sensor) result is cached, so re-running resumes.
"""

from __future__ import annotations

import datetime as dt
import sys
import time
from pathlib import Path

from paraligrid.constants import CATCHMENT_KM, SEASON_END
from paraligrid.ingest.imagery import cached, sentinel1_backscatter, sentinel2_ndvi
from paraligrid.regions import all_regions

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "interim" / "imagery"
PRE_SEASON = (9, 1)  # start earlier than the burn season to catch peak greenness


def bbox_for(region_id: str) -> tuple[float, float, float, float]:
    """Square bbox covering the region's catchment disc."""
    import numpy as np
    p = all_regions()[region_id]
    dlat = CATCHMENT_KM / 111.0
    dlon = CATCHMENT_KM / (111.0 * np.cos(np.radians(p.lat)))
    return (p.lon - dlon, p.lat - dlat, p.lon + dlon, p.lat + dlat)


def main(region_id: str, years: list[int]) -> None:
    bbox = bbox_for(region_id)
    for y in years:
        start = dt.date(y, *PRE_SEASON)
        end = min(dt.date(y, *SEASON_END), dt.date.today())
        t0 = time.time()
        cached(OUT / f"{region_id}_{y}_s1.parquet", sentinel1_backscatter, bbox, start, end)
        cached(OUT / f"{region_id}_{y}_s2.parquet", sentinel2_ndvi, bbox, start, end)
        print(f"{region_id} {y} done in {time.time() - t0:.0f}s", flush=True)


if __name__ == "__main__":
    main(sys.argv[1], [int(v) for v in sys.argv[2].split(",")])
