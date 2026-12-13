---
type: regex
target: files
pattern: 'Date\.now\(\)|new Date\(\)'
match: count:2
weight: 1
---

The tests never read the real time: Date.now() / new Date() occur only in review-age.ts itself (its 2 calls)
