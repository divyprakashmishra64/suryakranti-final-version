import type { ComponentProps } from "react";
import Image from "next/image";
import { brand } from "@/lib/branding";

type LogoProps = ComponentProps<"span"> & {
  variant?: "hero" | "lockup" | "mark";
};

export function SuryakrantiLogo({ variant = "mark", className = "", ...props }: LogoProps) {
  const asset = brand.logo?.[variant === "lockup" ? "navigation" : variant === "mark" ? "compact" : "hero"];
  const size = variant === "hero" ? 160 : variant === "lockup" ? 36 : 28;
  return <span {...props} className={`surya-brand surya-brand--${variant} ${className}`}>
    {asset ? <Image src={asset} alt="" width={size} height={size} /> : <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <path d="M7 55h6V32c0-6 2.4-10.2 7.3-14.3L32 7l11.7 10.7C48.6 21.8 51 26 51 32v23h6" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="miter" />
      <path className="surya-brand-sun" d="M25.5 33a6.5 6.5 0 0 1 13 0M23 33h18M32 19v3m-6-1.4 1.4 2.4m9.2 0 1.4-2.4m-17 4.6 2.5 1.4m16.9 0 2.5-1.4M19.5 31h2.7m19.6 0h2.7" strokeWidth="1.65" />
      <path d="M19 55l7.4-10.2a24 24 0 0 0 3.2-7.2" stroke="currentColor" strokeWidth="2.5" />
      <path className="surya-brand-rail" d="M45 55l-7.4-10.2a24 24 0 0 1-3.2-7.2" strokeWidth="2.5" />
    </svg>}
    {variant === "lockup" && <span className="surya-brand-name">
      <span>{brand.name}</span>
      <small lang="ur" dir="rtl">{brand.caption}</small>
    </span>}
  </span>;
}
