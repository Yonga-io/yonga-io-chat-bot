/** Hex SHA-256 of a string, optionally cut to the first `bytes` bytes. */
export async function sha256Hex(text: string, bytes?: number): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return [...digest.slice(0, bytes ?? digest.length)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** "2026-12-11": counters reset per UTC day. */
export function utcDay(now = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}

/** Daily counters live two days, so a day's count survives until it can no longer be read. */
export const DAY_COUNTER_TTL = 172_800;
