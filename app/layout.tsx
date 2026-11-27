import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { AppShell } from "@/components/AppShell";
import "./globals.css";
import "./civic.css";
import "./institutional.css";

export const metadata: Metadata = {
  title: "Suryakranti",
  description: "Awadh’s clean-mobility, Metro and dMRV carbon network for Lucknow.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icons/suryakanti-192.png", apple: "/icons/suryakanti-192.png" },
  appleWebApp: { capable: true, title: "Suryakranti" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#FBF8F1", viewportFit: "cover" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en" suppressHydrationWarning>
    <body><AppShell>{children}</AppShell></body>
  </html>;
}
