import type { Metadata } from "next";
import { Suspense } from "react";
import { RiderFrame } from "@/components/AppShell";
import Wallet from "../wallet";

export const metadata: Metadata = { title: "Carbon Wallet · EV Discovery · BHIM UPI | Suryakranti" };

export default function Page() {
  return <Suspense fallback={<main id="main-content" className="screen"><p role="status">Loading…</p></main>}>
    <RiderFrame><Wallet /></RiderFrame>
  </Suspense>;
}
