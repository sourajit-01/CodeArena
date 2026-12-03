import { notFound } from "next/navigation";
import { AuthScreen, type AuthPage } from "@/features/auth";
import { Portal, type PortalPage } from "@/features/portal";
import { PracticeRound } from "@/features/practice-round";
import { StudyLists } from "@/features/study-lists";
const authPages = [
  "login",
  "register",
  "forgot-password",
  "reset-password",
  "verify",
];
const portalPages = [
  "dashboard",
  "contests",
  "leaderboard",
  "ai",
  "roadmaps",
  "community",
  "submissions",
  "settings",
  "analytics",
  "achievements",
  "bookmarks",
  "notifications",
  "interviews",
  "admin",
];
export default async function Page({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  if (section === "practice-round") return <PracticeRound />;
  if (section === "study-lists") return <StudyLists />;
  if (authPages.includes(section as AuthPage))
    return <AuthScreen mode={section as AuthPage} />;
  if (portalPages.includes(section as PortalPage))
    return <Portal page={section as PortalPage} />;
  notFound();
}
