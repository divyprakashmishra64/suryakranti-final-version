import { asIso, editSample, readSample, recordId } from "./store";
import type { SampleState } from "./sample";

export const walletPath = "/dashboard/wallet";
export const walletTabs = ["carbon", "ev", "upi"] as const;
export type WalletTab = (typeof walletTabs)[number];

export const rewards = [
  { id: "metro", credits: 140 },
  { id: "charging", credits: 180 },
  { id: "trees", credits: 100 },
] as const;
export type RewardId = (typeof rewards)[number]["id"];
export const purposes = [
  { id: "metro", amount: 150 },
  { id: "charging", amount: 200 },
  { id: "trees", amount: 100 },
] as const;
export type PaymentPurpose = (typeof purposes)[number]["id"];

type LedgerEntry = { id: string; kind: "metro" | "bus" | "trees"; credits: number; date: string; audit: string; sync: "verified" | "offline" | "synced" };
type Redemption = { id: string; rewardId: RewardId; redeemedAt?: string; reversedAt?: string };
export type WalletState = {
  ledger: LedgerEntry[];
  redemptions: Partial<Record<RewardId, string>>;
  redemptionHistory?: Redemption[];
  payments: Record<string, { total: number; appliedCredits: number; purpose?: PaymentPurpose; confirmedAt?: string }>;
};

function initialWallet(now: number): WalletState {
  const day = 86_400_000;
  return {
    ledger: [
      { id: "ledger-metro", kind: "metro", credits: 35, date: asIso(now), audit: "A1F0·84DE·03B9", sync: "offline" },
      { id: "ledger-bus", kind: "bus", credits: 90, date: asIso(now - day), audit: "68BE·2F73·90AD", sync: "verified" },
      { id: "ledger-grove", kind: "trees", credits: 190, date: asIso(now - 2 * day), audit: "D2AC·4B76·E901", sync: "verified" },
      { id: "ledger-rail", kind: "metro", credits: 200, date: asIso(now - 3 * day), audit: "7C4E·1AB8·6D23", sync: "synced" },
    ],
    redemptions: {},
    payments: {},
  };
}

function requireDemoRider(state: SampleState, riderId: string, now: number) {
  const session = state.sessions.rider;
  if (session?.id !== riderId || session.source === "hosted" || Date.parse(session.expiresAt) <= now) {
    throw new Error("Practice wallet requires an active showcase session");
  }
}

function editableWallet(state: SampleState, riderId: string, now: number) {
  requireDemoRider(state, riderId, now);
  const wallets = state.carbonWallets ??= {};
  return wallets[riderId] ??= initialWallet(now);
}

export function walletTotals(wallet: WalletState) {
  const earned = wallet.ledger.reduce((sum, entry) => entry.sync === "offline" ? sum : sum + entry.credits, 0);
  const spent = rewards.reduce((sum, reward) => wallet.redemptions[reward.id] ? sum + reward.credits : sum, 0)
    + Object.values(wallet.payments).reduce((sum, payment) => sum + payment.appliedCredits, 0);
  return { balance: earned - spent, offsetKg: earned * .035, valueInr: (earned - spent) / 2 };
}

export type PaymentPreview = {
  id: string;
  purpose: PaymentPurpose;
  amount: number;
  appliedCredits: number;
  total: number;
  qrText: string;
};

export const checkoutRecipient = "Suryakranti sandbox";

export function validUpiId(input: string) {
  const value = input.trim();
  return value.length <= 100 && /^[a-z\d][a-z\d._-]*@[a-z\d]+(?:[.-][a-z\d]+)*$/i.test(value);
}

export function parsePaymentAmount(input: string) {
  if (!/^\d{1,4}$/.test(input.trim())) return undefined;
  const amount = Number(input);
  return amount >= 1 && amount <= 5000 ? amount : undefined;
}

function validPurpose(value: unknown): value is PaymentPurpose {
  return purposes.some(({ id }) => id === value);
}

export function creditDiscount(amount: number, balance: number, enabled: boolean) {
  return enabled ? Math.max(0, Math.min(50, Math.floor(balance / 2) * 2, (Math.floor(amount) - 1) * 2)) : 0;
}

function qrPayload({ id, purpose, total }: Pick<PaymentPreview, "id" | "purpose" | "total">) {
  return `Suryakranti UPI sandbox only | ${id} | ${purpose} | INR ${total}`;
}

