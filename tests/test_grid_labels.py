"""Unit tests for cells, catchments, labels and fire-history signals."""

import numpy as np
import pandas as pd

from paraligrid.constants import CELL_DEG
from paraligrid.grid import Plant, catchment_cells, cell_centre, cell_index, haversine_km
from paraligrid.labels import climatology_rate, fire_cell_days, label_future_fire, neighbour_recent_fires


def test_cell_index_round_trip():
    ix, iy = cell_index(np.array([25.555]), np.array([76.705]))
    lat, lon = cell_centre(ix, iy)
    assert abs(lat[0] - 25.555) <= CELL_DEG / 2 and abs(lon[0] - 76.705) <= CELL_DEG / 2


def test_haversine_one_degree_latitude():
    assert abs(haversine_km(25.0, 77.0, 26.0, 77.0) - 111.2) < 0.5


def test_catchment_is_a_disc_of_the_right_size():
    cells = catchment_cells(Plant("p", "P", 25.0, 77.0), radius_km=50)
    assert cells["dist_km"].max() <= 50
    area_km2 = len(cells) * (CELL_DEG * 111.0) * (CELL_DEG * 111.0 * np.cos(np.radians(25.0)))
    assert abs(area_km2 - np.pi * 50**2) / (np.pi * 50**2) < 0.03


def _events(rows):
    return pd.DataFrame(rows, columns=["ix", "iy", "date"]).assign(date=lambda d: pd.to_datetime(d["date"]))


def test_fire_cell_days_dedupes_same_cell_same_day():
    fires = pd.DataFrame({"latitude": [25.551, 25.552, 25.70], "longitude": [76.701, 76.702, 76.70],
                          "acq_date": ["2025-11-01"] * 3})
    ev = fire_cell_days(fires)
    assert len(ev) == 2 and ev["n"].max() == 2


def test_label_is_strictly_future_and_within_horizon():
    ev = _events([(1, 1, "2025-11-10")])
    s = _events([(1, 1, "2025-11-10"), (1, 1, "2025-11-05"), (1, 1, "2025-10-30"), (2, 2, "2025-11-05")])
    y = label_future_fire(s, ev, horizon=10)
    # same day is not future (no leakage); 5 days before is positive; 11 days before is outside; other cell negative
    assert y.tolist() == [0, 1, 0, 0]


def test_neighbour_fires_only_counts_past_window():
    ev = _events([(10, 10, "2025-11-01"), (10, 11, "2025-11-03"), (10, 10, "2025-11-09")])
    s = _events([(10, 10, "2025-11-04")])
    assert neighbour_recent_fires(s, ev, km=2, lookback=5)[0] == 2


def test_climatology_uses_only_given_years():
    ev = _events([(1, 1, "2023-11-06"), (1, 1, "2024-11-06"), (1, 1, "2025-11-06")])
    s = _events([(1, 1, "2025-11-01")])
    assert climatology_rate(s, ev, [2023, 2024])[0] == 1.0
    assert climatology_rate(s, ev, [2022, 2023])[0] == 0.5
