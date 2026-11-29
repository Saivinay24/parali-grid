import LiveMap from "@/components/LiveMap";
import { loadRegions } from "@/lib/data";

export default async function LivePage() {
  const { regions } = await loadRegions();
  const plants = regions.filter((r) => r.kind === "plant").map(({ id, lat, lon }) => ({ id, lat, lon }));
  return (
    <main className="mx-auto max-w-7xl px-5 pt-10">
      <h1 className="display text-4xl">Straw burning right now</h1>
      <p className="mt-4 max-w-2xl text-lg leading-relaxed text-ink-2">
        Every fire NASA&apos;s VIIRS satellites detected over Madhya Pradesh in the last three days. Each dot inside a
        dashed ring is straw a plant could have used.
      </p>
      <div className="mt-6"><LiveMap plants={plants} /></div>
    </main>
  );
}
