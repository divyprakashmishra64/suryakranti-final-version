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
export type WalletState = {
  ledger: LedgerEntry[];
  redemptions: Partial<Record<RewardId, string>>;
  payments: Record<string, { total: number; appliedCredits: number }>;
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

function editableWallet(state: SampleState, riderId: string, now: number) {
  const session = state.sessions.rider;
  if (session?.id !== riderId || Date.parse(session.expiresAt) <= now) throw new Error("Rider session expired");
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

export function creditDiscount(amount: number, balance: number, enabled: boolean) {
  return enabled ? Math.max(0, Math.min(50, Math.floor(balance / 2) * 2, (Math.floor(amount) - 1) * 2)) : 0;
}

// Production integration belongs behind a server-side PSP/acquirer adapter.
// Use a verified merchant VPA, signed order and webhook-confirmed settlement.
// These demo previews never create a payable UPI URI or persist the payer VPA.
export const walletUpiGateway = {
  load(riderId: string) {
    return readSample((state, now) => state.carbonWallets?.[riderId] ?? initialWallet(now));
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
      wallet.redemptions[rewardId] = recordId("SCC");
      return wallet;
    });
  },
  preview(upiId: string, purpose: PaymentPurpose, amount: number, balance: number, discount: boolean): PaymentPreview {
    if (upiId.length > 100 || !/^[\w.-]+@[a-z\d.-]+$/i.test(upiId.trim())
      || !purposes.some(({ id }) => id === purpose) || !Number.isInteger(amount) || amount < 1 || amount > 5000) {
      throw new Error("Invalid demo request");
    }
    const appliedCredits = creditDiscount(amount, balance, discount);
    const id = recordId("UPI-DEMO");
    const total = amount - appliedCredits / 2;
    return { id, amount, purpose, appliedCredits, total,
      qrText: `Suryakranti UPI sandbox only | ${id} | ${purpose} | INR ${total}` };
  },
  confirm(riderId: string, preview: PaymentPreview) {
    return editSample((state, now) => {
      const wallet = editableWallet(state, riderId, now);
      if (wallet.payments[preview.id]) return wallet;
      if (preview.appliedCredits < 0 || !Number.isInteger(preview.appliedCredits) ||
        preview.appliedCredits > creditDiscount(preview.amount, walletTotals(wallet).balance, true)) {
        throw new Error("Discount changed");
      }
      wallet.payments[preview.id] = { total: preview.total, appliedCredits: preview.appliedCredits };
      return wallet;
    });
  },
};
