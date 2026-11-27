"use client";

import { ArrowRight, Volume2, Square } from "lucide-react";
import Image from "next/image";
import { BigButton } from "@/components/BigButton";
import { useSpokenText } from "@/components/ReadAloud";
import { StatusMessage } from "@/components/Screen";
import { useI18n } from "@/lib/i18n";
import { SuryakrantiLogo } from "./SuryakrantiLogo";

const welcome = {
  en: {
    subtitle: "Awadh’s Tehzeeb, Clean Solar Energy & UPMRC Metro Connectivity — Today and Tomorrow",
    line: "UPMRCL Red Line",
    corridors: "North–South & Future East–West Corridors",
    enter: "Continue to Sign In",
    audio: "Read Aloud",
  },
  hi: {
    subtitle: "अवध की तहज़ीब, स्वच्छ सौर ऊर्जा और यूपीएमआरसी मेट्रो संपर्क — आज और कल",
    line: "यूपीएमआरसीएल रेड लाइन",
    corridors: "उत्तर–दक्षिण और भावी पूर्व–पश्चिम गलियारे",
    enter: "साइन इन के लिए आगे बढ़ें",
    audio: "सुनें",
  },
  awa: {
    subtitle: "अवध क तहज़ीब, साफ़ सौर ऊर्जा अउर यूपीएमआरसी मेट्रो क जुड़ाव — आज अउर आवै वाला कल",
    line: "यूपीएमआरसीएल रेड लाइन",
    corridors: "उत्तर–दक्खिन अउर आगे क पूरब–पच्छिम मेट्रो राह",
    enter: "साइन इन खातिर आगे बढ़ा",
    audio: "सुना",
  },
} as const;

export function BrandWelcome({ deleted }: { deleted: boolean }) {
  const { language, setLanguage, t } = useI18n();
  const { subtitle, line, corridors, enter, audio: audioLabel } = welcome[language];
  const audio = useSpokenText(`Suryakranti. ${subtitle}. ${line}. ${corridors}. ${enter}.`);
  return <main id="main-content" tabIndex={-1} className="brand-welcome">
    <div className="brand-welcome-content">
      <div className="brand-intro">
        <SuryakrantiLogo variant="hero" className="brand-emblem" />
        <h1>Suryakranti</h1>
        <p className="brand-subtitle">{subtitle}</p>
        <p className="brand-corridor">
          <strong><i aria-hidden="true" />{line}</strong>
          <span className="brand-corridor-divider" aria-hidden="true">•</span>
          <span>{corridors}</span>
        </p>
      </div>
      {deleted && <StatusMessage tone="success">{t("settings.deleted")}</StatusMessage>}
      <fieldset className="brand-languages">
        <legend className="sr-only">{t("language.label")}</legend>
        {(["en", "hi", "awa"] as const).map((option) => <label key={option} lang={option}>
          <input className="sr-only" type="radio" name="welcome-language" value={option}
            checked={option === language} onChange={() => setLanguage(option)} />
          <span>{t(`language.${option}`)}</span>
        </label>)}
      </fieldset>
      <div className="brand-actions">
        <BigButton className="brand-continue" href="/auth">
          <span>{enter}</span>
          <ArrowRight size={18} aria-hidden="true" />
        </BigButton>
        <BigButton variant="quiet" className="brand-audio" onClick={audio.toggle}
          icon={audio.speaking ? <Square size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}>
          {audio.speaking ? t("voice.stop") : audioLabel}
        </BigButton>
      </div>
      {audio.unavailable && <p role="status">{t("voice.unavailable")}</p>}
    </div>
    <div className="brand-scene" aria-hidden="true">
      <Image src="/heritage/rumi-darwaza-elevation.webp" alt="" width={1536} height={1024}
        sizes="(min-width: 860px) 60vw, 100vw" preload />
    </div>
  </main>;
}
