import { afterEach, describe, expect, it, vi } from "vitest";
import {
  button,
  buttons,
  callbackUpdate,
  emptyStations,
  fixture,
  setup,
  station,
  stickerUpdate,
  textUpdate,
  withRows,
} from "./harness.js";

afterEach(() => {
  vi.unstubAllGlobals();
});

const results = () =>
  withRows("stations/nearby", [station({ distance: undefined }), station({ id: 2, name: "Moda" })], {
    pagination: { page: 1, limit: 3, total_pages: 1, total_results: 2 },
  });

describe("typing a place", () => {
  it("searches stations by keyword with the same public DC defaults", async () => {
    const bot = setup();
    bot.answer(results());
    await bot.post(textUpdate("Kadıköy"));
    expect(bot.yonga[0]?.query).toMatchObject({
      search_term: "Kadıköy",
      socket_type: "DC",
      service_type: "public",
      limit: "3",
    });
    expect(bot.yonga[0]?.query).not.toHaveProperty("latitude");
  });

  it("lists results with their place instead of a distance, and no radius buttons", async () => {
    const bot = setup();
    bot.answer(results());
    await bot.post(textUpdate("Kadıköy"));
    const msg = bot.last();
    expect(msg?.text).toContain("Kadıköy");
    expect(msg?.text).toContain("1. ⚡ Mitte Port Otopark · ROYAL · Kadıköy, İstanbul · 2× 100–199 kW");
    expect(buttons(msg).some((b) => b.text.endsWith(" km"))).toBe(false);
  });

  it("keeps the query behind the filter buttons", async () => {
    const bot = setup();
    bot.answer(results());
    await bot.post(textUpdate("Kadıköy"));
    const msg = bot.last();
    bot.clear();
    bot.answer(results());
    await bot.post(callbackUpdate(button(msg, "AC").callback_data!));
    expect(bot.yonga[0]?.query).toMatchObject({ search_term: "Kadıköy", socket_type: "AC" });
    expect(bot.last("editMessageText")?.text).toContain("Kadıköy");
  });

  it("keeps a short query in the button itself, not in storage", async () => {
    const bot = setup();
    bot.answer(results());
    await bot.post(textUpdate("Kadıköy"));
    expect(button(bot.last(), "AC").callback_data).toContain("Kadıköy");
    expect([...bot.kv.store.keys()].some((k) => k.startsWith("q:"))).toBe(false);
  });

  it("still works for a query too long to fit in a button", async () => {
    const bot = setup();
    const long = "Kadıköy Moda Caddesi Bahariye İskele Otopark";
    bot.answer(results(), results());
    await bot.post(textUpdate(long));
    const msg = bot.last();
    await bot.post(callbackUpdate(button(msg, "AC").callback_data!));
    expect(bot.yonga[1]?.query).toMatchObject({ search_term: long, socket_type: "AC" });
  });

  it("asks for at least 3 characters without calling Yonga", async () => {
    const bot = setup();
    await bot.post(textUpdate("ab"));
    expect(bot.yonga).toHaveLength(0);
    expect(bot.last()?.text).toContain("en az 3 karakter");
  });

  it("asks for a longer query when Yonga rejects it with 422", async () => {
    const bot = setup();
    bot.answer(fixture("errors/422-limit"));
    await bot.post(textUpdate("x y z"));
    expect(bot.last()?.text).toContain("en az 3 karakter");
  });

  it("says when nothing matches", async () => {
    const bot = setup();
    bot.answer(emptyStations());
    await bot.post(textUpdate("Hakkari Zap"));
    expect(bot.yonga).toHaveLength(1);
    expect(bot.last()?.text).toContain("Hakkari Zap");
    expect(bot.last()?.text).toContain("bulunamadı");
  });
});

describe("other messages", () => {
  it("answers an unknown command or a sticker with a hint on how to search", async () => {
    const bot = setup();
    await bot.post(textUpdate("/foo"));
    await bot.post(stickerUpdate());
    expect(bot.yonga).toHaveLength(0);
    const sent = bot.sent();
    expect(sent).toHaveLength(2);
    for (const s of sent) expect(s.body.text).toMatch(/Konumu gönder|yer adı/);
  });
});
