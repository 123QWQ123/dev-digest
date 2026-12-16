/* AgentEditor — agent config editor: Config (model + system prompt) and
   Skills (attach / enable / reorder, M2), Context (repo docs) and Stats. Evals/CI arrive with M6.
   Tab state lives in ?tab=. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Tabs } from "@devdigest/ui";
import type { Agent } from "@devdigest/shared";
import { ConfigTab } from "./_components/ConfigTab";
import { SkillsTab } from "./_components/SkillsTab";
import { ContextAttachTab } from "@/components/project-context";
import { EvalsTab } from "./_components/EvalsTab";
import { StatsTab } from "./_components/StatsTab";
import { CiTab } from "./_components/CiTab";
import { TABS } from "./constants";
import { s } from "./styles";

export function AgentEditor({ agent, tab, onTab }: { agent: Agent; tab: string; onTab: (t: string) => void }) {
  const t = useTranslations("agents");
  const tabs = TABS.map((tb) => ({ key: tb.key, label: t(tb.labelKey), icon: tb.icon }));
  return (
    <div style={s.wrap}>
      <div style={s.tabsBar}>
        <Tabs tabs={tabs} value={tab} onChange={onTab} pad="0 24px" />
      </div>
      <div style={s.body}>
        <TabBody agent={agent} tab={tab} />
      </div>
    </div>
  );
}

/** The open tab's content. `key`: switching agents remounts the tab with that agent's state. */
function TabBody({ agent, tab }: { agent: Agent; tab: string }) {
  if (tab === "skills") return <SkillsTab key={agent.id} agentId={agent.id} />;
  if (tab === "context") return <ContextAttachTab key={agent.id} ownerKind="agent" ownerId={agent.id} variant="agent" />;
  if (tab === "evals") return <EvalsTab key={agent.id} agentId={agent.id} />;
  if (tab === "stats") return <StatsTab agentId={agent.id} />;
  if (tab === "ci") return <CiTab key={agent.id} agent={agent} />;
  return <ConfigTab key={agent.id} agent={agent} />;
}
