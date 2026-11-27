import { RiderFrame } from "@/components/AppShell";
import { TripLogger } from "@/components/dashboard/TripLogger";
import { ScanTicket } from "@/components/rider/TripFlow";

export default async function Page({ searchParams }: { searchParams: Promise<{ flow?: string; code?: string }> }) {
  const { flow, code } = await searchParams;
  return flow === "gate" || code === "1" ? <ScanTicket manualCode={code === "1"} /> : <RiderFrame><TripLogger /></RiderFrame>;
}
