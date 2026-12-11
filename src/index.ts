import { handleUpdate, type TgUpdate } from "./adapters/telegram.js";
import { type Env, readConfig, SETUP_HELP } from "./env.js";
import { log } from "./ops/log.js";

export type { Env } from "./env.js";

/** Constant-time comparison, so the webhook secret can't be guessed byte by byte from timings. */
function sameSecret(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/") {
      return new Response("yonga-io-chat-bot: ok");
    }
    if (url.pathname !== "/telegram") return new Response("Not found", { status: 404 });
    if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });

    // Check the secret first, so unauthenticated requests never reach config errors or logs.
    const expected = env.TELEGRAM_WEBHOOK_SECRET?.trim();
    const secret = request.headers.get("x-telegram-bot-api-secret-token") ?? "";
    if (expected && !sameSecret(secret, expected)) return new Response("Unauthorized", { status: 401 });

    const config = readConfig(env);
    if ("missing" in config) {
      console.error(
        `yonga-io-chat-bot is not configured: missing ${config.missing.join(", ")}. ${SETUP_HELP}`,
      );
      return new Response("Bot is not configured", { status: 500 });
    }

    let update: TgUpdate;
    try {
      update = (await request.json()) as TgUpdate;
    } catch {
      return new Response("ok"); // malformed: answer 200 so Telegram does not retry it
    }
    try {
      await handleUpdate(update, config);
    } catch (err) {
      // Never answer an error to Telegram: it would resend the same update again and again.
      log("update_failed", { error: err instanceof Error ? err.message : String(err) });
    }
    return new Response("ok");
  },
};
