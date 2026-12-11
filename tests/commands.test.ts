import { afterEach, describe, expect, it, vi } from "vitest";
import { buttons, callbackUpdate, setup, textUpdate } from "./harness.js";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("/start", () => {
  it("welcomes the driver in Turkish with a Send location keyboard button", async () => {
    const bot = setup();
    const res = await bot.post(textUpdate("/start"));
    expect(res.status).toBe(200);
    const msg = bot.last();
    expect(msg?.chat_id).toBe(42);
    expect(msg?.text).toContain("şarj");
    const key = msg?.reply_markup?.keyboard?.[0]?.[0];
    expect(key).toMatchObject({ request_location: true });
    expect(key.text).toMatch(/Konum/);
  });
});

describe("language", () => {
  it("speaks English when the Telegram app is set to English", async () => {
    const bot = setup();
    await bot.post(textUpdate("/start", { lang: "en-GB" }));
    expect(bot.last()?.text).toContain("charging stations");
    expect(bot.last()?.reply_markup?.keyboard?.[0]?.[0]?.text).toContain("Send location");
  });

  it("falls back to DEFAULT_LANGUAGE for other languages", async () => {
    const tr = setup();
    await tr.post(textUpdate("/start", { lang: "de" }));
    expect(tr.last()?.text).toContain("şarj");
    const en = setup({ DEFAULT_LANGUAGE: "en" });
    await en.post(textUpdate("/start", { lang: "de" }));
    expect(en.last()?.text).toContain("charging");
  });

  it("/lang switches the language and the bot remembers it", async () => {
    const bot = setup();
    await bot.post(textUpdate("/lang", { lang: "tr" }));
    const picker = bot.last();
    const english = buttons(picker).find((b) => b.text.includes("English"));
    expect(buttons(picker).some((b) => b.text.includes("Türkçe"))).toBe(true);
    await bot.post(callbackUpdate(english!.callback_data!, { lang: "tr" }));
    expect(bot.last("editMessageText")?.text).toMatch(/English/);
    await bot.post(textUpdate("/start", { lang: "tr" }));
    expect(bot.last()?.text).toContain("charging stations");
  });
});

describe("/help and /privacy", () => {
  it("/help lists the commands and how to search", async () => {
    const bot = setup();
    await bot.post(textUpdate("/help"));
    const text: string = bot.last()?.text;
    for (const c of ["/start", "/lang", "/privacy"]) expect(text).toContain(c);
    expect(text).toContain("Konumu gönder");
  });

  it("/privacy says locations are not stored", async () => {
    const bot = setup();
    await bot.post(textUpdate("/privacy"));
    expect(bot.last()?.text).toContain("saklamayız");
    await bot.post(textUpdate("/privacy", { lang: "en" }));
    expect(bot.last()?.text).toContain("not stored");
  });
});
