import { readFileSync } from "node:fs";
import { join } from "node:path";
import { vi } from "vitest";
import worker, { type Env } from "../src/index.js";

const FIXTURES = join(import.meta.dirname, "fixtures");

export interface Fixture {
  status: number;
  headers: Record<string, string>;
  body: unknown;
}

export function fixture(name: string): Fixture {
  return JSON.parse(readFileSync(join(FIXTURES, `${name}.json`), "utf8")) as Fixture;
}

/** A fixture with its data rows replaced, for building specific result sets. */
export function withRows(name: string, rows: unknown[], meta?: unknown): Fixture {
  const f = fixture(name);
  const body = f.body as { data: unknown; meta?: unknown };
  return { ...f, body: { ...body, data: rows, ...(meta ? { meta } : {}) } };
}

export function emptyStations(): Fixture {
  return withRows("stations/nearby", [], {
    pagination: { page: 1, limit: 3, total_pages: 0, total_results: 0 },
  });
}

/** In-memory Workers KV with TTLs measured on Date.now (so fake timers move them). */
export class FakeKV {
  store = new Map<string, { value: string; expires?: number }>();
  async get(key: string): Promise<string | null> {
    const e = this.store.get(key);
    if (!e) return null;
    if (e.expires !== undefined && Date.now() >= e.expires) {
      this.store.delete(key);
      return null;
    }
    return e.value;
  }
  async put(key: string, value: string, opts?: { expirationTtl?: number }): Promise<void> {
    if (opts?.expirationTtl !== undefined && opts.expirationTtl < 60) {
      throw new Error("KV expirationTtl must be at least 60 seconds");
    }
    this.store.set(key, {
      value,
      ...(opts?.expirationTtl ? { expires: Date.now() + opts.expirationTtl * 1000 } : {}),
    });
  }
  async delete(key: string): Promise<void> {
    this.store.delete(key);
  }
}

export interface TelegramCall {
  method: string;
  body: Record<string, any>;
}

export interface YongaCall {
  path: string;
  query: Record<string, string>;
  auth: string | null;
}

type YongaAnswer = Fixture | Error | ((call: YongaCall) => Fixture);

export const BOT_TOKEN = "123:TEST";
export const SECRET = "webhook-secret";
export const OPERATOR = 999;

/**
 * Stubs global fetch. Yonga calls are answered from a queue (in order); Telegram calls are recorded
 * and answered with ok. Anything else fails the test.
 */
export function setup(envOverrides: Partial<Env> = {}) {
  const kv = new FakeKV();
  const telegram: TelegramCall[] = [];
  const yonga: YongaCall[] = [];
  const queue: YongaAnswer[] = [];
  let messageId = 1000;

  const env: Env = {
    YONGA_API_TOKEN: "yonga-token",
    TELEGRAM_BOT_TOKEN: BOT_TOKEN,
    TELEGRAM_WEBHOOK_SECRET: SECRET,
    BOT_KV: kv,
    OPERATOR_CHAT_ID: String(OPERATOR),
    ...envOverrides,
  };

  const fetchFake = vi.fn(async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = new URL(String(input instanceof Request ? input.url : input));
    if (url.host === "api.telegram.org") {
      const prefix = `/bot${BOT_TOKEN}/`;
      if (!url.pathname.startsWith(prefix)) throw new Error(`Bad Telegram path ${url.pathname}`);
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      telegram.push({ method: url.pathname.slice(prefix.length), body });
      return Response.json({ ok: true, result: { message_id: messageId++ } });
    }
    if (url.host === "dash.yonga.io") {
      const headers = new Headers(init?.headers);
      const call: YongaCall = {
        path: url.pathname.replace(/^\/api/, ""),
        query: Object.fromEntries(url.searchParams.entries()),
        auth: headers.get("authorization"),
      };
      yonga.push(call);
      const next = queue.shift();
      if (next === undefined) throw new Error(`Unexpected Yonga request ${url.pathname}${url.search}`);
      if (next instanceof Error) throw next;
      const f = typeof next === "function" ? next(call) : next;
      return new Response(JSON.stringify(f.body), { status: f.status, headers: f.headers });
    }
    throw new Error(`Unexpected request to ${url}`);
  });
  vi.stubGlobal("fetch", fetchFake);

  async function post(update: unknown, secret: string | null = SECRET): Promise<Response> {
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (secret !== null) headers["x-telegram-bot-api-secret-token"] = secret;
    const req = new Request("https://bot.example.com/telegram", {
      method: "POST",
      headers,
      body: JSON.stringify(update),
    });
    return worker.fetch(req, env);
  }

  return {
    env,
    kv,
    telegram,
    yonga,
    /** Queue Yonga answers: fixture names, fixtures, errors or functions. */
    answer(...items: Array<string | YongaAnswer>) {
      for (const i of items) queue.push(typeof i === "string" ? fixture(i) : i);
    },
    pending: () => queue.length,
    post,
    /** Telegram calls of one method. */
    sent: (method = "sendMessage") => telegram.filter((c) => c.method === method),
    last: (method = "sendMessage") => {
      const all = telegram.filter((c) => c.method === method);
      return all[all.length - 1]?.body ?? null;
    },
    clear() {
      telegram.length = 0;
      yonga.length = 0;
    },
  };
}

