/* DocPreviewModal — read-only preview of one repo document as markdown. Wraps the
   untouched `@devdigest/ui` Modal and adds what it lacks: Esc closes, focus is
   trapped inside, and focus returns to the opener (the Preview button) on close. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Markdown, Modal, Skeleton } from "@devdigest/ui";
import { useContextFile } from "@/lib/hooks/context";
import { FOCUSABLE } from "./constants";
import { s } from "./styles";

export function DocPreviewModal({
  repoId,
  path,
  tokens,
  onClose,
}: {
  repoId: string;
  path: string;
  tokens: number;
  onClose: () => void;
}) {
  const t = useTranslations("context");
  const file = useContextFile(repoId, path);
  const wrapRef = React.useRef<HTMLDivElement>(null);

  // Syncs with the DOM focus (external system): remember the opener, move focus in,
  // and hand focus back when the dialog unmounts.
  React.useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    wrapRef.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
    return () => opener?.focus?.();
  }, []);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      onClose();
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
        title={<span className="mono">{path}</span>}
        subtitle={t("tokens", { count: file.data?.tokens ?? tokens })}
        onClose={onClose}
      >
        <div className="skill-prose" style={s.body}>
          {file.isLoading ? (
            <Skeleton height={120} />
          ) : file.isError ? (
            <p role="alert" style={s.error}>
              {t("preview.loadError")}
            </p>
          ) : (
            <Markdown>{file.data?.content ?? ""}</Markdown>
          )}
        </div>
      </Modal>
    </div>
  );
}
