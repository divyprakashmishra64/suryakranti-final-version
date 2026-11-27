import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Suryakranti",
    short_name: "Suryakranti",
    description: "Low-carbon Metro travel and station assistance in Lucknow.",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    lang: "en",
    theme_color: "#FBF8F1",
    background_color: "#FBF8F1",
    icons: [
      { src: "/icons/suryakanti-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/suryakanti-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
