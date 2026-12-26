/* AgentPicker — "Pick agents to run": a trigger button and a small panel holding the shared AgentChecklist.
   Starting a run navigates to the multi-agent results route. */
"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@devdigest/ui";
import { AgentChecklist } from "@/components/multi-agent/AgentChecklist";
import { s } from "./styles";

export function AgentPicker({ prId }: { prId: string }) {
  const t = useTranslations("multiAgent.picker");
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const rootRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLDivElement>(null);

  // Close on Esc (focus back to the trigger) and on a mousedown outside the picker.
  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      triggerRef.current?.querySelector("button")?.focus();
    };
    const onMouseDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onMouseDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onMouseDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} style={s.root}>
      <div ref={triggerRef}>
        <Button
          kind="primary"
          size="sm"
          icon="Sparkles"
          iconRight="ChevronDown"
          aria-expanded={open}
          aria-haspopup="dialog"
          onClick={() => setOpen((v) => !v)}
        >
          {t("trigger")}
        </Button>
      </div>
      {open && (
        <div role="dialog" aria-label={t("panelLabel")} style={s.panel}>
          <AgentChecklist prId={prId} onStarted={(id) => router.push(`/multi-agent-review/${id}`)} />
          <Link href="/agents" style={s.configure}>
            {t("configure")}
          </Link>
        </div>
      )}
    </div>
  );
}
