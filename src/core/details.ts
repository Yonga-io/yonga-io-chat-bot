import type { Socket, StationDetail } from "../yonga/types.js";
import { esc, footer } from "./format.js";
import { t } from "./i18n/index.js";
import { withUtm } from "./links.js";
import { type Button, CONNECTOR_LABELS, type Reply } from "./model.js";
import type { SearchDeps } from "./search.js";

/** API socket_standard values → the connector they are. */
const STANDARDS: Record<string, string> = {
  DC_CCS: CONNECTOR_LABELS.CCS2,
  CCS2: CONNECTOR_LABELS.CCS2,
  DC_CHADEMO: CONNECTOR_LABELS.CHAdeMO,
  CHADEMO: CONNECTOR_LABELS.CHAdeMO,
  AC_TYPE2: CONNECTOR_LABELS.Type2,
  TYPE2: CONNECTOR_LABELS.Type2,
};

function standard(s: Socket): string {
  const raw = (s.socket_standard ?? "").toUpperCase();
  return STANDARDS[raw] ?? (s.socket_standard || "?");
}

/** "2× CCS2 · DC 120 kW" lines, fastest first. Socket status is left out: it is not live availability. */
export function socketLines(sockets: Socket[]): string[] {
  const groups = new Map<string, { count: number; power: number; label: string }>();
  for (const s of sockets) {
    const power = s.power_kw ?? 0;
    const label = `${standard(s)} · ${s.socket_type}${power ? ` ${power} kW` : ""}`;
    const g = groups.get(label);
    if (g) g.count++;
    else groups.set(label, { count: 1, power, label });
  }
  return [...groups.values()].sort((a, b) => b.power - a.power).map((g) => `${g.count}× ${esc(g.label)}`);
}

export async function stationDetails(id: number, deps: SearchDeps): Promise<Reply> {
  const m = t(deps.lang);
  const { data: s } = await deps.yonga.get<StationDetail>(`/charging-stations/${id}`);
  const lines = [`⚡ <b>${esc(s.name)}</b>`];
  if (s.network?.name) lines.push(esc(s.network.name));
  if (s.address) lines.push(`📍 ${esc(s.address)}`);
  const sockets = socketLines(s.sockets ?? []);
  if (sockets.length) lines.push("", `<b>${m.sockets}</b>`, ...sockets);
  lines.push("", footer(deps.lang));
  const buttons: Button[] = [];
  if (s.map_url) buttons.push({ label: `🗺 ${m.map}`, url: s.map_url });
  if (s.yonga_url) buttons.push({ label: "yonga.io", url: withUtm(s.yonga_url) });
  return { text: lines.join("\n"), buttons: buttons.length ? [buttons] : [] };
}
