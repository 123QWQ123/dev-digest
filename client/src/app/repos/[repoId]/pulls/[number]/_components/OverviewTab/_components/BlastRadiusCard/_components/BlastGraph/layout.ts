/* layoutGraph — pure layout for the blast graph: three columns (changed symbol → caller
   function → endpoint / cron), one node per distinct item, cubic Bezier edges. Callers are
   known per symbol; endpoints/crons are known per symbol too (not per caller), so those edges
   start at the symbol and are dashed. */
import type { DownstreamImpactReport } from "@devdigest/shared";
import { COL_X, GRAPH_WIDTH, LABEL_MAX_CHARS, NODE_H, NODE_W, PAD_Y, ROW_H } from "./constants";

export type GraphNodeKind = "symbol" | "caller" | "endpoint" | "cron";

export interface GraphNode {
  id: string;
  kind: GraphNodeKind;
  label: string;
  /** Full text for the tooltip (the label is clipped). */
  title: string;
  x: number;
  y: number;
  href: string | null;
}

export interface GraphEdge {
  id: string;
  path: string;
  dashed: boolean;
}

export interface GraphLayout {
  nodes: GraphNode[];
  edges: GraphEdge[];
  width: number;
  height: number;
  truncated: boolean;
}

const COLUMN: Record<GraphNodeKind, 0 | 1 | 2> = { symbol: 0, caller: 1, endpoint: 2, cron: 2 };

export function clip(text: string, max = LABEL_MAX_CHARS): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function edgePath(from: GraphNode, to: GraphNode): string {
  const x1 = from.x + NODE_W;
  const y1 = from.y + NODE_H / 2;
  const x2 = to.x;
  const y2 = to.y + NODE_H / 2;
  const mx = (x1 + x2) / 2;
  return `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;
}

export function layoutGraph(
  groups: DownstreamImpactReport[],
  maxNodes: number,
  linkFor: (file: string, line: number) => string | null,
): GraphLayout {
  const nodes = new Map<string, GraphNode>();
  const edges = new Map<string, GraphEdge>();
  const rows: Record<0 | 1 | 2, number> = { 0: 0, 1: 0, 2: 0 };
  let truncated = false;

  /** Returns the existing or new node; null when the cap is reached. */
  const node = (id: string, kind: GraphNodeKind, title: string, href: string | null = null): GraphNode | null => {
    const existing = nodes.get(id);
    if (existing) return existing;
    if (nodes.size >= maxNodes) {
      truncated = true;
      return null;
    }
    const col = COLUMN[kind];
    const created: GraphNode = { id, kind, label: clip(title), title, x: COL_X[col], y: PAD_Y + rows[col] * ROW_H, href };
    rows[col] += 1;
    nodes.set(id, created);
    return created;
  };
  const edge = (from: GraphNode, to: GraphNode, dashed: boolean) => {
    const id = `${from.id}>${to.id}`;
    if (!edges.has(id)) edges.set(id, { id, path: edgePath(from, to), dashed });
  };

  for (const g of groups) {
    const sym = node(`s:${g.file}::${g.symbol}`, "symbol", g.symbol);
    if (!sym) break;
    for (const c of g.callers) {
      const cn = node(`c:${c.file}::${c.name}`, "caller", c.name, linkFor(c.file, c.line));
      if (cn) edge(sym, cn, false);
    }
    for (const e of g.endpoints_affected) {
      const en = node(`e:${e}`, "endpoint", e);
      if (en) edge(sym, en, true);
    }
    for (const k of g.crons_affected) {
      const kn = node(`k:${k}`, "cron", k);
      if (kn) edge(sym, kn, true);
    }
  }

  return {
    nodes: [...nodes.values()],
    edges: [...edges.values()],
    width: GRAPH_WIDTH,
    height: Math.max(...Object.values(rows), 1) * ROW_H + PAD_Y * 2,
    truncated,
  };
}
