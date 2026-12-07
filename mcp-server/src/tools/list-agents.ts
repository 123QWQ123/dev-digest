import { LIMITS, type ListAgentsArgs, type ListAgentsOutput } from '../domain/schemas.js';
import { sanitize } from '../domain/text.js';
import type { ToolDeps } from './types.js';

export async function listAgents(deps: ToolDeps, args: ListAgentsArgs): Promise<ListAgentsOutput> {
  const all = await deps.api.listAgents();
  const visible = args.include_disabled ? all : all.filter((a) => a.enabled);
  // system_prompt and the rest of the Agent payload never leave this projection.
  const agents = visible.map((a) => ({
    id: a.id,
    name: sanitize(a.name, LIMITS.agentName),
    description: sanitize(a.description, LIMITS.agentDescription),
    model: sanitize(a.model, LIMITS.agentName),
    enabled: a.enabled,
  }));
  const out: ListAgentsOutput = { agents };
  if (agents.length === 0) {
    out.next_step = 'Create or enable an agent in DevDigest studio → Agents, then call list_agents again';
  }
  return out;
}
