import { afterEach, describe, expect, it, vi } from "vitest";
import { fixture, locationUpdate, OPERATOR, setup } from "./harness.js";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const toUser = (bot: ReturnType<typeof setup>) => bot.sent().filter((c) => c.body.chat_id === 42);
const toOperator = (bot: ReturnType<typeof setup>) => bot.sent().filter((c) => c.body.chat_id === OPERATOR);

describe("when Yonga fails", () => {
  it.each(["errors/401-missing-token", "errors/403-forbidden"])(
    "%s: tells the driver the service is unavailable and alerts the operator",
    async (name) => {
      const bot = setup();
      bot.answer(name);
      await bot.post(locationUpdate(41, 29));
      const reply = toUser(bot)[0]?.body.text as string;
      expect(reply).toContain("geçici olarak kullanılamıyor");
      expect(reply).not.toMatch(/token|401|403/i);
      expect(toOperator(bot)).toHaveLength(1);
      expect(toOperator(bot)[0]?.body.text).toMatch(/token/i);
      expect(toOperator(bot)[0]?.body.text).not.toContain("yonga-token");
    },
  );

  it("alerts the operator only once an hour for the same problem", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-11T10:00:00Z"));
    const bot = setup();
    bot.answer("errors/401-missing-token", "errors/401-missing-token", "errors/401-missing-token");
    await bot.post(locationUpdate(41, 29));
    await bot.post(locationUpdate(41, 29));
    expect(toOperator(bot)).toHaveLength(1);
    vi.setSystemTime(new Date("2026-12-11T11:01:00Z"));
    await bot.post(locationUpdate(41, 29));
    expect(toOperator(bot)).toHaveLength(2);
  });

  it("says the monthly limit is reached and tells the operator when the quota renews", async () => {
    const bot = setup();
    bot.answer("errors/429-quota");
    await bot.post(locationUpdate(41, 29));
    expect(toUser(bot)[0]?.body.text).toContain("bu ay");
    expect(toOperator(bot)[0]?.body.text).toContain("2026-12-17T09:00:00Z");
  });

  it.each([
    ["rate limited", () => fixture("errors/429-rate-limit")],
    ["server error", () => fixture("errors/500-server")],
    ["network failure", () => new TypeError("fetch failed")],
  ])("%s: asks the driver to try again in a moment", async (_label, make) => {
    const bot = setup();
    bot.answer(make());
    await bot.post(locationUpdate(41, 29));
    expect(toUser(bot)[0]?.body.text).toContain("biraz sonra");
    expect(toOperator(bot)).toHaveLength(0);
  });

  it("works without an operator chat configured", async () => {
    const bot = setup({ OPERATOR_CHAT_ID: undefined });
    bot.answer("errors/401-missing-token");
    const res = await bot.post(locationUpdate(41, 29));
    expect(res.status).toBe(200);
    expect(bot.sent()).toHaveLength(1);
  });
});
