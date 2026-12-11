import type { Config } from "../env.js";
import { DAY_COUNTER_TTL, utcDay } from "./util.js";

export type RateResult = "ok" | "minute" | "day";

/**
 * Fixed-window counters per chat (per minute and per UTC day) in KV. KV is eventually consistent, so
 * under bursts across locations the limits are approximate; good enough to stop one chat from
 * draining the quota.
 */
export async function takeToken(chatId: number, config: Config): Promise<RateResult> {
  const now = Date.now();
  const minuteKey = `rl:m:${chatId}:${Math.floor(now / 60_000)}`;
  const dayKey = `rl:d:${chatId}:${utcDay(now)}`;
  const [minute, day] = await Promise.all([config.kv.get(minuteKey), config.kv.get(dayKey)]);
  const m = Number(minute ?? 0);
  const d = Number(day ?? 0);
  if (config.ratePerDay > 0 && d >= config.ratePerDay) return "day";
  if (config.ratePerMinute > 0 && m >= config.ratePerMinute) return "minute";
  await Promise.all([
    config.kv.put(minuteKey, String(m + 1), { expirationTtl: 120 }),
    config.kv.put(dayKey, String(d + 1), { expirationTtl: DAY_COUNTER_TTL }),
  ]);
  return "ok";
}
