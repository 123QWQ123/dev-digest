/* Columns view: one card per agent, side by side (horizontal scroll when there are many). */
"use client";

import React from "react";
import type { AgentColumn } from "@devdigest/shared";
import { ColumnCard } from "./_components/ColumnCard";
import { s } from "./styles";

interface ColumnsViewProps {
  columns: AgentColumn[];
  onViewTrace: (runId: string) => void;
}

export function ColumnsView({ columns, onViewTrace }: ColumnsViewProps) {
  return (
    <div style={s.row}>
      {columns.map((c) => (
        <ColumnCard key={c.run_id} column={c} onViewTrace={onViewTrace} />
      ))}
    </div>
  );
}
