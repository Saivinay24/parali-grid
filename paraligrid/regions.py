"""Regions we study: real MP biogas plants (the buyers) and burn-belt training regions.

Plant coordinates are approximate town or city centres, NOT plant gates (research/FACTS.md).
Capacities are stated only where a source was opened; see FACTS.md for each citation.
"""

from __future__ import annotations

from paraligrid.grid import Plant

# Real CBG plants in Madhya Pradesh that buy agri residue (FACTS.md, opened sources marked there).
PLANTS: list[dict] = [
    {"id": "bhopal", "name": "Reliance CBG, Bhopal (Adampur Chhawani)", "lat": 23.17, "lon": 77.52,
     "status": "operating", "feed_tpd": 260, "cbg_tpd": 22.5},
    {"id": "indore", "name": "Reliance CBG, Indore", "lat": 22.72, "lon": 75.86,
     "status": "operating", "feed_tpd": 260, "cbg_tpd": 22.5},
    {"id": "satna", "name": "Reliance CBG, Satna", "lat": 24.60, "lon": 80.83,
     "status": "operating", "feed_tpd": 260, "cbg_tpd": 22.5},
    {"id": "jabalpur", "name": "Reliance CBG, Jabalpur", "lat": 23.18, "lon": 79.95,
     "status": "in progress", "feed_tpd": 260, "cbg_tpd": 22.5},
    {"id": "rewa", "name": "IOC-GPS Renewables CBG, Rewa", "lat": 24.53, "lon": 81.30,
     "status": "under construction", "feed_tpd": 128, "cbg_tpd": 15},
    {"id": "balaghat", "name": "Reliance CBG, Balaghat", "lat": 21.81, "lon": 80.18,
     "status": "under development", "feed_tpd": None, "cbg_tpd": None},
]

# Burn-belt regions (no plant yet): where MP's straw actually burns (DTE, MPPCB 2024 to 2026).
BURN_BELT: list[dict] = [
    {"id": "sheopur", "name": "Sheopur", "lat": 25.67, "lon": 76.70},
    {"id": "narmadapuram", "name": "Narmadapuram (Hoshangabad)", "lat": 22.75, "lon": 77.72},
    {"id": "seoni", "name": "Seoni", "lat": 22.09, "lon": 79.55},
    {"id": "gwalior_datia", "name": "Gwalior and Datia", "lat": 25.98, "lon": 78.30},
]

# Regions whose imagery trains the model (train 2021 to 2023, early-stop 2024, test 2025).
TRAIN_REGIONS = ["sheopur", "narmadapuram", "seoni", "gwalior_datia", "bhopal", "jabalpur"]
IMAGERY_YEARS = [2021, 2022, 2023, 2024, 2025, 2026]
DEMO_ONLY_REGIONS = ["indore", "satna", "rewa", "balaghat"]
DEMO_YEARS = [2025, 2026]


def all_regions() -> dict[str, Plant]:
    """Every region as a Plant-shaped centre (plants and burn-belt centres)."""
    return {r["id"]: Plant(r["id"], r["name"], r["lat"], r["lon"]) for r in PLANTS + BURN_BELT}
