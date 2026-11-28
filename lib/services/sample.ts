import { metroRules } from "../rules";
import type { SahayataPreset } from "./sahayata-gateway";
import type { WalletState } from "./wallet-upi-gateway";
import type { DmrvRecord } from "./dmrv-contract";
import type {
  AuditEntry, Flag, Notification, OtpChallenge, QueuedTripAction, Redemption, Reward,
  Session, SessionScope, Station, Ticket, Trip,
} from "./types";

export const SAMPLE_PHONE = "+91 00000 00000";
export const DEMO_OTP = "123456";
export const DEMO_STAFF_EMAIL = "staff@example.test";
export const DEMO_STAFF_PASSWORD = "SamplePass123";
export const SAMPLE_RIDER_ID = "R-1042";
export const SAMPLE_TICKET_CODES = ["SK-DEMO-001", "SK-DEMO-002", "SK-REVIEW-001"] as const;

// Sample Red Line list for the prototype, pending UPMRC confirmation.
const stationNames = [
  ["ccs-airport", "CCS Airport", "सीसीएस एयरपोर्ट", "सीसीएस हवाई अड्डा"],
  ["amausi", "Amausi", "अमौसी", "अमौसी"],
  ["transport-nagar", "Transport Nagar", "ट्रांसपोर्ट नगर", "ट्रांसपोर्ट नगर"],
  ["krishna-nagar", "Krishna Nagar", "कृष्णा नगर", "कृष्णा नगर"],
  ["alambagh", "Alambagh", "आलमबाग", "आलमबाग"],
  ["charbagh", "Charbagh", "चारबाग", "चारबाग"],
  ["hussainganj", "Hussainganj", "हुसैनगंज", "हुसैनगंज"],
  ["sachivalaya", "Sachivalaya", "सचिवालय", "सचिवालय"],
  ["hazratganj", "Hazratganj", "हज़रतगंज", "हजरतगंज"],
  ["kd-singh-stadium", "KD Singh Stadium", "केडी सिंह स्टेडियम", "केडी सिंह स्टेडियम"],
  ["badshahnagar", "Badshahnagar", "बादशाहनगर", "बादशाहनगर"],
  ["indira-nagar", "Indira Nagar", "इंदिरा नगर", "इंदिरा नगर"],
  ["munshi-pulia", "Munshi Pulia", "मुंशी पुलिया", "मुंशी पुलिया"],
] as const;

export const stations: readonly Station[] = stationNames.map(([id, name, nameHi, nameAw], order) => ({
  id, name, nameHi, nameAw, line: "red", order: order + 1,
}));

export const catalogue: readonly Reward[] = [
  {
    id: "heritage-postcard",
    name: { en: "Lucknow heritage postcard", hi: "लखनऊ विरासत पोस्टकार्ड", awa: "लखनऊ की धरोहर का पोस्टकार्ड" },
    cost: 45,
    kind: "heritage",
  },
  {
    id: "metro-journal",
    name: { en: "Metro journey notebook", hi: "मेट्रो यात्रा नोटबुक", awa: "मेट्रो सफर की कापी" },
    cost: 90,
    kind: "transit",
  },
  {
    id: "garden-kit",
    name: { en: "Balcony garden kit", hi: "बालकनी बागवानी किट", awa: "अटारी मा बगिया लगावै का सामान" },
    cost: 180,
    kind: "garden",
  },
];

export type SampleState = {
  version: 1;
  sessions: Record<SessionScope, Session | null>;
  latestScope: SessionScope;
  otp: OtpChallenge | null;
  tickets: Ticket[];
  trips: Trip[];
  flags: Flag[];
  audit: AuditEntry[];
  redemptions: (Redemption & { riderId: string })[];
  notifications: (Notification & { riderId: string })[];
  queue: QueuedTripAction[];
  dashboardCheers?: Record<string, string[]>;
  dashboardLeaderboardOptIn?: Record<string, boolean>;
  sahayataPresets?: Record<string, SahayataPreset>;
  carbonWallets?: Record<string, WalletState>;
  commuterProfiles?: Record<string, { cardLastFour: string; home: string; work: string }>;
  travelShortcuts?: Record<string, import("./commuter-search").TravelShortcuts>;
  savedJourneys?: Record<string, { path: string; label: string }[]>;
  sustainabilityGoals?: Record<string, number>;
  dmrvRides?: DmrvRecord[];
  sahayataDispatches?: { id: string; stationId: string; arrival: string; riderId: string }[];
  sahayataRequests?: Record<string, import("./sahayata-gateway").SahayataRequest[]>;
};

const minute = 60_000;
const hour = 60 * minute;
const day = 24 * hour;

