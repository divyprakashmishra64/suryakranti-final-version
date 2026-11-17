"use client";

import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { useHapticFeedback } from "@/lib/use-haptic-feedback";

type Style = { variant?: "primary" | "secondary" | "quiet"; icon?: ReactNode; haptic?: boolean };
type Props = Style & (
  | ({ href: string } & Omit<ComponentProps<typeof Link>, "href">)
  | ({ href?: never } & ComponentProps<"button">)
);

export function BigButton({ variant = "primary", icon, haptic = true, className = "", children, ...props }: Props) {
  const tap = useHapticFeedback(haptic);
  const classes = `button ${variant === "primary" ? "" : `button-${variant}`} ${className}`;
  const content = <>{icon}{children}</>;
  if (props.href !== undefined) {
    return <Link {...props} href={props.href} className={classes} onClick={(event) => {
      props.onClick?.(event);
      tap?.(event);
    }}>{content}</Link>;
  }
  return <button type="button" {...props} className={classes} onClick={(event) => {
    props.onClick?.(event);
    tap?.(event);
  }}>{content}</button>;
}
