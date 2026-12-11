// Local development without a public URL: long-polls Telegram and feeds each update to the Worker's
// fetch handler, exactly as the webhook would. Run with `npm run dev` (reads .env).
import worker, { type Env } from "../src/index.js";
import { MemoryKV } from "../src/ops/memory-kv.js";

const token = process.env.TELEGRAM_BOT_TOKEN;
if (!token) {
  console.error("Set TELEGRAM_BOT_TOKEN in .env (see .env.example).");
  process.exit(1);
}
const secret = process.env.TELEGRAM_WEBHOOK_SECRET || "local-dev-secret";
const env: Env = {
  ...(process.env as Record<string, string>),
  TELEGRAM_WEBHOOK_SECRET: secret,
  BOT_KV: new MemoryKV(),
};

async function tg(method: string, body: Record<string, unknown>) {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return (await res.json()) as { ok: boolean; result: unknown; description?: string };
}

// A webhook and getUpdates can't both be active.
await tg("deleteWebhook", {});
console.log("Polling Telegram. Message your bot; Ctrl+C to stop.");

let offset = 0;
for (;;) {
  const r = await tg("getUpdates", { offset, timeout: 30, allowed_updates: ["message", "callback_query"] });
  if (!r.ok) {
    console.error("getUpdates failed:", r.description);
    await new Promise((res) => setTimeout(res, 5000));
    continue;
  }
  for (const update of r.result as Array<{ update_id: number }>) {
    offset = update.update_id + 1;
    const req = new Request("http://localhost/telegram", {
      method: "POST",
      headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": secret },
      body: JSON.stringify(update),
    });
    const res = await worker.fetch(req, env);
    if (res.status !== 200)
      console.error(`Update ${update.update_id}: HTTP ${res.status} ${await res.text()}`);
  }
}
