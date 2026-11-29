import Link from "next/link";
import StateMap from "@/components/StateMap";
import { loadRegions } from "@/lib/data";

export default async function Replay() {
  const { regions } = await loadRegions();
  const withSeason = regions.filter((r) => r.seasons["2025"]);
  const plants = withSeason.filter((r) => r.kind === "plant");
  const belt = withSeason.filter((r) => r.kind === "burn_belt");
  const row = (r: (typeof regions)[number]) => {
    const s = r.seasons["2025"];
    return (
      <li key={r.id}>
        <Link href={`/plant/${r.id}?season=2025&play=1`} className="flex items-center gap-3 py-3 hover:bg-chalk-2">
          <svg width="10" height="12" viewBox="0 0 10 12" aria-hidden="true" className="shrink-0"><path d="M0 0l10 6-10 6z" fill="currentColor" /></svg>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold leading-snug">{r.name}</span>
            <span className="block text-sm text-ink-2">
              {s.fire_cell_days.toLocaleString("en-IN")} fire detections in the catchment
              {s.fire_cell_days < 100 ? ", almost no paddy burning here" : s.eval ? `, ${Math.round(s.eval.precision_at_1pct * 100)}% of its top-ranked fields burned` : ""}
            </span>
          </span>
        </Link>
      </li>
    );
  };
  return (
    <main className="grid flex-1 lg:grid-cols-[400px_minmax(0,1fr)]">
      <aside className="flex flex-col px-5 py-6 lg:h-[calc(100dvh-49px)] lg:overflow-y-auto lg:border-r lg:border-rule">
        <h1 className="display text-3xl">Replay the 2025 season</h1>
        <p className="mt-3 leading-relaxed text-ink-2">
          The map plays every fire NASA saw over Madhya Pradesh from 15 September to 14 December 2025. Pick a catchment to replay it
          pass by pass: what the model flagged, and which of those fields then burned.
        </p>
        <h2 className="mt-6 text-sm font-semibold text-muted">Plant catchments</h2>
        <ul className="mt-1 divide-y divide-rule border-y border-rule">{plants.map(row)}</ul>
        <h2 className="mt-6 text-sm font-semibold text-muted">The burn belt, where no plant buys straw yet</h2>
        <ul className="mt-1 divide-y divide-rule border-y border-rule">{belt.map(row)}</ul>
      </aside>
      <section className="h-[70vh] lg:h-[calc(100dvh-49px)]">
        <StateMap plants={plants.map(({ id, name, lat, lon, status }) => ({ id, name, lat, lon, status }))} />
      </section>
    </main>
  );
}
