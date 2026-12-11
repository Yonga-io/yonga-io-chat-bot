import { stationDetails } from "../core/details.js";
import { errorReply } from "../core/errors.js";
import { type Messages, t } from "../core/i18n/index.js";
import { DEFAULT_FILTERS, type Reply, roundCoord, type Search } from "../core/model.js";
import { runSearch } from "../core/search.js";
import type { Config, Lang } from "../env.js";
import { alertOperator } from "../ops/alerts.js";
import { log } from "../ops/log.js";
import { CountingYonga } from "../ops/metrics.js";
import { takeToken } from "../ops/ratelimit.js";
import { CachedYonga } from "../yonga/cache.js";
import { YongaClient, type YongaGet } from "../yonga/client.js";
import { decodeAction, encodeAction } from "./callback.js";
import { TelegramApi } from "./telegram-api.js";

// Only the parts of Telegram updates the bot reads.
interface TgChat {
  id: number;
  type: string;
}
interface TgUser {
  id: number;
  language_code?: string;
}
interface TgMessage {
  message_id: number;
  chat: TgChat;
  from?: TgUser;
  text?: string;
  location?: { latitude: number; longitude: number };
}
export interface TgUpdate {
  update_id: number;
  message?: TgMessage;
  callback_query?: { id: string; from: TgUser; data?: string; message?: TgMessage };
}

/** Everything one update needs: the chat, its language, and the Telegram and Yonga clients. */
class Ctx {
  readonly m: Messages;

  constructor(
    readonly api: TelegramApi,
    readonly config: Config,
    readonly yonga: YongaGet,
    readonly chatId: number,
    readonly lang: Lang,
  ) {
    this.m = t(lang);
  }

  private async keyboard(reply: Reply) {
    const rows = [];
    for (const row of reply.buttons) {
      const out = [];
      for (const b of row) {
        out.push(
          "url" in b
            ? { text: b.label, url: b.url }
            : { text: b.label, callback_data: await encodeAction(b.action, this.config.kv) },
        );
      }
      rows.push(out);
    }
    return { inline_keyboard: rows };
  }

  async send(reply: Reply, replyMarkup?: unknown): Promise<void> {
    await this.api.call("sendMessage", {
      chat_id: this.chatId,
      text: reply.text,
      parse_mode: "HTML",
      link_preview_options: { is_disabled: true },
      reply_markup: replyMarkup ?? (await this.keyboard(reply)),
    });
  }

  async edit(messageId: number, reply: Reply): Promise<void> {
    await this.api.call("editMessageText", {
      chat_id: this.chatId,
      message_id: messageId,
      text: reply.text,
      parse_mode: "HTML",
      link_preview_options: { is_disabled: true },
      reply_markup: await this.keyboard(reply),
    });
  }

  /** Runs a Yonga-backed step; failures become a friendly reply (and maybe an operator alert). */
  async guarded(run: () => Promise<Reply>): Promise<Reply> {
    try {
      return await run();
    } catch (err) {
      const { reply, alert } = errorReply(err, this.lang);
      if (alert) await alertOperator(alert, this.api, this.config);
      return reply;
    }
  }

  /** Takes a rate-limit token for a Yonga-backed request; returns the refusal text when over the limit. */
  async overLimit(): Promise<string | null> {
    const r = await takeToken(this.chatId, this.config);
    if (r === "ok") return null;
    log("rate_limited", { window: r });
    return r === "day" ? this.m.tooManyToday : this.m.tooMany;
  }

  search(s: Search): Promise<Reply> {
    return this.guarded(() => runSearch(s, { yonga: this.yonga, lang: this.lang }));
  }
}

function yongaFor(config: Config, api: TelegramApi): YongaGet {
  const counted = new CountingYonga(
    new YongaClient(config.yongaBaseUrl, config.yongaToken),
    config.kv,
    config.callThresholds,
    (count, day) =>
      alertOperator(
        { kind: `budget:${day}:${count}`, text: `📊 ${count} Yonga API calls so far today (${day}).` },
        api,
        config,
      ),
  );
  return new CachedYonga(counted, config.kv, config.cacheTtlSeconds);
}

/** A stored /lang choice wins; else Telegram's language_code (tr or en); else DEFAULT_LANGUAGE. */
async function chatLanguage(chatId: number, code: string | undefined, config: Config): Promise<Lang> {
  const stored = await config.kv.get(`lang:${chatId}`);
  if (stored === "tr" || stored === "en") return stored;
  const base = code?.toLowerCase().split("-")[0];
  return base === "tr" || base === "en" ? base : config.defaultLanguage;
}

