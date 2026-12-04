import type { ManualAllowance, RuleCode } from "../rules";

export type Role = "rider" | "reviewer" | "admin";
export type StaffRole = Exclude<Role, "rider">;
export type SessionScope = "rider" | "staff";
export type SessionStatus = "active" | "expired" | "signed-out";

export type Session = {
  id: string;
  name: string;
  role: Role;
  phone?: string;
  source?: "hosted";
  needsProfile?: boolean;
  homeStation?: string;
  startedAt: string;
  expiresAt: string;
};

export type OtpChallenge = {
  expiresAt: string;
  resendAt: string;
  attempts?: number;
};

export interface AuthService {
  requestOtp(phone: string): Promise<OtpChallenge>;
  verifyOtp(phone: string, code: string): Promise<Session>;
  staffSignIn(email: string, password: string, role: StaffRole): Promise<Session>;
  demoLogin(role: Role): Promise<Session>;
  getSession(scope?: SessionScope): Promise<Session | null>;
  getSessionStatus(scope?: SessionScope): Promise<SessionStatus>;
  logout(scope?: SessionScope): Promise<void>;
  deleteAccount(riderId: string): Promise<void>;
}

export type Station = {
  id: string;
  name: string;
  nameHi: string;
  nameAw: string;
  line: "red";
  order: number;
};

export type Ticket = {
  id: string;
  riderId: string;
  reference: string;
  verifiedAt: string;
};

export type VerifyTicket = {
  riderId: string;
  reference: string;
  originId?: string;
  destinationId?: string;
};

export interface TicketsService {
  verify(input: VerifyTicket): Promise<Ticket>;
  list(riderId?: string): Promise<Ticket[]>;
}

export type TripStatus = "open" | "verified" | "self-reported" | "held" | "not-awarded";

export type Trip = {
  id: string;
  riderId: string;
  source: "ticket" | "manual";
  status: TripStatus;
  entryStationId: string;
  exitStationId: string | null;
  startedAt: string;
  endedAt: string | null;
  loggedAt: string;
  ticketId: string | null;
  points: number;
  reason: RuleCode | null;
  reviewRequestedAt: string | null;
};

export type StartTrip = {
  riderId: string;
  stationId: string;
  ticketId: string;
  source?: "ticket";
};

export type EndTrip = {
  riderId: string;
  stationId: string;
  reference: string;
};

export type LogManualTrip = {
  riderId: string;
  entryStationId: string;
  exitStationId: string;
  startedAt: string;
  endedAt: string;
};

export type QueueTripAction = EndTrip & { type: "start" | "end" };
export type QueuedTripAction = QueueTripAction & { id: string; createdAt: string };

export type QueueSyncResult = {
  synced: number;
  failed: number;
  remaining: number;
  errors: RuleCode[];
};

export interface TripsService {
  start(input: StartTrip): Promise<Trip>;
  end(input: EndTrip): Promise<Trip>;
  logManual(input: LogManualTrip): Promise<Trip>;
  list(riderId?: string): Promise<Trip[]>;
  get(id: string, riderId?: string): Promise<Trip | null>;
  getOpen(riderId: string): Promise<Trip | null>;
  getManualAllowance(riderId: string): Promise<ManualAllowance>;
  askForReview(tripId: string, riderId: string): Promise<Trip>;
  queueAction(input: QueueTripAction): Promise<QueuedTripAction>;
  getQueue(riderId: string): Promise<QueuedTripAction[]>;
  syncQueue(riderId: string): Promise<QueueSyncResult>;
}

export type Reward = {
  id: string;
  name: { en: string; hi: string; awa: string };
  cost: number;
  kind: "heritage" | "transit" | "garden";
};

export type Redemption = {
  reference: string;
  rewardId: string;
  cost: number;
  balance: number;
  redeemedAt: string;
};

export type Notification = {
  id: string;
  type: "points-awarded" | "review-decided";
  tripId: string;
  points: number;
  createdAt: string;
  read: boolean;
  decision?: "confirmed" | "dismissed";
};

export interface RewardsService {
  getBalance(riderId: string): Promise<number>;
  list(): Promise<Reward[]>;
  redeem(riderId: string, rewardId: string): Promise<Redemption>;
  listRedemptions(riderId: string): Promise<Redemption[]>;
  listNotifications(riderId: string): Promise<Notification[]>;
  markNotificationRead(riderId: string, id: string): Promise<void>;
}

export type FlagStatus = "open" | "confirmed" | "dismissed";

export type Flag = {
  id: string;
  tripId: string;
  riderId: string;
  stationId: string;
  createdAt: string;
  rule: RuleCode;
  status: FlagStatus;
  reason: string | null;
  decidedAt: string | null;
};

export interface FlagsService {
  list(): Promise<Flag[]>;
  get(id: string): Promise<Flag | null>;
  setStatus(id: string, status: Exclude<FlagStatus, "open">, reason: string, actorId: string): Promise<Flag>;
}

export type AuditEntry = {
  id: string;
  at: string;
  actorId: string;
  action: string;
  targetId: string;
  before: string | null;
  after: string | null;
  reason: string | null;
};

export type AuditRecord = Pick<AuditEntry, "actorId" | "action" | "targetId"> &
  Partial<Pick<AuditEntry, "before" | "after" | "reason">>;

export interface AuditService {
  list(): Promise<AuditEntry[]>;
  record(input: AuditRecord): Promise<AuditEntry>;
}

export type RulesConfig = {
  minDurationMinutes: number;
  maxDurationHours: number;
  manualTripLimit: number;
  manualWindowHours: number;
  manualCooldownMinutes: number;
  verifiedPoints: number;
  manualPoints: number;
};

export interface ConfigService {
  readonly stations: readonly Station[];
  listStations(): Promise<Station[]>;
  get(): Promise<Readonly<RulesConfig>>;
}
