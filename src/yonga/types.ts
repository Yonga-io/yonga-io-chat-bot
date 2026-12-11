/** The station fields the bot asks for. Coordinates are strings, as the API sends them. */
export interface StationRow {
  id: number;
  name: string;
  slug: string;
  latitude: string | null;
  longitude: string | null;
  distance?: number | null;
  network: { name: string; slug: string } | null;
  city: { name: string; slug: string } | null;
  district: { name: string; slug?: string } | null;
  sockets_summary: SocketsSummary;
  map_url: string | null;
  yonga_url: string | null;
}

export interface SocketsSummary {
  total: number;
  ultra_fast: number;
  very_fast: number;
  fast: number;
  slow: number;
}

export interface Socket {
  socket_type: "AC" | "DC" | string;
  socket_standard: string | null;
  power_kw: number | null;
}

export interface StationDetail extends StationRow {
  address: string | null;
  sockets: Socket[];
}

export interface Pagination {
  page: number;
  limit: number;
  total_pages: number;
  total_results: number;
}

export interface Envelope<T> {
  data: T;
  meta?: { pagination?: Pagination } & Record<string, unknown>;
}

export const STATION_FIELDS = [
  "id",
  "name",
  "slug",
  "latitude",
  "longitude",
  "distance",
  "network",
  "city",
  "district",
  "sockets_summary",
  "map_url",
  "yonga_url",
].join(",");