export function validPaymentPreview(preview: PaymentPreview) {
  return /^UPI-DEMO-[A-Z0-9]{8,12}$/.test(preview.id) && validPurpose(preview.purpose)
    && parsePaymentAmount(String(preview.amount)) === preview.amount && Number.isInteger(preview.appliedCredits)
    && preview.appliedCredits >= 0 && preview.appliedCredits % 2 === 0
    && preview.appliedCredits <= creditDiscount(preview.amount, 50, true)
    && preview.total === preview.amount - preview.appliedCredits / 2 && preview.qrText === qrPayload(preview);
}

export function walletRedemptionHistory(wallet: WalletState) {
  const history = wallet.redemptionHistory ?? [];
  // Older saved wallets tracked only the active redemption reference.
  return [...history, ...rewards.flatMap<Redemption>(({ id }) => {
    const reference = wallet.redemptions[id];
    return reference && !history.some((entry) => entry.id === reference) ? [{ id: reference, rewardId: id }] : [];
  })];
}

// Production integration belongs behind a server-side PSP/acquirer adapter.
// Use a verified merchant VPA, signed order and webhook-confirmed settlement.
// These demo previews never create a payable UPI URI or persist the payer VPA.
export const walletUpiGateway = {
  load(riderId: string) {
    return readSample((state, now) => {
      requireDemoRider(state, riderId, now);
      return state.carbonWallets?.[riderId] ?? initialWallet(now);
    });
  },
  sync(riderId: string) {
    return editSample((state, now) => {
      if (typeof navigator !== "undefined" && !navigator.onLine) throw new Error("Connection required");
      const wallet = editableWallet(state, riderId, now);
      wallet.ledger = wallet.ledger.map((row) => row.sync === "offline" ? { ...row, sync: "synced" } : row);
      return wallet;
    });
  },
  redeem(riderId: string, rewardId: RewardId) {
    return editSample((state, now) => {
      const reward = rewards.find(({ id }) => id === rewardId);
      if (!reward) throw new Error("Invalid reward");
      const wallet = editableWallet(state, riderId, now);
      if (wallet.redemptions[rewardId]) return wallet;
      if (walletTotals(wallet).balance < reward.credits) throw new Error("Insufficient credits");
      const id = recordId("SCC");
      wallet.redemptions[rewardId] = id;
      wallet.redemptionHistory = [{ id, rewardId, redeemedAt: asIso(now) }, ...(wallet.redemptionHistory ?? [])].slice(0, 100);
      return wallet;
    });
  },
  reverseRedemption(riderId: string, rewardId: RewardId, expectedId: string) {
    return editSample((state, now) => {
      const wallet = editableWallet(state, riderId, now);
      if (wallet.redemptions[rewardId] !== expectedId) return wallet;
      const history = walletRedemptionHistory(wallet);
      const entry = history.find(({ id }) => id === expectedId);
      if (!entry) throw new Error("Practice redemption not found");
      wallet.redemptionHistory = [{ ...entry, reversedAt: asIso(now) }, ...history.filter(({ id }) => id !== expectedId)].slice(0, 100);
      delete wallet.redemptions[rewardId];
      return wallet;
    });
  },
  preview(upiId: string, purpose: PaymentPurpose, amount: number, balance: number, discount: boolean): PaymentPreview {
    if (!validUpiId(upiId) || !validPurpose(purpose) || parsePaymentAmount(String(amount)) !== amount
      || !Number.isFinite(balance) || balance < 0) throw new Error("Invalid demo request");
    const appliedCredits = creditDiscount(amount, balance, discount);
    const id = recordId("UPI-DEMO");
    const total = amount - appliedCredits / 2;
    return { id, amount, purpose, appliedCredits, total, qrText: qrPayload({ id, purpose, total }) };
  },
  confirm(riderId: string, preview: PaymentPreview) {
    return editSample((state, now) => {
      if (!validPaymentPreview(preview)) throw new Error("Invalid practice checkout");
      const wallet = editableWallet(state, riderId, now);
      if (wallet.payments[preview.id]) return wallet;
      if (preview.appliedCredits > creditDiscount(preview.amount, walletTotals(wallet).balance, true)) {
        throw new Error("Discount changed");
      }
      wallet.payments[preview.id] = { total: preview.total, appliedCredits: preview.appliedCredits,
        purpose: preview.purpose, confirmedAt: asIso(now) };
      return wallet;
    });
  },
};
