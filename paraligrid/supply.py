"""Straw tonnage estimates. Every factor is sourced in research/FACTS.md and labelled as an estimate."""

from __future__ import annotations

import numpy as np

from paraligrid.constants import CELL_DEG, COLLECTABLE_FRACTION, PADDY_RPR

# MP rice yield 2024-25: 2,345 kg/ha (RBI Handbook of Statistics on Indian States 2024-25, Table 80).
MP_RICE_YIELD_T_PER_HA = 2.345
# CBG output per tonne of paddy straw: ~110 kg (FACTS.md row 17, Sangrur plant and PEDA figures).
CBG_KG_PER_T_STRAW = 110.0


def cell_area_ha(lat: np.ndarray) -> np.ndarray:
    """Area of a CELL_DEG square at latitude `lat`, in hectares."""
    km = CELL_DEG * 111.0
    return km * km * np.cos(np.radians(lat)) * 100.0


def collectable_straw_t(lat: np.ndarray, cropland: np.ndarray) -> np.ndarray:
    """Collectable paddy straw (t) if the cell's cropland is harvested paddy: area x yield x RPR x collectable."""
    return cell_area_ha(lat) * cropland * MP_RICE_YIELD_T_PER_HA * PADDY_RPR * COLLECTABLE_FRACTION
