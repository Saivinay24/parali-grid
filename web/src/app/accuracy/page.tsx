import { loadLiveCheck, loadResults } from "@/lib/data";

const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

export default async function Proof() {
  const [r, live] = await Promise.all([loadResults(), loadLiveCheck()]);
  const t1 = r.task1_straw_lying_now;
  const t2 = r.task2_supply_outlook;
  const rows: [string, string, typeof t1.model][] = [
    ["Parali Grid model", "Radar and optical satellite features plus fire history", t1.model],
    ["Climatology", "How often this field burned on this date in past years", t1.climatology],
    ["Persistence", "Fires within 5 km in the last 5 days", t1.persistence],
  ];
  return (
    <main className="mx-auto w-full max-w-4xl px-5 py-10">
      <h1 className="display text-4xl sm:text-5xl">How accurate it is, tested on a season it never saw</h1>
      <p className="mt-6 text-lg leading-relaxed text-ink-2">
        The model learned from the {r.run.train_years.join(", ")} seasons, tuned on {r.run.valid_year}, and was scored
        once on {r.run.test_year}. The pass mark was written down and committed before training started. Six regions,
        every 1 km cropland cell, a prediction every 3 days from late September to early December. A hit means NASA&apos;s
        VIIRS satellite saw a fire in that cell within the next 10 days.
      </p>

      <h2 className="mt-12 text-2xl font-bold">Finding straw that is about to burn</h2>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead className="border-b border-ink text-muted">
            <tr>
              <th className="py-2 font-medium">Method</th>
              <th className="py-2 text-right font-medium">AUROC</th>
              <th className="py-2 text-right font-medium">Average precision</th>
              <th className="py-2 text-right font-medium">Hit rate in top 1%</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([name, how, m]) => (
              <tr key={name} className="border-b border-rule">
                <td className="py-3"><div className="font-semibold">{name}</div><div className="text-ink-2">{how}</div></td>
                <td className="py-3 text-right">{m.auroc.toFixed(3)}</td>
                <td className="py-3 text-right">{m.ap.toFixed(3)}</td>
                <td className="py-3 text-right">{pct(m.precision_at_1pct)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-ink-2">
        {t1.model.n.toLocaleString("en-IN")} predictions, {t1.model.positives.toLocaleString("en-IN")} of them followed by a fire
        ({pct(t1.model.positives / t1.model.n)}). Average precision is {r.task1_ap_lift_vs_best_baseline.toFixed(2)} times
        the best baseline. Pass mark: 1.25 times, and AUROC above both baselines.{" "}
        <strong>{r.task1_pass ? "Passed." : "Not passed."}</strong>
      </p>

      {live && (
        <>
          <h2 className="mt-12 text-2xl font-bold">And on this season, as it happens</h2>
          <p className="mt-3 leading-relaxed text-ink-2">
            The same frozen model, scored on 2026 predictions from {live.dates[0]} to {live.dates[1]}, every date whose
            next 10 days NASA has already observed (fires up to {live.fires_observed_until}). This check was not part of
            the pass mark.
          </p>
          <p className="mt-3 text-sm text-ink-2">
            Average precision {live.model.ap.toFixed(3)} against {Math.max(live.climatology.ap, live.persistence.ap).toFixed(3)} for
            the best baseline ({(live.model.ap / Math.max(live.climatology.ap, live.persistence.ap)).toFixed(2)} times). AUROC{" "}
            {live.model.auroc.toFixed(3)}. Hit rate in the top 1%: {pct(live.model.precision_at_1pct)}, over{" "}
            {live.model.n.toLocaleString("en-IN")} predictions.
          </p>
        </>
      )}

      <h2 className="mt-12 text-2xl font-bold">Predicting the shape of the season</h2>
      <p className="mt-3 leading-relaxed text-ink-2">
        For each region we compared the week-by-week straw the model expected with the fires that actually came, against
        the simplest rival: assume this year looks like last year.
      </p>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[480px] text-left text-sm">
          <thead className="border-b border-ink text-muted">
            <tr><th className="py-2 font-medium">Method</th><th className="py-2 text-right font-medium">Weekly correlation</th><th className="py-2 text-right font-medium">Peak week error (median)</th></tr>
          </thead>
          <tbody>
            <tr className="border-b border-rule"><td className="py-3 font-semibold">Parali Grid model</td><td className="py-3 text-right">{t2.model.mean_corr.toFixed(3)}</td><td className="py-3 text-right">{t2.model.median_peak_week_error} weeks</td></tr>
            <tr className="border-b border-rule"><td className="py-3 font-semibold">Same as last year</td><td className="py-3 text-right">{t2.last_year.mean_corr.toFixed(3)}</td><td className="py-3 text-right">{t2.last_year.median_peak_week_error} weeks</td></tr>
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-ink-2">
        The model gets the peak week right, but its overall season shape is level with last year&apos;s curve, not better.
        Our pass mark needed both, so <strong>{r.task2_pass ? "passed" : "this part did not pass"}</strong>. We report it as it came out.
      </p>

      <h2 className="mt-12 text-2xl font-bold">What it cannot do yet</h2>
      <ul className="mt-3 list-disc space-y-2 pl-5 leading-relaxed text-ink-2">
        <li>The labels are satellite fire detections. Fires lit in the evening, after the daytime pass, are undercounted, so true accuracy on straw is likely higher than measured but we cannot prove it.</li>
        <li>Tonnage assumes a flagged cell is harvested paddy at the state average yield (2,345 kg per hectare, 1.5 t straw per t grain, 60% collectable). A crop-type map would sharpen it.</li>
        <li>It predicts where straw is, in aggregate. It does not predict a single farmer&apos;s harvest date, which depends on mandi prices, harvester and labour availability.</li>
      </ul>
      <p className="mt-8 text-xs text-muted">Run commit {r.run.commit}. Full numbers in results.json in the repository.</p>
    </main>
  );
}
