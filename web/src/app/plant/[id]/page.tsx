import { notFound } from "next/navigation";
import PlantView from "@/components/PlantView";
import { loadRegions } from "@/lib/data";

export async function generateStaticParams() {
  const { regions } = await loadRegions();
  return regions.filter((r) => Object.keys(r.seasons).length).map((r) => ({ id: r.id }));
}

export default async function PlantPage({ params, searchParams }: PageProps<"/plant/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const { regions } = await loadRegions();
  const r = regions.find((x) => x.id === id);
  if (!r || !Object.keys(r.seasons).length) notFound();
  const season = typeof sp.season === "string" ? sp.season : undefined;
  return (
    <PlantView
      id={r.id}
      name={r.kind === "plant" ? r.name : `${r.name} (no plant yet)`}
      lat={r.lat}
      lon={r.lon}
      feedTpd={r.feed_tpd ?? null}
      seasons={Object.keys(r.seasons).sort()}
      initialSeason={season}
      autoplay={sp.play === "1"}
    />
  );
}
