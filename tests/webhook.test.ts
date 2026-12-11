import { afterEach, describe, expect, it, vi } from "vitest";
import worker from "../src/index.js";
import { setup, textUpdate } from "./harness.js";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("webhook", () => {
  it("rejects updates without the secret header and sends nothing", async () => {
    const bot = setup();
    expect((await bot.post(textUpdate("/start"), null)).status).toBe(401);
    expect((await bot.post(textUpdate("/start"), "wrong")).status).toBe(401);
    expect(bot.telegram).toHaveLength(0);
  });

  it("answers a health check on GET /", async () => {
    const bot = setup();
    const res = await worker.fetch(new Request("https://bot.example.com/"), bot.env);
    expect(res.status).toBe(200);
  });

  it("returns 404 for unknown paths", async () => {
    const bot = setup();
    const res = await worker.fetch(new Request("https://bot.example.com/nope", { method: "POST" }), bot.env);
    expect(res.status).toBe(404);
  });

  it("refuses to run without a Yonga token and logs setup instructions", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const bot = setup({ YONGA_API_TOKEN: "" });
    const res = await bot.post(textUpdate("/start"));
    expect(res.status).toBe(500);
    expect(bot.telegram).toHaveLength(0);
    const logged = log.mock.calls.flat().join(" ");
    expect(logged).toContain("YONGA_API_TOKEN");
    expect(logged).toContain("https://dash.yonga.io/register");
  });

  it("rejects a wrong secret before looking at the rest of the configuration", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const bot = setup({ YONGA_API_TOKEN: "" });
    expect((await bot.post(textUpdate("/start"), "wrong")).status).toBe(401);
    expect(log).not.toHaveBeenCalled();
  });

  it("answers 200 to malformed bodies so Telegram does not retry them", async () => {
    const bot = setup();
    const req = new Request("https://bot.example.com/telegram", {
      method: "POST",
      headers: { "x-telegram-bot-api-secret-token": "webhook-secret" },
      body: "not json",
    });
    expect((await worker.fetch(req, bot.env)).status).toBe(200);
  });
});
