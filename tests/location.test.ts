import { afterEach, describe, expect, it, vi } from "vitest";
import { button, buttons, locationUpdate, setup, station, withRows } from "./harness.js";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const three = () =>
  withRows(
    "stations/nearby",
    [
      station(),
      station({
        id: 2,
        name: "Kadıköy İskele",
        distance: 1.24,
        network: { name: "ZES", slug: "zes" },
        sockets_summary: { total: 3, ultra_fast: 1, very_fast: 0, fast: 0, slow: 2 },
        map_url: "https://www.google.com/maps?q=2",
      }),
      station({ id: 3, name: "Moda <Sahil>", distance: 2.9, map_url: null }),
    ],
    { pagination: { page: 1, limit: 3, total_pages: 4, total_results: 11 } },
  );

describe("sharing a location", () => {
  it("asks Yonga for the nearest public DC stations within the default radius", async () => {
    const bot = setup();
    bot.answer(three());
    await bot.post(locationUpdate(40.987654, 29.025432));
    expect(bot.yonga).toHaveLength(1);
    const call = bot.yonga[0]!;
    expect(call.path).toBe("/charging-stations");
    expect(call.auth).toBe("Bearer yonga-token");
    expect(call.query).toMatchObject({
      latitude: "40.988",
      longitude: "29.025",
      radius: "3",
      socket_type: "DC",
      service_type: "public",
      limit: "3",
      page: "1",
    });
    expect(call.query.fields?.split(",")).toEqual(
      expect.arrayContaining([
        "name",
        "distance",
        "network",
        "sockets_summary",
        "map_url",
        "yonga_url",
        "id",
      ]),
    );
  });

  it("lists the three stations with network, distance, socket summary and the data source", async () => {
    const bot = setup();
    bot.answer(three());
    await bot.post(locationUpdate(41, 29));
    const msg = bot.last();
    expect(msg?.parse_mode).toBe("HTML");
    const text: string = msg?.text;
    expect(text).toContain("Mitte Port Otopark · ROYAL · 0,6 km · 2× 100–199 kW");
    expect(text).toContain("Kadıköy İskele · ZES · 1,2 km · 1× 200+ kW, 2× ≤22 kW");
    expect(text).toContain("Moda &lt;Sahil&gt;"); // names are HTML-escaped
    expect(text).toContain("Yonga.io");
    expect(text).toContain("EPDK");
  });

  it("gives each station a map link and a details button", async () => {
    const bot = setup();
    bot.answer(three());
    await bot.post(locationUpdate(41, 29));
    const msg = bot.last();
    expect(button(msg, /^1 · Harita/).url).toBe("https://www.google.com/maps?q=41.0,29.0");
    expect(button(msg, /^2 · Harita/).url).toBe("https://www.google.com/maps?q=2");
    expect(buttons(msg).some((b) => /^3 · Harita/.test(b.text))).toBe(false); // no map_url: no map button
    expect(button(msg, /^1 · Detay/).callback_data).toBeTruthy();
    for (const b of buttons(msg)) {
      if (b.callback_data) expect(new TextEncoder().encode(b.callback_data).length).toBeLessThanOrEqual(64);
    }
  });
});
