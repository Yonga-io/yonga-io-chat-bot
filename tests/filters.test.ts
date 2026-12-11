import { afterEach, describe, expect, it, vi } from "vitest";
import { button, buttons, callbackUpdate, locationUpdate, setup, station, withRows } from "./harness.js";

afterEach(() => {
  vi.unstubAllGlobals();
});

const page = (n: number, totalPages: number) =>
  withRows(
    "stations/nearby",
    [1, 2, 3].map((i) => station({ id: n * 10 + i, name: `Station ${n}-${i}` })),
    { pagination: { page: n, limit: 3, total_pages: totalPages, total_results: totalPages * 3 } },
  );

async function firstResults(bot: ReturnType<typeof setup>, totalPages = 3) {
  bot.answer(page(1, totalPages));
  await bot.post(locationUpdate(40.98765, 29.02543));
  const msg = bot.last();
  bot.clear();
  return msg;
}

async function tap(bot: ReturnType<typeof setup>, msg: Record<string, any> | null, label: RegExp | string) {
  await bot.post(callbackUpdate(button(msg, label).callback_data!, { messageId: 777 }));
}

describe("filter buttons", () => {
  it("offer 1 / 3 / 5 / 10 km with the current radius marked", async () => {
    const bot = setup();
    const msg = await firstResults(bot);
    const labels = buttons(msg).map((b) => b.text);
    expect(labels).toEqual(expect.arrayContaining(["1 km", "✓ 3 km", "5 km", "10 km"]));
  });

  it("re-run the search with the tapped radius and edit the same message", async () => {
    const bot = setup();
    const msg = await firstResults(bot);
    bot.answer(page(1, 1));
    await tap(bot, msg, "5 km");
    expect(bot.yonga[0]?.query).toMatchObject({
      latitude: "40.988",
      longitude: "29.025",
      radius: "5",
      page: "1",
    });
    const edit = bot.last("editMessageText");
    expect(edit).toMatchObject({ chat_id: 42, message_id: 777, parse_mode: "HTML" });
    expect(edit?.text).toContain("5 km");
    expect(buttons(edit).map((b) => b.text)).toContain("✓ 5 km");
    expect(bot.sent("answerCallbackQuery")).toHaveLength(1);
    expect(bot.sent("sendMessage")).toHaveLength(0);
  });

  it("switch between DC, AC and all sockets", async () => {
    const bot = setup();
    const msg = await firstResults(bot);
    expect(buttons(msg).map((b) => b.text)).toEqual(expect.arrayContaining(["✓ DC", "AC", "Tümü"]));
    bot.answer(page(1, 1));
    await tap(bot, msg, "AC");
    expect(bot.yonga[0]?.query.socket_type).toBe("AC");
    const edited = bot.last("editMessageText");
    bot.clear();
    bot.answer(page(1, 1));
    await tap(bot, edited, "Tümü");
    expect(bot.yonga[0]?.query).not.toHaveProperty("socket_type");
  });

  it("filter by connector and keep the filter when the radius changes", async () => {
    const bot = setup();
    const msg = await firstResults(bot);
    expect(buttons(msg).map((b) => b.text)).toEqual(
      expect.arrayContaining(["CCS2", "Type 2", "CHAdeMO", "✓ Hepsi"]),
    );
    bot.answer(page(1, 1));
    await tap(bot, msg, "CCS2");
    expect(bot.yonga[0]?.query.connector_type).toBe("CCS2");
    const edited = bot.last("editMessageText");
    bot.clear();
    bot.answer(page(1, 1));
    await tap(bot, edited, "10 km");
    expect(bot.yonga[0]?.query).toMatchObject({ connector_type: "CCS2", radius: "10", socket_type: "DC" });
  });

  it("show More results while there are more pages, numbering on from the last page", async () => {
    const bot = setup();
    const msg = await firstResults(bot, 2);
    bot.answer(page(2, 2));
    await tap(bot, msg, /Daha fazla/);
    expect(bot.yonga[0]?.query.page).toBe("2");
    const edit = bot.last("editMessageText");
    expect(edit?.text).toContain("4. ⚡ Station 2-1");
    expect(buttons(edit).some((b) => /Daha fazla/.test(b.text))).toBe(false);
  });

  it("answers an expired or malformed button quietly", async () => {
    const bot = setup();
    await bot.post(callbackUpdate("n|garbage"));
    await bot.post(callbackUpdate("t|0123456789ab|D|-|1")); // text query no longer in KV
    expect(bot.yonga).toHaveLength(0);
    expect(bot.sent("answerCallbackQuery")).toHaveLength(2);
    expect(bot.sent("editMessageText")).toHaveLength(0);
  });
});
