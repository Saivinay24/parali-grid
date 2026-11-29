/** Live VIIRS fire detections over Madhya Pradesh for the last N days (1 to 5), proxied so the key stays server-side. */
import { NextResponse } from "next/server";

const BBOX = "74.0,21.0,82.9,26.9";
const SOURCES = ["VIIRS_NOAA20_NRT", "VIIRS_NOAA21_NRT", "VIIRS_SNPP_NRT"];

export async function GET(req: Request) {
  const key = process.env.FIRMS_MAP_KEY;
  if (!key) return NextResponse.json({ error: "FIRMS_MAP_KEY is not set on the server." }, { status: 503 });
  const days = Math.min(5, Math.max(1, Number(new URL(req.url).searchParams.get("days") ?? 2) || 2));
  const points: { lat: number; lon: number; date: string; time: string; sat: string; frp: number }[] = [];
  const seen = new Set<string>();
  await Promise.all(
    SOURCES.map(async (src) => {
      const res = await fetch(`https://firms.modaps.eosdis.nasa.gov/api/area/csv/${key}/${src}/${BBOX}/${days}`, { next: { revalidate: 1800 } });
      if (!res.ok) return;
      const [head, ...lines] = (await res.text()).trim().split("\n");
      const cols = head.split(",");
      const at = (n: string) => cols.indexOf(n);
      for (const line of lines) {
        const v = line.split(",");
        const conf = v[at("confidence")];
        if (conf === "l" || conf === "low") continue;
        const lat = Number(v[at("latitude")]), lon = Number(v[at("longitude")]);
        const k = `${lat.toFixed(2)},${lon.toFixed(2)},${v[at("acq_date")]}`;
        if (seen.has(k)) continue;
        seen.add(k);
        points.push({ lat, lon, date: v[at("acq_date")], time: v[at("acq_time")], sat: src.split("_")[1], frp: Number(v[at("frp")]) });
      }
    }),
  );
  return NextResponse.json({ days, fetched: new Date().toISOString(), count: points.length, points });
}
