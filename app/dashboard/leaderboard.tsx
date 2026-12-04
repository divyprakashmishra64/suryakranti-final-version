"use client";

import { CarFront, Wallet } from "lucide-react";
import { BigButton } from "@/components/BigButton";
import { useRiderSession } from "@/components/AppShell";
import { DashboardTabs } from "@/components/dashboard/DashboardTabs";
import { FriendsLeaderboard } from "@/components/dashboard/FriendsLeaderboard";
import { ImpactOverview, RiderProfile } from "@/components/dashboard/ImpactOverview";
import { PlantingDrives } from "@/components/dashboard/PlantingDrives";
import { WeeklySavings } from "@/components/dashboard/WeeklySavings";
import { useDashboard } from "@/components/dashboard/use-dashboard";
import { Screen, StatusMessage } from "@/components/Screen";
import { useI18n } from "@/lib/i18n";
import { walletPath } from "@/lib/services/wallet-upi-gateway";
import "./leaderboard.css";

export default function LeaderboardScreen() {
  const { id, name, source } = useRiderSession();
  const { t } = useI18n();
  const { data, failed, retry, setCheer, setParticipation, updateFriends } = useDashboard(id, source === "hosted");

  if (!data) return <Screen title={t("dashboard.title")}>
    {failed ? <div className="stack">
      <StatusMessage tone="error">{t("app.error")}</StatusMessage>
      <BigButton variant="secondary" onClick={retry}>{t("app.retry")}</BigButton>
    </div> : <p role="status">{t("app.loading")}</p>}
  </Screen>;

  return <main className="dashboard-screen" id="main-content" tabIndex={-1}>
    <div className="dashboard-content">
      <DashboardTabs current="leaderboard" />
      <RiderProfile name={name} streakDays={data.impact.streakDays} isSample={data.isSample} />
      <div className="button-row">
        <BigButton href={walletPath} variant="secondary" icon={<Wallet size={20} aria-hidden="true" />}>
          {t("wallet.carbon")}
        </BigButton>
        <BigButton href="/dashboard/ride-connect" variant="secondary" icon={<CarFront size={20} aria-hidden="true" />}>
          {t("rideConnect.title")}
        </BigButton>
      </div>
      <div className="civic-bento leaderboard-impact">
        <ImpactOverview impact={data.impact} />
        <WeeklySavings verified={data.weekly} />
      </div>
      <div className="dashboard-community">
        <FriendsLeaderboard members={data.members} participating={data.participating} setCheer={setCheer}
          setParticipation={data.isSample && data.canParticipate ? setParticipation : undefined}
          inviteCode={data.inviteCode} updateFriends={data.isSample ? undefined : updateFriends} />
        <PlantingDrives drives={data.drives} />
      </div>
    </div>
  </main>;
}
