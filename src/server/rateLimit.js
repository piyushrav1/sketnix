const buckets = new Map();
const MAX_BUCKETS = 10000;
let lastCleanup = Date.now();

export function checkRateLimit(key, limit, windowMs) {
  const now = Date.now();
  if (now - lastCleanup > 5 * 60 * 1000 || buckets.size >= MAX_BUCKETS) {
    for (const [k, entry] of buckets.entries()) {
      if (now > entry.resetAt) buckets.delete(k);
    }
    while (buckets.size >= MAX_BUCKETS) {
      const oldestKey = buckets.keys().next().value;
      if (oldestKey === undefined) break;
      buckets.delete(oldestKey);
    }
    lastCleanup = now;
  }

  const current = buckets.get(key);
  if (!current || now > current.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: limit - 1, retryAfterSec: 0 };
  }

  if (current.count >= limit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil((current.resetAt - now) / 1000))
    };
  }

  current.count += 1;
  return { allowed: true, remaining: limit - current.count, retryAfterSec: 0 };
}

