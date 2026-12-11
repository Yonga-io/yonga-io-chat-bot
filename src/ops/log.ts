/**
 * One JSON line per event, for Workers Logs. Callers pass no tokens and no coordinates.
 */
export function log(event: string, fields: Record<string, unknown> = {}): void {
  console.log(JSON.stringify({ event, ...fields }));
}
