import { notFound } from "next/navigation";
import { Detail, type DetailPage } from "@/features/detail";
const detailPages = ["submissions", "contests", "community", "users"];
export default async function Page({
  params,
}: {
  params: Promise<{ section: string; id: string }>;
}) {
  const { section, id } = await params;
  if (!detailPages.includes(section as DetailPage)) notFound();
  return <Detail page={section as DetailPage} id={id} />;
}
