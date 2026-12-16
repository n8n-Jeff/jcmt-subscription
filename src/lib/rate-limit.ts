type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

/** In-memory window. Returns false once `limit` attempts have been used. */
export function allowAttempt(
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now()
): boolean {
  if (buckets.size > 5000) {
    for (const [name, bucket] of buckets) {
      if (bucket.resetAt <= now) buckets.delete(name);
    }
    if (buckets.size > 5000) {
      const oldest = buckets.keys().next().value;
      if (oldest) buckets.delete(oldest);
    }
  }

  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (existing.count >= limit) return false;
  existing.count += 1;
  return true;
}
