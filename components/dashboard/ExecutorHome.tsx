"use client";

import { LogOut, MapPinned } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { auth, type Session } from "@/lib/services";
import { BigButton } from "@/components/BigButton";
import { Screen } from "@/components/Screen";
import { GovernanceDrawer } from "./GovernanceDrawer";

export function ExecutorHome() {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  useEffect(() => {
    let active = true;
    let expiry: number | undefined;
    void auth.getSession("staff").then((current) => {
      if (!active) return;
      if (!current || current.role === "rider") router.replace("/auth?role=executor");
      else {
        setSession(current);
        expiry = window.setTimeout(() => router.replace("/auth?role=executor"), Math.max(0, Date.parse(current.expiresAt) - Date.now()));
      }
    });
    return () => { active = false; window.clearTimeout(expiry); };
  }, [router]);
  if (!session) return <Screen title="Station / ESG Executor"><p role="status">Opening workspace…</p></Screen>;
  return <Screen className="executor-home" title="Station / ESG Executor" intro="Review carbon batches and incoming station assistance requests."
    actions={<BigButton variant="quiet" onClick={() => void auth.logout("staff").then(() => router.replace("/auth?role=executor"))}
      icon={<LogOut size={18} aria-hidden="true" />}>Sign out</BigButton>}>
    <section className="panel stack">
      <p className="institution-source">{session.source ? "Executor account" : "Showcase session"}</p>
      <h2>Governance &amp; station operations</h2>
      <p>Check progress toward a one-tonne batch, inspect held trips, and view wheelchair or escort requests.</p>
      <div className="button-row">
        <GovernanceDrawer hosted={session.source === "hosted"} />
        {!session.source && <BigButton variant="secondary" href="/admin/review" icon={<MapPinned size={18} aria-hidden="true" />}>Showcase review queue</BigButton>}
      </div>
    </section>
  </Screen>;
}
