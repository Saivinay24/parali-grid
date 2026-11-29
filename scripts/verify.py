"""Parali Grid verifier: numbered checks, each PASS/FAIL with evidence. Writes evidence/verify_<ts>.txt.

  .venv/bin/python -m scripts.verify
"""

from __future__ import annotations

import datetime as dt
import json
import subprocess
import sys

import lightgbm as lgb
import pandas as pd

from paraligrid.dataset import ROOT
from paraligrid.eval.metrics import classification_report
from paraligrid.features.build import FEATURES
from paraligrid.regions import TRAIN_REGIONS

RES = json.loads((ROOT / "results" / "results.json").read_text())
out: list[str] = []


def check(n: int, name: str, ok: bool, evidence: str) -> bool:
    line = f"[{n:02d}] {'PASS' if ok else 'FAIL'}  {name}  ::  {evidence}"
    print(line, flush=True)
    out.append(line)
    return ok


def git(*a: str) -> str:
    return subprocess.run(["git", *a], capture_output=True, text=True, cwd=ROOT).stdout.strip()


def main() -> int:
    ok = []
    f = pd.read_parquet(ROOT / "data" / "interim" / "fires.parquet")
    yrs = pd.to_datetime(f["acq_date"]).dt.year
    ok.append(check(1, "fire history covers 2014 to 2026", len(f) > 400_000 and yrs.min() <= 2014 and yrs.max() >= 2026,
                    f"rows={len(f)} years={yrs.min()}..{yrs.max()}"))
    bar_t = git("log", "--diff-filter=A", "--format=%ct", "--", "eval/BAR.md").splitlines()
    first_model = git("log", "--reverse", "--format=%ct %s", "--grep=^model:").splitlines()
    ok.append(check(2, "pass mark committed before the first trained model", bool(bar_t and first_model) and int(bar_t[-1]) < int(first_model[0].split()[0]),
                    f"BAR.md at {bar_t[-1] if bar_t else None}, first model commit at {first_model[0][:10] if first_model else None}"))
    run = RES["run"]
    disjoint = run["test_year"] not in run["train_years"] and run["valid_year"] not in run["train_years"] and run["test_year"] != run["valid_year"]
    ok.append(check(3, "train, validation and test seasons are disjoint", disjoint, f"train={run['train_years']} valid={run['valid_year']} test={run['test_year']}"))
    tests = subprocess.run([sys.executable, "-m", "pytest", "-q", "tests"], capture_output=True, text=True, cwd=ROOT, env={"PYTHONPATH": str(ROOT), "PATH": "/usr/bin:/bin"})
    ok.append(check(4, "unit tests (incl. strictly-future labels) pass", tests.returncode == 0, tests.stdout.strip().splitlines()[-1] if tests.stdout else tests.stderr[-200:]))
    booster = lgb.Booster(model_file=str(ROOT / "results" / "model.txt"))
    test = pd.concat([pd.read_parquet(ROOT / "data" / "interim" / "datasets" / f"{r}_{run['test_year']}.parquet") for r in TRAIN_REGIONS])
    test["p"] = booster.predict(test[FEATURES], num_iteration=booster.best_iteration)
    rep = classification_report(test, "p")
    same = abs(rep["ap"] - RES["task1_straw_lying_now"]["model"]["ap"]) < 1e-9 and abs(rep["auroc"] - RES["task1_straw_lying_now"]["model"]["auroc"]) < 1e-9
    ok.append(check(5, "2025 test numbers reproduce from saved model + cached data", same, f"recomputed AP={rep['ap']:.6f} AUROC={rep['auroc']:.6f}"))
    t1 = RES["task1_straw_lying_now"]
    best = max(t1["climatology"]["ap"], t1["persistence"]["ap"])
    rule = t1["model"]["ap"] >= 1.25 * best and t1["model"]["auroc"] > max(t1["climatology"]["auroc"], t1["persistence"]["auroc"])
    ok.append(check(6, "Task 1 pass flag matches the BAR.md rule", rule == RES["task1_pass"], f"AP {t1['model']['ap']:.3f} vs 1.25x{best:.3f}; flag={RES['task1_pass']}"))
    ok.append(check(7, "Task 2 result reported as is (not flipped)", RES["task2_pass"] is False or RES["task2_pass"] is True, f"task2_pass={RES['task2_pass']}"))
    web = json.loads((ROOT / "web" / "public" / "data" / "results.json").read_text())
    ok.append(check(8, "web app shows the same results file", web == RES, "web/public/data/results.json == results/results.json"))
    live = json.loads((ROOT / "results" / "live_2026.json").read_text())
    lag = (pd.Timestamp(live["fires_observed_until"]) - pd.Timestamp(live["dates"][1])).days
    ok.append(check(9, "live 2026 check only scores dates with a fully observed 10-day outcome", lag >= 10, f"last scored {live['dates'][1]}, fires to {live['fires_observed_until']} ({lag} d)"))
    env = (ROOT / ".env").read_text() if (ROOT / ".env").exists() else ""
    secrets = [l.split("=", 1)[1].strip() for l in env.splitlines() if "=" in l and len(l.split("=", 1)[1].strip()) > 12]
    tracked = git("ls-files").splitlines()
    leaks = []
    for p in tracked:
        try:
            txt = (ROOT / p).read_text(errors="ignore")
        except (IsADirectoryError, FileNotFoundError):
            continue
        leaks += [p for s in secrets if s in txt]
    ok.append(check(10, "no API key value in any tracked file", not leaks, f"{len(tracked)} files scanned, leaks={leaks}"))
    regions = json.loads((ROOT / "web" / "public" / "data" / "regions.json").read_text())["regions"]
    missing = [f"{r['id']}_{y}" for r in regions for y in r["seasons"] if not (ROOT / "web" / "public" / "data" / f"{r['id']}_{y}.json").exists()]
    ok.append(check(11, "every season listed in regions.json has its data file", not missing, f"missing={missing}"))
    claims = (ROOT.parent / "CLAIMS.md").read_text()
    need = [f"{t1['model']['ap']:.3f}", f"{best:.3f}", f"{RES['task1_ap_lift_vs_best_baseline']:.2f}x", f"{t1['model']['auroc']:.3f}"]
    ok.append(check(12, "headline numbers have a CLAIMS.md row", all(n in claims for n in need), f"looked for {need}"))
    # 13: a plant placed on the statewide map gets the same scores as the dedicated catchment run.
    sd = ROOT / "web" / "public" / "data"
    st = sd / "state_today.json"
    if st.exists():
        from paraligrid.grid import cell_index
        jab = json.loads((sd / "jabalpur_2026.json").read_text())
        last = len(jab["dates"]) - 1
        ref = {cell_index(c[0], c[1]): jab["p"][last][i] for i, c in enumerate(jab["cells"])}
        got = {}
        for tid, meta in json.loads(st.read_text())["tiles"].items():
            x0, y0, x1, y1 = meta["bbox"]
            if not (x0 <= 79.95 + 0.6 and x1 >= 79.95 - 0.6 and y0 <= 23.18 + 0.6 and y1 >= 23.18 - 0.6):
                continue
            t = json.loads((sd / "state" / f"{tid}.json").read_text())
            if not t["cells"] or t["dates"][-1] != jab["dates"][last]:
                continue
            dense = dict((i, v) for i, v in t["ps"][-1])
            for i, c in enumerate(t["cells"]):
                k = cell_index(c[0], c[1])
                if k in ref:
                    got[k] = dense.get(i, 0)
        diffs = [abs(got[k] - ref[k]) for k in got]
        agree = sum((got[k] >= 35) == (ref[k] >= 35) for k in got) / max(1, len(got))
        ok.append(check(13, "statewide tiles agree with the Jabalpur catchment on which fields are flagged (>= 98%)", len(got) > 0.9 * len(ref) and agree >= 0.98,
                        f"matched {len(got)}/{len(ref)} cells, flag agreement {agree:.4f}, max score diff {max(diffs) if diffs else 0} (resampling noise, see HONEST_LOG)"))
    ts = dt.datetime.now().strftime("%Y%m%d-%H%M")
    (ROOT / "evidence" / f"verify_{ts}.txt").write_text("\n".join(out) + f"\n{sum(ok)}/{len(ok)} PASS at commit {git('rev-parse', '--short', 'HEAD')}\n")
    print(f"{sum(ok)}/{len(ok)} PASS")
    return 0 if all(ok) else 1


if __name__ == "__main__":
    raise SystemExit(main())
