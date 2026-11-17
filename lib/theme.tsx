"use client";

import { createContext, useContext, useEffect, useSyncExternalStore, type ReactNode } from "react";
import { useI18n } from "./i18n";
import { darkModeQuery, type ResolvedTheme, type ThemeMode } from "./theme-config";

type ThemeContextValue = {
  mode: ThemeMode;
  resolvedTheme: ResolvedTheme;
  setMode: (mode: ThemeMode) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

function subscribeToDeviceTheme(onChange: () => void) {
  const query = window.matchMedia(darkModeQuery);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function devicePrefersDark() {
  return window.matchMedia(darkModeQuery).matches;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const { theme: mode, setPreferences } = useI18n();
  const prefersDark = useSyncExternalStore(subscribeToDeviceTheme, devicePrefersDark, () => false);
  const resolvedTheme = mode === "system" ? (prefersDark ? "dark" : "light") : mode;

  useEffect(() => {
    document.documentElement.dataset.theme = mode;
    const chromeColor = document.querySelector('meta[name="theme-color"]');
    chromeColor?.setAttribute("content", getComputedStyle(document.body).backgroundColor);
  }, [mode, resolvedTheme]);

  return <ThemeContext.Provider value={{ mode, resolvedTheme, setMode: (theme) => setPreferences({ theme }) }}>
    {children}
  </ThemeContext.Provider>;
}

export function useTheme() {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error("ThemeProvider is required");
  return theme;
}
