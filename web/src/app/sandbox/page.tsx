import type { Metadata } from "next";

import { corpusStats } from "@/domains/companies/dataset";
import { HeroSandbox } from "@/views/hero-sandbox/hero-sandbox";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Hero sandbox | FTM2J Terminal",
  robots: { index: false, follow: false },
};

export default function SandboxPage() {
  return <HeroSandbox stats={corpusStats()} />;
}
