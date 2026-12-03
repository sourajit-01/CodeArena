import { Daily } from "@/features/daily";
import catalog from "@/lib/catalog.json";
import type { Problem } from "@/lib/api";
export const metadata = { title: "Daily challenge" };
export const dynamic = "force-dynamic";
export default function Page() {
  // This uncached server route selects the fallback using the current UTC day.
  // eslint-disable-next-line react-hooks/purity
  const index = Math.floor(Date.now() / 86_400_000) % catalog.length;
  return <Daily fallback={catalog[index] as Problem} />;
}
