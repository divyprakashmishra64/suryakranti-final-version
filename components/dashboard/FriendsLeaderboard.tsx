"use client";

import { Check, Heart, UserRoundPlus } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { BigButton } from "@/components/BigButton";
import { Card } from "@/components/Card";
import { localeFor, useI18n } from "@/lib/i18n";
import type { LeaderboardMember } from "@/lib/services/dashboard-gateway";
import { leaderboardUpdate, type LeaderboardUpdate } from "@/lib/services/leaderboard-contract";

function InviteFriends({ code }: { code?: string }) {
  const { t } = useI18n();
  const [invite, setInvite] = useState<{ state: "copied" } | { state: "manual"; url: string }>();
  const [busy, setBusy] = useState(false);
  const fieldId = useId();

  async function shareInvite() {
    if (busy) return;
    const url = new URL(code ? "/dashboard/leaderboard" : "/", window.location.origin).href;
    const text = code ? t("dashboard.shareCode", { code }) : t("dashboard.inviteText");
    setBusy(true);
    setInvite(undefined);
    try {
      if (navigator.share) {
        try {
          await navigator.share({ title: t("app.name"), text, url });
          return;
        } catch (error) {
          if (error instanceof DOMException && error.name === "AbortError") return;
        }
      }
      if (navigator.clipboard) {
        try {
          await navigator.clipboard.writeText(code ?? url);
          setInvite({ state: "copied" });
          return;
        } catch {
          // Offer a selectable link if the browser denies clipboard access.
        }
      }
      setInvite({ state: "manual", url: code ?? url });
    } finally {
      setBusy(false);
    }
  }

  return <div className="dashboard-invite">
    <button type="button" className="dashboard-invite-button" aria-disabled={busy} onClick={shareInvite}>
      <UserRoundPlus size={17} aria-hidden="true" /> {t("dashboard.invite")}
    </button>
    {invite?.state === "copied" && <p className="dashboard-feedback" role="status">{t(code ? "dashboard.codeCopied" : "dashboard.copied")}</p>}
    {invite?.state === "manual" && <div className="field dashboard-invite-field">
      <label htmlFor={fieldId}>{t(code ? "dashboard.friendCode" : "dashboard.inviteLink")}</label>
      <input id={fieldId} type={code ? "text" : "url"} value={invite.url} readOnly onFocus={(event) => event.currentTarget.select()} />
    </div>}
  </div>;
}

function CheerButton({ member, setCheer }: {
  member: Exclude<LeaderboardMember, { relationship: "self" }>;
  setCheer: (memberId: string, cheered: boolean) => Promise<void>;
}) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function cheer() {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await setCheer(member.id, !member.cheered);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  const Icon = member.cheered ? Check : Heart;
  return <div className="dashboard-cheer-control">
    <BigButton variant="secondary" className="dashboard-cheer" aria-pressed={member.cheered} aria-disabled={busy}
      aria-label={t("dashboard.cheerFor", { name: member.name })} onClick={cheer} icon={<Icon size={16} aria-hidden="true" />}>
      {t("dashboard.cheer")}
    </BigButton>
    {failed && <p className="dashboard-feedback dashboard-cheer-error" role="alert">{t("dashboard.cheerError")}</p>}
  </div>;
}

