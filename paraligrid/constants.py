"""Every tunable number in Parali Grid, each with the reason it has this value.

Constants change only through the evaluation harness (re-run on all training years);
the held-out test season is never used to choose them.
"""

# --- Geography -------------------------------------------------------------
# Madhya Pradesh bounding box (lon_min, lat_min, lon_max, lat_max), slightly padded
# so border catchments are complete.
MP_BBOX: tuple[float, float, float, float] = (74.0, 21.0, 82.9, 26.9)

# Grid cell size in degrees (~1.1 km at MP latitudes): village-scale dispatch,
# light enough to featurise a 50 km catchment (~7,800 cells) in seconds.
CELL_DEG: float = 0.01

# CBG plants source feedstock from roughly this radius (industry practice, FACTS.md).
CATCHMENT_KM: float = 50.0

# --- Season ----------------------------------------------------------------
# Kharif paddy harvest and residue-burning window in MP (month, day).
SEASON_START: tuple[int, int] = (9, 15)
SEASON_END: tuple[int, int] = (12, 15)

# Years with both VIIRS satellites (S-NPP and NOAA-20, NOAA-20 from Apr 2018).
TRAIN_YEARS: tuple[int, ...] = (2018, 2019, 2020, 2021, 2022, 2023)
VALID_YEAR: int = 2024  # early stopping only
TEST_YEAR: int = 2025  # held out: never used for tuning
LIVE_YEAR: int = 2026  # current season, near-real-time data

# --- Labels ----------------------------------------------------------------
# A cell-day is positive if a fire lands in the cell within this many days.
# Burning follows harvest within days, so a positive means straw is lying and at risk.
HORIZON_DAYS: int = 10

# VIIRS confidence classes kept: nominal and high. Low-confidence detections are
# dominated by false alarms (sun glint, hot surfaces).
FIRE_CONFIDENCE_KEEP: frozenset[str] = frozenset({"n", "h", "nominal", "high"})

# FIRMS area API: at most 5 days per request.
FIRMS_MAX_DAYS: int = 5

# --- Features --------------------------------------------------------------
# Neighbourhood used by the persistence baseline and the recent-fires feature (km).
NEIGHBOUR_KM: float = 5.0
NEIGHBOUR_LOOKBACK_DAYS: int = 5

# --- Straw supply estimate (values sourced in research/FACTS.md) -------------
# Residue-to-product ratio for paddy straw (tonnes of straw per tonne of grain).
PADDY_RPR: float = 1.5
# Share of straw that is practically collectable after field losses.
COLLECTABLE_FRACTION: float = 0.6

# --- Dispatch --------------------------------------------------------------
# Square baler output per machine per day (tonnes), conservative field figure.
BALER_TONNES_PER_DAY: float = 15.0

SEED: int = 2036
