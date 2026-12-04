"use client";

import Link from "next/link";
import { ChevronDown, Grid2X2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { riderLinks, useWorkspaceDestination } from "./workspace-links";

const quickLinks = riderLinks.filter((link) => "quick" in link);

export function FloatingQuickAccess({ pathname }: { pathname: string }) {
  const { t } = useI18n();
  const active = useWorkspaceDestination(pathname);
  const [expanded, setExpanded] = useState(false);
  const dock = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!expanded) return;
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !dock.current?.contains(event.target)) setExpanded(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      setExpanded(false);
      trigger.current?.focus();
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [expanded]);

  const label = t("shell.quickAccess");
  return <div ref={dock} className="workspace-quick-access" onBlur={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setExpanded(false);
  }}>
    <button ref={trigger} type="button" className="workspace-quick-trigger" aria-expanded={expanded}
      aria-controls="workspace-quick-links" onClick={() => setExpanded(!expanded)}>
      {expanded ? <ChevronDown size={18} aria-hidden="true" /> : <Grid2X2 size={17} aria-hidden="true" />}
      {label}
    </button>
    <nav id="workspace-quick-links" className="workspace-quick-links" hidden={!expanded} aria-label={label}>
      {quickLinks.map(({ id, href, quick, Icon }) => <Link key={id} href={href}
        aria-current={active === id ? (href.includes("#") && pathname === "/home" ? "location" : "page") : undefined}
        onNavigate={() => setExpanded(false)}>
        <Icon size={19} aria-hidden="true" /><span>{t(quick)}</span>
      </Link>)}
    </nav>
  </div>;
}
