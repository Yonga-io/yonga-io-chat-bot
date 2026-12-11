// Registers the Worker as the bot's webhook and sets the command menu.
// Usage: npm run webhook:set -- https://yonga-io-chat-bot.<your-subdomain>.workers.dev
const [base] = process.argv.slice(2);
const token = process.env.TELEGRAM_BOT_TOKEN;
const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
if (!base || !token || !secret) {
  console.error(
    "Usage: npm run webhook:set -- <worker URL>  (TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET in .env)",
  );
  process.exit(1);
}

async function tg(method: string, body: Record<string, unknown>) {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as { ok: boolean; description?: string };
  console.log(`${method}: ${json.ok ? "ok" : json.description}`);
  if (!json.ok) process.exitCode = 1;
}

await tg("setWebhook", {
  url: `${base.replace(/\/+$/, "")}/telegram`,
  secret_token: secret,
  allowed_updates: ["message", "callback_query"],
  drop_pending_updates: true,
});
await tg("setMyCommands", {
  commands: [
    { command: "start", description: "En yakın şarj istasyonlarını bul" },
    { command: "lang", description: "Dil seç / Choose a language" },
    { command: "privacy", description: "Gizlilik" },
    { command: "help", description: "Yardım" },
  ],
});
await tg("setMyCommands", {
  language_code: "en",
  commands: [
    { command: "start", description: "Find the nearest charging stations" },
    { command: "lang", description: "Choose a language / Dil seç" },
    { command: "privacy", description: "Privacy" },
    { command: "help", description: "Help" },
  ],
});

export {};