/** "/block@MyBot 42" → { name: "block", args: ["42"] } */
function parseCommand(text: string): { name: string; args: string[] } | null {
  if (!text.startsWith("/")) return null;
  const [head = "", ...args] = text.split(/\s+/);
  return { name: head.slice(1).split("@")[0]?.toLowerCase() ?? "", args };
}

export async function handleUpdate(update: TgUpdate, config: Config): Promise<void> {
  const api = new TelegramApi(config.botToken);
  const chat = update.message?.chat ?? update.callback_query?.message?.chat;
  if (!chat) return;
  if (chat.type !== "private" && !config.allowGroups) return;
  if (await config.kv.get(`blocked:${chat.id}`)) return;

  const from = update.message?.from ?? update.callback_query?.from;
  const lang = await chatLanguage(chat.id, from?.language_code, config);
  const ctx = new Ctx(api, config, yongaFor(config, api), chat.id, lang);

  if (update.callback_query) return handleCallback(ctx, update.callback_query);
  if (update.message) return handleMessage(ctx, update.message);
}

async function handleCallback(ctx: Ctx, cb: NonNullable<TgUpdate["callback_query"]>): Promise<void> {
  const target = cb.message;
  const action = cb.data ? await decodeAction(cb.data, ctx.config.kv) : null;
  if (!target || !action) {
    await ctx.api.call("answerCallbackQuery", { callback_query_id: cb.id });
    return;
  }
  const refused = action.type === "lang" ? null : await ctx.overLimit();
  await ctx.api.call("answerCallbackQuery", {
    callback_query_id: cb.id,
    ...(refused ? { text: refused, show_alert: true } : {}),
  });
  if (refused) return;

  if (action.type === "lang") {
    await ctx.config.kv.put(`lang:${ctx.chatId}`, action.lang);
    await ctx.edit(target.message_id, { text: t(action.lang).langChanged, buttons: [] });
  } else if (action.type === "search") {
    await ctx.edit(target.message_id, await ctx.search(action.search));
  } else if (action.type === "details") {
    const reply = await ctx.guarded(() => stationDetails(action.id, { yonga: ctx.yonga, lang: ctx.lang }));
    await ctx.send(reply);
  }
}

async function handleMessage(ctx: Ctx, msg: TgMessage): Promise<void> {
  const { m, config } = ctx;

  if (msg.location) {
    const refused = await ctx.overLimit();
    if (refused) return ctx.send({ text: refused, buttons: [] });
    const reply = await ctx.search({
      kind: "near",
      lat: roundCoord(msg.location.latitude),
      lng: roundCoord(msg.location.longitude),
      radius: config.defaultRadiusKm,
      filters: DEFAULT_FILTERS,
      page: 1,
    });
    return ctx.send(reply);
  }

  const text = msg.text?.trim() ?? "";
  const command = parseCommand(text);
  if (command) return handleCommand(ctx, command);
  if (text === "") return ctx.send({ text: m.hint, buttons: [] });
  if ([...text].length < 3) return ctx.send({ text: m.tooShort, buttons: [] });

  const refused = await ctx.overLimit();
  if (refused) return ctx.send({ text: refused, buttons: [] });
  const query = [...text].slice(0, 100).join("");
  return ctx.send(await ctx.search({ kind: "text", query, filters: DEFAULT_FILTERS, page: 1 }));
}

async function handleCommand(ctx: Ctx, { name, args }: { name: string; args: string[] }): Promise<void> {
  const { m, config } = ctx;
  const isOperator = config.operatorChatId !== null && ctx.chatId === config.operatorChatId;

  switch (name) {
    case "start":
      return ctx.send(
        { text: m.welcome, buttons: [] },
        { keyboard: [[{ text: m.sendLocation, request_location: true }]], resize_keyboard: true },
      );
    case "help":
      return ctx.send({ text: m.help, buttons: [] });
    case "privacy":
      return ctx.send({ text: m.privacy, buttons: [] });
    case "lang":
      return ctx.send({
        text: m.chooseLang,
        buttons: [
          [
            { label: "🇹🇷 Türkçe", action: { type: "lang", lang: "tr" } },
            { label: "🇬🇧 English", action: { type: "lang", lang: "en" } },
          ],
        ],
      });
    case "block":
    case "unblock": {
      if (!isOperator) break;
      const target = args[0];
      if (!target || !/^-?\d+$/.test(target))
        return ctx.send({ text: `Usage: /${name} <chat_id>`, buttons: [] });
      if (name === "block") await config.kv.put(`blocked:${target}`, "1");
      else await config.kv.delete(`blocked:${target}`);
      log(name === "block" ? "chat_blocked" : "chat_unblocked", {});
      return ctx.send({ text: `${name === "block" ? "Blocked" : "Unblocked"} chat ${target}.`, buttons: [] });
    }
  }
  return ctx.send({ text: m.hint, buttons: [] });
}
