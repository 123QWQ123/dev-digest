/* DiscardConfirm — "Discard your unsaved changes?" dialog. Same focus handling as DocPreviewModal
   (a second consumer, so a local copy for now): focus moves in, Tab is trapped, Esc = Keep
   editing, and focus returns to the control that triggered it. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button, Modal } from "@devdigest/ui";
import { FOCUSABLE } from "./constants";
import { s } from "./styles";

export function DiscardConfirm({ onDiscard, onKeepEditing }: { onDiscard: () => void; onKeepEditing: () => void }) {
  const t = useTranslations("context.reader");
  const wrapRef = React.useRef<HTMLDivElement>(null);

  // Syncs with the DOM focus (external system): remember the trigger, move focus in, hand it back.
  React.useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    wrapRef.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    return () => opener?.focus?.();
  }, []);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      onKeepEditing();
      return;
    }
    if (e.key !== "Tab") return;
    const items = Array.from(wrapRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
    if (items.length === 0) return;
    const first = items[0]!;
    const last = items[items.length - 1]!;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return (
    <div ref={wrapRef} onKeyDown={onKeyDown}>
      <Modal
        width={420}
        title={t("discardConfirm")}
        onClose={onKeepEditing}
        footer={
          <div style={s.footer}>
            <Button kind="secondary" data-autofocus onClick={onKeepEditing}>
              {t("keepEditing")}
            </Button>
            <Button kind="danger" onClick={onDiscard}>
              {t("discard")}
            </Button>
          </div>
        }
      />
    </div>
  );
}
