import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { locationUpdate, OPERATOR, setup, station, textUpdate, withRows } from "./harness.js";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-11T10:00:10Z"));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const one = () =>
  withRows("stations/nearby", [station()], {
    pagination: { page: 1, limit: 3, total_pages: 1, total_results: 1 },
  });

const toChat = (bot: ReturnType<typeof setup>, id: number) => bot.sent().filter((c) => c.body.chat_id === id);

describe("per-chat rate limits", () => {
  it("politely refuses searches over the per-minute limit, then allows them again", async () => {
    const bot = setup({ RATE_LIMIT_PER_USER_PER_MIN: "2", CACHE_TTL_SECONDS: "0" });
    bot.answer(one(), one(), one());
    for (const lat of [41, 41.1, 41.2]) await bot.post(locationUpdate(lat, 29));
    expect(bot.yonga).toHaveLength(2);
    expect(bot.last()?.text).toContain("Çok fazla istek");
    vi.setSystemTime(new Date("2026-12-11T10:01:10Z"));
    await bot.post(locationUpdate(41.3, 29));
    expect(bot.yonga).toHaveLength(3);
  });

  it("refuses searches over the daily limit", async () => {
    const bot = setup({ RATE_LIMIT_PER_USER_PER_DAY: "2", CACHE_TTL_SECONDS: "0" });
    bot.answer(one(), one());
    await bot.post(locationUpdate(41, 29));
    vi.setSystemTime(new Date("2026-12-11T11:00:00Z"));
    await bot.post(locationUpdate(41, 29));
    vi.setSystemTime(new Date("2026-12-11T12:00:00Z"));
    await bot.post(locationUpdate(41, 29));
    expect(bot.yonga).toHaveLength(2);
    expect(bot.last()?.text).toContain("Bugünkü arama sınırınıza");
  });

  it("counts each chat on its own and does not count commands", async () => {
    const bot = setup({ RATE_LIMIT_PER_USER_PER_MIN: "1", CACHE_TTL_SECONDS: "0" });
    bot.answer(one(), one());
    await bot.post(textUpdate("/help"));
    await bot.post(locationUpdate(41, 29));
    await bot.post(locationUpdate(41, 29, { chatId: 43 }));
    expect(bot.yonga).toHaveLength(2);
  });
});

describe("daily Yonga call budget", () => {
  it("alerts the operator once as each threshold is crossed; cache hits don't count", async () => {
    const bot = setup({ DAILY_YONGA_CALL_ALERT_THRESHOLDS: "2,3" });
    bot.answer(one(), one(), one());
    await bot.post(locationUpdate(41, 29));
    await bot.post(locationUpdate(41, 29)); // cache hit
    expect(toChat(bot, OPERATOR)).toHaveLength(0);
    await bot.post(locationUpdate(42, 29));
    expect(toChat(bot, OPERATOR)).toHaveLength(1);
    expect(toChat(bot, OPERATOR)[0]?.body.text).toContain("2");
    await bot.post(locationUpdate(43, 29));
    expect(toChat(bot, OPERATOR)).toHaveLength(2);
  });
});

describe("blocking", () => {
  it("lets the operator block and unblock a chat", async () => {
    const bot = setup();
    await bot.post(textUpdate("/block 42", { chatId: OPERATOR }));
    expect(toChat(bot, OPERATOR).at(-1)?.body.text).toContain("42");
    await bot.post(locationUpdate(41, 29));
    expect(toChat(bot, 42)).toHaveLength(0);
    expect(bot.yonga).toHaveLength(0);

    await bot.post(textUpdate("/unblock 42", { chatId: OPERATOR }));
    bot.answer(one());
    await bot.post(locationUpdate(41, 29));
    expect(toChat(bot, 42)).toHaveLength(1);
  });

  it("ignores /block from anyone but the operator", async () => {
    const bot = setup();
    await bot.post(textUpdate("/block 43"));
    bot.answer(one());
    await bot.post(locationUpdate(41, 29, { chatId: 43 }));
    expect(toChat(bot, 43)).toHaveLength(1);
  });
});

describe("group chats", () => {
  it("are ignored unless ALLOW_GROUP_CHATS is true", async () => {
    const bot = setup();
    await bot.post(locationUpdate(41, 29, { chatId: -100, chatType: "supergroup" }));
    expect(bot.telegram).toHaveLength(0);

    const open = setup({ ALLOW_GROUP_CHATS: "true" });
    open.answer(one());
    await open.post(locationUpdate(41, 29, { chatId: -100, chatType: "group" }));
    expect(open.sent()).toHaveLength(1);
  });
});
