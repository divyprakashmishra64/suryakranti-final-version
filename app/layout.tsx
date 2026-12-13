import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { AppShell } from "@/components/AppShell";
import { brand } from "@/lib/branding";
import "./globals.css";
import "./civic.css";
import "./institutional.css";

function socialPreview() {
  try {
    const site = new URL(process.env.SURYAKRANTI_PUBLIC_ORIGIN ?? "");
    if (site.protocol === "https:" && !site.username && !site.password) return new URL(brand.preview, site);
  } catch { /* Local builds can omit a public site origin. */ }
}

const preview = socialPreview();

export const metadata: Metadata = {
  title: brand.name,
  description: brand.description,
  manifest: "/manifest.webmanifest",
  icons: { icon: brand.favicon, apple: brand.favicon },
  appleWebApp: { capable: true, title: brand.name },
  ...(preview && { openGraph: { title: brand.name, description: brand.description, images: [preview] } }),
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: brand.themeColor, viewportFit: "cover" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en" suppressHydrationWarning>
    <body><AppShell>{children}</AppShell></body>
  </html>;
}
