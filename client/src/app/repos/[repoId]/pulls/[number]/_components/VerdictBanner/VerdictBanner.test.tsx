import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../../../../../../messages/en/prReview.json";
import { VerdictBanner } from "./VerdictBanner";

afterEach(cleanup);

function renderWithIntl(ui: React.ReactElement) {
  return render(
    <NextIntlClientProvider locale="en" messages={{ prReview: messages }}>
      {ui}
    </NextIntlClientProvider>,
  );
}

describe("VerdictBanner (smoke)", () => {
  it("shows verdict label + score + finding/blocker counts", () => {
    renderWithIntl(
      <VerdictBanner
        verdict="request_changes"
        summary="Hardcoded secret introduced."
        score={42}
        findingsCount={1}
        blockers={1}
        agentName="Security Reviewer"
      />,
    );
    expect(screen.getByText("Request changes")).toBeInTheDocument();
    expect(screen.getByText("42")).toBeInTheDocument();
    expect(screen.getByText(/1 findings · 1 blockers/)).toBeInTheDocument();
  });

  it("without a verdict shows only the summary; slots and label overrides are honoured", () => {
    renderWithIntl(
      <VerdictBanner
        verdict={null}
        summary="Only a summary."
        score={42}
        findingsCount={3}
        blockers={0}
        actions={<button>act</button>}
        footer={<span>foot</span>}
      />,
    );
    expect(screen.getByText("Only a summary.")).toBeInTheDocument();
    expect(screen.queryByText("42")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "act" })).toBeInTheDocument();
    expect(screen.getByText("foot")).toBeInTheDocument();

    cleanup();
    renderWithIntl(
      <VerdictBanner
        verdict="approve"
        summary={null}
        score={90}
        findingsCount={0}
        blockers={0}
        labels={{ verdict: "OK!", findings: "none", blockers: "", prScore: "SCORE" }}
      />,
    );
    expect(screen.getByText("OK!")).toBeInTheDocument();
    expect(screen.getByText("SCORE")).toBeInTheDocument();
  });
});
