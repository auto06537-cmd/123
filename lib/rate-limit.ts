type RateLimitEntry = {
  count: number;
  resetAt: number;
};

type RateLimitConfig = {
  maxAttempts: number;
  windowMs: number;
  nowMs?: number;
};

const buckets = new Map<string, Map<string, RateLimitEntry>>();
const MAX_KEYS_PER_BUCKET = 2000;

function getBucket(name: string) {
  let bucket = buckets.get(name);
  if (!bucket) {
    bucket = new Map<string, RateLimitEntry>();
    buckets.set(name, bucket);
  }
  return bucket;
}

function pruneBucket(bucket: Map<string, RateLimitEntry>, nowMs: number) {
  if (bucket.size < MAX_KEYS_PER_BUCKET) return;
  for (const [key, entry] of bucket.entries()) {
    if (entry.resetAt <= nowMs) bucket.delete(key);
  }
  if (bucket.size >= MAX_KEYS_PER_BUCKET) {
    const oldest = bucket.keys().next().value;
    if (oldest !== undefined) bucket.delete(oldest);
  }
}

export function getClientRateLimitKey(req: { headers: { get(name: string): string | null } }): string {
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const realIp = req.headers.get("x-real-ip")?.trim();
  const raw = forwarded || realIp || "local";
  return raw.slice(0, 128);
}

export function checkRateLimit(bucketName: string, key: string, config: RateLimitConfig) {
  const nowMs = config.nowMs ?? Date.now();
  const bucket = getBucket(bucketName);
  const entry = bucket.get(key);
  if (!entry || entry.resetAt <= nowMs) {
    return { allowed: true, retryAfterSeconds: 0 };
  }
  if (entry.count >= config.maxAttempts) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - nowMs) / 1000)),
    };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

export function recordRateLimitAttempt(bucketName: string, key: string, config: RateLimitConfig) {
  const nowMs = config.nowMs ?? Date.now();
  const bucket = getBucket(bucketName);
  pruneBucket(bucket, nowMs);
  const entry = bucket.get(key);
  if (!entry || entry.resetAt <= nowMs) {
    const next = { count: 1, resetAt: nowMs + config.windowMs };
    bucket.set(key, next);
    return { allowed: next.count <= config.maxAttempts, retryAfterSeconds: 0 };
  }
  entry.count += 1;
  if (entry.count > config.maxAttempts) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - nowMs) / 1000)),
    };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

export function resetRateLimit(bucketName: string, key: string) {
  buckets.get(bucketName)?.delete(key);
}

export function clearAllRateLimits() {
  buckets.clear();
}
