"use client";

import { ClipboardCheck, ShieldCheck, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { BigButton } from "@/components/BigButton";
import { dmrvService } from "@/lib/services/dmrvService";
import { sahayataService } from "@/lib/services/sahayataService";
import { governanceSnapshot, type GovernanceSnapshot } from "@/lib/services/governance-contract";
import { mappedStations } from "@/lib/services/map-gateway";

export function GovernanceDrawer({ hosted }: { hosted: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [retry, setRetry] = useState(0);
  const [reviewing, setReviewing] = useState<string>();
  const [reviewStatus, setReviewStatus] = useState("");
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<{ data?: GovernanceSnapshot; failure?: boolean }>();

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    async function read() {
      try {
        if (hosted) {
          const response = await fetch("/api/governance", { signal: controller.signal });
          if (!response.ok) throw new Error();
          const parsed = governanceSnapshot.parse(await response.json());
          if (!controller.signal.aborted) setState({ data: parsed });
          return;
        }
        const [batch, dispatches] = await Promise.all([dmrvService.auditDemo(), sahayataService.demoDispatches()]);
        if (!controller.signal.aborted) setState({ data: { ...batch, dispatches: dispatches.slice(-30).reverse() } });
      } catch { if (!controller.signal.aborted) setState({ failure: true }); }
    }
    void read();
    return () => controller.abort();
  }, [hosted, open, retry]);

  async function recheck(auditId: string) {
    setReviewing(auditId);
    setReviewStatus("");
    try {
      const response = await fetch("/api/dmrv", {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ auditId }),
      });
      if (response.ok) {
        setReviewStatus("Ticket evidence verified. The rider ledger has been updated.");
        setRetry((count) => count + 1);
      } else setReviewStatus(response.status === 409 ? "The ticket still needs review." : "The verifier could not confirm the ticket.");
    } catch { setReviewStatus("The verifier is unavailable."); }
    finally { setReviewing(undefined); }
  }

  const batch = state?.data;
  const tonnes = batch ? batch.totalKg / 1000 : 0;

  return <>
    <BigButton onClick={() => { setState(undefined); dialog.current?.showModal(); setOpen(true); }}
      aria-haspopup="dialog" aria-controls="governance-audit" icon={<ClipboardCheck size={20} aria-hidden="true" />}>
      Governance &amp; ACVA Audit
    </BigButton>
    <dialog ref={dialog} id="governance-audit" className="governance-drawer" aria-labelledby="governance-title" onClose={() => setOpen(false)}>
      <header>
        <div><p className="institution-source">{hosted ? "Executor workspace" : "Showcase workspace"}</p>
          <h2 id="governance-title">Governance &amp; ACVA Audit</h2></div>
        <form method="dialog"><button className="button button-quiet" type="submit" aria-label="Close audit drawer"><X size={20} aria-hidden="true" /></button></form>
      </header>
      {state?.failure ? <p role="status">The authorized audit feed is unavailable.</p> : !batch ? <p role="status">Loading batch and dispatch records…</p> : <>
        <section className="panel stack-tight">
          <ShieldCheck size={22} aria-hidden="true" /><h3>Carbon batch</h3>
          <p><strong>{tonnes.toFixed(4)} / 1 tCO₂e</strong> aggregated · {batch.accepted} accepted {batch.accepted === 1 ? "trip" : "trips"}</p>
          <progress value={Math.min(1, tonnes)} max={1} aria-label="Carbon batch progress to one tonne" />
          <p className="muted">Batch progress tracks activity awaiting the applicable audit and credit issuance process.</p>
        </section>
        <section className="panel stack-tight">
          <h3>Held for Review</h3>{reviewStatus && <p role="status">{reviewStatus}</p>}
          {batch.held.length ? <ul className="auth-network-list">
            {batch.held.map((item) => <li key={item.id}><code>{item.id}</code><span>{item.context}</span>
              {hosted && <BigButton variant="secondary" disabled={Boolean(reviewing)} onClick={() => void recheck(item.id)}>Recheck ticket</BigButton>}
            </li>)}
          </ul> : <p>No held trips.</p>}
        </section>
        <section className="panel stack-tight">
          <h3>Incoming Sahayata dispatches</h3>
          {batch.dispatches.length ? <ul className="auth-network-list">
            {batch.dispatches.map((item) => <li key={item.id}>
              <strong>{mappedStations.find(({ station }) => station.id === item.stationId)?.station.name ?? item.stationId}</strong>
              <time dateTime={item.arrival}>{new Date(item.arrival).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST</time>
            </li>)}
          </ul> : <p>No wheelchair or escort requests in this workspace.</p>}
        </section>
      </>}
    </dialog>
  </>;
}
