"""Download NASA FIRMS VIIRS active-fire detections for a bounding box and date range.

Checkpointed: each 5-day chunk is cached as its own CSV, so a crash or rate limit
resumes where it stopped instead of re-downloading.
"""

from __future__ import annotations

import datetime as dt
import io
import os
import time
from pathlib import Path

import pandas as pd
import requests

from paraligrid.constants import FIRE_CONFIDENCE_KEEP, FIRMS_MAX_DAYS

API = "https://firms.modaps.eosdis.nasa.gov/api/area/csv/{key}/{source}/{bbox}/{days}/{date}"
COLUMNS = ["latitude", "longitude", "acq_date", "acq_time", "confidence", "frp", "daynight", "satellite"]


def _chunks(start: dt.date, end: dt.date, step: int) -> list[tuple[dt.date, int]]:
    """Split [start, end] into (chunk_start, n_days) pieces of at most `step` days."""
    out, cur = [], start
    while cur <= end:
        n = min(step, (end - cur).days + 1)
        out.append((cur, n))
        cur += dt.timedelta(days=n)
    return out


def fetch_chunk(key: str, source: str, bbox: tuple[float, ...], start: dt.date, days: int,
                cache_dir: Path, retries: int = 4) -> pd.DataFrame:
    """Fetch one chunk (cached). Returns raw detections for that window."""
    cache = cache_dir / f"{source}_{start.isoformat()}_{days}.csv"
    if cache.exists():
        return pd.read_csv(cache)
    url = API.format(key=key, source=source, bbox=",".join(str(v) for v in bbox), days=days, date=start.isoformat())
    for attempt in range(retries):
        resp = requests.get(url, timeout=120)
        if resp.status_code == 200 and resp.text.startswith("latitude"):
            df = pd.read_csv(io.StringIO(resp.text))
            cache_dir.mkdir(parents=True, exist_ok=True)
            df.to_csv(cache, index=False)
            return df
        if resp.status_code == 200 and not resp.text.strip():
            empty = pd.DataFrame(columns=COLUMNS)
            empty.to_csv(cache, index=False)
            return empty
        time.sleep(5 * (attempt + 1))
    raise RuntimeError(f"FIRMS fetch failed for {source} {start} ({days}d): {resp.status_code} {resp.text[:120]}")


def fetch_range(source: str, bbox: tuple[float, ...], start: dt.date, end: dt.date, cache_dir: Path) -> pd.DataFrame:
    """Fetch all detections from `source` in [start, end], filtered to usable confidence."""
    key = os.environ["FIRMS_MAP_KEY"]
    frames = [fetch_chunk(key, source, bbox, s, n, cache_dir) for s, n in _chunks(start, end, FIRMS_MAX_DAYS)]
    frames = [f for f in frames if len(f)]
    if not frames:
        return pd.DataFrame(columns=COLUMNS + ["source"])
    df = pd.concat(frames, ignore_index=True)
    df = df[df["confidence"].astype(str).str.lower().isin(FIRE_CONFIDENCE_KEEP)]
    df["source"] = source
    return df[COLUMNS + ["source"]].reset_index(drop=True)
