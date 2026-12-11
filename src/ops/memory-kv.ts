import type { KV } from "../env.js";

/** In-process stand-in for Workers KV, for local long polling. Data is lost on exit. */
export class MemoryKV implements KV {
  private readonly store = new Map<string, { value: string; expires?: number }>();

  async get(key: string): Promise<string | null> {
    const e = this.store.get(key);
    if (!e) return null;
    if (e.expires !== undefined && Date.now() >= e.expires) {
      this.store.delete(key);
      return null;
    }
    return e.value;
  }

  async put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void> {
    const ttl = options?.expirationTtl;
    this.store.set(key, ttl ? { value, expires: Date.now() + ttl * 1000 } : { value });
  }

  async delete(key: string): Promise<void> {
    this.store.delete(key);
  }
}
