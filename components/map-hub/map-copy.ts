import { localeFor, type Language, type useI18n } from "@/lib/i18n";
import type { Station } from "@/lib/services/types";

type Translate = ReturnType<typeof useI18n>["t"];

export function stationName(station: Pick<Station, "name" | "nameHi" | "nameAw">, language: Language) {
  return language === "en" ? station.name : language === "hi" ? station.nameHi : station.nameAw;
}

export function distanceLabel(meters: number, language: Language, t: Translate) {
  const number = new Intl.NumberFormat(localeFor(language), { maximumFractionDigits: 1 });
  return meters < 995 ? t("mapHub.m", { value: number.format(Math.round(meters / 10) * 10) })
    : t("mapHub.km", { value: number.format(meters / 1000) });
}
