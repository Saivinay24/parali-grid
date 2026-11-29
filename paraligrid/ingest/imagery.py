"""Satellite imagery per grid cell from Microsoft Planetary Computer (no account needed).

Sentinel-2 L2A gives greenness (NDVI, cloud-masked with the scene classification layer);
Sentinel-1 RTC gives radar backscatter (VH, VV), which sees through cloud and smoke and
changes sharply when a standing crop is cut.

Scenes are loaded at FINE_DEG, masked, then averaged into CELL_DEG cells, so nothing large
is ever written to disk. Each (catchment, year, sensor) result is cached as parquet.
"""

from __future__ import annotations

import datetime as dt
import time
from pathlib import Path

import numpy as np
import pandas as pd
import planetary_computer as pc
import pystac_client
from odc.stac import load

from paraligrid.constants import CELL_DEG

STAC = "https://planetarycomputer.microsoft.com/api/stac/v1"
FINE_DEG = 0.002  # 5 x 5 fine pixels per cell; enough to mask clouds before averaging
FACTOR = int(round(CELL_DEG / FINE_DEG))
S2_VALID_SCL = (4, 5)  # vegetation, not-vegetated; drops cloud, shadow, water, snow
S2_MIN_VALID_SHARE = 0.4  # a cell needs 40% clear fine pixels to report NDVI
S2_MAX_CLOUD = 60  # scene-level cloud cover ceiling (%)


def aligned_bbox(bbox: tuple[float, float, float, float]) -> tuple[float, float, float, float]:
    """Snap a bbox outward to the cell grid so fine pixels tile cells exactly."""
    x0, y0, x1, y1 = bbox
    return (np.floor(x0 / CELL_DEG) * CELL_DEG, np.floor(y0 / CELL_DEG) * CELL_DEG,
            np.ceil(x1 / CELL_DEG) * CELL_DEG, np.ceil(y1 / CELL_DEG) * CELL_DEG)


def _catalog() -> pystac_client.Client:
    return pystac_client.Client.open(STAC, modifier=pc.sign_inplace)


