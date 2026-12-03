import catalog from "@/lib/catalog.json";
import { Workspace } from "@/features/workspace";
import type { Problem } from "@/lib/api";
import { isLanguage } from "@/lib/languages";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    contest?: string;
    language?: string;
    sample?: string;
  }>;
}) {
  const { slug } = await params;
  const { contest, language, sample } = await searchParams;
  const problem = (catalog as Problem[]).find((p) => p.slug === slug);
  const initialLanguage = isLanguage(language) ? language : "python";
  return (
    <Workspace
      key={JSON.stringify([slug, contest, initialLanguage, sample])}
      slug={slug}
      original={problem}
      contest={contest}
      initialLanguage={initialLanguage}
      prefillSample={sample === "1"}
    />
  );
}
