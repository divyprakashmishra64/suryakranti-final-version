import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Screen } from "@/components/Screen";
import { privacyContact } from "@/lib/services/account-deletion";

export const metadata: Metadata = { title: "Privacy and data use | Suryakranti" };

export default async function Page() {
  await connection();
  const owner = process.env.SURYAKRANTI_DATA_CONTROLLER?.trim();
  const contact = privacyContact();

  return <Screen title="Privacy and data use" intro="Suryakranti is an independent Lucknow commuter app.">
    <div className="panel stack">
      {owner && <p>Suryakranti is operated by {owner}.</p>}
      <section><h2>Accounts and commuter data</h2><p>Supabase handles account credentials, phone numbers and email addresses. We use the profile name and preferred station to personalize the app. Hosted trip receipts, station assistance requests, and friend connections are stored with the relevant account. The friends board shares a display name and weekly points with connected friends.</p></section>
      <section><h2>Abuse prevention</h2><p>Hosted deployments can use a shared service to limit repeat sign-in, verification code, and cloud assistant requests. That service receives temporary keyed request counters. It does not receive your phone number, email address, password or verification code.</p></section>
      <section><h2>Device storage and offline sync</h2><p>The app stores preferences, cached pages, example data, and pending trips on the device. If you submit a trip for verification, the app can send its ticket reference and account identifier to the configured verifier. Signing out clears hosted rider records and pending submissions saved on that device.</p></section>
      <section><h2>GPS, camera, and voice</h2><p>You choose when to use GPS, scan a ticket, or open the microphone. Routing providers receive approximate coordinates only after you enable location sharing. When you opt into cloud voice or chat, relevant messages or recordings are sent to the configured assistant provider. Camera frames used for ticket scanning are processed on the device.</p></section>
      <section><h2>Access and deletion</h2><p>Open Settings to download available trip records. Use the account deletion page to request removal of a hosted account and associated personal information. The page provides a reference for the request. The demo uses sample data stored on your device.</p>
        <p><Link href="/account-deletion">Request account deletion</Link></p>
      </section>
      {contact && <section><h2>Privacy contact</h2><p>For privacy questions or help with an account request, email <a href={`mailto:${contact}`}>{contact}</a>.</p></section>}
    </div>
  </Screen>;
}
