/**
 * A small in-memory limit per visitor. On serverless hosting each instance counts separately,
 * so this slows misuse but is not a hard cap. The provider's own usage limit is the backstop.
 */
export function createLimiter(max: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  return (key: string, now = Date.now()): boolean => {
    const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (recent.length >= max) { hits.set(key, recent); return false; }
    recent.push(now);
    hits.set(key, recent);
    if (hits.size > 5000) for (const [k, v] of hits) if (now - (v.at(-1) ?? 0) > windowMs) hits.delete(k);
    return true;
  };
}
