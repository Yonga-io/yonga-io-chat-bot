import type { KV } from "../env.js";
import { log } from "../ops/log.js";
import { type Query, YongaError, type YongaGet } from "./client.js";
import type { Envelope } from "./types.js";

/** How long an entry stays in KV, so it can still be served stale while Yonga rate-limits. */
const KEEP_SECONDS = 86_400;

interface Entry {
  at: number;
  body: Envelope<unknown>;
}

async function hash(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Caches GET responses in KV. Keys are hashes of the request, so the query (which holds rounded
 * coordinates) is never stored in readable form. Fresh for `ttlSeconds`; after that a stale entry is
 * still served when Yonga answers 429 rate-limited.
 */
export class CachedYonga implements YongaGet {
  constructor(
    private readonly inner: YongaGet,
    private readonly kv: KV,
    private readonly ttlSeconds: number,
  ) {}

  async get<T>(path: string, query: Query = {}): Promise<Envelope<T>> {
    if (this.ttlSeconds <= 0) return this.inner.get<T>(path, query);
    const sorted = Object.entries(query)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b));
    const key = `c:${await hash(`${path}?${JSON.stringify(sorted)}`)}`;
    const raw = await this.kv.get(key);
    const entry = raw ? (JSON.parse(raw) as Entry) : null;
    if (entry && Date.now() - entry.at < this.ttlSeconds * 1000) {
      log("cache_hit", { path });
      return entry.body as Envelope<T>;
    }
    try {
      const body = await this.inner.get<T>(path, query);
      await this.kv.put(key, JSON.stringify({ at: Date.now(), body } satisfies Entry), {
        expirationTtl: Math.max(KEEP_SECONDS, this.ttlSeconds),
      });
      return body;
    } catch (err) {
      if (entry && err instanceof YongaError && err.kind === "rate_limited") {
        log("cache_stale", { path });
        return entry.body as Envelope<T>;
      }
      throw err;
    }
  }
}