export function createSampleState(now: number): SampleState {
  const past = (elapsed: number) => new Date(now - elapsed).toISOString();
  const rides: Trip[] = [
    {
      id: "TR-SAMPLE-100", riderId: SAMPLE_RIDER_ID, source: "ticket", status: "held",
      entryStationId: "charbagh", exitStationId: "hazratganj", startedAt: past(53 * minute),
      endedAt: past(35 * minute), loggedAt: past(35 * minute), ticketId: "TK-SAMPLE-100",
      points: 0, reason: "sample_review", reviewRequestedAt: null,
    },
    {
      id: "TR-SAMPLE-101", riderId: SAMPLE_RIDER_ID, source: "manual", status: "self-reported",
      entryStationId: "alambagh", exitStationId: "charbagh", startedAt: past(6 * hour + 16 * minute),
      endedAt: past(6 * hour), loggedAt: past(6 * hour), ticketId: null,
      points: metroRules.manualPoints, reason: null, reviewRequestedAt: null,
    },
    {
      id: "TR-SAMPLE-102", riderId: SAMPLE_RIDER_ID, source: "ticket", status: "not-awarded",
      entryStationId: "sachivalaya", exitStationId: "hazratganj", startedAt: past(day + 2 * minute),
      endedAt: past(day), loggedAt: past(day), ticketId: "TK-SAMPLE-102",
      points: 0, reason: "trip_too_short", reviewRequestedAt: null,
    },
    {
      id: "TR-SAMPLE-103", riderId: "R-1088", source: "ticket", status: "held",
      entryStationId: "badshahnagar", exitStationId: "indira-nagar", startedAt: past(day + 19 * minute),
      endedAt: past(day + 5 * minute), loggedAt: past(day + 5 * minute), ticketId: "TK-SAMPLE-103",
      points: 0, reason: "sample_review", reviewRequestedAt: past(day + 2 * minute),
    },
  ];

  const verifiedPerDay = [3, 2, 4, 2, 3, 1, 2];
  verifiedPerDay.forEach((count, dateOffset) => {
    for (let row = 0; row < count; row += 1) {
      const ago = dateOffset * day + (row + 3) * minute;
      const id = 120 + dateOffset * 10 + row;
      const entry = stations[(dateOffset + row) % (stations.length - 3)];
      const exit = stations[(dateOffset + row) % (stations.length - 3) + 3];
      rides.push({
        id: `TR-SAMPLE-${id}`, riderId: row === 0 ? SAMPLE_RIDER_ID : `R-10${80 + row}`,
        source: "ticket", status: "verified", entryStationId: entry.id, exitStationId: exit.id,
        startedAt: past(ago + (14 + row) * minute), endedAt: past(ago), loggedAt: past(ago),
        ticketId: `TK-SAMPLE-${id}`, points: metroRules.verifiedPoints, reason: null, reviewRequestedAt: null,
      });
    }
  });

  const flags: Flag[] = [
    {
      id: "FL-SAMPLE-014", tripId: rides[0].id, riderId: rides[0].riderId, stationId: rides[0].entryStationId,
      createdAt: rides[0].loggedAt, rule: "sample_review", status: "open", reason: null, decidedAt: null,
    },
    {
      id: "FL-SAMPLE-015", tripId: rides[3].id, riderId: rides[3].riderId, stationId: rides[3].entryStationId,
      createdAt: rides[3].loggedAt, rule: "sample_review", status: "open", reason: null, decidedAt: null,
    },
    {
      id: "FL-SAMPLE-011", tripId: rides[2].id, riderId: rides[2].riderId, stationId: rides[2].entryStationId,
      createdAt: rides[2].loggedAt, rule: "trip_too_short", status: "confirmed",
      reason: "Recorded duration was below the minimum.", decidedAt: past(day - 15 * minute),
    },
  ];

  return {
    version: 1,
    sessions: { rider: null, staff: null },
    latestScope: "rider",
    otp: null,
    tickets: rides.flatMap((trip) => trip.ticketId === null ? [] : [{
      id: trip.ticketId,
      riderId: trip.riderId,
      reference: trip.ticketId.replace("TK-SAMPLE", "SK-HISTORY"),
      verifiedAt: trip.startedAt,
    }]),
    trips: rides,
    flags,
    audit: [{
      id: "AU-SAMPLE-001", at: flags[2].decidedAt!, actorId: "S-2041", action: "flag.confirmed",
      targetId: flags[2].id, before: "open", after: "confirmed", reason: flags[2].reason,
    }],
    redemptions: [],
    notifications: [
      {
        id: "NT-SAMPLE-001", riderId: SAMPLE_RIDER_ID, type: "points-awarded", tripId: "TR-SAMPLE-120",
        points: metroRules.verifiedPoints, createdAt: past(3 * minute), read: false,
      },
      {
        id: "NT-SAMPLE-002", riderId: SAMPLE_RIDER_ID, type: "review-decided", tripId: rides[2].id,
        points: 0, createdAt: flags[2].decidedAt!, read: true, decision: "confirmed",
      },
    ],
    queue: [],
  };
}
