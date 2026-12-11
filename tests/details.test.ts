import { afterEach, describe, expect, it, vi } from "vitest";
import { button, callbackUpdate, fixture, setup } from "./harness.js";

afterEach(() => {
  vi.unstubAllGlobals();
});

function detailWithSockets(sockets: unknown[]) {
  const f = fixture("stations/get");
  const body = f.body as { data: Record<string, unknown> };
  return { ...f, body: { ...body, data: { ...body.data, sockets } } };
}

describe("station details", () => {
  it("fetches the station by id and sends its address and sockets", async () => {
    const bot = setup();
    bot.answer("stations/get");
    await bot.post(callbackUpdate("d|14743"));
    expect(bot.yonga[0]?.path).toBe("/charging-stations/14743");
    const msg = bot.last();
    expect(msg?.text).toContain("Corumbel-dc");
    expect(msg?.text).toContain("EKA ENERJİ");
    expect(msg?.text).toContain("Karakeçili Mahallesi");
    expect(msg?.text).toContain("2× CCS2 · DC 120 kW");
    expect(msg?.text).not.toMatch(/available|müsait/i); // no live availability in the data
    expect(bot.sent("answerCallbackQuery")).toHaveLength(1);
  });

  it("links the map and the yonga.io page, tagged with UTM", async () => {
    const bot = setup();
    bot.answer("stations/get");
    await bot.post(callbackUpdate("d|14743"));
    const msg = bot.last();
    expect(button(msg, /Harita/).url).toBe("https://www.google.com/maps?q=40.5527,34.9567");
    expect(button(msg, /yonga\.io/).url).toBe(
      "https://yonga.io/sarj-istasyonlari/corum/corumbel-dc-eka-enerji?utm_source=telegram&utm_medium=bot&utm_campaign=yonga-io-chat-bot",
    );
  });

  it("groups mixed sockets by standard and power, fastest first", async () => {
    const bot = setup();
    bot.answer(
      detailWithSockets([
        { socket_type: "AC", socket_standard: "AC_TYPE2", power_kw: 22 },
        { socket_type: "DC", socket_standard: "DC_CHADEMO", power_kw: 50 },
        { socket_type: "DC", socket_standard: "DC_CCS", power_kw: 180 },
        { socket_type: "AC", socket_standard: "AC_TYPE2", power_kw: 22 },
      ]),
    );
    await bot.post(callbackUpdate("d|14743"));
    const text: string = bot.last()?.text;
    const ccs = text.indexOf("1× CCS2 · DC 180 kW");
    const chademo = text.indexOf("1× CHAdeMO · DC 50 kW");
    const type2 = text.indexOf("2× Type 2 · AC 22 kW");
    expect(ccs).toBeGreaterThan(-1);
    expect(chademo).toBeGreaterThan(ccs);
    expect(type2).toBeGreaterThan(chademo);
  });

  it("says when the station no longer exists", async () => {
    const bot = setup();
    bot.answer({ ...fixture("stations/get"), status: 404, body: { data: null } });
    await bot.post(callbackUpdate("d|1"));
    expect(bot.last()?.text).toContain("bulunamadı");
  });
});
