import { notFound } from "next/navigation";
import PlantView from "@/components/PlantView";
import { loadRegions } from "@/lib/data";

export async function generateStaticParams() {
  const { regions } = await loadRegions();
  return regions.filter((r) => Object.keys(r.seasons).length).map((r) => ({ id: r.id }));
}

export default async function PlantPage({ params }: PageProps<"/plant/[id]">) {
  const { id } = await params;
  const { regions } = await loadRegions();
  const r = regions.find((x) => x.id === id);
  if (!r || !Object.keys(r.seasons).length) notFound();
  return (
    <main className="mx-auto max-w-7xl px-5 pt-8">
      <PlantView id={r.id} name={r.name} lat={r.lat} lon={r.lon} feedTpd={r.feed_tpd ?? null} seasons={Object.keys(r.seasons).sort()} />
    </main>
  );
}
