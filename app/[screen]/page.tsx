import { notFound, redirect } from "next/navigation";
import { RiderFrame } from "@/components/AppShell";
import { AuthScreen } from "@/components/AuthScreen";
import { Ending, HelpPage, NotificationsPage, RedeemResult, RewardsPage, SettingsPage, StationMap } from "@/components/rider/RiderPages";
import { Consent, EntryRecorded, ExitTicket, ManualTrip, TripHistory } from "@/components/rider/TripFlow";
import { showcaseEnabled } from "@/lib/services/hosted-supabase";

export default async function RiderPage({ params, searchParams }: {
  params: Promise<{ screen: string }>;
  searchParams: Promise<{ expired?: string; ref?: string; insufficient?: string }>;
}) {
  const { screen } = await params;

  switch (screen) {
    case "notice":
      return <Consent />;
    case "sign-in":
      return <AuthScreen showcase={showcaseEnabled()} legacy expired={(await searchParams).expired === "1"} />;
    case "session-expired":
      return <AuthScreen showcase={showcaseEnabled()} expired />;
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
    case "help":
      return <HelpPage />;
    case "settings":
      return <RiderFrame><SettingsPage /></RiderFrame>;
    case "notifications":
      return <RiderFrame><NotificationsPage /></RiderFrame>;
    case "station-map":
      return <RiderFrame><StationMap /></RiderFrame>;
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
