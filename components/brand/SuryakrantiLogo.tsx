import type { ComponentProps } from "react";
import Image from "next/image";
import { brand } from "@/lib/branding";

type LogoProps = ComponentProps<"span"> & {
  variant?: "hero" | "lockup" | "mark";
};

export function SuryakrantiLogo({ variant = "mark", className = "", ...props }: LogoProps) {
  const size = variant === "hero" ? 160 : variant === "lockup" ? 36 : 28;
  return <span {...props} className={`surya-brand surya-brand--${variant} ${className}`}>
    <Image className="surya-brand-emblem" src={brand.favicon} alt="" width={size} height={size} />
    {variant === "lockup" && <span className="surya-brand-name">
      <span>{brand.name}</span>
      <small lang="ur" dir="rtl">{brand.caption}</small>
    </span>}
  </span>;
}
