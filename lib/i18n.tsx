"use client";

import { createContext, useContext, useEffect, useSyncExternalStore, type ReactNode } from "react";
import { navigationMessages } from "./messages/navigation";
import { coreMessages } from "./messages/core";
import { tripMessages } from "./messages/trips";
import { adminMessages } from "./messages/admin";
import { authMessages } from "./messages/auth";
import { dashboardMessages } from "./messages/dashboard";
import { mapHubMessages } from "./messages/map-hub";
import { rideConnectMessages } from "./messages/ride-connect";
import { sahayataMessages } from "./messages/sahayata";
import { walletMessages } from "./messages/wallet";
import { journeyMessages } from "./messages/journey";
import { commuterSettingsMessages } from "./messages/commuter-settings";

export type Language = "en" | "hi" | "awa";
export type TextSize = "normal" | "large" | "extra";
type Preferences = {
  language: Language;
  textSize: TextSize;
  voice: boolean;
  notifications: boolean;
  authAccessibility: boolean;
  sahayataAccessible: boolean;
  contrast: boolean;
  voiceSpeed: number;
  routingConsent: boolean;
};
type Values = Record<string, string | number>;

const defaults: Preferences = {
  language: "en", textSize: "normal", voice: false, notifications: true,
  authAccessibility: false, sahayataAccessible: false,
  contrast: false, voiceSpeed: 1, routingConsent: false,
};
const changeEvent = "suryakanti:preferences";
const preferencesStorageKey = "suryakanti.preferences";
let snapshot = defaults;
let serialized: string | null | undefined;

function getPreferences() {
  try {
    const raw = localStorage.getItem(preferencesStorageKey);
    if (raw === serialized) return snapshot;
    serialized = raw;
    const stored = raw ? JSON.parse(raw) : null;
    snapshot = { ...defaults, ...stored, routingConsent: snapshot.routingConsent };
  } catch {
    // Keep usable defaults or the current in-memory preferences.
  }
  return snapshot;
}

function subscribe(callback: () => void) {
  window.addEventListener(changeEvent, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(changeEvent, callback);
    window.removeEventListener("storage", callback);
  };
}

function setPreferences(patch: Partial<Preferences>) {
  snapshot = { ...getPreferences(), ...patch };
  try {
    serialized = JSON.stringify({ ...snapshot, routingConsent: false });
    localStorage.setItem(preferencesStorageKey, serialized);
  } catch {
    // Private browser sessions can still change the settings for this page.
  }
  window.dispatchEvent(new Event(changeEvent));
}

export function localeFor(language: Language) {
  return language === "en" ? "en-IN" : "hi-IN";
}

export function formatDate(iso: string, language: Language, time = false) {
  return new Intl.DateTimeFormat(localeFor(language), {
    dateStyle: "medium",
    ...(time ? { timeStyle: "short" as const } : {}),
    timeZone: "Asia/Kolkata",
  }).format(new Date(iso));
}

function messagesFor(language: Language): Record<string, string> {
  return {
    ...navigationMessages[language], ...coreMessages[language], ...tripMessages[language], ...adminMessages[language],
    ...authMessages[language], ...dashboardMessages[language], ...mapHubMessages[language], ...rideConnectMessages[language],
    ...sahayataMessages[language], ...walletMessages[language], ...journeyMessages[language], ...commuterSettingsMessages[language],
  };
}

const dictionaries = { en: messagesFor("en"), hi: messagesFor("hi"), awa: messagesFor("awa") };

const I18n = createContext<ReturnType<typeof makeContext> | null>(null);

function makeContext(preferences: Preferences) {
  return {
    ...preferences,
    setPreferences,
    setLanguage: (language: Language) => setPreferences({ language }),
    t(key: string, values: Values = {}) {
      const text = dictionaries[preferences.language]?.[key] ?? dictionaries.en[key] ?? key;
      return text.replace(/\{(\w+)\}/g, (match, name: string) => String(values[name] ?? match));
    },
  };
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const preferences = useSyncExternalStore(subscribe, getPreferences, () => defaults);
  useEffect(() => {
    document.documentElement.lang = preferences.language;
    document.documentElement.dataset.textSize = preferences.textSize;
    document.documentElement.dataset.contrast = String(preferences.contrast);
    document.documentElement.dataset.sahayata = String(preferences.sahayataAccessible);
  }, [preferences]);
  return <I18n.Provider value={makeContext(preferences)}>{children}</I18n.Provider>;
}

export function useI18n() {
  const context = useContext(I18n);
  if (!context) throw new Error("I18nProvider is required");
  return context;
}
