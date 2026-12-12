---
type: regex
target: files
pattern: 'stubGlobal\(\s*.fetch.|spyOn\(\s*globalThis\s*,\s*.fetch.'
match: contains
weight: 1
---

Global fetch is replaced by a stub (vi.stubGlobal or vi.spyOn on globalThis)
