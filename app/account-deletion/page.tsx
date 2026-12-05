import type { Metadata } from "next";
import { connection } from "next/server";
import { AccountDeletion } from "@/components/rider/AccountDeletion";
import { privacyContact, readDeletionRequest } from "@/lib/services/account-deletion";
import { showcaseEnabled, validateHostedSession } from "@/lib/services/hosted-supabase";

export const metadata: Metadata = { title: "Account deletion | Suryakranti" };

export default async function Page() {
  await connection();
  const contact = privacyContact();
  if (showcaseEnabled()) return <AccountDeletion state="showcase" />;
  const auth = await validateHostedSession();
  if (auth.status !== "active") return <AccountDeletion state={auth.status} contact={contact} />;

  const receipt = await readDeletionRequest(auth.identity).catch(() => undefined);
  if (receipt === undefined) return <AccountDeletion state="unavailable" contact={contact} />;
  return <AccountDeletion state="active" contact={contact} initialReceipt={receipt} />;
}
