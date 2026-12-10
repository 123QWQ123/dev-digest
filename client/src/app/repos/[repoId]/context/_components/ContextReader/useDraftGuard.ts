"use client";

import React from "react";
import { useRouter } from "next/navigation";

/** Does a click on this anchor leave the current page (same-origin, other URL, plain left click)? */
function leavingHref(e: MouseEvent): string | null {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return null;
  const anchor = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
  if (!anchor || (anchor.target && anchor.target !== "_self") || anchor.hasAttribute("download")) return null;
  const url = new URL(anchor.href, window.location.href);
  if (url.origin !== window.location.origin) return null;
  const here = window.location;
  if (url.pathname === here.pathname && url.search === here.search) return null;
  return `${url.pathname}${url.search}${url.hash}`;
}

/**
 * Asks before an unsaved draft is lost. `guard(action)` runs the action at once when the draft is
 * clean, else opens the confirm and runs it only after Discard. While dirty it also arms the
 * browser's leave-page prompt and intercepts in-app link clicks. Nothing is armed when clean.
 */
export function useDraftGuard(dirty: boolean, discardDraft: () => void) {
  const router = useRouter();
  const [pending, setPending] = React.useState<(() => void) | null>(null);

  const guard = React.useCallback(
    (action: () => void) => {
      if (!dirty) action();
      else setPending(() => action);
    },
    [dirty],
  );

  // Syncs with the browser (external system): leave-page prompt and in-app link clicks.
  React.useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    const onClick = (e: MouseEvent) => {
      const href = leavingHref(e);
      if (href === null) return;
      e.preventDefault();
      e.stopPropagation();
      setPending(() => () => router.push(href));
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty, router]);

  const discard = React.useCallback(() => {
    const action = pending;
    setPending(null);
    discardDraft();
    action?.();
  }, [pending, discardDraft]);
  const keepEditing = React.useCallback(() => setPending(null), []);

  return { guard, confirmOpen: pending !== null, discard, keepEditing };
}
