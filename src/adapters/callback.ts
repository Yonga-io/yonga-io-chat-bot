import type { Action, Connector, Filters, SocketFilter } from "../core/model.js";
import { roundCoord } from "../core/model.js";
import { isLang, type KV } from "../env.js";
import { sha256Hex } from "../ops/util.js";

/**
 * Telegram callback_data is at most 64 bytes, so actions are packed into short strings:
 *
 *   n|<lat>|<lng>|<radius>|<socket>|<connector>|<page>   location search (coordinates rounded to ~100 m)
 *   q|<socket>|<connector>|<page>|<text>                  text search, the query itself in the button (when it fits)
 *   t|<ref>|<socket>|<connector>|<page>                   text search too long for that: query in KV under q:<ref>, 1 day
 *   d|<station id>                                        station details
 *   l|<lang>                                              language choice
 *
 * The location, and in most cases the typed query, live in the message the user already has, not in our storage.
 */

const SOCKET: Record<SocketFilter, string> = { DC: "D", AC: "A", ALL: "X" };
const CONNECTOR: Record<string, string> = { CCS2: "C", Type2: "T", CHAdeMO: "H", none: "-" };
const QUERY_TTL = 86_400;
const MAX_CALLBACK_BYTES = 64;

function invert<T extends string>(o: Record<T, string>): Record<string, T> {
  return Object.fromEntries(Object.entries(o).map(([k, v]) => [v, k])) as Record<string, T>;
}
const SOCKET_BACK = invert(SOCKET);
const CONNECTOR_BACK = invert(CONNECTOR);

function ref(text: string): Promise<string> {
  return sha256Hex(text, 6);
}

function filterPart(f: Filters): string {
  return `${SOCKET[f.socket]}|${CONNECTOR[f.connector ?? "none"]}`;
}

function parseFilters(s: string | undefined, c: string | undefined): Filters | null {
  const socket = s ? SOCKET_BACK[s] : undefined;
  const connector = c ? CONNECTOR_BACK[c] : undefined;
  if (!socket || !connector) return null;
  return { socket, connector: connector === "none" ? null : (connector as Connector) };
}

function parseBoundedInt(s: string | undefined, min: number, max: number): number | null {
  if (s === undefined || !/^\d+$/.test(s)) return null;
  const n = Number(s);
  return n >= min && n <= max ? n : null;
}

export async function encodeAction(action: Action, kv: KV): Promise<string> {
  switch (action.type) {
    case "details":
      return `d|${action.id}`;
    case "lang":
      return `l|${action.lang}`;
    case "search": {
      const s = action.search;
      if (s.kind === "near") {
        return `n|${roundCoord(s.lat)}|${roundCoord(s.lng)}|${s.radius}|${filterPart(s.filters)}|${s.page}`;
      }
      const inline = `q|${filterPart(s.filters)}|${s.page}|${s.query}`;
      if (new TextEncoder().encode(inline).length <= MAX_CALLBACK_BYTES) return inline;
      const r = await ref(s.query);
      await kv.put(`q:${r}`, s.query, { expirationTtl: QUERY_TTL });
      return `t|${r}|${filterPart(s.filters)}|${s.page}`;
    }
  }
}

/** Decodes callback data; null when it is malformed or the text query has expired. */
export async function decodeAction(data: string, kv: KV): Promise<Action | null> {
  const p = data.split("|"); // the packed fields, see the format above
  switch (p[0]) {
    case "d": {
      const id = parseBoundedInt(p[1], 1, Number.MAX_SAFE_INTEGER);
      return id === null ? null : { type: "details", id };
    }
    case "l":
      return isLang(p[1]) ? { type: "lang", lang: p[1] } : null;
    case "n": {
      const lat = Number(p[1]);
      const lng = Number(p[2]);
      const radius = parseBoundedInt(p[3], 1, 200);
      const filters = parseFilters(p[4], p[5]);
      const page = parseBoundedInt(p[6], 1, 1000);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180)
        return null;
      if (radius === null || !filters || page === null) return null;
      return { type: "search", search: { kind: "near", lat, lng, radius, filters, page } };
    }
    case "t": {
      const filters = parseFilters(p[2], p[3]);
      const page = parseBoundedInt(p[4], 1, 1000);
      if (!p[1] || !/^[0-9a-f]{12}$/.test(p[1]) || !filters || page === null) return null;
      const query = await kv.get(`q:${p[1]}`);
      if (!query) return null;
      return { type: "search", search: { kind: "text", query, filters, page } };
    }
    case "q": {
      const filters = parseFilters(p[1], p[2]);
      const page = parseBoundedInt(p[3], 1, 1000);
      const query = p.slice(4).join("|"); // the text may itself contain "|"
      if (!filters || page === null || [...query].length < 3) return null;
      return { type: "search", search: { kind: "text", query, filters, page } };
    }
    default:
      return null;
  }
}
