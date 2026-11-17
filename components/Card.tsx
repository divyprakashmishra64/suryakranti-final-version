import type { HTMLAttributes } from "react";

type CardProps = HTMLAttributes<HTMLElement> & {
  as?: "div" | "section" | "article" | "li";
  variant?: "surface" | "glass";
};

export function Card({ as: Element = "div", variant = "surface", className = "", ...props }: CardProps) {
  const surface = variant === "glass" ? "panel-glass" : "";
  return <Element {...props} className={`panel ${surface} ${className}`} />;
}
