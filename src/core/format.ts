import type { Lang } from "../env.js";
import type { SocketsSummary, StationRow } from "../yonga/types.js";
import { t } from "./i18n/index.js";
import { YONGA_HOME } from "./links.js";

export function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function km(n: number, lang: Lang): string {
  const s = n.toFixed(1);
  return `${lang === "tr" ? s.replace(".", ",") : s} km`;
}

export function socketSummary(s: SocketsSummary): string {
  const parts: string[] = [];
  if (s.ultra_fast) parts.push(`${s.ultra_fast}× 200+ kW`);
  if (s.very_fast) parts.push(`${s.very_fast}× 100–199 kW`);
  if (s.fast) parts.push(`${s.fast}× 23–99 kW`);
  if (s.slow) parts.push(`${s.slow}× ≤22 kW`);
  return parts.join(", ");
}

export function stationLine(n: number, s: StationRow, lang: Lang): string {
  const parts = [esc(s.name)];
  if (s.network?.name) parts.push(esc(s.network.name));
  if (typeof s.distance === "number") parts.push(km(s.distance, lang));
  else if (s.district?.name || s.city?.name)
    parts.push(esc([s.district?.name, s.city?.name].filter(Boolean).join(", ")));
  const sockets = socketSummary(s.sockets_summary);
  if (sockets) parts.push(sockets);
  return `${n}. ⚡ ${parts.join(" · ")}`;
}

export function footer(lang: Lang): string {
  return `<i>${t(lang).dataSource(`<a href="${YONGA_HOME}">Yonga.io</a>`)}</i>`;
}
