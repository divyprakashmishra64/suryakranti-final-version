import type { Metadata } from "next";
import { RiderFrame } from "@/components/AppShell";
import AccessibilityScreen from "../accessibility";

export const metadata: Metadata = { title: "Sahayata · Station Assistance | Suryakranti" };

export default function Page() {
  return <RiderFrame><AccessibilityScreen /></RiderFrame>;
}
