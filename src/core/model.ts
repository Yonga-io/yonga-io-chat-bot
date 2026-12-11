import type { Lang } from "../env.js";

export type SocketFilter = "DC" | "AC" | "ALL";
export type Connector = "CCS2" | "Type2" | "CHAdeMO" | null;

export interface Filters {
  socket: SocketFilter;
  connector: Connector;
}

export type Search =
  | { kind: "near"; lat: number; lng: number; radius: number; filters: Filters; page: number }
  | { kind: "text"; query: string; filters: Filters; page: number };

/** What a button does when tapped. Platform adapters encode it in their own way. */
export type Action =
  | { type: "search"; search: Search }
  | { type: "details"; id: number }
  | { type: "lang"; lang: Lang };

export type Button = { label: string; url: string } | { label: string; action: Action };

/** A platform-agnostic reply: HTML-ish text (b, i, a only) and rows of buttons. */
export interface Reply {
  text: string;
  buttons: Button[][];
}

export const DEFAULT_FILTERS: Filters = { socket: "DC", connector: null };
export const RADIUS_STEPS = [3, 10, 25];

/** ~100 m: precise enough to answer, coarse enough not to pin down a person. */
export function roundCoord(n: number): number {
  return Math.round(n * 1000) / 1000;
}
