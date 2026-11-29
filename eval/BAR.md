# Pre-registered evaluation bar

Written 2026-11-29 ~19:15 IST, **before any model has been trained and before any look at the 2025 test season.** Committed to git before the first test run; the commit hash is the proof. Nothing here changes after the test look. If a choice later looks wrong, it goes in HONEST_LOG.md, not into a re-run.

## Data split
- Train: 2021, 2022, 2023 seasons (imagery + fire features). Fire-history features may use 2014 onwards.
- Validation (early stopping and threshold choice only): 2024.
- **Test (held out, looked at once): 2025.**
- Live demo only, not scored: 2026.
- Regions: sheopur, narmadapuram, seoni, gwalior_datia, bhopal, jabalpur (50 km discs). Cropland cells only.

## Task 1: Straw Lying Now
- Unit: (cell, date), dates every 3 days from 25 Sep to 5 Dec.
- Label: a nominal/high-confidence VIIRS fire lands in the cell in (date, date + 10 days].
- Metrics on 2025: AUROC, average precision (AP), precision@K where K = 1% of a region's cells per date (what a plant's baler crews can act on in a day).
- Baselines: (a) **climatology**: the cell's share of 2014 to 2024 seasons with a fire in the same calendar window; (b) **persistence**: fire cell-days within 5 km in the last 5 days.
- **PASS bar:** model AP >= 1.25 x the better baseline's AP, AND model AUROC > both baselines, on the pooled 2025 test set. Per-region numbers are reported whatever they are.

## Task 2: Supply Outlook
- Unit: (region, week). Predicted = sum over cropland cells of P(straw lying now) at the week's first date. Actual = count of fire cell-days in that week.
- Metric on 2025: Pearson correlation of the weekly curve per region, and peak-week error (weeks).
- Baseline: the region's 2024 weekly curve (last year).
- **PASS bar:** mean correlation across regions above the last-year baseline's, AND median peak-week error <= the baseline's.

## Known limits, stated in advance
- Fire detections are a proxy for "straw on the field". Burning moved to evenings in parts of India, after the daytime satellite pass (iFOREST via Scroll, Dec 2025), so labels undercount. VIIRS night passes partly cover this. We report this limit next to every number.
- Tonnage on the outlook is an estimate (cropland area x paddy share x yield x residue ratio x collectable fraction), labelled as such; it is not scored.