export function FriendsLeaderboard({ members, participating, setCheer, setParticipation, inviteCode, updateFriends }: {
  members: LeaderboardMember[];
  participating: boolean;
  setCheer: (memberId: string, cheered: boolean) => Promise<void>;
  setParticipation?: (participating: boolean) => Promise<void>;
  inviteCode?: string | null;
  updateFriends?: (update: LeaderboardUpdate) => Promise<void>;
}) {
  const { t, language } = useI18n();
  const numbers = new Intl.NumberFormat(localeFor(language));
  const ranked = [...members].sort((first, second) => second.credits - first.credits);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [friendFeedback, setFriendFeedback] = useState<{ key: string; error?: boolean }>();
  const participationHintId = useId();
  const friendFieldId = useId();

  async function changeFriends(update: LeaderboardUpdate) {
    if (!updateFriends || busy) return false;
    setBusy(true);
    setFriendFeedback(undefined);
    try {
      await updateFriends(update);
      if (update.operation === "connect") setFriendFeedback({ key: "dashboard.friendAdded" });
      return true;
    } catch {
      setFriendFeedback({ key: update.operation === "connect" ? "dashboard.friendConnectError" : "app.error", error: true });
      return false;
    } finally { setBusy(false); }
  }

  async function submitFriendForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const parsed = leaderboardUpdate.safeParse(inviteCode ? { operation: "connect", target: String(data.get("invite") ?? "").trim() }
      : { operation: "join", nickname: data.get("nickname") });
    if (!parsed.success) {
      setFriendFeedback({ key: inviteCode ? "dashboard.invalidCode" : "dashboard.invalidNickname", error: true });
      return;
    }
    if (await changeFriends(parsed.data)) form.reset();
  }

  async function toggleParticipation(checked: boolean) {
    if (!setParticipation || busy) return;
    setBusy(true);
    setFailed(false);
    try { await setParticipation(checked); }
    catch { setFailed(true); }
    finally { setBusy(false); }
  }

  return <Card as="section" variant="glass" className="dashboard-friends" aria-labelledby="friends-heading">
    <div className="dashboard-friends-header">
      <div>
        <h2 id="friends-heading">{t("dashboard.friends")}</h2>
        <p>{t(updateFriends ? "dashboard.verifiedWeek" : "dashboard.week")}</p>
      </div>
      {(!updateFriends || inviteCode) && <InviteFriends code={inviteCode ?? undefined} />}
    </div>
    {setParticipation && <div className="dashboard-participation">
      <label className="check-row"><input type="checkbox" checked={participating} disabled={busy}
        aria-describedby={participationHintId} onChange={(event) => void toggleParticipation(event.currentTarget.checked)} />
        {t("dashboard.participate")}
      </label>
      <p id={participationHintId} className="muted">{t("dashboard.participationHint")}</p>
      {failed && <p className="dashboard-feedback" role="alert">{t("app.error")}</p>}
    </div>}
    {updateFriends && <div className="dashboard-participation">
      <p className="muted" id={participationHintId}>{t(inviteCode ? "dashboard.friendCodeHint" : "dashboard.joinHint")}</p>
      <form key={inviteCode ? "connect" : "join"} className="stack" method="post" onSubmit={submitFriendForm}>
        <div className="field">
          <label htmlFor={friendFieldId}>{t(inviteCode ? "dashboard.friendCode" : "dashboard.nickname")}</label>
          <input id={friendFieldId} name={inviteCode ? "invite" : "nickname"} required
            minLength={inviteCode ? 36 : 2} maxLength={inviteCode ? 36 : 48} aria-describedby={participationHintId}
            autoComplete="off" disabled={busy} />
        </div>
        <div className="button-row">
          <BigButton type="submit" variant="secondary" disabled={busy}>{t(inviteCode ? "dashboard.addFriend" : "dashboard.joinBoard")}</BigButton>
          {inviteCode && <BigButton type="button" variant="quiet" disabled={busy} onClick={() => void changeFriends({ operation: "leave" })}>
            {t("dashboard.leaveBoard")}
          </BigButton>}
        </div>
      </form>
      {friendFeedback && <p className="dashboard-feedback" role={friendFeedback.error ? "alert" : "status"}>{t(friendFeedback.key)}</p>}
    </div>}
    {ranked.length === 0 ? !updateFriends && <p className="muted">{t("dashboard.empty")}</p> :
      <ol className="dashboard-ranks" role="list">
        {ranked.map((member, index) => {
          const name = member.relationship === "self" ? t("dashboard.self") : member.name;
          const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => Array.from(part)[0] ?? "").join("");
          return <li key={member.id} className="dashboard-row" data-self={member.relationship === "self"}>
            <span className="dashboard-rank">{numbers.format(index + 1)}</span>
            <span className="dashboard-avatar dashboard-avatar-peer" aria-hidden="true">{initials.toLocaleUpperCase()}</span>
            <div className="dashboard-rider">
              <p className="dashboard-rider-name">{name}</p>
              <p className="dashboard-relationship">{t(`dashboard.${member.relationship}`)}</p>
            </div>
            <p className="dashboard-credits">
              <strong>{numbers.format(member.credits)}</strong>
              <span>{t(updateFriends ? "dashboard.points" : "dashboard.credits")}</span>
            </p>
            {member.relationship !== "self" && <div className="dashboard-friend-actions">
              <CheerButton member={member} setCheer={setCheer} />
              {updateFriends && <button type="button" className="dashboard-invite-button" disabled={busy}
                aria-label={t("dashboard.removeFriendLabel", { name })}
                onClick={() => void changeFriends({ operation: "disconnect", target: member.id })}>
                {t("dashboard.removeFriend")}
              </button>}
            </div>}
          </li>;
        })}
      </ol>}
  </Card>;
}
