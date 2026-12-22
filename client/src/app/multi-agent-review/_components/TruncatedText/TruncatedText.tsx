/* TruncatedText — one-line ellipsis text; hover shows the full text (title), keyboard focus expands it. */
"use client";

import React from "react";

interface TruncatedTextProps {
  text: string;
  mono?: boolean;
}

export function TruncatedText({ text, mono }: TruncatedTextProps) {
  const [focused, setFocused] = React.useState(false);
  return (
    <span
      title={text}
      tabIndex={0}
      className={mono ? "mono" : undefined}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={{
        display: "block",
        minWidth: 0,
        overflow: focused ? "visible" : "hidden",
        textOverflow: focused ? "clip" : "ellipsis",
        whiteSpace: focused ? "normal" : "nowrap",
        overflowWrap: "anywhere",
      }}
    >
      {text}
    </span>
  );
}
