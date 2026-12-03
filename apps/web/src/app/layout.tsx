import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "@fontsource/jetbrains-mono/400.css";
import "./globals.css";
import { Providers } from "@/components/providers";
import { SiteHeader } from "@/components/site-header";

export const metadata: Metadata = {
  title: {
    default: "CodeArena — Code. Compete. Conquer.",
    template: "%s | CodeArena",
  },
  description:
    "Practice algorithms, sharpen your problem-solving skills, and compete on CodeArena.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <Providers>
          <a className="skip" href="#main">
            Skip to content
          </a>
          <SiteHeader />
          {children}
        </Providers>
      </body>
    </html>
  );
}
