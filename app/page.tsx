import type { Metadata } from "next";
import { BrandWelcome } from "@/components/brand/BrandWelcome";

export const metadata: Metadata = {
  description: "Cleaner travel, greener Lucknow. Explore Lucknow Metro, station assistance, and lower-carbon journeys.",
};

export default async function Page({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  const { deleted } = await searchParams;
  return <BrandWelcome deleted={deleted === "1"} />;
}