def _coarsen_to_cells(arr: np.ndarray, valid: np.ndarray, lat: np.ndarray, lon: np.ndarray,
                      min_share: float) -> pd.DataFrame:
    """Average `arr` over valid fine pixels in each cell; drop cells below min_share valid."""
    ny, nx = (arr.shape[0] // FACTOR) * FACTOR, (arr.shape[1] // FACTOR) * FACTOR
    a = np.where(valid, arr, 0.0)[:ny, :nx].reshape(ny // FACTOR, FACTOR, nx // FACTOR, FACTOR)
    v = valid[:ny, :nx].reshape(ny // FACTOR, FACTOR, nx // FACTOR, FACTOR)
    cnt = v.sum(axis=(1, 3))
    mean = np.divide(a.sum(axis=(1, 3)), cnt, out=np.full(cnt.shape, np.nan), where=cnt > 0)
    share = cnt / (FACTOR * FACTOR)
    clat = lat[:ny].reshape(-1, FACTOR).mean(axis=1)
    clon = lon[:nx].reshape(-1, FACTOR).mean(axis=1)
    LON, LAT = np.meshgrid(clon, clat)
    keep = share >= min_share
    return pd.DataFrame({"ix": np.floor(LON[keep] / CELL_DEG).astype(int),
                         "iy": np.floor(LAT[keep] / CELL_DEG).astype(int), "value": mean[keep]})


def sentinel2_ndvi(bbox, start: dt.date, end: dt.date) -> pd.DataFrame:
    """Cell-level NDVI for every clear-enough Sentinel-2 day in [start, end]."""
    bbox = aligned_bbox(bbox)
    items = list(_catalog().search(collections=["sentinel-2-l2a"], bbox=bbox,
                                   datetime=f"{start}/{end}", query={"eo:cloud_cover": {"lt": S2_MAX_CLOUD}}).items())
    if not items:
        return pd.DataFrame(columns=["ix", "iy", "date", "ndvi"])
    ds = load(items, bands=["B04", "B08", "SCL"], bbox=bbox, crs="EPSG:4326", resolution=FINE_DEG,
              groupby="solar_day", resampling={"SCL": "nearest", "*": "average"}, fail_on_error=False)
    baseline_by_day = {}
    for it in items:
        day = pd.Timestamp(it.datetime).tz_localize(None).normalize()
        baseline_by_day[day] = str(it.properties.get("s2:processing_baseline", "00.00"))
    lat, lon = ds.latitude.values, ds.longitude.values
    frames = []
    for t in range(ds.sizes["time"]):
        day = pd.Timestamp(ds.time.values[t]).normalize()
        red = ds.B04.values[t].astype("float32")
        nir = ds.B08.values[t].astype("float32")
        scl = ds.SCL.values[t]
        if baseline_by_day.get(day, "00.00") >= "04.00":  # radiometric offset introduced Jan 2022
            red, nir = np.clip(red - 1000, 0, None), np.clip(nir - 1000, 0, None)
        valid = np.isin(scl, S2_VALID_SCL) & ((red + nir) > 0)
        ndvi = np.divide(nir - red, nir + red, out=np.zeros_like(red), where=(red + nir) > 0)
        df = _coarsen_to_cells(ndvi, valid, lat, lon, S2_MIN_VALID_SHARE)
        if len(df):
            frames.append(df.rename(columns={"value": "ndvi"}).assign(date=day))
    return pd.concat(frames, ignore_index=True) if frames else pd.DataFrame(columns=["ix", "iy", "date", "ndvi"])


def sentinel1_backscatter(bbox, start: dt.date, end: dt.date) -> pd.DataFrame:
    """Cell-level VH and VV backscatter (dB) for every Sentinel-1 RTC day in [start, end]."""
    bbox = aligned_bbox(bbox)
    items = list(_catalog().search(collections=["sentinel-1-rtc"], bbox=bbox, datetime=f"{start}/{end}").items())
    items = [i for i in items if {"vh", "vv"} <= set(i.assets)]
    for it in items:  # Sentinel-1D items tag VH as ["data", "overview"]; odc-stac skips "overview" assets
        it.assets["vh"].roles = ["data"]
        it.assets["vv"].roles = ["data"]
    if not items:
        return pd.DataFrame(columns=["ix", "iy", "date", "vh_db", "vv_db"])
    ds = load(items, bands=["vh", "vv"], bbox=bbox, crs="EPSG:4326", resolution=FINE_DEG,
              groupby="solar_day", resampling="average", fail_on_error=False)
    lat, lon = ds.latitude.values, ds.longitude.values
    frames = []
    for t in range(ds.sizes["time"]):
        day = pd.Timestamp(ds.time.values[t]).normalize()
        vh, vv = ds.vh.values[t].astype("float32"), ds.vv.values[t].astype("float32")
        valid = (vh > 0) & (vv > 0) & np.isfinite(vh) & np.isfinite(vv)
        dvh = _coarsen_to_cells(10 * np.log10(np.where(valid, vh, 1)), valid, lat, lon, 0.5)
        dvv = _coarsen_to_cells(10 * np.log10(np.where(valid, vv, 1)), valid, lat, lon, 0.5)
        if len(dvh):
            frames.append(dvh.rename(columns={"value": "vh_db"}).merge(
                dvv.rename(columns={"value": "vv_db"}), on=["ix", "iy"]).assign(date=day))
    return pd.concat(frames, ignore_index=True) if frames else pd.DataFrame(columns=["ix", "iy", "date", "vh_db", "vv_db"])


def cached(path: Path, fn, *args) -> pd.DataFrame:
    """Run fn(*args) once and cache the result at `path` (checkpoint/resume)."""
    if path.exists():
        return pd.read_parquet(path)
    t0 = time.time()
    df = fn(*args)
    path.parent.mkdir(parents=True, exist_ok=True)
    df.to_parquet(path, index=False)
    print(f"  cached {path.name}: {len(df)} rows in {time.time() - t0:.0f}s", flush=True)
    return df


WORLDCOVER_CROPLAND = 40  # ESA WorldCover class "Cropland"


def worldcover_cropland(bbox) -> pd.DataFrame:
    """Share of each cell classed as cropland in ESA WorldCover (10 m, 2021)."""
    bbox = aligned_bbox(bbox)
    items = list(_catalog().search(collections=["esa-worldcover"], bbox=bbox).items())
    items = [i for i in items if "2021" in str(i.properties.get("esa_worldcover:product_version", i.id))] or items
    ds = load(items, bands=["map"], bbox=bbox, crs="EPSG:4326", resolution=FINE_DEG,
              resampling="mode", fail_on_error=False)
    m = ds["map"].values[0]
    crop = (m == WORLDCOVER_CROPLAND).astype("float32")
    valid = m > 0
    df = _coarsen_to_cells(crop, valid, ds.latitude.values, ds.longitude.values, 0.5)
    return df.rename(columns={"value": "cropland"})
