/* RiskAreas — the model's grounded risks as bordered rows: icon by kind coloured by severity
   (severity also as accessible text), bold title, first file reference; a chevron expands the
   explanation and every reference. Everything the model wrote is rendered as React text.
   Reference activation uses the structured `refs` (never a parsed `path:line` string). */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Icon, SectionLabel } from "@devdigest/ui";
import type { BriefFileRef, BriefRisk } from "@devdigest/shared";
import { formatRef, isChangedFile, type OpenFileTarget } from "../../helpers";
import { RISK_FALLBACK_ICON, RISK_KIND_ICON, RISK_SEVERITY_META } from "./constants";
import { sortRisks } from "./helpers";
import { s } from "./styles";

export function RiskAreas({
  risks,
  changedFiles,
  onOpenFile,
}: {
  risks: BriefRisk[];
  /** Paths of the PR's changed files; a ref outside it is a blast-radius file. */
  changedFiles: ReadonlySet<string>;
  onOpenFile: (target: OpenFileTarget) => void;
}) {
  const t = useTranslations("brief");
  const [notInDiff, setNotInDiff] = React.useState(false);
  const rows = React.useMemo(() => sortRisks(risks), [risks]);

  const openRef = (ref: BriefFileRef) => {
    if (isChangedFile(ref.file, changedFiles)) {
      setNotInDiff(false);
      onOpenFile({ file: ref.file, line: ref.start_line });
    } else {
      setNotInDiff(true);
    }
  };

  return (
    <div>
      <SectionLabel icon="AlertTriangle">{t("riskAreas")}</SectionLabel>
      {rows.length === 0 ? (
        <div style={s.empty}>{t("noRisks")}</div>
      ) : (
        <ul style={s.list}>
          {rows.map((risk, i) => (
            <RiskRow key={`${i}-${risk.title}`} risk={risk} onOpenRef={openRef} />
          ))}
        </ul>
      )}
      {notInDiff && (
        <div style={s.notice} role="status">
          {t("notInDiff")}
        </div>
      )}
    </div>
  );
}

function RiskRow({ risk, onOpenRef }: { risk: BriefRisk; onOpenRef: (ref: BriefFileRef) => void }) {
  const t = useTranslations("brief");
  const [open, setOpen] = React.useState(false);
  const bodyId = React.useId();
  const KindIcon = Icon[RISK_KIND_ICON[risk.kind] ?? RISK_FALLBACK_ICON];
  const first = risk.refs[0];
  return (
    <li style={s.row}>
      <div style={s.head}>
        <span role="img" aria-label={t(`severity.${risk.severity}`)} style={s.icon(RISK_SEVERITY_META[risk.severity].color)}>
          <KindIcon size={16} />
        </span>
        <div style={s.text}>
          <span style={s.title} title={risk.title}>
            {risk.title}
          </span>
          {first && (
            <button type="button" className="mono" style={s.ref} onClick={() => onOpenRef(first)}>
              {formatRef(first)}
            </button>
          )}
        </div>
        <button
          type="button"
          style={s.chevron(open)}
          aria-expanded={open}
          aria-controls={bodyId}
          aria-label={t(open ? "collapse" : "expand")}
          onClick={() => setOpen((o) => !o)}
        >
          <Icon.ChevronDown size={15} />
        </button>
      </div>
      {open && (
        <div id={bodyId} style={s.body}>
          <p style={s.explanation}>{risk.explanation}</p>
          <ul style={s.refList} aria-label={t("riskRefs")}>
            {risk.refs.map((ref, i) => (
              <li key={`${i}-${ref.file}-${ref.start_line}`}>
                <button type="button" className="mono" style={s.ref} onClick={() => onOpenRef(ref)}>
                  {formatRef(ref)}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </li>
  );
}
