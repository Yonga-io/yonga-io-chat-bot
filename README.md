# yonga-io-chat-bot

A Telegram bot that finds the nearest EV chargers in Turkey. Share your location, or type a place, and get the 3 nearest fast (DC) charging stations with distance, network, sockets and a map link. Built on the [Yonga.io](https://yonga.io) API and running on Cloudflare Workers.

It is small on purpose: fork it to make your own charger bot, or read it as an example of using the Yonga API from a messaging app.

```
⚡ En yakın şarj istasyonları (3 km içinde)

1. ⚡ Mitte Port Otopark · ROYAL · 0,6 km · 2× 100–199 kW
2. ⚡ Kadıköy İskele · ZES · 1,2 km · 1× 200+ kW, 2× ≤22 kW
3. ⚡ Moda Sahil · eşarj · 2,9 km · 2× 23–99 kW

Veri: Yonga.io (kaynak: EPDK)

[1 · Harita] [1 · Detay]  …
[1 km] [✓ 3 km] [5 km] [10 km]
[✓ DC] [AC] [Tümü]
[CCS2] [Type 2] [CHAdeMO] [✓ Hepsi]
[Daha fazla ›]
```

## 1. Features and commands

- **Location search:** tap **Send location**. If nothing is within the radius, the bot widens it (3 → 10 → 25 km) and says so.
- **Text search:** type a place, station or network name ("Kadıköy", "Bolu", "zes"). Accent-insensitive, at least 3 characters.
- **Filters:** radius (1 / 3 / 5 / 10 km), DC / AC / all, connector (CCS2, Type 2, CHAdeMO), and more results. Buttons edit the message in place.
- **Station details:** address, every socket grouped by standard and power, a map link and the station's yonga.io page.
- **Turkish and English:** taken from the Telegram app language, or chosen with `/lang`.
- Only public-access stations are shown. Socket status is not shown: the data has no live availability.

| Command | |
|---|---|
| `/start` | Welcome and the **Send location** button |
| `/lang` | Türkçe / English |
| `/help` | How to use the bot |
| `/privacy` | What the bot stores and what it doesn't |

## 2. Get a Yonga token

1. Create a free account at [dash.yonga.io/register](https://dash.yonga.io/register?utm_source=github&utm_medium=oss&utm_campaign=yonga-io-chat-bot) and confirm your email.
2. Sign in at [dash.yonga.io](https://dash.yonga.io). On the home page, under **API Anahtarlarım** (your API keys, [dash.yonga.io/#api-anahtarlari](https://dash.yonga.io/#api-anahtarlari)), create a token.

## 3. Run it locally

No public URL needed: `npm run dev` long-polls Telegram.

1. Create a bot with [@BotFather](https://t.me/BotFather) (`/newbot`) and copy its token.
2. Then:

   ```sh
   npm install
   cp .env.example .env   # fill in YONGA_API_TOKEN and TELEGRAM_BOT_TOKEN
   npm run dev
   ```

3. Message your bot.

Locally, storage is in memory and is lost when you stop the process.

## 4. Deploy your own

To Cloudflare Workers, in about 15 minutes: [docs/deploy-telegram.md](docs/deploy-telegram.md). In short:

```sh
npx wrangler kv namespace create BOT_KV          # put the id in wrangler.jsonc
npx wrangler secret put YONGA_API_TOKEN --env production
npx wrangler secret put TELEGRAM_BOT_TOKEN --env production
npx wrangler secret put TELEGRAM_WEBHOOK_SECRET --env production
npm run deploy
npm run webhook:set -- https://yonga-io-chat-bot.<your-subdomain>.workers.dev
```

WhatsApp support is planned; the code keeps the platform-specific parts separate for it.

## 5. Environment variables

| Variable | Required | Default | Notes |
|---|---|---|---|
| `YONGA_API_TOKEN` | yes | | Secret |
| `TELEGRAM_BOT_TOKEN` | yes | | Secret, from @BotFather |
| `TELEGRAM_WEBHOOK_SECRET` | yes | | Secret; checked against `X-Telegram-Bot-Api-Secret-Token` on every update |
| `YONGA_API_BASE_URL` | no | `https://dash.yonga.io/api` | |
| `DEFAULT_RADIUS_KM` | no | `3` | |
| `DEFAULT_LANGUAGE` | no | `tr` | `tr` or `en`, used when the Telegram app language is neither |
| `RATE_LIMIT_PER_USER_PER_MIN` | no | `10` | Searches per chat per minute; `0` turns it off |
| `RATE_LIMIT_PER_USER_PER_DAY` | no | `100` | Searches per chat per UTC day; `0` turns it off |
| `CACHE_TTL_SECONDS` | no | `600` | How long identical searches are answered from cache; `0` turns the cache off |
| `OPERATOR_CHAT_ID` | no | | Telegram chat that gets alerts and may use `/block` and `/unblock` |
| `DAILY_YONGA_CALL_ALERT_THRESHOLDS` | no | | For example `5000,10000`: one alert as each daily count is reached |
| `ALLOW_GROUP_CHATS` | no | `false` | The bot answers only private chats unless this is `true` |

If a required variable is missing, the Worker answers 500 and logs what to set.

## 6. Architecture

```
src/
├── index.ts          Worker entry: health check, webhook secret, config
├── env.ts            environment → config
├── adapters/         Telegram: updates in, messages and buttons out
│   ├── telegram.ts
│   ├── telegram-api.ts   plain Bot API calls over fetch, no framework
│   └── callback.ts       button actions packed into 64-byte callback_data
├── core/             platform-agnostic: search, radius widening, details, TR/EN text
├── yonga/            REST client, cache
└── ops/              rate limits, call budget, operator alerts, logs
```

The core takes a search (location or text, filters, page) and returns a reply: text plus abstract buttons. The Telegram adapter turns updates into searches and replies into Telegram messages. A WhatsApp adapter would reuse the core unchanged.

The bot calls `GET /charging-stations` (with `latitude`, `longitude`, `radius`, `socket_type`, `connector_type`, `service_type=public` and a sparse `fields` list, or with `search_term`) and `GET /charging-stations/{id}`. See the [Yonga API docs](https://yonga.io/docs/).

The tests send real Telegram updates to the Worker's fetch handler, with Yonga answered from recorded API responses: `npm test`.

## 7. Running a public instance

Per-chat rate limits, a response cache (served stale when Yonga rate-limits), a daily call budget with alerts, operator alerts for token and quota problems, and `/block`: [docs/operations.md](docs/operations.md).

## 8. Privacy

The bot uses a location only to answer and doesn't store it. It keeps the chat's language choice and short-lived counters. Details, and the `/privacy` text: [docs/privacy.md](docs/privacy.md).

## 9. Limits

Every search is a Yonga API call unless it comes from the cache. Each Yonga tier has a monthly quota and per-minute limits; see [yonga.io/platform/fiyatlandirma](https://yonga.io/platform/fiyatlandirma/) and choose the tier for the traffic you expect.

## 10. License and contributing

MIT, see [LICENSE](LICENSE). Issues and pull requests are welcome. Run `npm run lint`, `npm run typecheck` and `npm test` before opening one.

Related: [yonga-io-js](https://github.com/Yonga-io/yonga-io-js) (typed JS client), [yonga-io-py](https://github.com/Yonga-io/yonga-io-py) (Python client), [yonga-io-mcp-quickstart](https://github.com/Yonga-io/yonga-io-mcp-quickstart) (use Yonga from Claude, Cursor or VS Code).
