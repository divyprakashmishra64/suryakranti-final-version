"use client";

import Link from "next/link";
import { LayoutGrid, Landmark, Plane, TrainFront, Trophy } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import "./dashboard-tabs.css";

export type MapView = "overview" | "transit" | "heritage" | "air";

const links = [
  { id: "overview", href: "/dashboard/map-hub", Icon: LayoutGrid },
  { id: "transit", href: "/dashboard/map-hub?view=transit", Icon: TrainFront },
  { id: "air", href: "/dashboard/map-hub?view=air", Icon: Plane },
  { id: "heritage", href: "/dashboard/map-hub?view=heritage", Icon: Landmark },
  { id: "leaderboard", href: "/dashboard/leaderboard", Icon: Trophy },
] as const;

export function DashboardTabs({ current }: { current: MapView | "leaderboard" }) {
  const { t, language } = useI18n();
  return <nav className="dashboard-tabs" aria-label={t("mapHub.navigation")}>
    {links.map(({ id, href, Icon }) => <Link href={href} key={id} aria-current={current === id ? "page" : undefined}>
      <Icon size={18} aria-hidden="true" />
      <span>{id === "air" ? (language === "en" ? "Air" : "हवाई अड्डा") : t(`mapHub.${id}`)}</span>
    </Link>)}
  </nav>;
}
