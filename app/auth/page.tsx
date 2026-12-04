import type { Metadata } from "next";
import { AuthScreen } from "@/components/AuthScreen";
import { commuterCodeMethods, showcaseEnabled } from "@/lib/services/hosted-supabase";
import { showcaseEntry } from "@/lib/services/showcase-entry";

export const metadata: Metadata = {
  title: "Sign in | Suryakranti",
  description: "Sign in as a commuter or executor and explore the UPMRCL network, carbon calculations, and Sahayata access.",
};

export default async function Page({ searchParams }: { searchParams: Promise<{ role?: string; demo?: string; next?: string }> }) {
  const { role, demo, next } = await searchParams;
  const showcase = showcaseEnabled();
  return <AuthScreen showcase={showcase} codeMethods={commuterCodeMethods()} initialRole={role === "executor" ? "reviewer" : "rider"}
    openDemo={showcase && demo === "1"} demoHref={showcase ? undefined : await showcaseEntry()}
    afterSignIn={!showcase && next === "account-deletion" ? "/account-deletion" : undefined} />;
}
