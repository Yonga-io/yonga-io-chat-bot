import { log } from "../ops/log.js";

/** Minimal Telegram Bot API client: plain fetch, no framework. */
export class TelegramApi {
  constructor(private readonly token: string) {}

  async call(method: string, body: Record<string, unknown>): Promise<unknown> {
    try {
      const res = await fetch(`https://api.telegram.org/bot${this.token}/${method}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json()) as { ok: boolean; result?: unknown; description?: string };
      if (!json.ok) log("telegram_error", { method, description: json.description });
      return json.result;
    } catch (err) {
      log("telegram_error", { method, description: String(err) });
      return undefined;
    }
  }
}
