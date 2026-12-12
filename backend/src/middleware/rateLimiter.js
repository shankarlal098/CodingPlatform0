const crypto = require('crypto');
const redisClient = require('../config/redis');

/*
 * Rate limiters backed by Redis.
 *
 *  - tokenBucketLimiter   -> per-user limit on expensive endpoints (/run, /submit)
 *  - slidingWindowLimiter -> exact "N requests in last X seconds" (login)
 *
 * Fail-closed: if Redis errors, the request is blocked with 503.
 *
 * Both run as Lua scripts so the read-calculate-write happens atomically inside
 * Redis (no race between two parallel requests of the same user).
 * Time is taken from Redis (TIME) so multiple API servers agree on "now".
 */

// ---------------------------------------------------------------------------
// Lua: TOKEN BUCKET
// KEYS[1] = bucket key (hash with fields: tokens, ts)
// ARGV[1] = capacity (max tokens)
// ARGV[2] = refill rate in tokens per millisecond
// ARGV[3] = cost of this request (usually 1)
// Returns {allowed(1/0), tokensLeft, retryAfterMs}
// ---------------------------------------------------------------------------
const TOKEN_BUCKET_LUA = `
local key        = KEYS[1]
local capacity   = tonumber(ARGV[1])
local refillPerMs = tonumber(ARGV[2])
local cost       = tonumber(ARGV[3])

local t   = redis.call('TIME')                      -- {seconds, microseconds}
local now = tonumber(t[1]) * 1000 + math.floor(tonumber(t[2]) / 1000)

local data   = redis.call('HMGET', key, 'tokens', 'ts')
local tokens = tonumber(data[1])
local ts     = tonumber(data[2])

if tokens == nil then                               -- first request: full bucket
  tokens = capacity
  ts = now
end

-- lazy refill: add tokens for the time passed since last request
local elapsed = math.max(0, now - ts)
tokens = math.min(capacity, tokens + elapsed * refillPerMs)

local allowed = 0
local retryAfterMs = 0
if tokens >= cost then
  tokens = tokens - cost
  allowed = 1
else
  retryAfterMs = math.ceil((cost - tokens) / refillPerMs)
end

redis.call('HSET', key, 'tokens', tostring(tokens), 'ts', now)
-- after this much idle time the bucket would be full anyway -> let key expire
redis.call('PEXPIRE', key, math.ceil(capacity / refillPerMs))

return {allowed, math.floor(tokens), retryAfterMs}
`;
// ---------------------------------------------------------------------------
// Lua: SLIDING WINDOW LOG (sorted set of request timestamps)
// KEYS[1] = window key (zset)
// ARGV[1] = limit
// ARGV[2] = window size in ms
// ARGV[3] = unique member id for this request
// Returns {allowed(1/0), remaining, retryAfterMs}
// ---------------------------------------------------------------------------
const SLIDING_WINDOW_LUA = `
local key      = KEYS[1]
local limit    = tonumber(ARGV[1])
local windowMs = tonumber(ARGV[2])
local member   = ARGV[3]

local t   = redis.call('TIME')
local now = tonumber(t[1]) * 1000 + math.floor(tonumber(t[2]) / 1000)

-- drop timestamps that fell out of the window
redis.call('ZREMRANGEBYSCORE', key, 0, now - windowMs)

local count = redis.call('ZCARD', key)
if count < limit then
  redis.call('ZADD', key, now, member)
  redis.call('PEXPIRE', key, windowMs)
  return {1, limit - count - 1, 0}
end

-- blocked: wait until the oldest request leaves the window
local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
local retryAfterMs = tonumber(oldest[2]) + windowMs - now
return {0, 0, retryAfterMs}
`;

// ---------------------------------------------------------------------------
// Script runner: SCRIPT LOAD once, then EVALSHA (only the hash travels).
// If Redis restarted and forgot the script (NOSCRIPT), load it again.
// ---------------------------------------------------------------------------
const shaCache = new Map();

