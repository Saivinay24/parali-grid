"""Cropland share per cell for every region (ESA WorldCover), cached per region."""

from pathlib import Path

from paraligrid.ingest.imagery import cached, worldcover_cropland
from paraligrid.regions import all_regions
from scripts.pull_imagery import bbox_for

OUT = Path(__file__).resolve().parents[1] / "data" / "interim" / "imagery"

if __name__ == "__main__":
    for rid in all_regions():
        cached(OUT / f"{rid}_cropland.parquet", worldcover_cropland, bbox_for(rid))
        print(rid, "ok", flush=True)
