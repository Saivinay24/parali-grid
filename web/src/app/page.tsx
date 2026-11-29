import Link from "next/link";
import StateMap from "@/components/StateMap";
import { loadRegions, loadResults } from "@/lib/data";

export default async function Home() {
  const [{ regions }, results] = await Promise.all([loadRegions(), loadResults()]);
  const plants = regions.filter((r) => r.kind === "plant");
  const t1 = results.task1_straw_lying_now;
  const lift = results.task1_ap_lift_vs_best_baseline;

  return (
    <main>
      <section className="mx-auto grid max-w-7xl gap-8 px-5 pt-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:pt-16">
        <div className="flex flex-col justify-center">
          <h1 className="display text-4xl sm:text-5xl lg:text-6xl text-balance">
            India&apos;s biogas plants run half empty while the fields around them burn.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-2">
            Compressed biogas plants run at 20 to 60% of capacity, and the regulator names feedstock as the first reason.
            Every autumn the straw they need is set on fire within trucking distance. Parali Grid reads satellites on
            every pass and tells a plant where paddy straw is lying right now, and how much is coming to its 50 km
            catchment in the weeks ahead.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/plant/bhopal" className="bg-ink px-5 py-3 font-semibold text-chalk hover:bg-ink-2">
              Open the Bhopal plant view
            </Link>
            <Link href="/proof" className="border border-ink px-5 py-3 font-semibold hover:bg-chalk-2">
              See how accurate it is
            </Link>
          </div>
        </div>
        <div className="h-[440px] border border-rule sm:h-[540px]">
          <StateMap plants={plants.map(({ id, name, lat, lon, status }) => ({ id, name, lat, lon, status }))} />
        </div>
      </section>

      <section className="mx-auto mt-16 max-w-7xl px-5">
        <dl className="grid gap-px border border-rule bg-rule sm:grid-cols-3">
          {[
            ["217", "CBG plants working in India in July 2026, against a target of 5,000.", "Lok Sabha, Aug 2026"],
            ["33,028", "stubble fires seen by satellite across six states in the 2025 season. 17,067 were in Madhya Pradesh.", "CREAMS via Down To Earth"],
            [`${lift.toFixed(2)}x`, `better than the best simple baseline at finding straw about to be burned, on a season the model never saw (2025).`, "Our held-out test"],
          ].map(([n, label, src]) => (
            <div key={n} className="bg-chalk p-6">
              <dt className="display text-4xl">{n}</dt>
              <dd className="mt-3 text-ink-2 leading-snug">{label}</dd>
              <dd className="mt-2 text-xs text-muted">{src}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mx-auto mt-20 grid max-w-7xl gap-10 px-5 lg:grid-cols-3">
        <h2 className="display text-3xl lg:col-span-1">What a plant manager gets</h2>
        <ol className="grid gap-8 sm:grid-cols-3 lg:col-span-2">
          {[
            ["Straw lying now", "Every 1 km field cell in the catchment, scored for how likely it holds cut straw that will be burned within 10 days. Radar sees through cloud and smoke."],
            ["Supply outlook", "Expected tonnes of straw in the catchment, date by date across the season, so baler crews and storage are booked before the peak, not after."],
            ["Baler dispatch", "A daily route for each baling crew, highest expected tonnes first, nearest next. The field gets cleared, the plant gets fed, nothing burns."],
          ].map(([t, d], i) => (
            <li key={t}>
              <div className="condensed text-sm text-muted">Step {i + 1}</div>
              <h3 className="mt-1 text-xl font-bold">{t}</h3>
              <p className="mt-2 text-ink-2 leading-relaxed">{d}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="plants" className="mx-auto mt-20 max-w-7xl px-5">
        <h2 className="display text-3xl">Madhya Pradesh plants</h2>
        <p className="mt-3 max-w-2xl text-ink-2">
          Five plants announced or running in the state. Pick one to see its catchment through the 2025 season and today.
        </p>
        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-ink text-muted">
              <tr>
                <th className="py-2 font-medium">Plant</th>
                <th className="py-2 font-medium">Status</th>
                <th className="py-2 text-right font-medium">Straw needed per day</th>
                <th className="py-2 text-right font-medium">Fire cell-days in catchment, 2025</th>
                <th className="py-2 text-right font-medium">Model precision on top 1%</th>
              </tr>
            </thead>
            <tbody>
              {plants.map((p) => {
                const s = p.seasons["2025"];
                return (
                  <tr key={p.id} className="border-b border-rule">
                    <td className="py-3">
                      {s ? (
                        <Link href={`/plant/${p.id}`} className="font-semibold underline decoration-straw decoration-2 underline-offset-4">{p.name}</Link>
                      ) : (
                        <span className="font-semibold">{p.name}</span>
                      )}
                    </td>
                    <td className="py-3 capitalize text-ink-2">{p.status}</td>
                    <td className="py-3 text-right">{p.feed_tpd ? `${p.feed_tpd} t` : "Not announced"}</td>
                    <td className="py-3 text-right">{s ? s.fire_cell_days.toLocaleString("en-IN") : "No data yet"}</td>
                    <td className="py-3 text-right">{s?.eval ? `${Math.round(s.eval.precision_at_1pct * 100)}%` : "n/a"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-muted">
          Held-out 2025 test across six training regions: AUROC {t1.model.auroc.toFixed(3)}, average precision{" "}
          {t1.model.ap.toFixed(3)} against {Math.max(t1.climatology.ap, t1.persistence.ap).toFixed(3)} for the best baseline.
        </p>
      </section>

      <section className="mx-auto mt-20 max-w-7xl px-5">
        <h2 className="display text-3xl">From one state to India&apos;s biomass grid</h2>
        <p className="mt-4 max-w-3xl text-lg leading-relaxed text-ink-2">
          The government wants 5,000 CBG plants and is paying Rs 564.75 crore for baling machinery to feed them. Each
          one needs a steady stream of straw from fields it cannot see. Parali Grid needs no sensors and no farmer app:
          free satellites already pass over every field in India every few days. The same model that runs for Bhopal
          runs for Sangrur, Karnal or Raipur by changing one coordinate. By 2036 every plant, baler crew and
          aggregator works from one shared map of where the biomass is.
        </p>
      </section>
    </main>
  );
}
