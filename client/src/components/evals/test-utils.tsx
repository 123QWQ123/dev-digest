/* Shared fixtures for the Evals tab tests (not shipped: only imported by *.test.tsx). */
import React from "react";
import { render } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { EvalCaseRecord, EvalRunSummary } from "@devdigest/shared";
import type { AbstractIntlMessages } from "next-intl";

export const evalCase = (over: Partial<EvalCaseRecord> = {}): EvalCaseRecord => ({
  id: "c1",
  owner_kind: "agent",
  owner_id: "a1",
  name: "stripe-key-leak",
  kind: "must_find",
  status: "confirmed",
  source_finding_id: null,
  pr_id: null,
  file: "src/config.ts",
  start_line: 11,
  end_line: 12,
  severity: "CRITICAL",
  category: "security",
  title: null,
  notes: null,
  created_at: "2026-12-10T10:00:00Z",
  updated_at: "2026-12-10T10:00:00Z",
  last_result: null,
  check_running: false,
  ...over,
});

export const evalRun = (over: Partial<EvalRunSummary> = {}): EvalRunSummary => ({
  id: "r1",
  owner_kind: "agent",
  agent_id: "a1",
  agent_name: "Reviewer",
  skill_id: null,
  skill_name: null,
  skill_version: null,
  host_agent_id: null,
  host_agent_name: null,
  host_agent_version: null,
  status: "done",
  error: null,
  trials: 1,
  agent_version: 3,
  model: "gpt-4.1",
  provider: "openai",
  dataset_version: 2,
  dataset_hash: "h",
  metrics: { recall: 0.8, precision: 0.5, grounding_pass_rate: 1, traces_passed: 3, traces_total: 4, unlabeled: 2, invalid_citations: 0 },
  cost_usd: 0.01,
  started_at: "2026-12-10T10:00:00Z",
  finished_at: "2026-12-10T10:05:00Z",
  ...over,
});

/** `evalMessages` = messages/en/eval.json, imported by the test (the `@/` rule forbids a deep relative import here). */
export function renderWithProviders(ui: React.ReactElement, evalMessages: AbstractIntlMessages) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <NextIntlClientProvider locale="en" messages={{ eval: evalMessages }}>
      <QueryClientProvider client={qc}>{ui}</QueryClientProvider>
    </NextIntlClientProvider>,
  );
}
