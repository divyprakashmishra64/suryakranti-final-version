import type { ReactNode } from "react";
import { RiderFrame } from "@/components/AppShell";
import { MapHubSession } from "@/components/map-hub/MapHubSession";

export default function MapHubLayout({ children }: { children: ReactNode }) {
  return <RiderFrame><MapHubSession>{children}</MapHubSession></RiderFrame>;
}
