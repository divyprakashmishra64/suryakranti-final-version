"use client";

import { ArrowRight, Volume2, Square } from "lucide-react";
import Image from "next/image";
import { BigButton } from "@/components/BigButton";
import { useSpokenText } from "@/components/ReadAloud";
import { StatusMessage } from "@/components/Screen";
import { useI18n } from "@/lib/i18n";
import { brand } from "@/lib/branding";

const welcome = {
  en: {
    line: "UPMRCL Red Line",
    corridors: "North–South & Future East–West Corridors",
    enter: "Continue to Sign In",
    audio: "Read Aloud",
  },
  hi: {
    line: "यूपीएमआरसीएल रेड लाइन",
    corridors: "उत्तर–दक्षिण और भावी पूर्व–पश्चिम गलियारे",
    enter: "साइन इन के लिए आगे बढ़ें",
    audio: "सुनें",
  },
  awa: {
    line: "यूपीएमआरसीएल रेड लाइन",
    corridors: "उत्तर–दक्खिन अउर आगे क पूरब–पच्छिम मेट्रो राह",
    enter: "साइन इन खातिर आगे बढ़ा",
    audio: "सुना",
  },
} as const;

export function BrandWelcome({ deleted }: { deleted: boolean }) {
  const { language, setLanguage, t } = useI18n();
  const { line, corridors, enter, audio: audioLabel } = welcome[language];
  const subtitle = brand.tagline(language);
  const audio = useSpokenText(`${brand.name}. ${subtitle}. ${line}. ${corridors}. ${enter}.`);
  return <main id="main-content" tabIndex={-1} className="brand-welcome">
    <h1 className="sr-only">{brand.name}</h1>
    <figure className="brand-scene">
      <Image src={brand.artwork} alt={subtitle} width={1254} height={1254} unoptimized preload />
      <span className="brand-sunlight" aria-hidden="true" />
    </figure>
    <div className="brand-welcome-content">
      {deleted && <StatusMessage tone="success">{t("settings.deleted")}</StatusMessage>}
      <p className="brand-corridor"><i aria-hidden="true" />{line}<span className="sr-only"> · {corridors}</span></p>
      <div className="brand-actions">
        <BigButton className="brand-continue" href="/auth">
          <span>{enter}</span>
          <ArrowRight size={18} aria-hidden="true" />
        </BigButton>
        <fieldset className="brand-languages">
          <legend className="sr-only">{t("language.label")}</legend>
          {(["en", "hi", "awa"] as const).map((option) => <label key={option} lang={option}>
            <input className="sr-only" type="radio" name="welcome-language" value={option}
              checked={option === language} onChange={() => setLanguage(option)} />
            <span>{t(`language.${option}`)}</span>
          </label>)}
        </fieldset>
        <BigButton variant="quiet" className="brand-audio" onClick={audio.toggle}
          icon={audio.speaking ? <Square size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}>
          {audio.speaking ? t("voice.stop") : audioLabel}
        </BigButton>
      </div>
      {audio.unavailable && <p role="status">{t("voice.unavailable")}</p>}
    </div>
  </main>;
}
