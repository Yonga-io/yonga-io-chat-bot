/** The subset of Workers KV the bot uses. */
export interface KV {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface Env {
  YONGA_API_TOKEN?: string;
  YONGA_API_BASE_URL?: string;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_WEBHOOK_SECRET?: string;
  BOT_KV: KV;
  DEFAULT_RADIUS_KM?: string;
  DEFAULT_LANGUAGE?: string;
  RATE_LIMIT_PER_USER_PER_MIN?: string;
  RATE_LIMIT_PER_USER_PER_DAY?: string;
  CACHE_TTL_SECONDS?: string;
  OPERATOR_CHAT_ID?: string;
  ALLOW_GROUP_CHATS?: string;
  DAILY_YONGA_CALL_ALERT_THRESHOLDS?: string;
}

export type Lang = "tr" | "en";

export function isLang(value: unknown): value is Lang {
  return value === "tr" || value === "en";
}

export interface Config {
  yongaToken: string;
  yongaBaseUrl: string;
  botToken: string;
  webhookSecret: string;
  kv: KV;
  defaultRadiusKm: number;
  defaultLanguage: Lang;
  ratePerMinute: number;
  ratePerDay: number;
  cacheTtlSeconds: number;
  operatorChatId: number | null;
  allowGroups: boolean;
  callThresholds: number[];
}

function num(value: string | undefined, fallback: number): number {
  if (value === undefined || value.trim() === "") return fallback;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

export const SETUP_HELP =
  "Set YONGA_API_TOKEN, TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET. " +
  "Create a free Yonga account at https://dash.yonga.io/register?utm_source=github&utm_medium=oss&utm_campaign=yonga-io-chat-bot " +
  "and create a token on the dashboard home page, under API Anahtarlarım (docs: https://yonga.io/docs).";

/** Reads the environment. Returns the names of missing required variables instead of a config. */
export function readConfig(env: Env): Config | { missing: string[] } {
  const missing = (["YONGA_API_TOKEN", "TELEGRAM_BOT_TOKEN", "TELEGRAM_WEBHOOK_SECRET"] as const).filter(
    (k) => !env[k]?.trim(),
  );
  if (missing.length > 0) return { missing };
  const operator = env.OPERATOR_CHAT_ID?.trim();
  return {
    yongaToken: env.YONGA_API_TOKEN as string,
    yongaBaseUrl: (env.YONGA_API_BASE_URL?.trim() || "https://dash.yonga.io/api").replace(/\/+$/, ""),
    botToken: env.TELEGRAM_BOT_TOKEN as string,
    webhookSecret: env.TELEGRAM_WEBHOOK_SECRET as string,
    kv: env.BOT_KV,
    defaultRadiusKm: num(env.DEFAULT_RADIUS_KM, 3) || 3,
    defaultLanguage: env.DEFAULT_LANGUAGE === "en" ? "en" : "tr",
    ratePerMinute: num(env.RATE_LIMIT_PER_USER_PER_MIN, 10),
    ratePerDay: num(env.RATE_LIMIT_PER_USER_PER_DAY, 100),
    cacheTtlSeconds: num(env.CACHE_TTL_SECONDS, 600),
    operatorChatId: operator && /^-?\d+$/.test(operator) ? Number(operator) : null,
    allowGroups: env.ALLOW_GROUP_CHATS === "true",
    callThresholds: (env.DAILY_YONGA_CALL_ALERT_THRESHOLDS ?? "")
      .split(",")
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0)
      .sort((a, b) => a - b),
  };
}
