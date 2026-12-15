"use client";

import { useParams, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { AppShell } from "@/components/app-shell";
import { CaseEditor } from "@/components/evals/CaseEditor";
import { s } from "./styles";

/* Route: /skills/:id/cases/new — Case Editor for a skill's eval case; returns to the skill's Evals tab. */
export default function NewSkillEvalCasePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const t = useTranslations("eval");
  const back = () => router.push(`/skills/${id}?tab=evals`);
  return (
    <AppShell
      crumb={[
        { label: t("page.crumbSkillsLab") },
        { label: t("page.crumbSkills"), href: "/skills" },
        { label: t("page.crumbEvals"), href: `/skills/${id}?tab=evals` },
        { label: t("page.crumbNewCase") },
      ]}
    >
      <div style={s.page}>
        <h1 style={s.title}>{t("caseForm.title")}</h1>
        <CaseEditor owner={{ kind: "skill", id }} onSaved={back} onCancel={back} />
      </div>
    </AppShell>
  );
}
