"use client";

import type { ReactNode } from "react";
import { ReadAloud } from "./ReadAloud";
export { useReadAloud } from "./ReadAloud";

export function Screen({ title, intro, children, className = "", eyebrow, actions, headerArtwork }: {
  title: string; intro?: string; children: ReactNode; className?: string; eyebrow?: string; actions?: ReactNode;
  headerArtwork?: ReactNode;
}) {
  const heading = <>
    <div className="screen-heading">
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <h1>{title}</h1>
      {intro && <p className="screen-intro">{intro}</p>}
    </div>
    {actions}
    <ReadAloud />
  </>;
  return <main id="main-content" tabIndex={-1} className={`screen ${className}`}>
    <header className="screen-header">
      {headerArtwork ? <><div className="screen-header-copy">{heading}</div>{headerArtwork}</> : heading}
    </header>
    {children}
  </main>;
}

export function StatusMessage({ children, tone = "info" }: {
  children: ReactNode; tone?: "error" | "success" | "info";
}) {
  return <div className={`status-message status-${tone}`} role={tone === "error" ? "alert" : "status"}>{children}</div>;
}
