/* IntentSection — the intent a run used (provider/model, confidence, sources,
   cache) and the findings the scope filter dropped as out of scope. Refs and
   counts only: the trace never carries source content. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Badge } from "@devdigest/ui";
import type { RunTrace } from "@devdigest/shared";
import { s } from "../../styles";
import { is } from "./styles";
import { TraceSection } from "../TraceSection";
import { Row } from "../atoms";

const OUT_OF_SCOPE = "out_of_scope";
type TraceIntent = NonNullable<RunTrace["intent"]>;
const STATUS_KEY = {
  used: "trace.intent.statusUsed",
  truncated: "trace.intent.statusTruncated",
  unresolved: "trace.intent.statusUnresolved",
} as const satisfies Record<TraceIntent["sources"][number]["status"], string>;
const CONFIDENCE_KEY = {
  high: "trace.intent.confidenceHigh",
  medium: "trace.intent.confidenceMedium",
  low: "trace.intent.confidenceLow",
} as const satisfies Record<TraceIntent["confidence"], string>;
const KIND_KEY = {
  title: "trace.intent.kindTitle",
  description: "trace.intent.kindDescription",
  issue: "trace.intent.kindIssue",
  plan: "trace.intent.kindPlan",
  spec: "trace.intent.kindSpec",
  commits: "trace.intent.kindCommits",
  outline: "trace.intent.kindOutline",
  external: "trace.intent.kindExternal",
} as const satisfies Record<TraceIntent["sources"][number]["kind"], string>;

export function IntentSection({
  intent,
  dropped,
}: {
  intent: RunTrace["intent"];
  dropped: RunTrace["dropped"];
}) {
  const t = useTranslations("runs");
  const outOfScope = (dropped ?? []).filter((d) => d.reason === OUT_OF_SCOPE);
  return (
    <TraceSection
      icon="FileText"
      title={t("trace.intent.title")}
      right={outOfScope.length > 0 ? <Badge color="var(--text-muted)">{outOfScope.length}</Badge> : undefined}
    >
      {!intent ? (
        <span style={s.noToolCalls}>{t("trace.intent.none")}</span>
      ) : (
        <div style={s.configList}>
          <Row label={t("trace.intent.model")}>
            <span className="mono" style={s.configModel}>
              {intent.provider} · {intent.model}
            </span>
          </Row>
          <Row label={t("trace.intent.confidence")}>
            <span>{t(CONFIDENCE_KEY[intent.confidence])}</span>
          </Row>
          <Row label={t("trace.intent.cache")}>
            <span>{t(intent.cache === "hit" ? "trace.intent.cacheHit" : "trace.intent.cacheDerived")}</span>
          </Row>
          <Row label={t("trace.intent.sources")}>
            <div style={s.specsWrap}>
              {intent.sources.map((src, i) => (
                <span key={`${src.kind}-${src.ref ?? i}`} className="mono" style={s.spec}>
                  {t(KIND_KEY[src.kind])}
                  {src.ref ? ` ${src.ref}` : ""} · {t(STATUS_KEY[src.status])}
                </span>
              ))}
            </div>
          </Row>
        </div>
      )}
      <div style={is.droppedBlock}>
        <div style={s.statLabel}>{t("trace.intent.droppedTitle")}</div>
        {outOfScope.length === 0 ? (
          <span style={s.noToolCalls}>{t("trace.intent.droppedNone")}</span>
        ) : (
          <ul style={is.droppedList}>
            {outOfScope.map((d) => (
              <li key={d.finding.id}>
                <strong>{d.finding.severity}</strong> {d.finding.title}{" "}
                <span className="mono" style={is.droppedLocation}>
                  {d.finding.file}:{d.finding.start_line}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </TraceSection>
  );
}
