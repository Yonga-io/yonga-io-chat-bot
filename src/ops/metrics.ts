import type { KV } from "../env.js";
import type { Query, YongaGet } from "../yonga/client.js";
import type { Envelope } from "../yonga/types.js";

/**
 * Counts real Yonga calls per UTC day (cache hits never reach it) and reports each configured
 * threshold once, the moment it is reached.
 */
export class CountingYonga implements YongaGet {
  constructor(
    private readonly inner: YongaGet,
    private readonly kv: KV,
    private readonly thresholds: number[],
    private readonly onThreshold: (count: number, day: string) => Promise<void>,
  ) {}

  async get<T>(path: string, query?: Query): Promise<Envelope<T>> {
    const day = new Date().toISOString().slice(0, 10);
    const key = `calls:${day}`;
    const count = Number((await this.kv.get(key)) ?? 0) + 1;
    await this.kv.put(key, String(count), { expirationTtl: 172_800 });
    if (this.thresholds.includes(count)) await this.onThreshold(count, day);
    return this.inner.get<T>(path, query);
  }
}
