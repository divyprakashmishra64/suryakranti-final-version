import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { RiderFrame } from "@/components/AppShell";
import { AuthScreen } from "@/components/AuthScreen";
import { Ending, HelpPage, NotificationsPage, RedeemResult, RewardsPage, SettingsPage, StationMap } from "@/components/rider/RiderPages";
import { Consent, EntryRecorded, ExitTicket, ManualTrip, TripHistory } from "@/components/rider/TripFlow";
import { commuterCodeMethods, showcaseEnabled } from "@/lib/services/hosted-supabase";
import { showcaseEntry } from "@/lib/services/showcase-entry";
import { z } from "zod";

export default async function RiderPage({ params, searchParams }: {
  params: Promise<{ screen: string }>;
  searchParams: Promise<{ expired?: string; ref?: string; insufficient?: string; station?: string; aid?: string }>;
}) {
  const { screen } = await params;

  switch (screen) {
    case "discover":
      redirect("/dashboard/discover");
    case "executor":
      redirect("/home/executor");
    case "sahayata": {
      const { station, aid } = await searchParams;
      const query = new URLSearchParams();
      if (typeof station === "string") query.set("station", station);
      if (typeof aid === "string") query.set("aid", aid);
      redirect(query.size ? `/dashboard/accessibility?${query}` : "/dashboard/accessibility");
    }
    case "notice":
      return <Consent />;
    case "sign-in":
    case "session-expired": {
      const showcase = showcaseEnabled();
      return <AuthScreen showcase={showcase} codeMethods={commuterCodeMethods()} legacy={screen === "sign-in"}
        expired={screen === "session-expired" || (await searchParams).expired === "1"}
        demoHref={showcase ? undefined : await showcaseEntry()} />;
    }
    case "entry-recorded":
      if (!showcaseEnabled()) redirect("/scan");
      return <EntryRecorded />;
    case "exit":
      if (!showcaseEnabled()) redirect("/scan");
      return <ExitTicket />;
    case "manual":
      if (!showcaseEnabled()) redirect("/scan");
      return <ManualTrip />;
    case "trips":
      return <TripHistory />;
    case "rewards":
      return <RiderFrame><RewardsPage /></RiderFrame>;
    case "help": {
      await connection();
      const support = z.email().max(254).safeParse(process.env.SURYAKRANTI_SUPPORT_CONTACT?.trim());
      return <HelpPage supportEmail={support.success ? support.data : undefined} />;
    }
    case "settings":
      return <RiderFrame><SettingsPage /></RiderFrame>;
    case "notifications":
      return <RiderFrame><NotificationsPage /></RiderFrame>;
    case "station-map":
      return <RiderFrame><StationMap initialStation={(await searchParams).station} /></RiderFrame>;
    case "ending":
      return <RiderFrame><Ending /></RiderFrame>;
    case "redeem-result": {
      const { ref, insufficient } = await searchParams;
      return <RiderFrame><RedeemResult reference={ref} insufficient={insufficient === "1"} /></RiderFrame>;
    }
    default:
      notFound();
  }
}
