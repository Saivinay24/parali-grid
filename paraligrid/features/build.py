"""Turn raw per-cell observations into model features for (cell, date) samples.

Every feature uses only information available on the sample date (the morning a
plant would look at the map). Satellite values are "latest observation on or before
the date", with their age, so irregular revisits and cloud gaps are explicit.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from paraligrid.labels import climatology_rate, neighbour_recent_fires

FEATURES = [
    "ndvi_last", "ndvi_age", "ndvi_max", "ndvi_drop", "days_since_ndvi_max", "ndvi_slope16",
    "vh_last", "vh_age", "vh_change12", "vh_max", "vh_drop", "vv_last",
    "clim_rate", "nbr_fires", "cell_fires_so_far", "doy",
]


def _asof(samples: pd.DataFrame, obs: pd.DataFrame, cols: list[str], lag_days: int = 0, suffix: str = "") -> pd.DataFrame:
    """Latest observation per cell on or before (date - lag_days), plus its date."""
    s = samples[["ix", "iy", "date"]].copy()
    s["key"] = s["ix"].astype(np.int64) * 100000 + s["iy"]
    s["t"] = s["date"] - pd.Timedelta(days=lag_days)
    s["_row"] = np.arange(len(s))
    o = obs[["ix", "iy", "date"] + cols].dropna(subset=cols).copy()
    o["key"] = o["ix"].astype(np.int64) * 100000 + o["iy"]
    o = o.rename(columns={"date": "obs_date"}).sort_values("obs_date")
    m = pd.merge_asof(s.sort_values("t"), o[["key", "obs_date"] + cols], left_on="t", right_on="obs_date",
                      by="key", direction="backward")
    m = m.sort_values("_row")
    out = m[cols + ["obs_date"]].reset_index(drop=True)
    return out.add_suffix(suffix)


def _running_max(samples: pd.DataFrame, obs: pd.DataFrame, col: str, season_start: pd.Timestamp) -> tuple[np.ndarray, np.ndarray]:
    """Season-to-date max of `col` per cell, and the date it was reached, as of each sample date."""
    o = obs[obs["date"] >= season_start].dropna(subset=[col]).sort_values("date").copy()
    o["key"] = o["ix"].astype(np.int64) * 100000 + o["iy"]
    o["cummax"] = o.groupby("key")[col].cummax()
    o["is_max"] = o[col] >= o["cummax"]
    o["max_date"] = o["date"].where(o["is_max"])
    o["max_date"] = o.groupby("key")["max_date"].ffill()
    tmp = o[["ix", "iy", "date", "cummax", "max_date"]]
    got = _asof(samples, tmp.rename(columns={"cummax": "cm", "max_date": "md"}), ["cm", "md"])
    return got["cm"].to_numpy(dtype=float), got["md"].to_numpy()


def build_features(samples: pd.DataFrame, s2: pd.DataFrame, s1: pd.DataFrame, events: pd.DataFrame,
                   season_start: pd.Timestamp, prior_years: list[int]) -> pd.DataFrame:
    """Return `samples` with every column in FEATURES added."""
    out = samples.reset_index(drop=True).copy()
    now = _asof(out, s2, ["ndvi"])
    ago = _asof(out, s2, ["ndvi"], lag_days=16, suffix="_16")
    out["ndvi_last"] = now["ndvi"]
    out["ndvi_age"] = (out["date"] - now["obs_date"]).dt.days
    out["ndvi_slope16"] = now["ndvi"] - ago["ndvi_16"]
    mx, mxd = _running_max(out, s2, "ndvi", season_start)
    out["ndvi_max"] = mx
    out["ndvi_drop"] = mx - out["ndvi_last"]
    out["days_since_ndvi_max"] = (out["date"] - pd.to_datetime(mxd)).dt.days

    r_now = _asof(out, s1, ["vh_db", "vv_db"])
    r_ago = _asof(out, s1, ["vh_db"], lag_days=12, suffix="_12")
    out["vh_last"] = r_now["vh_db"]
    out["vv_last"] = r_now["vv_db"]
    out["vh_age"] = (out["date"] - r_now["obs_date"]).dt.days
    out["vh_change12"] = r_now["vh_db"] - r_ago["vh_db_12"]
    vmx, _ = _running_max(out, s1, "vh_db", season_start)
    out["vh_max"] = vmx
    out["vh_drop"] = vmx - out["vh_last"]

    out["clim_rate"] = climatology_rate(out, events, prior_years)
    out["nbr_fires"] = neighbour_recent_fires(out, events)
    past = events[(events["date"] >= season_start)]
    cnt = out[["ix", "iy", "date"]].reset_index().merge(past[["ix", "iy", "date"]], on=["ix", "iy"], how="left", suffixes=("", "_e"))
    cnt["hit"] = cnt["date_e"] <= cnt["date"]
    out["cell_fires_so_far"] = cnt.groupby("index")["hit"].sum().reindex(out.index, fill_value=0).to_numpy()
    out["doy"] = out["date"].dt.day_of_year
    return out
