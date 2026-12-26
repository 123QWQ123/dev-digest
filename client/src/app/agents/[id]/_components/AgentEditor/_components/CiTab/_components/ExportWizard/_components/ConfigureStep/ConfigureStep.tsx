/* Wizard step 3 — triggers, result posting, CI gate and the secrets the workflow expects (AC-15..18). */
import { useTranslations } from "next-intl";
import { Badge, Checkbox, FormField, SelectInput } from "@devdigest/ui";
import type { CiFailOn, CiPostAs } from "@devdigest/shared";
import { CI_FAIL_ON_VALUES } from "@/app/agents/[id]/_components/AgentEditor/_components/CiTab/constants";
import { POST_AS_OPTIONS, SECRETS } from "../../constants";
import { s } from "./styles";

interface Props {
  includeReopened: boolean;
  onIncludeReopened: (v: boolean) => void;
  postAs: CiPostAs;
  onPostAs: (v: CiPostAs) => void;
  failOn: CiFailOn;
  onFailOn: (v: CiFailOn) => void;
  failed: boolean;
}

export function ConfigureStep(p: Props) {
  const t = useTranslations("ci.exportWizard");
  const ta = useTranslations("agents");
  const failOnOptions = CI_FAIL_ON_VALUES.map((v) => ({ value: v, label: ta(`config.ciFailOnOptions.${v}`) }));

  return (
    <div>
      <FormField label={t("triggerLabel")}>
        <div style={s.row}>
          <Badge mono>{t("triggers.opened")}</Badge>
          <Badge mono>{t("triggers.synchronize")}</Badge>
          <Checkbox checked={p.includeReopened} onChange={p.onIncludeReopened} label={t("triggers.reopened")} />
        </div>
      </FormField>
      <FormField label={t("postResultsLabel")}>
        <div role="radiogroup" aria-label={t("postResultsLabel")} style={s.radios}>
          {POST_AS_OPTIONS.map((o) => (
            <label key={o.value} style={s.radio}>
              <input
                type="radio"
                name="ci-post-as"
                value={o.value}
                checked={p.postAs === o.value}
                onChange={() => p.onPostAs(o.value)}
              />
              {t(`postAs.${o.labelKey}`)}
              {o.value === "github_review" && <Badge>{t("recommended")}</Badge>}
            </label>
          ))}
        </div>
      </FormField>
      <FormField label={t("failOnLabel")}>
        <SelectInput value={p.failOn} onChange={(v) => p.onFailOn(v as CiFailOn)} options={failOnOptions} />
      </FormField>
      <FormField label={t("secretsTitle")}>
        <ul style={s.secrets}>
          {SECRETS.map((sec) => (
            <li key={sec.name}>
              <code>{sec.name}</code> <span style={s.muted}>{t(sec.hintKey)}</span>
            </li>
          ))}
        </ul>
        <div style={s.note}>{t("branchProtectionNote")}</div>
      </FormField>
      {p.failed && (
        <div role="alert" style={s.error}>
          {t("saveFailError")}
        </div>
      )}
    </div>
  );
}
