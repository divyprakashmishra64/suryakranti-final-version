"use client";

import { useEffect, useState } from "react";
import { BigButton } from "@/components/BigButton";
import { formatDate, useI18n } from "@/lib/i18n";
import { sahayataStations } from "@/lib/services/sahayata-gateway";
import type { Dispatch } from "@/lib/services/sahayata-dispatch-contract";
import { stationName } from "@/components/map-hub/map-copy";

const copy = {
  requested: ["Awaiting station acknowledgement", "स्टेशन की पुष्टि की प्रतीक्षा", "स्टेशन क जवाब क इंतजार"],
  assigned: ["Station assistance assigned", "स्टेशन सहायता तय है", "स्टेशन क मदद तय अहै"],
  completed: ["Assistance completed", "सहायता पूरी हुई", "मदद पूरी भइ"],
  cancelled: ["Request cancelled", "अनुरोध रद्द", "अरजी रद्द"],
};

export function DispatchHistory({ revision = 0, staff = false }: { revision?: number; staff?: boolean }) {
  const { language, t } = useI18n();
  const locale = language === "en" ? 0 : language === "hi" ? 1 : 2;
  const [rows, setRows] = useState<Dispatch[]>();
  const [failed, setFailed] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState<string>();
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/sahayata", { cache: "no-store", signal: controller.signal }).then(async (response) => {
      if (!response.ok) throw new Error("Station requests unavailable");
      const current: Dispatch[] = await response.json();
      if (!controller.signal.aborted) { setRows(current); setFailed(false); }
    }, () => { if (!controller.signal.aborted) setFailed(true); }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [revision, refresh]);

  async function transition(passId: string, status: "assigned" | "completed" | "cancelled") {
    setBusy(passId);
    try {
      const response = await fetch("/api/sahayata", {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ passId, status }),
      });
      if (!response.ok) throw new Error("Station status changed");
      setRefresh((value) => value + 1);
    } catch { setFailed(true); }
    finally { setBusy(undefined); }
  }

  return <section className="panel stack-tight">
    <h2>{locale === 0 ? "Station assistance requests" : "स्टेशन सहायता अनुरोध"}</h2>
    {failed && <p role="status">{locale === 0 ? "Online dispatch is unavailable. For travel assistance, call Handicare." : "ऑनलाइन स्टेशन सहायता उपलब्ध नहीं है। हैंडीकेयर को कॉल करें।"}</p>}
    {!failed && rows?.length === 0 && <p>{locale === 0 ? "No station requests yet." : "अभी कोई स्टेशन अनुरोध नहीं है।"}</p>}
    <ul className="native-list">{rows?.map((row) => {
      const station = sahayataStations.find(({ id }) => id === row.station_id);
      const open = row.status === "requested" || row.status === "assigned";
      return <li key={row.pass_id}>
        <strong>{station ? stationName(station, language) : row.station_id}</strong> · {copy[row.status][locale]}
        <p>{formatDate(row.arrival_at, language, true)} IST · <code>{row.pass_id}</code></p>
        <p>{t(`sahayata.${row.traveler_profile}`)} · {row.aids.map((aid) => t(`sahayata.${aid}`)).join(" · ")}</p>
        {staff && open && <div className="button-row">
          {row.status === "requested"
            ? <BigButton disabled={Boolean(busy)} onClick={() => void transition(row.pass_id, "assigned")}>Mark assigned</BigButton>
            : <BigButton disabled={Boolean(busy)} onClick={() => void transition(row.pass_id, "completed")}>Mark completed</BigButton>}
          <BigButton variant="secondary" disabled={Boolean(busy)} onClick={() => void transition(row.pass_id, "cancelled")}>Cancel request</BigButton>
        </div>}
      </li>;
    })}</ul>
    <BigButton variant="quiet" onClick={() => setRefresh((value) => value + 1)}>{locale === 0 ? "Refresh status" : "स्थिति फिर देखें"}</BigButton>
  </section>;
}
