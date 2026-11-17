"use client";

import Link from "next/link";
import { LayoutGrid, Landmark, TrainFront, Trophy } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import "./dashboard-tabs.css";

export type MapView = "overview" | "transit" | "heritage";

const links = [
  { id: "overview", href: "/dashboard/map-hub", Icon: LayoutGrid },
  { id: "transit", href: "/dashboard/map-hub?view=transit", Icon: TrainFront },
  { id: "heritage", href: "/dashboard/map-hub?view=heritage", Icon: Landmark },
  { id: "leaderboard", href: "/dashboard/leaderboard", Icon: Trophy },
] as const;

export function DashboardTabs({ current }: { current: MapView | "leaderboard" }) {
  const { t } = useI18n();
  return <nav className="dashboard-tabs" aria-label={t("mapHub.navigation")}>
    {links.map(({ id, href, Icon }) => <Link href={href} key={id} aria-current={current === id ? "page" : undefined}>
      <Icon size={18} aria-hidden="true" />
      <span>{t(`mapHub.${id}`)}</span>
    </Link>)}
  </nav>;
}
