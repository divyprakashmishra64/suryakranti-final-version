"use client";

import { SunMoon } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useTheme } from "@/lib/theme";
import { isThemeMode, themeModes } from "@/lib/theme-config";

export function ThemeSelect({ compact = false }: { compact?: boolean }) {
  const { t } = useI18n();
  const { mode, setMode } = useTheme();

  return <label className={compact ? "theme-select field" : "field"}>
    {compact && <SunMoon size={19} aria-hidden="true" />}
    <span className={compact ? "sr-only" : undefined}>{t("settings.theme")}</span>
    <select value={mode} autoComplete="off" onChange={(event) => {
      const mode = event.currentTarget.value;
      if (isThemeMode(mode)) setMode(mode);
    }}>
      {themeModes.map((option) => <option value={option} key={option}>
        {t(compact && option === "system" ? "settings.device" : `settings.${option}`)}
      </option>)}
    </select>
  </label>;
}
