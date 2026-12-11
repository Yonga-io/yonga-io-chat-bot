import type { TelegramApi } from "../adapters/telegram-api.js";
import type { OperatorAlert } from "../core/errors.js";
import type { Config } from "../env.js";
import { log } from "./log.js";

const DEDUPE_SECONDS = 3600;

/** Sends an alert to the operator chat, at most once an hour per kind. Logged either way. */
export async function alertOperator(alert: OperatorAlert, api: TelegramApi, config: Config): Promise<void> {
  log("operator_alert", { kind: alert.kind });
  if (config.operatorChatId === null) return;
  const key = `alert:${alert.kind}`;
  if (await config.kv.get(key)) return;
  await config.kv.put(key, "1", { expirationTtl: DEDUPE_SECONDS });
  await api.call("sendMessage", { chat_id: config.operatorChatId, text: alert.text });
}
