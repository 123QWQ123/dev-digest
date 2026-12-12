---
type: regex
target: files
pattern: 'toMatch(Inline)?Snapshot'
match: not_contains
weight: 1
---

The tests use no toMatchSnapshot / toMatchInlineSnapshot
