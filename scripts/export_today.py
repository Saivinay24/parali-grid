"""Compact 'straw lying now' snapshot for the home map: latest pass per plant catchment, plus season-so-far stats.

  .venv/bin/python -m scripts.export_today
"""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "web" / "public" / "data"
THRESHOLD = 35  # matches STRAW_NOW_THRESHOLD in web/src/lib/dispatch.ts (0.35)

if __name__ == "__main__":
    regions = json.loads((DATA / "regions.json").read_text())["regions"]
    cells, peak_cells, plants, dates = [], [], {}, set()
    for r in regions:
        if "2026" not in r["seasons"]:
            continue
        d = json.loads((DATA / f"{r['id']}_2026.json").read_text())
        last = len(d["dates"]) - 1
        dates.add(d["dates"][last])
        p = d["p"][last]
        hot = [i for i, v in enumerate(p) if v >= THRESHOLD]
        cells += [[d["cells"][i][0], d["cells"][i][1], p[i]] for i in hot]
        flagged_by_date = [sum(1 for v in row if v >= THRESHOLD) for row in d["p"]]
        peak = max(range(len(flagged_by_date)), key=lambda k: flagged_by_date[k])
        peak_cells += [[d["cells"][i][0], d["cells"][i][1], v] for i, v in enumerate(d["p"][peak]) if v >= THRESHOLD]
        plants[r["id"]] = {"date": d["dates"][last], "flagged": len(hot),
                           "tonnes": round(sum(d["cells"][i][3] for i in hot)),
                           "season_peak_flagged": flagged_by_date[peak], "season_peak_date": d["dates"][peak]}
    out = {"date": max(dates), "threshold": THRESHOLD / 100, "cells": cells, "peak_cells": peak_cells, "plants": plants}
    (DATA / "today.json").write_text(json.dumps(out, separators=(",", ":")))
    print(out["date"], len(cells), {k: (v["flagged"], v["season_peak_flagged"]) for k, v in plants.items()})
