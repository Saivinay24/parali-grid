/** Season line chart: straw expected in the catchment vs real fires in the following 10 days. */
type Pt = { date: string; straw_at_risk_t: number; fires_next_10d: number };

export default function SeriesChart({ series, at, onPick }: { series: Pt[]; at: number; onPick: (i: number) => void }) {
  const W = 640, H = 200, L = 48, R = 44, T = 12, B = 26;
  const n = series.length;
  if (n < 2) return null;
  const maxS = Math.max(...series.map((s) => s.straw_at_risk_t), 1);
  const maxF = Math.max(...series.map((s) => s.fires_next_10d), 1);
  const x = (i: number) => L + (i / (n - 1)) * (W - L - R);
  const yS = (v: number) => T + (1 - v / maxS) * (H - T - B);
  const yF = (v: number) => T + (1 - v / maxF) * (H - T - B);
  const path = (f: (p: Pt) => number) => series.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${f(p).toFixed(1)}`).join("");
  const ticks = series.map((p, i) => ({ i, p })).filter(({ p }) => p.date.endsWith("-01") || p.date.endsWith("-02") || p.date.endsWith("-03")).filter((t, k, a) => k === 0 || a[k - 1].p.date.slice(5, 7) !== t.p.date.slice(5, 7));
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Expected straw in the catchment and fires in the next 10 days, by date">
        <line x1={L} x2={W - R} y1={H - B} y2={H - B} stroke="var(--color-rule)" />
        <path d={`${path((p) => yS(p.straw_at_risk_t))}L${x(n - 1)},${H - B}L${x(0)},${H - B}Z`} fill="var(--color-straw)" opacity="0.18" />
        <path d={path((p) => yS(p.straw_at_risk_t))} fill="none" stroke="var(--color-straw-deep)" strokeWidth="2" />
        <path d={path((p) => yF(p.fires_next_10d))} fill="none" stroke="var(--color-ember)" strokeWidth="1.5" strokeDasharray="4 3" />
        <line x1={x(at)} x2={x(at)} y1={T} y2={H - B} stroke="var(--color-ink)" strokeWidth="1" />
        <text x={L - 6} y={T + 8} textAnchor="end" fontSize="10" fill="var(--color-straw-deep)">{Math.round(maxS / 1000)}k t</text>
        <text x={W - R + 6} y={T + 8} fontSize="10" fill="var(--color-ember)">{maxF}</text>
        {ticks.map(({ i, p }) => (
          <text key={p.date} x={x(i)} y={H - 8} fontSize="10" fill="var(--color-muted)">
            {new Date(p.date + "T00:00:00Z").toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" })}
          </text>
        ))}
        {series.map((p, i) => (
          <rect key={p.date} x={x(i) - (W - L - R) / (2 * (n - 1))} y={T} width={(W - L - R) / (n - 1)} height={H - T - B} fill="transparent" onClick={() => onPick(i)} className="cursor-pointer">
            <title>{`${p.date}: ${p.straw_at_risk_t.toLocaleString("en-IN")} t expected, ${p.fires_next_10d} fire cells in next 10 days`}</title>
          </rect>
        ))}
      </svg>
      <figcaption className="mt-2 flex flex-wrap gap-5 text-xs text-ink-2">
        <span className="flex items-center gap-2"><span className="inline-block h-0.5 w-5 bg-straw-deep" />Straw the model expects lying in the catchment (estimate, tonnes)</span>
        <span className="flex items-center gap-2"><span className="inline-block h-0.5 w-5 border-t border-dashed border-ember" />Fire cells NASA actually saw in the next 10 days</span>
      </figcaption>
    </figure>
  );
}
