import { Suspense } from "react";
import NewPlant from "@/components/NewPlant";

export default function NewPlantPage() {
  return (
    <Suspense fallback={<main className="grid flex-1 place-items-center text-sm">Loading</main>}>
      <NewPlant />
    </Suspense>
  );
}
