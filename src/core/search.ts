import type { Lang } from "../env.js";
import type { YongaGet } from "../yonga/client.js";
import { type Envelope, STATION_FIELDS, type StationRow } from "../yonga/types.js";
import { esc, footer, stationLine } from "./format.js";
import { t } from "./i18n/index.js";
import {
  type Button,
  CONNECTOR_LABELS,
  type Connector,
  type Filters,
  RADIUS_STEPS,
  type Reply,
  type Search,
  type SocketFilter,
} from "./model.js";

export const PAGE_SIZE = 3;
const RADIUS_OPTIONS = [1, 3, 5, 10];
const SOCKETS: SocketFilter[] = ["DC", "AC", "ALL"];
const CONNECTORS: Connector[] = ["CCS2", "Type2", "CHAdeMO", null];

export interface SearchDeps {
  yonga: YongaGet;
  lang: Lang;
}

function apiQuery(s: Search): Record<string, string | number | undefined> {
  const common = {
    socket_type: s.filters.socket === "ALL" ? undefined : s.filters.socket,
    connector_type: s.filters.connector ?? undefined,
    service_type: "public",
    limit: PAGE_SIZE,
    page: s.page,
    fields: STATION_FIELDS,
  };
  return s.kind === "near"
    ? { latitude: s.lat, longitude: s.lng, radius: s.radius, ...common }
    : { search_term: s.query, ...common };
}

export async function runSearch(search: Search, deps: SearchDeps): Promise<Reply> {
  const { lang } = deps;
  const m = t(lang);
  let s = search;
  let res: Envelope<StationRow[]> = await deps.yonga.get("/charging-stations", apiQuery(s));

  // Nothing nearby on the first page: widen the radius step by step (3 → 10 → 25 km).
  if (s.kind === "near" && s.page === 1 && res.data.length === 0) {
    const near = s;
    for (const radius of RADIUS_STEPS.filter((r) => r > near.radius)) {
      s = { ...near, radius };
      res = await deps.yonga.get("/charging-stations", apiQuery(s));
      if (res.data.length > 0) break;
    }
  }

  const rows = res.data;
  if (rows.length === 0) {
    const text = s.kind === "near" ? m.noneNear(s.radius) : m.noneText(esc(s.query));
    return { text: `${text}\n\n${m.tryFilters}\n\n${footer(lang)}`, buttons: filterRows(s, lang) };
  }

  const offset = (s.page - 1) * PAGE_SIZE;
  const lines = rows.map((r, i) => stationLine(offset + i + 1, r, lang));
  const header = s.kind === "near" ? m.nearHeader(s.radius) : m.textHeader(esc(s.query));
  const widened =
    s.kind === "near" && search.kind === "near" && s.radius !== search.radius
      ? [m.widened(search.radius, s.radius), ""]
      : [];
  const text = [...widened, header, "", ...lines, "", footer(lang)].join("\n");
  const buttons: Button[][] = rows.map((r, i) => {
    const n = offset + i + 1;
    const row: Button[] = [];
    if (r.map_url) row.push({ label: `${n} · ${m.map}`, url: r.map_url });
    row.push({ label: `${n} · ${m.details}`, action: { type: "details", id: r.id } });
    return row;
  });
  buttons.push(...filterRows(s, lang));
  const pages = res.meta?.pagination?.total_pages ?? 0;
  if (s.page < pages) {
    buttons.push([{ label: m.more, action: { type: "search", search: { ...s, page: s.page + 1 } } }]);
  }
  return { text, buttons };
}

function checkmark(label: string, on: boolean): string {
  return on ? `✓ ${label}` : label;
}

/** Radius, socket and connector rows. Changing a filter goes back to page 1. */
function filterRows(s: Search, lang: Lang): Button[][] {
  const m = t(lang);
  const withFilters = (filters: Filters): Search => ({ ...s, filters, page: 1 });
  const rows: Button[][] = [];
  if (s.kind === "near") {
    rows.push(
      RADIUS_OPTIONS.map((r) => ({
        label: checkmark(`${r} km`, r === s.radius),
        action: { type: "search", search: { ...s, radius: r, page: 1 } },
      })),
    );
  }
  rows.push(
    SOCKETS.map((socket) => ({
      label: checkmark(socket === "ALL" ? m.allSockets : socket, socket === s.filters.socket),
      action: { type: "search", search: withFilters({ ...s.filters, socket }) },
    })),
  );
  rows.push(
    CONNECTORS.map((connector) => ({
      label: checkmark(
        connector === null ? m.anyConnector : CONNECTOR_LABELS[connector],
        connector === s.filters.connector,
      ),
      action: { type: "search", search: withFilters({ ...s.filters, connector }) },
    })),
  );
  return rows;
}
