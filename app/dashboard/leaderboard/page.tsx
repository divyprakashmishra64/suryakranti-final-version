import type { Metadata } from "next";
import { RiderFrame } from "@/components/AppShell";
import LeaderboardScreen from "../leaderboard";

export const metadata: Metadata = { title: "Dashboard & Leaderboard | Suryakranti" };

export default function Page() {
  return <RiderFrame><LeaderboardScreen /></RiderFrame>;
}
