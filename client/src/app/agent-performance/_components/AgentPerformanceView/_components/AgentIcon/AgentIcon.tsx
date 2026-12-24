import React from "react";
import { Icon } from "@devdigest/ui";
import { NEUTRAL_AGENT_COLOR } from "../../constants";
import { s } from "./styles";

/** The processor icon before an agent's name. Decorative: the name beside it says who it is. */
export function AgentIcon({ color = NEUTRAL_AGENT_COLOR }: { color?: string }) {
  return (
    <span aria-hidden="true" data-testid="agent-icon" style={s.icon(color)}>
      <Icon.Cpu size={14} />
    </span>
  );
}
