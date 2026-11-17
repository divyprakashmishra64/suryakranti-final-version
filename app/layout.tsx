import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { AppShell } from "@/components/AppShell";
import { initializeTheme } from "@/lib/theme-config";
import "./globals.css";

export const metadata: Metadata = {
  title: "Suryakranti",
  description: "A sample low-carbon Metro travel app for Lucknow.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icons/suryakanti-192.png", apple: "/icons/suryakanti-192.png" },
  appleWebApp: { capable: true, title: "Suryakranti" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#f9f8f6", viewportFit: "cover" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en" suppressHydrationWarning>
    <head>
      {/* A parser-executed script applies the saved colour mode before first paint. */}
      <script dangerouslySetInnerHTML={{ __html: initializeTheme }} />
    </head>
    <body><AppShell>{children}</AppShell></body>
  </html>;
}
