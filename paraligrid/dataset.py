"""Assemble (cell, date) samples with features and labels for one region-season."""

from __future__ import annotations

import datetime as dt
from pathlib import Path

import pandas as pd

from paraligrid.constants import HORIZON_DAYS
from paraligrid.features.build import build_features
from paraligrid.grid import catchment_cells
from paraligrid.labels import fire_cell_days, label_future_fire
from paraligrid.regions import all_regions

ROOT = Path(__file__).resolve().parents[1]
IMG = ROOT / "data" / "interim" / "imagery"
SAMPLE_START = (9, 25)  # leaves room for 16-day lookbacks after the 1 Sep pre-season
SAMPLE_END = (12, 5)  # leaves the 10-day label horizon inside the season
SAMPLE_EVERY_DAYS = 3
MIN_CROPLAND = 0.3  # a cell must be at least 30% cropland to be scored


def sample_dates(year: int, today: dt.date | None = None) -> list[pd.Timestamp]:
    """Sampling dates for a season, capped at `today` for the live season."""
    end = dt.date(year, *SAMPLE_END)
    if today is not None:
        end = min(end, today)
    return list(pd.date_range(dt.date(year, *SAMPLE_START), end, freq=f"{SAMPLE_EVERY_DAYS}D"))


def load_events(fires_path: Path) -> pd.DataFrame:
    """All fire cell-days from the fires parquet."""
    return fire_cell_days(pd.read_parquet(fires_path))


def region_season(region_id: str, year: int, events: pd.DataFrame, today: dt.date | None = None,
                  with_labels: bool = True) -> pd.DataFrame:
    """Feature table for every cropland cell of a region on every sample date of `year`."""
    cells = catchment_cells(all_regions()[region_id])
    crop = pd.read_parquet(IMG / f"{region_id}_cropland.parquet")
    cells = cells.merge(crop, on=["ix", "iy"], how="inner")
    cells = cells[cells["cropland"] >= MIN_CROPLAND]
    dates = sample_dates(year, today)
    samples = cells.assign(_k=1).merge(pd.DataFrame({"date": dates, "_k": 1}), on="_k").drop(columns="_k")
    s2 = pd.read_parquet(IMG / f"{region_id}_{year}_s2.parquet")
    s1 = pd.read_parquet(IMG / f"{region_id}_{year}_s1.parquet")
    for t in (s1, s2):
        t["date"] = pd.to_datetime(t["date"])
    prior = list(range(2014, year))
    feats = build_features(samples, s2, s1, events, pd.Timestamp(year, 9, 1), prior)
    feats["region"] = region_id
    feats["season"] = year
    if with_labels:
        feats["y"] = label_future_fire(feats, events, HORIZON_DAYS)
    return feats
