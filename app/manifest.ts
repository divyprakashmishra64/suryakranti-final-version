import type { MetadataRoute } from "next";
import { brand } from "@/lib/branding";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: brand.name,
    short_name: brand.name,
    description: brand.description,
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    lang: "en",
    theme_color: brand.themeColor,
    background_color: brand.pageColor,
    icons: [
      { src: brand.favicon, sizes: "192x192", type: "image/png", purpose: "any" },
      { src: brand.installIcon, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
