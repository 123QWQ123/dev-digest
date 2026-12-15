"use client";

import { useParams } from "next/navigation";
import { AgentEvalDashboard } from "./_components/AgentEvalDashboard";

/* Route: /evals/:agentId — eval dashboard of one agent. */
export default function AgentEvalDashboardPage() {
  const { agentId } = useParams<{ agentId: string }>();
  return <AgentEvalDashboard agentId={agentId} />;
}
