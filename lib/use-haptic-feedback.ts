"use client";

import type { MouseEvent } from "react";

function tap(event: MouseEvent<HTMLElement>) {
  if (event.defaultPrevented || event.currentTarget.getAttribute("aria-disabled") === "true") return;
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const input = event.nativeEvent;
  if (!event.isTrusted || !("pointerType" in input) || input.pointerType !== "touch") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  navigator.vibrate?.(8);
}

export function useHapticFeedback(enabled = true) {
  return enabled ? tap : undefined;
}
