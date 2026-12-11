# Running a public instance

What the bot does to stay up and inside its Yonga quota, and what the operator watches.

## Protection built in

| Layer | What it does | Setting |
|---|---|---|
| Webhook secret | Updates without the right `X-Telegram-Bot-Api-Secret-Token` get 401 | `TELEGRAM_WEBHOOK_SECRET` |
| Per-chat limits | Fixed windows per minute and per UTC day; over the limit, the chat gets a polite message | `RATE_LIMIT_PER_USER_PER_MIN` (10), `RATE_LIMIT_PER_USER_PER_DAY` (100) |
| Cache | Identical searches (location rounded to ~100 m, same filters and page) are answered from KV | `CACHE_TTL_SECONDS` (600) |
| Stale on 429 | When Yonga answers 429 rate-limited, a cached answer up to 24 h old is served instead of an error | |
| Call budget | Real Yonga calls are counted per UTC day; an alert goes out as each threshold is reached | `DAILY_YONGA_CALL_ALERT_THRESHOLDS` |
| Groups | Group chats are ignored | `ALLOW_GROUP_CHATS` |
| Blocklist | `/block <chat_id>` and `/unblock <chat_id>`, from the operator chat only | `OPERATOR_CHAT_ID` |

Only searches and detail views count against the per-chat limits; commands and the language picker don't.

**KV is eventually consistent.** Counters written in one Cloudflare location reach the others within about a minute, so a determined user spread across locations can go a little over the limits. That's acceptable for a chat bot. If you need exact limits, move the counters to a Durable Object.

**No global concurrency cap.** Worker instances share no memory, so the bot doesn't cap concurrent Yonga calls. The cache, per-chat limits and call budget do that job.

## Alerts

With `OPERATOR_CHAT_ID` set, the bot messages that chat when:

- Yonga refuses the token (401/403). Users see "Service temporarily unavailable".
- The monthly quota is used up (429 `QuotaExceededError`). The alert says when it renews. Users see "Usage limit reached for this month".
- A daily call threshold is reached.

The same alert is sent at most once an hour. Every alert is also logged.

## Logs and monitoring

Each event is one JSON line in Workers Logs (`npx wrangler tail`, or the Cloudflare dashboard with `observability` on):

| event | fields |
|---|---|
| `yonga_call` | `path`, `status` (0 = network failure), `ms` |
| `cache_hit`, `cache_stale` | `path` |
| `rate_limited` | `window` (`minute` / `day`) |
| `operator_alert` | `kind` |
| `telegram_error` | `method`, `description` |
| `update_failed` | `error` |

Logs never include tokens, coordinates or search text.

Watch:

- the `yonga_call` error rate, and 429 counts by status;
- p95 `ms` of `yonga_call`: the reply target is under 3 s end to end;
- uptime of the Yonga API with an external monitor on `https://dash.yonga.io/api/status` (public, not counted against the quota), and of the Worker on its `/` health route.

## Quota planning

Each search costs one Yonga call, or up to three when the radius is widened. Each detail view costs one. Cache hits cost nothing. Tier quotas and limits are at [yonga.io/platform/fiyatlandirma](https://yonga.io/platform/fiyatlandirma/). Set `DAILY_YONGA_CALL_ALERT_THRESHOLDS` to fractions of the monthly quota divided by 30, for example at 50% and 80%.

## Staging and production

`wrangler.jsonc` defines `staging` and `production`, each with its own KV namespace, vars and secrets. Use a second bot from @BotFather for staging.
