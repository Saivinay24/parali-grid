"""Labels and fire-history signals built from VIIRS detections.

Everything here is a pure function of a fires table, so it is easy to test and the
same code serves training, evaluation and the live app.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from paraligrid.constants import CELL_DEG, HORIZON_DAYS, NEIGHBOUR_KM, NEIGHBOUR_LOOKBACK_DAYS
from paraligrid.grid import cell_index


def fire_cell_days(fires: pd.DataFrame) -> pd.DataFrame:
    """Collapse detections to unique (ix, iy, date) fire events with a count."""
    ix, iy = cell_index(fires["latitude"].to_numpy(), fires["longitude"].to_numpy())
    df = pd.DataFrame({"ix": ix, "iy": iy, "date": pd.to_datetime(fires["acq_date"]).dt.normalize()})
    return df.groupby(["ix", "iy", "date"]).size().rename("n").reset_index()


def label_future_fire(samples: pd.DataFrame, events: pd.DataFrame, horizon: int = HORIZON_DAYS) -> np.ndarray:
    """1 if the sample's cell has a fire in (date, date + horizon], else 0.

    Strictly after the sample date: a fire on the sample day itself is already visible
    and would leak the answer.
    """
    ev = events[["ix", "iy", "date"]].copy()
    merged = samples[["ix", "iy", "date"]].reset_index().merge(ev, on=["ix", "iy"], how="left", suffixes=("", "_f"))
    delta = (merged["date_f"] - merged["date"]).dt.days
    hit = (delta >= 1) & (delta <= horizon)
    return merged.assign(hit=hit).groupby("index")["hit"].any().reindex(samples.index, fill_value=False).to_numpy().astype(int)


def neighbour_recent_fires(samples: pd.DataFrame, events: pd.DataFrame,
                           km: float = NEIGHBOUR_KM, lookback: int = NEIGHBOUR_LOOKBACK_DAYS) -> np.ndarray:
    """Count fire cell-days within `km` (square approximation) in [date - lookback, date].

    Uses only the past and the sample day, which is what a plant would see that morning.
    """
    r = int(np.ceil(km / (111.0 * CELL_DEG)))
    out = np.zeros(len(samples), dtype=float)
    if events.empty:
        return out
    by_date = {d: g for d, g in events.groupby("date")}
    s_dates = samples["date"].to_numpy()
    sx, sy = samples["ix"].to_numpy(), samples["iy"].to_numpy()
    for d in np.unique(s_dates):
        window = [by_date[x] for x in pd.date_range(pd.Timestamp(d) - pd.Timedelta(days=lookback), d) if x in by_date]
        if not window:
            continue
        w = pd.concat(window)
        wx, wy = w["ix"].to_numpy(), w["iy"].to_numpy()
        idx = np.where(s_dates == d)[0]
        for i in idx:
            out[i] = np.sum((np.abs(wx - sx[i]) <= r) & (np.abs(wy - sy[i]) <= r))
    return out


def climatology_rate(samples: pd.DataFrame, events: pd.DataFrame, years: list[int], horizon: int = HORIZON_DAYS) -> np.ndarray:
    """Historical share of `years` in which the cell burned in the same calendar window.

    The window is (day-of-year, day-of-year + horizon], matching the label definition.
    Only years strictly before the sample's own year should be passed, so there is no leakage.
    """
    if not years:
        return np.zeros(len(samples))
    ev = events.assign(year=events["date"].dt.year, doy=events["date"].dt.day_of_year)
    ev = ev[ev["year"].isin(years)]
    s = samples.assign(doy=samples["date"].dt.day_of_year).reset_index()
    m = s.merge(ev[["ix", "iy", "year", "doy"]], on=["ix", "iy"], how="left", suffixes=("", "_e"))
    m["hit"] = (m["doy_e"] - m["doy"]).between(1, horizon)
    per_year = m[m["hit"]].groupby("index")["year"].nunique()
    return (per_year.reindex(s["index"], fill_value=0).to_numpy() / len(years)).astype(float)
