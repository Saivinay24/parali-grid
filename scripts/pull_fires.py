"""Pull every MP season of VIIRS fire detections into data/interim/fires.parquet.

Seasons: S-NPP standard product 2014 to 2025 (climatology history), NOAA-20 standard
product 2018 to 2025, and near-real-time products for the live 2026 season.
Run: .venv/bin/python scripts/pull_fires.py
"""

from __future__ import annotations

import datetime as dt
import json
import time
from pathlib import Path

import pandas as pd
from dotenv import load_dotenv

from paraligrid.constants import MP_BBOX, SEASON_END, SEASON_START
from paraligrid.ingest.firms import fetch_range

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data" / "raw" / "firms"
OUT = ROOT / "data" / "interim" / "fires.parquet"


def season(year: int) -> tuple[dt.date, dt.date]:
    """Return the (start, end) dates of the paddy residue season in `year`."""
    return dt.date(year, *SEASON_START), dt.date(year, *SEASON_END)


def plan() -> list[tuple[str, int, dt.date, dt.date]]:
    """Every (source, year, start, end) job to fetch."""
    jobs = [("VIIRS_SNPP_SP", y, *season(y)) for y in range(2014, 2026)]
    jobs += [("VIIRS_NOAA20_SP", y, *season(y)) for y in range(2018, 2026)]
    today = dt.date.today() - dt.timedelta(days=1)
    s26, _ = season(2026)
    jobs += [("VIIRS_NOAA20_NRT", 2026, s26, today), ("VIIRS_NOAA21_NRT", 2026, s26, today),
             ("VIIRS_SNPP_NRT", 2026, s26, dt.date(2026, 11, 2))]
    return jobs


def main() -> None:
    load_dotenv(ROOT / ".env")
    frames, manifest, t0 = [], [], time.time()
    for source, year, start, end in plan():
        df = fetch_range(source, MP_BBOX, start, end, RAW)
        df["season"] = year
        frames.append(df)
        manifest.append({"source": source, "season": year, "rows": len(df)})
        print(f"{source} {year}: {len(df)} detections", flush=True)
    fires = pd.concat(frames, ignore_index=True)
    fires["acq_date"] = pd.to_datetime(fires["acq_date"])
    OUT.parent.mkdir(parents=True, exist_ok=True)
    fires.to_parquet(OUT, index=False)
    (ROOT / "data" / "interim" / "fires_manifest.json").write_text(
        json.dumps({"total": len(fires), "seconds": round(time.time() - t0, 1), "jobs": manifest}, indent=1))
    print(f"wrote {OUT} rows={len(fires)}")


if __name__ == "__main__":
    main()
