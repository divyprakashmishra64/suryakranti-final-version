import { createHmac } from "node:crypto";
import { minuteBudget, readJson } from "./server-request";

const takeAllowance = `
local all = tonumber(redis.call("GET", KEYS[1]) or "0")
local actor = tonumber(redis.call("GET", KEYS[2]) or "0")
if all >= tonumber(ARGV[1]) or actor >= tonumber(ARGV[2]) then return 0 end
for _, key in ipairs(KEYS) do
  if redis.call("INCR", key) == 1 then redis.call("EXPIRE", key, 120) end
end
return 1
`;

function redisConfig() {
  const endpoint = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  const required = process.env.SURYAKRANTI_REQUIRE_SHARED_LIMITS === "1";
  if (!required && !endpoint && !token) return undefined;
  const namespace = process.env.SURYAKRANTI_RATE_LIMIT_NAMESPACE?.trim() || "suryakranti";
  const hashKey = process.env.SURYAKRANTI_RATE_LIMIT_HASH_KEY?.trim();
  if (!endpoint || !token || !/^[a-z0-9-]{1,36}$/.test(namespace) || !hashKey || !/^[a-f0-9]{64}$/i.test(hashKey)) return null;
  try {
    const url = new URL(endpoint);
    if (url.protocol !== "https:" || url.username || url.password || url.pathname !== "/" || url.search || url.hash) return null;
    return { url: url.origin, token, namespace, hashKey: Buffer.from(hashKey, "hex") };
  } catch {
    return null;
  }
}

async function redis(config: NonNullable<ReturnType<typeof redisConfig>>, command: (string | number)[]) {
  const response = await fetch(config.url, {
    method: "POST", body: JSON.stringify(command),
    headers: { Authorization: `Bearer ${config.token}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(2000), cache: "no-store", redirect: "error",
  });
  if (!response.ok) throw new Error("Rate-limit store unavailable");
  const result = await readJson(response, 2048);
  if (!result || typeof result !== "object" || !("result" in result)) throw new Error("Invalid rate-limit response");
  return result.result;
}

export async function sharedRateLimitHealthy() {
  const config = redisConfig();
  if (!config) return config === undefined;
  try { return await redis(config, ["PING"]) === "PONG"; }
  catch { return false; }
}

type BlockStatus = 429 | 503 | undefined;

export function sharedMinuteBudget(scope: string, perKey: number, total: number) {
  const local = minuteBudget(perKey, total);
  return async (actor: string): Promise<BlockStatus> => {
    if (!local(actor)) return 429;
    const config = redisConfig();
    if (config === undefined) return;
    if (!config) return 503;
    // Keep temporary counters scoped by app, operation, and minute. The shared
    // store receives a keyed digest instead of the rider's contact or account ID.
    const bucket = `{${config.namespace}:${scope}:${Math.floor(Date.now() / 60_000)}}`;
    const key = createHmac("sha256", config.hashKey).update(bucket).update("\0").update(actor).digest("hex");
    try {
      const allowed = await redis(config, ["EVAL", takeAllowance, 2, `${bucket}:all`, `${bucket}:${key}`, total, perKey]);
      if (allowed === 1) return;
      return allowed === 0 ? 429 : 503;
    } catch {
      return 503;
    }
  };
}
