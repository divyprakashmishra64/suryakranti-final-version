"use client";

import { useSearchParams } from "next/navigation";
import { Accessibility, House, Landmark, MapPinned, Navigation, Plane, ScanLine, Wallet } from "lucide-react";
import { useSyncExternalStore } from "react";

export const riderLinks = [
  { id: "sahayata", href: "/sahayata", path: "/dashboard/accessibility", Icon: Accessibility, quick: "shell.quickSahayata" },
  { id: "plan", href: "/home#journey-planner", Icon: Navigation, quick: "shell.quickPlan" },
  { id: "map", href: "/map", Icon: MapPinned },
  { id: "log", href: "/home#log-trip", Icon: ScanLine, quick: "shell.quickLog" },
  { id: "air", href: "/map?mode=air", Icon: Plane, quick: "shell.quickAir" },
  { id: "home", href: "/home", Icon: House },
  { id: "wallet", href: "/dashboard/wallet", Icon: Wallet, quick: "shell.quickWallet" },
  { id: "discover", href: "/discover", path: "/dashboard/discover", Icon: Landmark },
] as const;

function subscribeHash(refresh: () => void) {
  window.addEventListener("hashchange", refresh);
  window.addEventListener("popstate", refresh);
  const navigation = (window as Window & { navigation?: EventTarget }).navigation;
  navigation?.addEventListener("currententrychange", refresh);
  return () => {
    window.removeEventListener("hashchange", refresh);
    window.removeEventListener("popstate", refresh);
    navigation?.removeEventListener("currententrychange", refresh);
  };
}

export function useWorkspaceDestination(pathname: string) {
  const search = useSearchParams();
  const hash = useSyncExternalStore(subscribeHash, () => window.location.hash, () => "");
  if (pathname === "/home") {
    if (hash === "#journey-planner") return "plan";
    if (hash === "#log-trip") return "log";
    return "home";
  }
  if (pathname === "/home/executor" || pathname.startsWith("/admin")) return "executor";
  if (pathname === "/scan") return "log";
  if (pathname === "/dashboard/map-hub") return search.get("view") === "air" ? "air" : "map";
  return riderLinks.find((link) => ("path" in link ? link.path : link.href) === pathname)?.id;
}
