"use client";
/** Console for a plant placed anywhere in Madhya Pradesh, built from the statewide 2026 tiles. */
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import PlantView from "@/components/PlantView";
import { loadStateCatchment, type StateIndex } from "@/lib/stateMerge";

export default function NewPlant() {
  const sp = useSearchParams();
  const lat = Number(sp.get("lat"));
  const lon = Number(sp.get("lon"));
  const need = Number(sp.get("need")) || 200;
  const valid = Number.isFinite(lat) && Number.isFinite(lon) && lat >= 21 && lat <= 27 && lon >= 74 && lon <= 83;
  const [index, setIndex] = useState<StateIndex | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/data/state_today.json")
      .then((r) => {
        if (!r.ok) throw new Error("Statewide satellite data is not published yet.");
        return r.json();
      })
      .then(setIndex)
      .catch((e: Error) => setError(e.message));
  }, []);

  const loader = useCallback(async () => {
    if (!index) throw new Error("Loading statewide data");
    return loadStateCatchment(index, lat, lon, 50);
  }, [index, lat, lon]);

  if (!valid || error) {
    return (
      <main className="mx-auto w-full max-w-xl px-5 py-16">
        <h1 className="display text-3xl">Place a plant inside Madhya Pradesh</h1>
        <p className="mt-3 text-ink-2">{error ?? "This point is outside the state, or the link is missing its coordinates."} Go back to the map and click inside the state.</p>
        <Link href="/" className="mt-6 inline-block bg-ink px-5 py-3 font-semibold text-chalk">Back to the map</Link>
      </main>
    );
  }
  if (!index) return <main className="grid flex-1 place-items-center text-sm">Loading statewide satellite data</main>;
  return (
    <PlantView
      key={`${lat},${lon}`}
      id={`new_${lat.toFixed(3)}_${lon.toFixed(3)}`}
      name={`New plant at ${lat.toFixed(3)}, ${lon.toFixed(3)}`}
      lat={lat}
      lon={lon}
      feedTpd={need}
      seasons={["2026"]}
      loader={loader}
    />
  );
}
