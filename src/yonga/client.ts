import { log } from "../ops/log.js";
import type { Envelope } from "./types.js";

export type YongaErrorKind =
  | "unauthorized"
  | "rate_limited"
  | "quota"
  | "validation"
  | "not_found"
  | "unavailable";

/** A failed Yonga call, reduced to what the bot needs to decide its reply. Never carries the token. */
export class YongaError extends Error {
  constructor(
    readonly kind: YongaErrorKind,
    readonly status: number,
    readonly resetsAt: string | null = null,
    readonly retryAfter: number | null = null,
  ) {
    super(`Yonga ${kind} (${status})`);
  }
}

export type Query = Record<string, string | number | undefined>;

export interface YongaGet {
  get<T>(path: string, query?: Query): Promise<Envelope<T>>;
}

/** Thin REST client: GET, bearer token, error envelope → YongaError. */
export class YongaClient implements YongaGet {
  constructor(
    private readonly baseUrl: string,
    private readonly token: string,
  ) {}

  async get<T>(path: string, query: Query = {}): Promise<Envelope<T>> {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) if (v !== undefined) params.set(k, String(v));
    const qs = params.toString();
    const started = Date.now();
    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}${path}${qs ? `?${qs}` : ""}`, {
        headers: { Authorization: `Bearer ${this.token}`, Accept: "application/json" },
      });
    } catch {
      log("yonga_call", { path, status: 0, ms: Date.now() - started });
      throw new YongaError("unavailable", 0);
    }
    log("yonga_call", { path, status: res.status, ms: Date.now() - started });
    const body = (await res.json().catch(() => null)) as
      | (Envelope<T> & { error?: { name?: string; details?: { resets_at?: string } } })
      | null;
    if (res.ok && body) return body;
    const err = toError(res.status, body?.error, res.headers.get("retry-after"));
    if (err.retryAfter !== null) log("yonga_rate_limited", { path, retry_after: err.retryAfter });
    throw err;
  }
}

interface ApiError {
  name?: string;
  details?: { resets_at?: string; retry_after?: number };
}

function toError(status: number, error: ApiError | undefined, retryAfterHeader: string | null): YongaError {
  if (status === 401 || status === 403) return new YongaError("unauthorized", status);
  if (status === 404) return new YongaError("not_found", status);
  if (status === 422) return new YongaError("validation", status);
  if (status === 429) {
    return error?.name === "QuotaExceededError"
      ? new YongaError("quota", status, error.details?.resets_at ?? null)
      : new YongaError(
          "rate_limited",
          status,
          null,
          error?.details?.retry_after ?? (Number(retryAfterHeader) || null),
        );
  }
  return new YongaError("unavailable", status);
}
