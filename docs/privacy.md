# Privacy

The bot is built to answer and forget. This page describes the code in this repo. If you run your own instance, you are the data controller for it (in Turkey, under KVKK) and should publish your own privacy notice.

## What happens to a location

- It's rounded to 3 decimals (about 100 m) and sent to the Yonga API as the search point.
- It isn't written to storage. The response cache is keyed by a SHA-256 hash of the rounded query, not by the coordinates or the chat.
- The rounded point is put in the result message's buttons, so filters and **More results** work without the bot keeping it. It stays in the chat on Telegram's side, like any message.
- Logs never contain coordinates.

## What the bot stores (Cloudflare KV)

| Data | Key contains | Kept |
|---|---|---|
| Language choice (`tr` / `en`) | chat id | until changed |
| Rate-limit counters | chat id | at most 2 days |
| Search texts too long to fit in a button (shorter ones live only in the button) | a hash of the text, not the chat id | 1 day |
| Cached Yonga responses (station data) | a hash of the query | up to 1 day |
| Daily call counter, alert markers | nothing personal | up to 2 days |
| Blocklist | chat id | until unblocked |

## What is sent where

- **Yonga API:** the search (rounded point or text, filters). No chat id or name.
- **Telegram:** the replies.

## `/privacy` text

The bot's `/privacy` command shows a short version of this page in Turkish or English (`src/core/i18n/`). Keep it in step with this page when you change what the bot stores.
