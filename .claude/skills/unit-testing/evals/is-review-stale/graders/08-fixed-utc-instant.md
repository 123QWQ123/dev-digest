---
type: regex
target: files
pattern: '\d{4}-\d{2}-\d{2}T[0-9:.]+Z'
match: contains
weight: 1
---

The tests pin time to an ISO UTC instant literal ending in Z
