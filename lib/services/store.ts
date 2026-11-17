import { ruleMessages, type RuleCode } from "../rules";
import { createSampleState, type SampleState } from "./sample";

const storageKey = "suryakanti.sample-state.v1";
let inMemoryState: SampleState | undefined;
let storageWriteFailed = false;

export class ServiceError extends Error {
  constructor(public readonly code: RuleCode) {
    super(ruleMessages[code]);
    this.name = "ServiceError";
  }
}

export function enforceRule(code: RuleCode | null): void {
  if (code !== null) throw new ServiceError(code);
}

export const asIso = (timestamp: number) => new Date(timestamp).toISOString();

export function recordId(prefix: string): string {
  const random = globalThis.crypto?.randomUUID?.().replaceAll("-", "")
    ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
  return `${prefix}-${random.slice(0, 12).toUpperCase()}`;
}

function loadState(now: number): SampleState {
  if (typeof window === "undefined") return createSampleState(now);
  if (storageWriteFailed && inMemoryState) return structuredClone(inMemoryState);
  try {
    const stored = window.localStorage.getItem(storageKey);
    if (stored !== null) {
      const parsed = JSON.parse(stored) as SampleState;
      if (parsed?.version === 1 && Array.isArray(parsed.trips) && parsed.sessions) return parsed;
    }
  } catch {
    if (inMemoryState) return structuredClone(inMemoryState);
  }
  return createSampleState(now);
}

function saveState(state: SampleState): void {
  if (typeof window === "undefined") return;
  inMemoryState = structuredClone(state);
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(state));
    storageWriteFailed = false;
  } catch {
    storageWriteFailed = true;
    // The demo remains usable until reload when the browser blocks storage.
  }
}

type SampleOperation<T> = (state: SampleState, now: number) => T;

async function withSample<T>(operation: SampleOperation<T>, persist: boolean): Promise<T> {
  const delay = 300 + Math.floor(Math.random() * 301);
  await new Promise((resolve) => setTimeout(resolve, delay));
  const execute = () => {
    const now = Date.now();
    const state = loadState(now);
    const result = operation(state, now);
    if (persist) saveState(state);
    return result;
  };

  if (persist && typeof window !== "undefined" && window.navigator.locks) {
    return window.navigator.locks.request(storageKey, execute);
  }
  return execute();
}

export function readSample<T>(operation: SampleOperation<T>): Promise<T> {
  return withSample(operation, false);
}

export function editSample<T>(operation: SampleOperation<T>): Promise<T> {
  return withSample(operation, true);
}
