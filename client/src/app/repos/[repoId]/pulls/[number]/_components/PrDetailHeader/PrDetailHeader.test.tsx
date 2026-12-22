/** PrDetailHeader — the status badge uses the same label as the PR list. */
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { PrDetail } from "@/lib/types";
import prReview from "../../../../../../../../messages/en/prReview.json";
import multiAgent from "../../../../../../../../messages/en/multiAgent.json";

vi.mock("@/lib/hooks/multi-agent", () => ({ useLatestMultiRun: () => ({ data: null }) }));
vi.mock("../AgentPicker", () => ({ AgentPicker: () => null }));

import { PrDetailHeader } from "./PrDetailHeader";

afterEach(cleanup);

const pr = (status: string) =>
  ({
    number: 482,
    title: "Add rate limiting",
    author: "marisa.koch",
    branch: "feat/x",
    base: "main",
    additions: 1,
    deletions: 2,
    files_count: 9,
    status,
  }) as PrDetail;

describe("PrDetailHeader status", () => {
  it.each([
    ["needs_review", "Needs review"],
    ["reviewed", "Reviewed"],
    ["merged", "Merged"],
  ])("shows %s as %s", (status, label) => {
    render(
      <NextIntlClientProvider locale="en" messages={{ prReview, multiAgent }}>
        <PrDetailHeader pr={pr(status)} prId={null} tab="overview" findingsCount={0} onSetTab={() => {}} />
      </NextIntlClientProvider>,
    );
    // The human-readable label is shown, not the raw enum value.
    expect(screen.getByText(label)).toBeInTheDocument();
  });
});
