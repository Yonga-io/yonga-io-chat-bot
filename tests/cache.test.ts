import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fixture, locationUpdate, setup, station, textUpdate, withRows } from "./harness.js";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-11T10:00:00Z"));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const one = (name = "Cached Station") =>
  withRows("stations/nearby", [station({ name })], {
    pagination: { page: 1, limit: 3, total_pages: 1, total_results: 1 },
  });

describe("response cache", () => {
  it("answers the same query within ~100 m from cache", async () => {
    const bot = setup();
    bot.answer(one());
    await bot.post(locationUpdate(40.98765, 29.02543));
    await bot.post(locationUpdate(40.98771, 29.02549, { chatId: 43 })); // another driver, a few metres away
    expect(bot.yonga).toHaveLength(1);
    expect(bot.sent().map((c) => c.body.text)).toEqual([
      expect.stringContaining("Cached Station"),
      expect.stringContaining("Cached Station"),
    ]);
  });

  it("asks Yonga again once the entry is older than CACHE_TTL_SECONDS", async () => {
    const bot = setup({ CACHE_TTL_SECONDS: "120" });
    bot.answer(one("Old"), one("New"));
    await bot.post(locationUpdate(41, 29));
    vi.setSystemTime(new Date("2026-12-11T10:02:01Z"));
    await bot.post(locationUpdate(41, 29));
    expect(bot.yonga).toHaveLength(2);
    expect(bot.last()?.text).toContain("New");
  });

  it("serves an older cached answer when Yonga is rate limiting", async () => {
    const bot = setup();
    bot.answer(one("Stale but useful"), fixture("errors/429-rate-limit"));
    await bot.post(textUpdate("Kadıköy"));
    vi.setSystemTime(new Date("2026-12-11T12:00:00Z"));
    await bot.post(textUpdate("Kadıköy"));
    expect(bot.yonga).toHaveLength(2);
    expect(bot.last()?.text).toContain("Stale but useful");
  });

  it("does not hide a spent monthly quota behind an old cached answer", async () => {
    const bot = setup();
    bot.answer(one("Stale"), fixture("errors/429-quota"));
    await bot.post(textUpdate("Kadıköy"));
    vi.setSystemTime(new Date("2026-12-11T12:00:00Z"));
    await bot.post(textUpdate("Kadıköy"));
    expect(
      bot
        .sent()
        .filter((c) => c.body.chat_id === 42)
        .at(-1)?.body.text,
    ).toContain("bu ay");
  });

  it("can be turned off with CACHE_TTL_SECONDS=0", async () => {
    const bot = setup({ CACHE_TTL_SECONDS: "0" });
    bot.answer(one(), one());
    await bot.post(locationUpdate(41, 29));
    await bot.post(locationUpdate(41, 29));
    expect(bot.yonga).toHaveLength(2);
  });

  it("never writes the driver's coordinates to storage", async () => {
    const bot = setup();
    bot.answer(one());
    await bot.post(locationUpdate(40.98765, 29.02543));
    const stored = [...bot.kv.store.entries()].map(([k, v]) => `${k} ${v.value}`).join("\n");
    expect(stored).not.toMatch(/40[.,]98/);
    expect(stored).not.toMatch(/29[.,]02/);
  });
});

describe("logs", () => {
  it("record Yonga calls without the token or the driver's coordinates", async () => {
    const lines: string[] = [];
    vi.spyOn(console, "log").mockImplementation((l: string) => {
      lines.push(l);
    });
    const bot = setup();
    bot.answer(fixture("errors/401-missing-token"));
    await bot.post(locationUpdate(40.98765, 29.02543));
    const all = lines.join("\n");
    expect(all).toContain('"event":"yonga_call"');
    expect(all).not.toContain("yonga-token");
    expect(all).not.toContain("123:TEST");
    expect(all).not.toMatch(/40[.,]98|29[.,]02/);
    vi.restoreAllMocks();
  });
});
