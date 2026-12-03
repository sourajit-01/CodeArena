import { Suspense } from "react";
import { Problems } from "@/features/problems";
export const metadata = { title: "Problem library" };
export default function Page() {
  return (
    <Suspense
      fallback={
        <main id="main" className="shell page">
          <div className="skeleton" />
        </main>
      }
    >
      <Problems />
    </Suspense>
  );
}
