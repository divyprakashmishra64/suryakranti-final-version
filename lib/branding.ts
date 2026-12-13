import type { Language } from "./i18n";

const tagline = {
  en: "Cleaner travel, greener Lucknow",
  hi: "स्वच्छ सफ़र, हरा-भरा लखनऊ",
  awa: "साफ़ सफ़र, हरियर लखनऊ",
};
const artwork = "/brand/suryakranti-welcome.jpg";

export const brand = {
  name: "Suryakranti",
  caption: "نوابوں کا شہر",
  description: "Lower-carbon Metro travel and station assistance in Lucknow.",
  tagline: (locale: Language) => tagline[locale],
  favicon: "/icons/suryakanti-192.png",
  installIcon: "/icons/suryakanti-512.png",
  preview: artwork,
  artwork,
  themeColor: "#102539",
  pageColor: "#FAF4E8",
  authPhoto: "/heritage/rumi-darwaza.webp",
};
