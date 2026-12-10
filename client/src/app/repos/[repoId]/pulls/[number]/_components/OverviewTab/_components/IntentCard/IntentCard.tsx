/* IntentCard — the derived "why does this PR exist": summary, in/out of scope,
   confidence, where it came from, and a Re-derive action. All text is rendered
   as React text nodes (the intent is LLM-derived from untrusted PR text). */
"use client";

import React, { useEffect, useRef } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Badge, Button, Icon, SectionLabel, Skeleton } from "@devdigest/ui";
import { usePrIntent, useDeriveIntent } from "@/lib/hooks/intent";
import { ApiError } from "@/lib/api-error";
import { CONFIDENCE_LABEL_KEY, SOURCE_LABEL_KEY, SOURCE_STATUS_KEY, confidenceColors, missingKeyProvider, sourceRef } from "./helpers";
import { s } from "./styles";

export function IntentCard({
  prId,
  children,
}: {
  prId: string | null;
  /** Rendered at the bottom of the card in every state (the PR Brief puts its Risk areas here). */
  children?: React.ReactNode;
}) {
  const t = useTranslations("prReview");
  const { data: intent, isLoading, isError, refetch } = usePrIntent(prId);
  const derive = useDeriveIntent(prId);

  // First open of a PR with no intent yet → derive it once automatically. Later
  // refreshes (incl. a stale intent) are manual via Re-derive. A failed auto-derive
  // is not retried: the empty state shows the error and the Derive button.
  const autoDerivedFor = useRef<string | null>(null);
  const { mutate } = derive;
  useEffect(() => {
    if (!prId || isLoading || isError || intent !== null) return;
    if (autoDerivedFor.current === prId) return;
    autoDerivedFor.current = prId;
    mutate({});
  }, [prId, isLoading, isError, intent, mutate]);

  if (isLoading) {
    return (
      <section aria-busy="true">
        <SectionLabel icon="Target">{t("intent.title")}</SectionLabel>
        <Skeleton height={120} />
        {children}
      </section>
    );
  }

  if (isError) {
    return (
      <section>
        <SectionLabel icon="Target">{t("intent.title")}</SectionLabel>
        <div style={s.card}>
          <div style={s.error} role="alert">
            {t("intent.loadFailed")}
          </div>
          <div>
            <Button kind="secondary" size="sm" onClick={() => refetch()}>
              {t("intent.retry")}
            </Button>
          </div>
          {children}
        </div>
      </section>
    );
  }

  if (!intent) {
    return (
      <section>
        <SectionLabel icon="Target">{t("intent.title")}</SectionLabel>
        <div style={s.card}>
          <div style={s.message} aria-live="polite">
            <strong>{derive.isPending ? t("intent.autoDerivingTitle") : t("intent.emptyTitle")}</strong>
            <span>{derive.isPending ? t("intent.autoDerivingBody") : t("intent.emptyBody")}</span>
          </div>
          <div>
            <Button
              kind="primary"
              size="sm"
              icon="Sparkles"
              loading={derive.isPending}
              disabled={derive.isPending || !prId}
              onClick={() => derive.mutate({})}
            >
              {derive.isPending ? t("intent.deriving") : t("intent.derive")}
            </Button>
          </div>
          <IntentError error={derive.error} />
          {children}
        </div>
      </section>
    );
  }

  const conf = confidenceColors(intent.confidence);
  const levelLabel = t(`intent.${CONFIDENCE_LABEL_KEY[intent.confidence]}`);

  return (
    <section>
      <SectionLabel
        icon="Target"
        right={
          <div style={s.headerRight}>
            <Badge color={conf.color} bg={conf.bg}>
              {t("intent.confidence", { level: levelLabel })}
            </Badge>
            {intent.stale && (
              <Badge color="var(--warn)" bg="var(--warn-bg)" icon="AlertTriangle">
                {t("intent.stale")}
              </Badge>
            )}
            <Button
              kind="secondary"
              size="sm"
              icon="RefreshCw"
              loading={derive.isPending}
              disabled={derive.isPending}
              onClick={() => derive.mutate({ force: true })}
            >
              {t("intent.rederive")}
            </Button>
          </div>
        }
      >
        {t("intent.title")}
      </SectionLabel>
      <div style={s.card}>
        <blockquote style={s.summary}>{intent.intent}</blockquote>

        <div style={s.columns}>
          <ScopeList label={t("intent.inScope")} items={intent.in_scope} mark="in" none={t("intent.none")} />
          <ScopeList label={t("intent.outOfScope")} items={intent.out_of_scope} mark="out" none={t("intent.none")} />
        </div>

        <div style={s.sourcesRow}>
          <span style={s.sourcesLabel}>{t("intent.sources")}</span>
          {intent.sources
            .filter((src) => src.kind !== "title")
            .map((src, i) => (
              <Badge key={`${src.kind}-${src.ref ?? i}`} mono={src.kind === "issue" || src.kind === "plan" || src.kind === "spec"}>
                {t(`intent.${SOURCE_LABEL_KEY[src.kind]}`, { ref: sourceRef(src) })}
                {SOURCE_STATUS_KEY[src.status] && ` · ${t(`intent.${SOURCE_STATUS_KEY[src.status]}`)}`}
              </Badge>
            ))}
        </div>

        <div style={s.meta}>{t("intent.modelInfo", { provider: intent.provider, model: intent.model })}</div>
        <IntentError error={derive.error} />
        {children}
      </div>
    </section>
  );
}

/** Derive failure: a missing provider key links to Settings; anything else shows the message. */
function IntentError({ error }: { error: Error | null }) {
  const t = useTranslations("prReview");
  if (!error) return null;
  const keyProvider =
    error instanceof ApiError && error.code === "llm_key_missing" ? missingKeyProvider(error.details) : null;
  if (keyProvider) {
    return (
      <div style={s.message} role="alert">
        <span>{t("intent.keyMissing", { provider: keyProvider })}</span>
        <Link href="/settings/api-keys">{t("intent.keyMissingLink")}</Link>
      </div>
    );
  }
  return (
    <div style={s.error} role="alert">
      {t("intent.deriveFailed", { message: error.message })}
    </div>
  );
}

function ScopeList({ label, items, mark, none }: { label: string; items: string[]; mark: "in" | "out"; none: string }) {
  return (
    <div>
      <div style={s.listLabel}>{label}</div>
      {items.length === 0 ? (
        <div style={s.none}>{none}</div>
      ) : (
        <ul style={s.list}>
          {items.map((item, i) => (
            <li key={`${i}-${item}`} style={s.item}>
              {mark === "in" ? (
                <Icon.Check size={14} style={s.markIn} />
              ) : (
                <Icon.X size={14} style={s.markOut} />
              )}
              <span>{item}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
