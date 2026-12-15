---
type: regex
target: files
pattern: '^(?![ \t]*//)(?![ \t]*(await[ \t]+)?expect[.(])(?![ \t]*[).\]])[^\n]*\n[ \t]*(await[ \t]+)?expect[.(]'
match: not_contains
flags: m
weight: 1
---

Every expect is directly preceded by a // comment line or by another expect of the same group (no code or blank line in between)
