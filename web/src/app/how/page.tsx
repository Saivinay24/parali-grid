import Link from "next/link";

const STEPS = [
  ["Satellites pass", "Sentinel-1 radar sees through cloud and smoke and picks up the change when a field is cut. Sentinel-2 sees the crop green up and dry down. NASA's VIIRS sensors log every fire."],
  ["Every field cell gets signals", "Madhya Pradesh is split into 1 km cells. Cropland cells inside a plant's catchment get 16 signals per pass, built only from data up to that day."],
  ["The model scores straw", "A gradient-boosted model, trained on the 2021 to 2023 seasons, scores how likely each cell holds cut straw that will be burned in the next 10 days."],
  ["Tonnes and routes", "Scores times the cell's straw estimate give tonnes in the catchment. Crews are routed richest field first, nearest next, against the plant's daily need."],
];

const SIGNALS = [
  ["Crop greenness (NDVI)", "latest value, season peak, drop from peak, 16-day slope, days since peak"],
  ["Radar backscatter (VH, VV)", "latest value, 12-day change, season peak, drop from peak"],
  ["Fire context", "fires within 5 km in the last 5 days, fires already in this cell this season"],
  ["History", "how often this cell burned on this date in earlier years, day of the season"],
];

export default function How() {
  return (
    <main className="mx-auto w-full max-w-5xl px-5 py-10">
      <h1 className="display text-4xl sm:text-5xl">How it works</h1>
      <p className="mt-4 max-w-2xl text-lg leading-relaxed text-ink-2">No sensors in the field and no app for farmers. Free satellites already pass over every field in India every few days.</p>

      <ol className="mt-10 grid gap-px border border-rule bg-rule md:grid-cols-4">
        {STEPS.map(([t, d], i) => (
          <li key={t} className="bg-chalk p-5">
            <div className="display text-3xl text-straw-deep">{i + 1}</div>
            <h2 className="mt-2 font-bold">{t}</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-2">{d}</p>
          </li>
        ))}
      </ol>

      <section className="mt-14 grid gap-10 md:grid-cols-2">
        <div>
          <h2 className="text-xl font-bold">The signals per cell</h2>
          <dl className="mt-3 divide-y divide-rule border-y border-rule text-sm">
            {SIGNALS.map(([k, v]) => (
              <div key={k} className="py-3">
                <dt className="font-semibold">{k}</dt>
                <dd className="text-ink-2">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div>
          <h2 className="text-xl font-bold">How the tonnes are estimated</h2>
          <p className="mt-3 text-sm leading-relaxed text-ink-2">
            Cell area times its cropland share times Madhya Pradesh&apos;s rice yield (2,345 kg per hectare, 2024-25) times 1.5 tonnes of
            straw per tonne of grain times 60% collectable. It assumes a flagged cell is harvested paddy. A crop-type map is the next
            step to sharpen it.
          </p>
          <h2 className="mt-8 text-xl font-bold">What it cannot do</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-ink-2">
            <li>Predict one farmer&apos;s harvest day. That depends on mandi prices, harvesters and labour.</li>
            <li>See every fire. Fires lit in the evening, after the daytime pass, are undercounted in the labels.</li>
            <li>Route on roads yet. Crew distances are straight lines.</li>
          </ul>
        </div>
      </section>

      <section className="mt-14">
        <h2 className="text-xl font-bold">Any plant, anywhere in the state</h2>
        <p className="mt-3 text-sm leading-relaxed text-ink-2">
          This season every cropland cell in Madhya Pradesh is scored, about 3 lakh square kilometres in 54 tiles. That is why a plant
          that does not exist yet can be placed on the map and get its catchment at once. Filling a whole season took under an hour
          of downloading the first time; after that each new satellite pass adds only a few scenes, so the map refreshes in minutes.
          The scores agree with the dedicated plant runs on 99.9% of flagged fields.
        </p>
      </section>

      <section className="mt-14">
        <h2 className="text-xl font-bold">Data</h2>
        <p className="mt-3 text-sm leading-relaxed text-ink-2">
          NASA FIRMS VIIRS active fires (418,615 detections over the state, 2014 to 2026). Copernicus Sentinel-1 RTC and Sentinel-2 L2A
          through Microsoft Planetary Computer. ESA WorldCover 2021 cropland. Basemap: Sentinel-2 cloudless 2020 by EOX (CC BY-NC-SA
          4.0). Plant locations are approximate town centres from public announcements.
        </p>
      </section>

      <div className="mt-12 flex flex-wrap gap-3">
        <Link href="/accuracy" className="bg-ink px-5 py-3 font-semibold text-chalk hover:bg-ink-2">See how accurate it is</Link>
        <Link href="/replay" className="border border-ink px-5 py-3 font-semibold hover:bg-chalk-2">Replay the 2025 season</Link>
      </div>
    </main>
  );
}
