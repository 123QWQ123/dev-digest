/** Lowercase, every run of non `[a-z0-9]` becomes `-`, trimmed; `fallback` when nothing is left. */
export function toSlug(name: string, fallback: 'agent' | 'skill'): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || fallback;
}

/** Slugs for `names` in order; the second and later duplicates get `-2`, `-3`, … */
export function uniqueSlugs(names: string[], fallback: 'agent' | 'skill'): string[] {
  const seen = new Map<string, number>();
  return names.map((n) => {
    const base = toSlug(n, fallback);
    const count = (seen.get(base) ?? 0) + 1;
    seen.set(base, count);
    return count === 1 ? base : `${base}-${count}`;
  });
}
