import type { Metadata } from "next";
import { AuthScreen } from "@/components/AuthScreen";
import { showcaseEnabled } from "@/lib/services/hosted-supabase";

export const metadata: Metadata = {
  title: "Sign in | Suryakranti",
  description: "Sign in as a commuter or executor and explore the UPMRCL network, carbon calculations, and Sahayata access.",
};

export default async function Page({ searchParams }: { searchParams: Promise<{ role?: string }> }) {
  const { role } = await searchParams;
  return <AuthScreen showcase={showcaseEnabled()} initialRole={role === "executor" ? "reviewer" : "rider"} />;
}
