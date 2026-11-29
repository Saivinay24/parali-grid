import Link from "next/link";
import { loadResults } from "@/lib/data";

export default async function Why() {
  const r = await loadResults();
  return (
    <main className="mx-auto w-full max-w-5xl px-5 py-10">
      <h1 className="display text-4xl sm:text-5xl text-balance">India&apos;s biogas plants run half empty while the fields around them burn.</h1>

      <div className="mt-10 grid gap-10 md:grid-cols-2">
        <section>
          <h2 className="text-xl font-bold">The problem</h2>
          <p className="mt-3 leading-relaxed text-ink-2">
            Compressed biogas plants turn crop straw into fuel. India had 217 of them working in July 2026, against a target of
            5,000, and they run at 20 to 60% of capacity. The regulator names inconsistent feedstock as the first reason.
          </p>
          <p className="mt-3 leading-relaxed text-ink-2">
            At the same time, satellites counted 33,028 stubble fires across six states in the 2025 season, 17,067 of them in
            Madhya Pradesh. The straw exists. Plants just cannot see where it is, or when, until it is already smoke.
          </p>
        </section>
        <section>
          <h2 className="text-xl font-bold">Why it stays unsolved</h2>
          <p className="mt-3 leading-relaxed text-ink-2">
            Harvest dates depend on mandi prices, harvester and labour availability, so no one can promise a farmer&apos;s date.
            Fire dashboards count fires after the straw is gone. Residue atlases are static. A procurement team ends up driving
            village to village, asking.
          </p>
          <p className="mt-3 leading-relaxed text-ink-2">
            Parali Grid does not guess one farmer&apos;s day. It reads what the fields look like from space on every pass, across
            the whole catchment, and turns that into a supply plan.
          </p>
        </section>
      </div>

      <section className="mt-14">
        <h2 className="text-xl font-bold">What a plant gets</h2>
        <div className="mt-4 grid gap-px border border-rule bg-rule sm:grid-cols-3">
          {[
            ["A plant console", "Its own catchment, refreshed every satellite pass: which fields hold straw now, and how many tonnes against its daily need."],
            ["A daily dispatch sheet", "Field-by-field routes for its baler crews for the next 10 days, with coordinates and map links to send to crew leads."],
            ["A season outlook", "How much straw is coming and when the peak lands, so crews, storage and aggregator contracts are booked in time."],
          ].map(([t, d]) => (
            <div key={t} className="bg-chalk p-5">
              <h3 className="font-bold">{t}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-2">{d}</p>
            </div>
          ))}
        </div>
        <p className="mt-4 max-w-3xl leading-relaxed text-ink-2">
          We run the satellites, the data pipeline and the model. The plant never touches a model: it gets decisions. Priced per
          plant per season, the cost is small next to the gas: every tonne of straw secured is worth about Rs 8,500 of CBG, and a 260
          tonne-a-day plant running at 40% leaves about Rs 13 lakh of gas unmade every day.
        </p>
      </section>

      <section className="mt-14">
        <h2 className="text-xl font-bold">Who else uses the same map</h2>
        <ul className="mt-3 grid gap-4 sm:grid-cols-2">
          <li className="border-l-4 border-straw pl-4"><span className="font-semibold">Aggregators and baler crews</span><span className="block text-sm text-ink-2">go where straw is lying instead of driving around asking.</span></li>
          <li className="border-l-4 border-straw pl-4"><span className="font-semibold">State energy and pollution agencies</span><span className="block text-sm text-ink-2">see where the Rs 564.75 crore baling machinery scheme is needed before burning starts, and where the next plant should go.</span></li>
        </ul>
      </section>

      <section className="mt-14">
        <h2 className="text-xl font-bold">2036: India&apos;s biomass grid</h2>
        <ol className="mt-4 grid gap-6 sm:grid-cols-4">
          {[
            ["Now", "Madhya Pradesh: 9 catchments live on real data."],
            ["Next season", "Punjab, Haryana and UP. Same code, new coordinates."],
            ["2028", "Every CBG plant on one shared map, with a crop-type mask and road routing."],
            ["2036", "5,000 plants fed. Supply seen in advance, crews dispatched, burning priced out."],
          ].map(([w, d]) => (
            <li key={w} className="border-t-4 border-ink pt-3">
              <div className="font-bold">{w}</div>
              <p className="mt-1 text-sm leading-relaxed text-ink-2">{d}</p>
            </li>
          ))}
        </ol>
      </section>

      <div className="mt-14 flex flex-wrap gap-3">
        <Link href="/" className="bg-ink px-5 py-3 font-semibold text-chalk hover:bg-ink-2">Open the plant console</Link>
        <Link href="/accuracy" className="border border-ink px-5 py-3 font-semibold hover:bg-chalk-2">See the accuracy ({r.task1_ap_lift_vs_best_baseline.toFixed(2)}x)</Link>
      </div>
      <p className="mt-10 text-xs text-muted">Sources: Lok Sabha answer, Aug 2026 (plants); PNGRB (capacity); CREAMS via Down To Earth (fires); CBG price and straw yield per research notes in the repository.</p>
    </main>
  );
}
