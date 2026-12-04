"use client";

import { useEffect, useState } from "react";
import { dashboardGateway, loadHostedDashboard, type DashboardData } from "@/lib/services/dashboard-gateway";
import type { LeaderboardUpdate } from "@/lib/services/leaderboard-contract";

export function useDashboard(riderId: string, isHosted: boolean) {
  const [result, setResult] = useState<{ data?: DashboardData; failed?: boolean }>({});
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    (isHosted ? loadHostedDashboard(riderId) : dashboardGateway.load(riderId)).then(
      (data) => { if (active) setResult({ data }); },
      () => { if (active) setResult({ failed: true }); },
    );
    return () => { active = false; };
  }, [riderId, revision, isHosted]);

  function retry() {
    setResult({});
    setRevision((value) => value + 1);
  }

  async function setCheer(memberId: string, cheered: boolean) {
    if (isHosted) await loadHostedDashboard(riderId, { operation: "cheer", target: memberId, enabled: cheered });
    else await dashboardGateway.setCheer(riderId, memberId, cheered);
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

  async function updateFriends(update: LeaderboardUpdate) {
    const data = await loadHostedDashboard(riderId, update);
    setResult({ data });
  }

  return { ...result, retry, setCheer, setParticipation, updateFriends };
}