let updateId = 1;

interface From {
  chatId?: number;
  lang?: string;
  chatType?: string;
}

function chatOf(o: From) {
  const id = o.chatId ?? 42;
  return {
    chat: { id, type: o.chatType ?? "private" },
    from: { id, is_bot: false, first_name: "Ada", ...(o.lang ? { language_code: o.lang } : {}) },
  };
}

export function textUpdate(text: string, o: From = {}) {
  const { chat, from } = chatOf(o);
  return { update_id: updateId++, message: { message_id: updateId, date: 0, chat, from, text } };
}

export function locationUpdate(latitude: number, longitude: number, o: From = {}) {
  const { chat, from } = chatOf(o);
  return {
    update_id: updateId++,
    message: { message_id: updateId, date: 0, chat, from, location: { latitude, longitude } },
  };
}

export function stickerUpdate(o: From = {}) {
  const { chat, from } = chatOf(o);
  return {
    update_id: updateId++,
    message: { message_id: updateId, date: 0, chat, from, sticker: { file_id: "x" } },
  };
}

export function callbackUpdate(data: string, o: From & { messageId?: number } = {}) {
  const { chat, from } = chatOf(o);
  return {
    update_id: updateId++,
    callback_query: {
      id: `cb${updateId}`,
      from,
      data,
      message: { message_id: o.messageId ?? 500, date: 0, chat },
    },
  };
}

/** All inline buttons of a sent message, flattened. */
export function buttons(
  body: Record<string, any> | null,
): Array<{ text: string; url?: string; callback_data?: string }> {
  return (body?.reply_markup?.inline_keyboard ?? []).flat();
}

export function button(body: Record<string, any> | null, text: RegExp | string) {
  const b = buttons(body).find((x) => (typeof text === "string" ? x.text === text : text.test(x.text)));
  if (!b) throw new Error(`No button ${text} in ${JSON.stringify(buttons(body).map((x) => x.text))}`);
  return b;
}

/** Station row like the API returns with a sparse field list. */
export function station(over: Record<string, unknown> = {}) {
  return {
    id: 1,
    name: "Mitte Port Otopark",
    slug: "mitte-port-otopark",
    latitude: "41.0",
    longitude: "29.0",
    distance: 0.6,
    network: { name: "ROYAL", slug: "royal" },
    city: { name: "İstanbul", slug: "istanbul" },
    district: { name: "Kadıköy", slug: "kadikoy" },
    sockets_summary: { total: 2, ultra_fast: 0, very_fast: 2, fast: 0, slow: 0 },
    map_url: "https://www.google.com/maps?q=41.0,29.0",
    yonga_url: "https://yonga.io/sarj-istasyonlari/istanbul/mitte-port-otopark-royal",
    ...over,
  };
}
