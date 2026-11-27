"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useHapticFeedback } from "@/lib/use-haptic-feedback";

type NavItem = { href: string; label: string; icon: ReactNode; highlight?: boolean; match?: string };

export function BottomNav({ items, label, haptic = true, aboveNav }: {
  items: readonly NavItem[];
  label: string;
  haptic?: boolean;
  aboveNav?: ReactNode;
}) {
  const pathname = usePathname();
  const tap = useHapticFeedback(haptic);

  const nav = <nav className="bottom-nav" aria-label={label}>
    {items.map(({ href, label, icon, highlight, match }) => {
      const current = pathname === href || pathname?.startsWith(`${href}/`) || pathname === match;
      return <Link key={href} href={href} className={highlight ? "bottom-nav-highlight" : undefined}
        aria-current={current ? "page" : undefined} onClick={current ? undefined : tap}>
        <span aria-hidden="true">{icon}</span>
        <span>{label}</span>
      </Link>;
    })}
  </nav>;
  return aboveNav ? <div className="bottom-nav-frame">{aboveNav}{nav}</div> : nav;
}
