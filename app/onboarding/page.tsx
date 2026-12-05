import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { CommuterOnboarding } from "@/components/auth/CommuterOnboarding";
import { hostedSessionDates, localIdentity, recentCommuterOtp, showcaseEnabled, validateHostedSession } from "@/lib/services/hosted-supabase";

export const metadata: Metadata = { title: "Set up your commuter profile | Suryakranti", robots: { index: false } };

export default async function Page() {
  await connection();
  if (showcaseEnabled()) redirect("/auth");
  const auth = await validateHostedSession();
  if (auth.status !== "active") redirect("/auth");
  if (auth.identity.executor) redirect("/home/executor");
  const { token, user } = auth.identity;
  const dates = hostedSessionDates(token);
  if (!dates) redirect("/session-expired");
  if (!localIdentity(user, dates.expiresAt, dates.startedAt).needsProfile) redirect("/home");
  return <CommuterOnboarding canSetPassword={recentCommuterOtp(token)} />;
}
