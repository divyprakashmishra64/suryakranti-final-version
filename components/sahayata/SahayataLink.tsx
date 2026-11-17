"use client";

import Link from "next/link";
import { Accessibility } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { sahayataPath } from "@/lib/services/sahayata-gateway";
import "./sahayata-controls.css";

export function SahayataLink() {
  const { t } = useI18n();
  return <Link href={sahayataPath} className="sahayata-link">
    <Accessibility size={20} aria-hidden="true" /> {t("sahayata.name")}
  </Link>;
}
