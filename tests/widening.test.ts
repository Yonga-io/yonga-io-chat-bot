import { afterEach, describe, expect, it, vi } from "vitest";
import {
  button,
  buttons,
  callbackUpdate,
  emptyStations,
  locationUpdate,
  setup,
  station,
  withRows,
} from "./harness.js";

afterEach(() => {
  vi.unstubAllGlobals();
});

const found = () =>
  withRows("stations/nearby", [station({ distance: 8.4 })], {
    pagination: { page: 1, limit: 3, total_pages: 1, total_results: 1 },
  });

describe("when nothing is nearby", () => {
  it("widens the radius from 3 to 10 km and says so", async () => {
    const bot = setup();
    bot.answer(emptyStations(), found());
    await bot.post(locationUpdate(39.9, 32.8));
    expect(bot.yonga.map((c) => c.query.radius)).toEqual(["3", "10"]);
    const msg = bot.last();
    expect(msg?.text).toContain("3 km içinde istasyon yok");
    expect(msg?.text).toContain("10 km");
    expect(msg?.text).toContain("Mitte Port Otopark");
    expect(buttons(msg).filter((b) => b.text.startsWith("✓") && b.text.endsWith("km"))).toEqual([
      expect.objectContaining({ text: "✓ 10 km" }),
    ]);
  });

  it("goes on to 25 km, then says nothing was found", async () => {
    const bot = setup();
    bot.answer(emptyStations(), emptyStations(), emptyStations());
    await bot.post(locationUpdate(39.9, 32.8));
    expect(bot.yonga.map((c) => c.query.radius)).toEqual(["3", "10", "25"]);
    const msg = bot.last();
    expect(msg?.text).toContain("25 km içinde istasyon bulunamadı");
    expect(msg?.text).toContain("EPDK"); // the data source footer, even when empty
    // the driver can still loosen the filters
    expect(buttons(msg).map((b) => b.text)).toContain("Tümü");
  });

  it("only widens beyond the radius the driver chose", async () => {
    const bot = setup({ CACHE_TTL_SECONDS: "0" }); // the 3 km step would otherwise come from cache
    bot.answer(found());
    await bot.post(locationUpdate(39.9, 32.8));
    const msg = bot.last();
    bot.clear();
    bot.answer(emptyStations(), emptyStations(), found());
    await bot.post(callbackUpdate(button(msg, "1 km").callback_data!));
    expect(bot.yonga.map((c) => c.query.radius)).toEqual(["1", "3", "10"]);
  });

  it("does not widen when a later page is empty", async () => {
    const bot = setup();
    bot.answer(emptyStations());
    await bot.post(callbackUpdate("n|39.9|32.8|3|D|-|2"));
    expect(bot.yonga).toHaveLength(1);
  });
});
