"""Score the frozen model on the 2026 season so far, on dates whose 10-day outcome is already observed.

Not part of the pre-registered bar (that is the 2025 test). This is an out-of-time sanity check.
  .venv/bin/python -m scripts.live_check
"""

import json

import lightgbm as lgb
import pandas as pd

from paraligrid.constants import HORIZON_DAYS
from paraligrid.dataset import ROOT, load_events
from paraligrid.eval.metrics import classification_report
from paraligrid.features.build import FEATURES
from paraligrid.labels import label_future_fire
from paraligrid.regions import TRAIN_REGIONS

if __name__ == "__main__":
    fires = pd.read_parquet(ROOT / "data" / "interim" / "fires.parquet")
    last_fire = pd.to_datetime(fires["acq_date"]).max()
    events = load_events(ROOT / "data" / "interim" / "fires.parquet")
    booster = lgb.Booster(model_file=str(ROOT / "results" / "model.txt"))
    frames = []
    for r in TRAIN_REGIONS:
        df = pd.read_parquet(ROOT / "data" / "interim" / "datasets" / f"{r}_2026_live.parquet")
        df = df[df["date"] + pd.Timedelta(days=HORIZON_DAYS) <= last_fire].copy()
        df["y"] = label_future_fire(df, events, HORIZON_DAYS)
        df["p"] = booster.predict(df[FEATURES], num_iteration=booster.best_iteration)
        frames.append(df)
    df = pd.concat(frames, ignore_index=True)
    out = {"fires_observed_until": str(last_fire.date()), "dates": [str(df["date"].min().date()), str(df["date"].max().date())],
           **{name: classification_report(df, col) for name, col in [("model", "p"), ("climatology", "clim_rate"), ("persistence", "nbr_fires")]}}
    (ROOT / "results" / "live_2026.json").write_text(json.dumps(out, indent=1))
    print(json.dumps(out, indent=1))
