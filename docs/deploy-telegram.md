# Deploy to Cloudflare Workers (Telegram)

About 15 minutes. You need a Cloudflare account (the free plan is enough to start), Node 20+, a Yonga token ([README §2](../README.md#2-get-a-yonga-token)) and a bot token from [@BotFather](https://t.me/BotFather).

## 1. Install and sign in

```sh
npm install
npx wrangler login
```

## 2. Create the KV namespace

The bot stores language choices, rate-limit counters and cached responses in one KV namespace.

```sh
npx wrangler kv namespace create BOT_KV
```

Copy the `id` it prints into `wrangler.jsonc`, under `env.production.kv_namespaces`. For a staging bot, create a second namespace and put it under `env.staging`.

## 3. Set the secrets

```sh
npx wrangler secret put YONGA_API_TOKEN --env production
npx wrangler secret put TELEGRAM_BOT_TOKEN --env production
npx wrangler secret put TELEGRAM_WEBHOOK_SECRET --env production   # any long random string
```

For example, `openssl rand -hex 32` makes a good webhook secret. Telegram sends it back on every update, and the Worker rejects updates without it.

## 4. Deploy

```sh
npm run deploy            # or npm run deploy:staging
```

Wrangler prints the Worker URL, for example `https://yonga-io-chat-bot.<your-subdomain>.workers.dev`. Opening it in a browser shows `yonga-io-chat-bot: ok`.

## 5. Register the webhook

Put `TELEGRAM_BOT_TOKEN` and the same `TELEGRAM_WEBHOOK_SECRET` in `.env`, then:

```sh
npm run webhook:set -- https://yonga-io-chat-bot.<your-subdomain>.workers.dev
```

This points Telegram at `/telegram` on your Worker and sets the command menu in Turkish and English. Message your bot to check.

## 6. Optional settings

Set them under `vars` in `wrangler.jsonc` and deploy again. The full list is in [README §5](../README.md#5-environment-variables). For a public bot, set at least `OPERATOR_CHAT_ID`: see [operations.md](operations.md).

To find your own chat id, do this before step 5 (or after `curl "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/deleteWebhook"`): message your bot once, then open `https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/getUpdates`. Your chat id is `message.chat.id`. `getUpdates` doesn't work while a webhook is set.

Useful while running:

```sh
curl "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/getWebhookInfo"   # webhook status and last error
npx wrangler tail --env production                                      # live logs
```

## Troubleshooting

| Symptom | Cause |
|---|---|
| The bot never answers | Check `getWebhookInfo` for `last_error_message`. A 401 means `TELEGRAM_WEBHOOK_SECRET` differs between the Worker and the `setWebhook` call. |
| Worker logs say "not configured" | A required secret is missing in this environment. |
| "Service temporarily unavailable" | Yonga refused the token (401/403). Create a new token and check the account has API access. |
| "Usage limit reached for this month" | The Yonga quota is used up. It renews at the start of the next quota period. |
