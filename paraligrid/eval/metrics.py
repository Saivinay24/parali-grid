"""Metrics used by the pre-registered bar (eval/BAR.md)."""

from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.metrics import average_precision_score, roc_auc_score

TOP_SHARE = 0.01  # precision@K with K = 1% of a region's cells per date


def precision_at_share(df: pd.DataFrame, score: str, share: float = TOP_SHARE) -> float:
    """Mean over (region, date) of the hit rate among the top `share` of cells by `score`."""
    vals = []
    for _, g in df.groupby(["region", "date"]):
        k = max(1, int(round(len(g) * share)))
        vals.append(g.nlargest(k, score)["y"].mean())
    return float(np.mean(vals)) if vals else float("nan")


def classification_report(df: pd.DataFrame, score: str) -> dict:
    """AUROC, AP and precision@1% for one score column."""
    y = df["y"].to_numpy()
    s = df[score].to_numpy()
    return {"auroc": float(roc_auc_score(y, s)), "ap": float(average_precision_score(y, s)),
            "precision_at_1pct": precision_at_share(df, score), "n": int(len(df)), "positives": int(y.sum())}


def weekly_curves(df: pd.DataFrame, score: str, actual_events: pd.DataFrame) -> pd.DataFrame:
    """Per (region, week): predicted straw = sum of scores on the week's first sample date; actual = fire cell-days."""
    d = df.assign(week=df["date"].dt.to_period("W-SUN"))
    first = d.groupby(["region", "week"])["date"].transform("min")
    pred = d[d["date"] == first].groupby(["region", "week"])[score].sum().rename("pred")
    a = actual_events.assign(week=actual_events["date"].dt.to_period("W-SUN"))
    act = a.groupby(["region", "week"]).size().rename("actual")
    out = pd.concat([pred, act], axis=1).fillna(0).reset_index()
    weeks = d["week"].unique()
    return out[out["week"].isin(weeks)]


def curve_scores(curves: pd.DataFrame, col: str) -> dict:
    """Mean Pearson correlation and median peak-week error of `col` vs actual across regions."""
    cors, peaks = [], []
    for _, g in curves.groupby("region"):
        g = g.sort_values("week")
        if g["actual"].std() > 0 and g[col].std() > 0:
            cors.append(float(np.corrcoef(g[col], g["actual"])[0, 1]))
        wk = list(g["week"])
        peaks.append(abs(wk.index(g.loc[g[col].idxmax(), "week"]) - wk.index(g.loc[g["actual"].idxmax(), "week"])))
    return {"mean_corr": float(np.mean(cors)) if cors else float("nan"),
            "median_peak_week_error": float(np.median(peaks)) if peaks else float("nan"),
            "regions": int(curves["region"].nunique())}
