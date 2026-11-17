export const themeModes = ["system", "light", "dark"] as const;
export type ThemeMode = (typeof themeModes)[number];
export type ResolvedTheme = Exclude<ThemeMode, "system">;

export const preferencesStorageKey = "suryakanti.preferences";
export const darkModeQuery = "(prefers-color-scheme: dark)";

export function isThemeMode(value: unknown): value is ThemeMode {
  return themeModes.some((mode) => mode === value);
}

// Set the saved override before first paint. CSS handles system mode immediately.
export const initializeTheme = `
  try {
    const mode = JSON.parse(localStorage.getItem(${JSON.stringify(preferencesStorageKey)}))?.theme;
    if (${JSON.stringify(themeModes)}.includes(mode)) document.documentElement.dataset.theme = mode;
  } catch {}
`;