async function runScript(script, keys, args) {
  const stringArgs = args.map(String);
  let sha = shaCache.get(script);
  if (!sha) {
    sha = await redisClient.scriptLoad(script);
    shaCache.set(script, sha);
  }
  try {
    return await redisClient.evalSha(sha, { keys, arguments: stringArgs });
  } catch (err) {
    if (err.message && err.message.includes('NOSCRIPT')) {
      shaCache.delete(script);
      sha = await redisClient.scriptLoad(script);
      shaCache.set(script, sha);
      return redisClient.evalSha(sha, { keys, arguments: stringArgs });
    }
    throw err;
  }
}





// 429 Too Many Requests -> user crossed the limit
function sendLimited(res, retryAfterMs) {
  const retryAfterSeconds = Math.max(1, Math.ceil(retryAfterMs / 1000));
  res.set('Retry-After', String(retryAfterSeconds));
  return res.status(429).json({
    success: false,
    message: `Too many requests in window. Try again in ${retryAfterSeconds}s.`,
    retryAfterSeconds,
  });
}

// Fail-closed: if Redis is unreachable we can't count requests, so block.
// 503 Service Unavailable (not the user's fault, unlike 429).
function sendLimiterDown(res, name, err) {
  console.error(`[RateLimiter:${name}] Redis error, blocking request:`, err.message);
  return res.status(503).json({
    success: false,
    message: 'Service temporarily unavailable. Please try again shortly.',
  });
}

/**
 * Token bucket, one bucket per user per limiter name.
 * Must run AFTER userMiddleware (needs req.result._id).
 *
 * @param {object} o
 * @param {string} o.name           e.g. 'run' | 'submit'
 * @param {number} o.capacity       max burst
 * @param {number} o.refillEverySec one token comes back every N seconds
 */
function tokenBucketLimiter({ name, capacity, refillEverySec }) {
  const refillPerMs = 1 / (refillEverySec * 1000);

  return async (req, res, next) => {
    const userId = req.result?._id?.toString();
    if (!userId) return next(); // not authenticated -> nothing to key on

    const key = `rl:tb:${name}:${userId}`;
    try {
      const [allowed, tokensLeft, retryAfterMs] = await runScript(
        TOKEN_BUCKET_LUA,
        [key],
        [capacity, refillPerMs, 1]
      );

      res.set('X-RateLimit-Limit', String(capacity));
      res.set('X-RateLimit-Remaining', String(tokensLeft));

      if (allowed !== 1) {
        return sendLimited(res, retryAfterMs);
      }
      return next();
    } catch (err) {
      return sendLimiterDown(res, name, err);
    }
  };
}

/**
 * Sliding window log. One window per key returned by each keyFn.
 * Request is allowed only if EVERY window allows it.
 *
 * @param {object}   o
 * @param {string}   o.name
 * @param {number}   o.windowSec
 * @param {Array<{ id: string, limit: number, keyFn: (req) => string|null }>} o.rules
 */
function slidingWindowLimiter({ name, windowSec, rules }) {
  const windowMs = windowSec * 1000;

  return async (req, res, next) => {
    try {
      for (const rule of rules) {
        const identity = rule.keyFn(req);
        if (!identity) continue;

        const key = `rl:sw:${name}:${rule.id}:${identity}`;
        const [allowed, , retryAfterMs] = await runScript(
          SLIDING_WINDOW_LUA,
          [key],
          [rule.limit, windowMs, `${Date.now()}-${crypto.randomUUID()}`]
        );

        if (allowed !== 1) {
          return sendLimited(res, retryAfterMs);
        }
      }
      return next();
    } catch (err) {
      return sendLimiterDown(res, name, err);
    }
  };
}


// ---------------------------------------------------------------------------
// Ready-to-use limiters
// ---------------------------------------------------------------------------
const runLimiter = tokenBucketLimiter({ name: 'run', capacity: 10, refillEverySec: 5 });
const submitLimiter = tokenBucketLimiter({ name: 'submit', capacity: 5, refillEverySec: 15 });
const loginLimiter = slidingWindowLimiter({
  name: 'login',
  windowSec: 15 * 60,
  rules: [
    // brute force on one account
    { id: 'email', limit: 10, keyFn: (req) => req.body?.emailId?.toString().trim().toLowerCase() || null },
    // one IP trying many accounts
    { id: 'ip', limit: 50, keyFn: (req) => req.ip || null },
  ],
});

module.exports = {
  tokenBucketLimiter,
  slidingWindowLimiter,
  runLimiter,
  submitLimiter,
  loginLimiter,
};
