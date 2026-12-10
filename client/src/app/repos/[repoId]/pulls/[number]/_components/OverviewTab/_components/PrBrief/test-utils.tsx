/* Shared fixtures + render helper for the PR Brief tests (not a test file itself). */
import React from "react";
import { render } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { FindingRecord, PrBriefRecord, ReviewRecord } from "@devdigest/shared";
import brief from "@/../messages/en/brief.json";
import prReview from "@/../messages/en/prReview.json";
import blast from "@/../messages/en/blast.json";
import common from "@/../messages/en/common.json";
import shell from "@/../messages/en/shell.json";

export function renderWithBrief(ui: React.ReactElement) {
  return render(
    <NextIntlClientProvider locale="en" messages={{ brief, prReview, blast, common, shell }}>
      {ui}
    </NextIntlClientProvider>,
  );
}

export function makeBrief(over: Partial<PrBriefRecord> = {}): PrBriefRecord {
  return {
    pr_id: "p1",
    head_sha: "abcdef1234567",
    generated_at: "2026-12-10T10:00:00.000Z",
    summary: "Adds rate limiting to public endpoints.",
    intent: { intent: "Add rate limiting", in_scope: ["middleware"], out_of_scope: ["auth"] },
    blast: { changed_symbols: [], downstream: [], summary: "" },
    risks: { risks: [] },
    history: { history: [] },
    review_focus: [],
    missing_inputs: [],
    intent_stale: false,
    trimmed_inputs: [],
    file_snapshot: { complete: true, files_read: 3, files_total: 3 },
    provider: "openai",
    model: "gpt-4.1",
    tokens_in: 8200,
    tokens_out: 1300,
    cost_usd: 0.014,
    ...over,
  };
}

export function makeFinding(over: Partial<FindingRecord> = {}): FindingRecord {
  return {
    id: "f1",
    review_id: "r1",
    severity: "CRITICAL",
    category: "bug",
    title: "t",
    file: "src/a.ts",
    start_line: 1,
    end_line: 1,
    rationale: "r",
    suggestion: null,
    confidence: 0.9,
    accepted_at: null,
    dismissed_at: null,
    ...over,
  } as FindingRecord;
}

export function makeReview(over: Partial<ReviewRecord> = {}): ReviewRecord {
  return {
    id: "rv1",
    pr_id: "p1",
    agent_id: "a1",
    run_id: "run1",
    agent_name: "Security Reviewer",
    kind: "review",
    verdict: "request_changes",
    summary: "bad",
    score: 61,
    model: "m",
    out_of_scope_dropped: 0,
    created_at: "2026-12-10T09:00:00.000Z",
    findings: [],
    ...over,
  } as ReviewRecord;
}
