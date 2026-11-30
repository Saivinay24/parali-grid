# Parali Grid

**Satellite intelligence that keeps India's compressed biogas plants fed with straw that would otherwise burn.**

India's CBG plants run at 20 to 60% of capacity, and the regulator names inconsistent feedstock as the first reason. Every October to December the paddy straw they need is set on fire within trucking distance. Parali Grid reads free satellites on every pass and tells a plant three things:

1. **Straw Lying Now**: which 1 km field cells in its 50 km catchment hold cut straw likely to be burned in the next 10 days.
2. **Supply Outlook**: expected tonnes in the catchment, date by date across the season.
3. **Baler plan**: where each baling crew should go over the next 10 days, against the plant's daily need.

Built for BUILD 2036 (TiE Global Summit 2026), Frontier 2: Climate and Clean Energy. Team davincible.

**Live: https://parali-grid.vercel.app** (pick a plant, or place a new one anywhere in Madhya Pradesh)

**Demo video (1:43): https://youtu.be/Tm9FKIL_rHQ**

| Page | What it is |
|---|---|
| [Plants](https://parali-grid.vercel.app/) | This season's straw map for all of Madhya Pradesh; pick a plant or place a new one |
| [Plant console](https://parali-grid.vercel.app/plant/jabalpur) | Inputs (date, daily need, crews, radius) to straw now, season outlook, baler plan and a downloadable dispatch sheet |
| [Season replay](https://parali-grid.vercel.app/replay) | The 2025 season, statewide and per catchment, flags against the fires that followed |
| [Accuracy](https://parali-grid.vercel.app/accuracy) | Held-out 2025 test and the live 2026 check |

## Results (held-out 2025 season, scored once)

The pass mark was committed in `eval/BAR.md` before any model was trained. Train 2021 to 2023, tune 2024, test 2025. Six Madhya Pradesh regions, every cropland cell, a prediction every 3 days, 674,664 predictions.

| Method | AUROC | Average precision | Hit rate, top 1% |
|---|---|---|---|
| **Parali Grid (LightGBM on Sentinel-1, Sentinel-2, fire history)** | **0.912** | **0.488** | **31.6%** |
| Climatology (how often this cell burned on this date before) | 0.793 | 0.284 | 25.6% |
| Persistence (fires within 5 km in the last 5 days) | 0.818 | 0.277 | 20.7% |

- Straw Lying Now: **1.72x** the best baseline's average precision. Bar was 1.25x and AUROC above both baselines. **Passed.**
- Supply Outlook: peak week right (median error 0 weeks vs 0.5), but weekly correlation 0.737 vs 0.746 for last year's curve. **Missed its bar**, reported as is.
- Live 2026 season (25 Sep to 18 Nov, outcomes observed): AP 0.443 vs 0.342 (1.30x), AUROC 0.894. Not part of the bar.

Source of every number: `results/results.json`, `results/live_2026.json`, and `../CLAIMS.md`.

## How it works

```
NASA FIRMS VIIRS fires (2014 to 2026) ─┐
Sentinel-1 RTC radar (VH, VV) ─────────┤   1 km grid, 50 km plant      16 features per cell     LightGBM        static JSON      Next.js + MapLibre
Sentinel-2 L2A optical (NDVI) ─────────┼─▶ catchments, cropland  ─────▶ per pass, only data ───▶ + 2 baselines ─▶ per region ───▶ plant view, replay,
ESA WorldCover cropland ───────────────┘   cells only                  up to that date          + verifier      and season       live fires, proof
```

- Label: a VIIRS fire detected in the cell within the next 10 days (strictly future; see `tests/`).
- Features: NDVI level, peak, drop and slope; radar VH/VV level, change and drop; days since peak; local fire activity; climatology; day of year.
- Tonnage (estimate): cell area x cropland share x MP rice yield 2,345 kg/ha (RBI 2024-25) x 1.5 t straw per t grain x 60% collectable.

## Run it

```bash
# engine (Python 3.12, uv)
uv sync
cp .env.example .env            # FIRMS_MAP_KEY from https://firms.modaps.eosdis.nasa.gov/api/map_key/
uv run python -m scripts.pull_fires
uv run python -m scripts.pull_cropland
uv run python -m scripts.pull_imagery bhopal 2021,2022,2023,2024,2025,2026   # per region
uv run python -m scripts.train_eval            # dev: 2024 validation only
uv run python -m scripts.train_eval --final    # the one 2025 test run
uv run python -m scripts.export_web && uv run python -m scripts.export_state_fires 2025
uv run python -m scripts.state_predict         # all of MP, 2026 (after scripts.pull_state)
uv run python -m scripts.verify                # 13 numbered checks

# web
cd web && npm install && npm run build && npm start
```

## Honest limits

- Labels are satellite fire detections; fires lit in the evening after the daytime pass are undercounted.
- Tonnage assumes a flagged cell is harvested paddy at the state average yield. A crop-type mask is the next step.
- It predicts where straw is in aggregate. It does not predict a single farmer's harvest date, which depends on mandi prices, harvester and labour availability.
- Plant locations are approximate town centres from public announcements.

## Data credits

NASA FIRMS (VIIRS 375 m active fire), Copernicus Sentinel-1 and Sentinel-2 via Microsoft Planetary Computer, ESA WorldCover 2021, Sentinel-2 cloudless basemap by EOX (CC BY-NC-SA 4.0).
