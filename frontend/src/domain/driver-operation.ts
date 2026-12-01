export type OperationStop = { key: string; arrival_minute: number; waiting_minutes?: number; departure_minute?: number;
  window_start?: number | null; window_end?: number | null; late?: boolean; physical_stop_key?: string };
export type Activity = { kind: 'drive' | 'wait' | 'unload' | 'return'; from: number; to: number; key?: string };

export function routeActivities(start: number, end: number, stops: OperationStop[]): Activity[] | undefined {
  if (!stops.length || !Number.isFinite(start) || !Number.isFinite(end)) return;
  const activities: Activity[] = [];
  let cursor = start;
  let previousGroup: string | undefined;
  for (const stop of stops) {
    if (stop.physical_stop_key && stop.physical_stop_key === previousGroup) continue;
    previousGroup = stop.physical_stop_key;
    const arrival = stop.arrival_minute;
    const service = arrival + (stop.waiting_minutes ?? NaN);
    const departure = stop.departure_minute ?? NaN;
    if (![arrival, service, departure].every(Number.isFinite) ||
        arrival < cursor || service < arrival || departure < service) return;
    activities.push({ kind: 'drive', from: cursor, to: arrival, key: stop.key },
      { kind: 'wait', from: arrival, to: service, key: stop.key },
      { kind: 'unload', from: service, to: departure, key: stop.key });
    cursor = departure;
  }
  if (end < cursor) return;
  activities.push({ kind: 'return', from: cursor, to: end });
  return activities.filter(activity => activity.to > activity.from);
}
