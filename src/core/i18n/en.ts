import type { Messages } from "./index.js";

export const en: Messages = {
  welcome:
    "Hi! I find the nearest fast (DC) charging stations in Turkey.\n\n" +
    "📍 Tap <b>Send location</b> below, or type a place name (e.g. <i>Kadıköy</i>, <i>Bolu</i>).",
  sendLocation: "📍 Send location",
  nearHeader: (radius: number) => `⚡ <b>Nearest charging stations</b> (within ${radius} km)`,
  textHeader: (q: string) => `🔎 Charging stations for <b>${q}</b>`,
  map: "Map",
  details: "Details",
  more: "More results ›",
  widened: (from: number, to: number) => `ℹ️ No stations within ${from} km; showing those within ${to} km.`,
  noneNear: (radius: number) => `😕 No stations found within ${radius} km.`,
  noneText: (q: string) => `😕 No stations found for <b>${q}</b>.`,
  sockets: "Sockets",
  notFound: "😕 This station was not found; it may have been removed.",
  unavailable: "🛠 The service is temporarily unavailable. Please try again later.",
  quotaReached: "📉 This bot has reached its usage limit for this month. Please try again next month.",
  busy: "⏳ The service is busy right now; try again in a moment.",
  tooMany: "🐢 Too many requests. Please try again in a minute.",
  tooManyToday: "🐢 You have reached today's search limit. Please try again tomorrow.",
  help:
    "<b>How to use</b>\n" +
    "📍 Tap <b>Send location</b>: I show the 3 nearest fast (DC) charging stations.\n" +
    "🔎 Or type a place, station or network name (at least 3 characters).\n" +
    "Use the buttons under the results to change the radius, AC/DC and the connector.\n\n" +
    "<b>Commands</b>\n/start · start\n/lang · choose a language (Türkçe / English)\n/privacy · privacy\n/help · this message\n\n" +
    'Data: <a href="https://yonga.io/?utm_source=telegram&utm_medium=bot&utm_campaign=yonga-io-chat-bot">Yonga.io</a> (source: EPDK). ' +
    'Open source: <a href="https://github.com/Yonga-io/yonga-io-chat-bot">GitHub</a>',
  privacy:
    "<b>Privacy</b>\n" +
    "Your location is used only to answer you and is not stored. It is rounded to about 100 metres for the search.\n" +
    "The only personal preference we keep is your language. Rate-limit counters tied to your chat id are kept for at most two days. Text you type as a search is kept for a day, not linked to you, so the buttons under the results keep working.\n" +
    "Searches go to the Yonga.io API for station data; your chat id is not sent.",
  chooseLang: "Dil seçin / Choose a language:",
  langChanged: "✅ Language: English",
  tooShort: "🔎 Please type at least 3 characters (e.g. <i>Kadıköy</i>).",
  hint: "📍 Tap <b>Send location</b> or type a place name (e.g. <i>Bolu</i>). See /help for commands.",
  tryFilters: "Try loosening the filters.",
  allSockets: "All",
  anyConnector: "Any",
  dataSource: (yonga: string) => `Data: ${yonga} (source: EPDK)`,
};
