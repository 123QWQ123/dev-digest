"use client";

import { useParams, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { AppShell } from "@/components/app-shell";
import { CaseEditor } from "@/components/evals/CaseEditor";

/* Route: /evals/:agentId/cases/new — Case Editor; returns to the agent's Evals tab. */
export default function NewEvalCasePage() {
  const { agentId } = useParams<{ agentId: string }>();
  const router = useRouter();
  const t = useTranslations("eval");
  const back = () => router.push(`/agents/${agentId}?tab=evals`);
  return (
    <AppShell
      crumb={[
        { label: t("page.crumbSkillsLab") },
        { label: t("page.crumbAgents"), href: "/agents" },
        { label: t("page.crumbEvals"), href: `/agents/${agentId}?tab=evals` },
        { label: t("page.crumbNewCase") },
      ]}
    >
      <div style={{ padding: 28 }}>
        <h1 style={{ fontSize: 18, fontWeight: 700, marginBottom: 16 }}>{t("caseForm.title")}</h1>
        <CaseEditor agentId={agentId} onSaved={back} onCancel={back} />
      </div>
    </AppShell>
  );
}
