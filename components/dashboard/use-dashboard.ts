"use client";

import { useEffect, useState } from "react";
import { dashboardGateway, type DashboardData } from "@/lib/services/dashboard-gateway";

export function useDashboard(riderId: string) {
  const [result, setResult] = useState<{ data?: DashboardData; failed?: boolean }>({});
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    dashboardGateway.load(riderId).then(
      (data) => { if (active) setResult({ data }); },
      () => { if (active) setResult({ failed: true }); },
    );
    return () => { active = false; };
  }, [riderId, revision]);

  function retry() {
    setResult({});
    setRevision((value) => value + 1);
  }

  async function setCheer(memberId: string, cheered: boolean) {
    await dashboardGateway.setCheer(riderId, memberId, cheered);
    setResult((current) => current.data ? {
      data: {
        ...current.data,
        members: current.data.members.map((member) =>
          member.id === memberId && member.relationship !== "self" ? { ...member, cheered } : member),
      },
    } : current);
  }

  async function setParticipation(participating: boolean) {
    const data = await dashboardGateway.setParticipation(riderId, participating);
    setResult({ data });
  }

  return { ...result, retry, setCheer, setParticipation };
}
