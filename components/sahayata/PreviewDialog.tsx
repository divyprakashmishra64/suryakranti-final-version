"use client";

import type { ReactNode, Ref } from "react";
import { BigButton } from "@/components/BigButton";
import { useI18n } from "@/lib/i18n";
import "./sahayata-controls.css";

export function PreviewDialog({ dialogRef, title, id, children }: {
  dialogRef: Ref<HTMLDialogElement>;
  title: string;
  id: string;
  children: ReactNode;
}) {
  const { t, sahayataAccessible } = useI18n();
  return <dialog ref={dialogRef} className="sahayata-dialog" data-accessible={sahayataAccessible} aria-labelledby={id}>
    <div className="sahayata-dialog-body">
      <h2 id={id}>{title}</h2>
      {children}
      <form method="dialog">
        <BigButton type="submit" variant="secondary">{t("sahayata.close")}</BigButton>
      </form>
    </div>
  </dialog>;
}
