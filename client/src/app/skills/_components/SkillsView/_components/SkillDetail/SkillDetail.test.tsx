import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { Skill } from "@devdigest/shared";
import skillsMessages from "../../../../../../../messages/en/skills.json";
import contextMessages from "../../../../../../../messages/en/context.json";

vi.mock("@/lib/toast", () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
vi.mock("@/lib/hooks/skills", () => ({
  useUpdateSkill: () => ({ mutate: vi.fn(), isPending: false }),
  useDeleteSkill: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@/lib/repo-context", () => ({ useActiveRepo: () => ({ repoId: "r1" }) }));
vi.mock("@/lib/hooks/context", () => ({
  useContextFiles: () => ({
    data: [
      { path: "specs/a.md", tokens: 10, type: "specs" },
      { path: "docs/b.md", tokens: 20, type: "docs" },
    ],
    isLoading: false,
    isError: false,
  }),
  useContextAttachments: () => ({
    data: {
      repo_id: "r1",
      owner: { kind: "skill", id: "sk1", name: "x" },
      items: [{ path: "docs/b.md", tokens: 20, missing: false, type: "docs" }],
      total_tokens: 20,
      budget: 8000,
      effective: [],
    },
    isLoading: false,
    isError: false,
  }),
  useSetContextAttachments: () => ({ mutate: vi.fn(), isError: false }),
  useContextFile: () => ({ data: undefined, isLoading: false, isError: false }),
}));

import { SkillDetail } from "./SkillDetail";

afterEach(cleanup);

const SKILL: Skill = {
  id: "sk1",
  name: "house-rules",
  description: "d",
  type: "rubric",
  source: "manual",
  body: "b",
  enabled: true,
  version: 3,
};

describe("SkillDetail Context tab", () => {
  it("AC-7: ?tab=context shows the skill's attachments and the serialized block", () => {
    render(
      <NextIntlClientProvider locale="en" messages={{ skills: skillsMessages, context: contextMessages }}>
        <SkillDetail skill={SKILL} tab="context" onTab={() => {}} onDeleted={() => {}} />
      </NextIntlClientProvider>,
    );
    expect(screen.getByRole("button", { name: "Context" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "docs/b.md" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "specs/a.md" })).not.toBeChecked();
    expect(screen.getByText("Serializes as")).toBeInTheDocument();
  });
});
