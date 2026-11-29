import HomeTool from "@/components/HomeTool";
import { loadRegions, loadResults, loadToday } from "@/lib/data";

export default async function Home() {
  const [{ regions }, results, today] = await Promise.all([loadRegions(), loadResults(), loadToday()]);
  const plants = regions
    .filter((r) => r.kind === "plant" && r.seasons["2026"])
    .map((r) => ({ id: r.id, name: r.name, lat: r.lat, lon: r.lon, status: r.status, feedTpd: r.feed_tpd ?? null }));
  return <HomeTool plants={plants} today={today} lift={results.task1_ap_lift_vs_best_baseline} />;
}
