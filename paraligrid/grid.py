"""Grid cells and plant catchments.

A cell is a CELL_DEG x CELL_DEG square identified by integer (ix, iy) indices.
A catchment is every cell whose centre lies within CATCHMENT_KM of a plant.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd

from paraligrid.constants import CATCHMENT_KM, CELL_DEG

EARTH_KM = 6371.0


@dataclass(frozen=True)
class Plant:
    """A compressed biogas plant: the buyer whose catchment we watch."""

    id: str
    name: str
    lat: float
    lon: float


def cell_index(lat: np.ndarray, lon: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Map coordinates to integer cell indices (floor division by CELL_DEG)."""
    return np.floor(np.asarray(lon) / CELL_DEG).astype(int), np.floor(np.asarray(lat) / CELL_DEG).astype(int)


def cell_centre(ix: np.ndarray, iy: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Return (lat, lon) of cell centres."""
    return (np.asarray(iy) + 0.5) * CELL_DEG, (np.asarray(ix) + 0.5) * CELL_DEG


def haversine_km(lat1, lon1, lat2, lon2) -> np.ndarray:
    """Great-circle distance in km (vectorised)."""
    p1, p2 = np.radians(lat1), np.radians(lat2)
    dp, dl = p2 - p1, np.radians(np.asarray(lon2) - np.asarray(lon1))
    a = np.sin(dp / 2) ** 2 + np.cos(p1) * np.cos(p2) * np.sin(dl / 2) ** 2
    return 2 * EARTH_KM * np.arcsin(np.sqrt(a))


def catchment_cells(plant: Plant, radius_km: float = CATCHMENT_KM) -> pd.DataFrame:
    """All cells within radius_km of the plant, with centre coords and distance."""
    dlat = radius_km / 111.0
    dlon = radius_km / (111.0 * np.cos(np.radians(plant.lat)))
    ix0, iy0 = cell_index(plant.lat - dlat, plant.lon - dlon)
    ix1, iy1 = cell_index(plant.lat + dlat, plant.lon + dlon)
    ix, iy = np.meshgrid(np.arange(ix0, ix1 + 1), np.arange(iy0, iy1 + 1))
    ix, iy = ix.ravel(), iy.ravel()
    lat, lon = cell_centre(ix, iy)
    dist = haversine_km(plant.lat, plant.lon, lat, lon)
    keep = dist <= radius_km
    return pd.DataFrame({"ix": ix[keep], "iy": iy[keep], "lat": lat[keep], "lon": lon[keep],
                         "dist_km": dist[keep], "plant_id": plant.id})
