import type { Lang } from "../env.js";
import { YongaError } from "../yonga/client.js";
import { t } from "./i18n/index.js";
import type { Reply } from "./model.js";

export interface OperatorAlert {
  /** Alerts of one kind are sent at most once an hour. */
  kind: string;
  text: string;
}

/**
 * Turns a failed Yonga call into a friendly reply, and an operator alert when someone has to act.
 * User-facing text never repeats API messages or token details. Anything else is rethrown.
 */
export function errorReply(err: unknown, lang: Lang): { reply: Reply; alert?: OperatorAlert } {
  if (!(err instanceof YongaError)) throw err;
  const m = t(lang);
  const reply = (text: string): Reply => ({ text, buttons: [] });
  switch (err.kind) {
    case "validation":
      return { reply: reply(m.tooShort) };
    case "not_found":
      return { reply: reply(m.notFound) };
    case "unauthorized":
      return {
        reply: reply(m.unavailable),
        alert: {
          kind: "unauthorized",
          text: `⚠️ Yonga refused the bot's API token (HTTP ${err.status}). Check YONGA_API_TOKEN and the account's API access.`,
        },
      };
    case "quota":
      return {
        reply: reply(m.quotaReached),
        alert: {
          kind: "quota",
          text: `⚠️ The Yonga monthly quota is used up. It renews at ${err.resetsAt ?? "the end of the quota period"}.`,
        },
      };
    case "rate_limited":
    case "unavailable":
      return { reply: reply(m.busy) };
  }
}
