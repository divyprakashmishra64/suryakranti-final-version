import type { Language } from "./i18n";

const temporary = {
  tagline: {
    en: "Awadh’s Tehzeeb, Clean Solar Energy & UPMRC Metro Connectivity — Today and Tomorrow",
    hi: "अवध की तहज़ीब, स्वच्छ सौर ऊर्जा और यूपीएमआरसी मेट्रो संपर्क — आज और कल",
    awa: "अवध क तहज़ीब, साफ़ सौर ऊर्जा अउर यूपीएमआरसी मेट्रो क जुड़ाव — आज अउर आवै वाला कल",
  },
  favicon: "/icons/suryakanti-192.png",
  installIcon: "/icons/suryakanti-512.png",
  preview: "/heritage/rumi-darwaza-elevation.webp",
};

type ApprovedAssets = typeof temporary & { logo: { hero: string; navigation: string; compact: string } };
const assets: { approved: ApprovedAssets | null } = { approved: null };
const { approved } = assets;

export const brand = {
  name: "Suryakranti",
  caption: "نوابوں کا شہر",
  description: "Lower-carbon Metro travel and station assistance in Lucknow.",
  tagline: (locale: Language) => (approved ?? temporary).tagline[locale],
  logo: approved?.logo,
  favicon: (approved ?? temporary).favicon,
  installIcon: (approved ?? temporary).installIcon,
  preview: (approved ?? temporary).preview,
  elevation: temporary.preview,
  authPhoto: "/heritage/rumi-darwaza.webp",
};
