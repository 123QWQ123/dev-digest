/* BlastGraph — own SVG (no graph library). Names are SVG text nodes (escaped by React); caller
   nodes link to the line on GitHub through callerHref, the only place an href is built. */
"use client";

import React, { useMemo } from "react";
import { useTranslations } from "next-intl";
import type { DownstreamImpactReport } from "@devdigest/shared";
import { callerHref } from "../../helpers";
import { GRAPH_MAX_NODES, NODE_H, NODE_W } from "./constants";
import { layoutGraph, type GraphNode, type GraphNodeKind } from "./layout";
import { NODE_COLOR, s } from "./styles";

interface BlastGraphProps {
  groups: DownstreamImpactReport[];
  repoFullName: string | null;
  indexedSha: string | null;
  headSha: string;
}

const LEGEND: readonly GraphNodeKind[] = ["symbol", "caller", "endpoint", "cron"];

export function BlastGraph({ groups, repoFullName, indexedSha, headSha }: BlastGraphProps) {
  const t = useTranslations("blast");
  const layout = useMemo(
    () =>
      layoutGraph(groups, GRAPH_MAX_NODES, (file, line) => callerHref(repoFullName, indexedSha, headSha, file, line)),
    [groups, repoFullName, indexedSha, headSha],
  );

  if (layout.nodes.length === 0) return <div style={s.empty}>{t("graph.empty")}</div>;

  return (
    <div>
      <div style={s.scroll}>
        <svg role="img" aria-label={t("graph.ariaLabel")} viewBox={`0 0 ${layout.width} ${layout.height}`} style={s.svg}>
          {layout.edges.map((e) => (
            <path
              key={e.id}
              d={e.path}
              fill="none"
              stroke="var(--border-strong)"
              strokeWidth={1.2}
              strokeDasharray={e.dashed ? "4 3" : undefined}
            />
          ))}
          {layout.nodes.map((n) => (
            <NodeShape key={n.id} node={n} />
          ))}
        </svg>
      </div>
      <div style={s.legend}>
        {LEGEND.map((k) => (
          <span key={k} style={s.legendItem}>
            <span style={s.swatch(k)} />
            {t(`legend.${k}`)}
          </span>
        ))}
      </div>
    </div>
  );
}

function NodeShape({ node }: { node: GraphNode }) {
  const c = NODE_COLOR[node.kind];
  const body = (
    <>
      <title>{node.title}</title>
      <rect x={node.x} y={node.y} width={NODE_W} height={NODE_H} rx={5} fill={c.fill} stroke={c.stroke} />
      <text x={node.x + 8} y={node.y + NODE_H / 2 + 4} style={s.text}>
        {node.label}
      </text>
    </>
  );
  return node.href ? (
    <a href={node.href} target="_blank" rel="noopener noreferrer">
      {body}
    </a>
  ) : (
    <g>{body}</g>
  );
}
