import type { Language } from "../i18n";
import { trips } from "./index";
import { hostedLeaderboard, type LeaderboardUpdate } from "./leaderboard-contract";
import { editSample, readSample } from "./store";

export const sampleWeeklySavings = [1.6, 2.1, 1.7, 2.8, 2.3, 2.5, 1.2] as const;
export const weeklySavingsTotal = Math.round(sampleWeeklySavings.reduce((sum, value) => sum + value, 0) * 10) / 10;

type Peer = { id: string; name: string; relationship: "friend" | "community"; credits: number };

export type LeaderboardMember = Peer & { cheered: boolean } | {
  id: string;
  relationship: "self";
  credits: number;
};

type LocalizedText = { en: string } & Partial<Record<Language, string>>;

export type PlantingDrive = {
  id: string;
  name: LocalizedText;
  organizer: LocalizedText;
  fundedCredits: number;
};

export type DashboardData = {
  isSample: boolean;
  canParticipate: boolean;
  participating: boolean;
  inviteCode?: string | null;
  weekly?: { values: number[]; timestamp: number };
  impact: {
    streakDays: number;
    savedKg: number;
    activeTrips: number;
    treeEquivalent?: number;
  };
  members: LeaderboardMember[];
  drives: PlantingDrive[];
};

interface DashboardGateway {
  load(riderId: string): Promise<DashboardData>;
  setCheer(riderId: string, memberId: string, cheered: boolean): Promise<void>;
  setParticipation(riderId: string, participating: boolean): Promise<DashboardData>;
}

const peers: Peer[] = [
  { id: "peer-kabir", name: "Kabir Ansari", relationship: "friend", credits: 365 },
  { id: "peer-farah", name: "Farah Siddiqui", relationship: "community", credits: 268 },
  { id: "peer-meera", name: "Meera Srivastava", relationship: "friend", credits: 428 },
  { id: "peer-vihaan", name: "Vihaan Tiwari", relationship: "community", credits: 214 },
];

const drives: PlantingDrive[] = [
  {
    id: "gomti",
    name: { en: "Gomti riverbank planting", hi: "गोमती तट पर वृक्षारोपण", awa: "गोमती किनारे पेड़ लगाव" },
    organizer: { en: "Riverbank volunteer group (demo NGO)", hi: "नदी तट स्वयंसेवी समूह (नमूना संस्था)", awa: "नदी किनारा स्वयंसेवी दल (नमूना संस्था)" },
    fundedCredits: 2400,
  },
  {
    id: "kukrail",
    name: { en: "Kukrail native saplings", hi: "कुकरैल में देशी पौधे", awa: "कुकरैल मा देसी पौधा" },
    organizer: { en: "Native tree collective (demo NGO)", hi: "देशी वृक्ष समूह (नमूना संस्था)", awa: "देसी पेड़ दल (नमूना संस्था)" },
    fundedCredits: 1800,
  },
];

export async function loadHostedDashboard(riderId: string, update?: LeaderboardUpdate): Promise<DashboardData> {
  const [response, openTrip] = await Promise.all([
    fetch("/api/leaderboard", {
      cache: "no-store", signal: AbortSignal.timeout(15_000),
      ...(update && { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(update) }),
    }),
    trips.getOpen(riderId),
  ]);
  if (!response.ok) throw new Error("Leaderboard is unavailable");
  const board = hostedLeaderboard.parse(await response.json());
  return {
    isSample: false, canParticipate: true, participating: board.inviteCode !== null, inviteCode: board.inviteCode,
    impact: { savedKg: board.savedKg, streakDays: board.streakDays, activeTrips: openTrip ? 1 : 0 },
    weekly: { values: board.weekly, timestamp: board.timestamp }, members: board.members, drives: [],
  };
}

export const dashboardGateway: DashboardGateway = {
  async load(riderId) {
    const [openTrip, preferences] = await Promise.all([
      trips.getOpen(riderId),
      readSample((state, now) => {
        const rider = state.sessions.rider;
        if (rider?.id !== riderId || rider.source === "hosted" || Date.parse(rider.expiresAt) <= now) throw new Error("Showcase rider session required");
        const canParticipate = true;
        return {
          canParticipate,
          participating: canParticipate && state.dashboardLeaderboardOptIn?.[riderId] === true,
          cheers: new Set(state.dashboardCheers?.[riderId]),
        };
      }),
    ]);
    const { canParticipate, participating, cheers } = preferences;
    const members: LeaderboardMember[] = peers.map((peer) => ({ ...peer, cheered: cheers.has(peer.id) }));
    if (participating) members.push({ id: riderId, relationship: "self", credits: 310 });
    return {
      isSample: true,
      canParticipate,
      participating,
      impact: { streakDays: 7, savedKg: weeklySavingsTotal, activeTrips: openTrip ? 1 : 0, treeEquivalent: 0.7 },
      members,
      drives: [...drives],
    };
  },
  async setParticipation(riderId, participating) {
    await editSample((state, now) => {
      const rider = state.sessions.rider;
      if (rider?.id !== riderId || rider.source === "hosted" || Date.parse(rider.expiresAt) <= now) {
        throw new Error("Showcase participation is unavailable");
      }
      const preferences = state.dashboardLeaderboardOptIn ??= {};
      if (participating) preferences[riderId] = true;
      else delete preferences[riderId];
    });
    return dashboardGateway.load(riderId);
  },
  setCheer(riderId, memberId, cheered) {
    return editSample((state, now) => {
      const session = state.sessions.rider;
      if (session?.id !== riderId || session.source === "hosted" || Date.parse(session.expiresAt) <= now || !peers.some(({ id }) => id === memberId)) {
        throw new Error("Cheer unavailable");
      }
      const entries = state.dashboardCheers ??= {};
      const members = new Set(entries[riderId]);
      if (cheered) members.add(memberId);
      else members.delete(memberId);
      entries[riderId] = [...members];
    });
  },
};
