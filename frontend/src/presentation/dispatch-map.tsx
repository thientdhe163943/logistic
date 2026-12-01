import { Select } from 'antd';
import { useLanguage } from './localization';

type Coordinate = { lat: number; lng: number };
type Point = Coordinate & { key: string };
type Route = { vehicle_id: number; feasible: boolean; stops: { key: string }[] };

export function DispatchMap({ depot, points, routes, vehicles, labels, vehicle, selected, onVehicle, onSelect, basemap = false }: {
  depot?: Coordinate; points: Point[]; routes: Route[]; basemap?: boolean;
  vehicles: { id: number; name: string }[]; labels: Map<string, string>;
  vehicle?: number; selected?: string; onVehicle: (id?: number) => void; onSelect: (key?: string) => void;
}) {
  const { t } = useLanguage();
  const byKey = new Map(points.map(point => [point.key, point]));
  const displayed = routes.filter(route => vehicle === undefined || route.vehicle_id === vehicle);
  const assigned = new Set(routes.flatMap(route => route.stops.map(stop => stop.key)));
  const shown = vehicle === undefined ? points : points.filter(point =>
    displayed.some(route => route.stops.some(stop => stop.key === point.key)));
  const coordinates = depot ? [depot, ...points] : points;
  if (!coordinates.length) return null;
  const minLat = Math.min(...coordinates.map(point => point.lat));
  const maxLat = Math.max(...coordinates.map(point => point.lat));
  const minLng = Math.min(...coordinates.map(point => point.lng));
  const maxLng = Math.max(...coordinates.map(point => point.lng));
  const lngScale = Math.cos(((minLat + maxLat) / 2) * Math.PI / 180);
  const scale = Math.min(560 / Math.max((maxLng - minLng) * lngScale, 0.000001),
    240 / Math.max(maxLat - minLat, 0.000001));
  const mercator = (point: Coordinate) => {
    const lat = Math.max(-85.0511, Math.min(85.0511, point.lat)) * Math.PI / 180;
    return [(point.lng + 180) / 360, (1 - Math.asinh(Math.tan(lat)) / Math.PI) / 2];
  };
  const projected = coordinates.map(mercator);
  const [left, top] = [0, 1].map(axis => Math.min(...projected.map(point => point[axis])));
  const [right, bottom] = [0, 1].map(axis => Math.max(...projected.map(point => point[axis])));
  const zoom = Math.max(0, Math.min(17, Math.floor(Math.log2(Math.min(
    540 / Math.max(right - left, 1e-9), 220 / Math.max(bottom - top, 1e-9),
  ) / 256))));
  const tileCount = 2 ** zoom;
  const world = 256 * tileCount;
  const originX = (left + right) / 2 * world - 300;
  const originY = (top + bottom) / 2 * world - 140;
  const tiles = [];
  if (basemap) {
    for (let y = Math.max(0, Math.floor(originY / 256)); y < Math.min(tileCount, Math.ceil((originY + 280) / 256)); y++) {
      for (let x = Math.floor(originX / 256); x < Math.ceil((originX + 600) / 256); x++) tiles.push({ x, y });
    }
  }
  const project = (point: Coordinate) => basemap
    ? mercator(point).map((value, axis) => value * world - (axis === 0 ? originX : originY))
    : [
    300 + (point.lng - (minLng + maxLng) / 2) * lngScale * scale,
    140 - (point.lat - (minLat + maxLat) / 2) * scale,
  ];
  const [depotX, depotY] = depot ? project(depot) : [0, 0];
  return <section>
    <div className="toolbar">
      <h3>{t('Sơ đồ tuyến ước tính')}</h3>
      <Select aria-label={t('Xe')} allowClear placeholder={t('Tất cả')} value={vehicle}
        onChange={onVehicle}
        options={vehicles.filter(item => routes.some(route => route.vehicle_id === item.id))
          .map(item => ({ value: item.id, label: item.name }))} />
      <Select aria-label={t('Điểm giao')} allowClear placeholder={t('Điểm giao')} value={selected}
        onChange={onSelect} options={shown.map(point => ({ value: point.key, label: labels.get(point.key) ?? point.key }))} />
    </div>
    <p>{t('Đường nối thẳng giữa các điểm, không phải tuyến đường bộ.')}</p>
    {selected && <p>{labels.get(selected) ?? selected} · {byKey.get(selected)?.lat}, {byKey.get(selected)?.lng}</p>}
    <svg viewBox="0 0 600 280" className="dispatch-map" role="img" aria-label={t('Sơ đồ tuyến ước tính')}>
      {tiles.map(({ x, y }) => <image key={`${x}:${y}`} x={x * 256 - originX} y={y * 256 - originY} width="256" height="256"
        href={`https://tile.openstreetmap.org/${zoom}/${((x % tileCount) + tileCount) % tileCount}/${y}.png`} />)}
      {displayed.map(route => {
        const color = `hsl(${(route.vehicle_id * 137.508) % 360} 65% 36%)`;
        const stops = route.stops.flatMap(stop => {
          const point = byKey.get(stop.key);
          return point ? [point] : [];
        });
        return <g key={route.vehicle_id} stroke={color}>
          <polyline fill="none" strokeWidth={basemap ? 3 : 2} strokeDasharray={route.feasible ? undefined : '5 4'}
            points={(depot ? [depot, ...stops, depot] : stops).map(point => project(point).join(',')).join(' ')} />
          {stops.map((point, index) => {
            const [x, y] = project(point);
            return <g key={point.key}>
              <circle cx={x} cy={y} r={selected === point.key ? 9 : 5} fill="white"><title>{labels.get(point.key)}</title></circle>
              <text x={x + 7} y={y - 5} stroke="none" fill={color} fontSize="11">{index + 1}</text>
            </g>;
          })}
        </g>;
      })}
      {shown.filter(point => !assigned.has(point.key)).map(point => {
        const [x, y] = project(point);
        return <circle key={point.key} cx={x} cy={y} r={selected === point.key ? 9 : 5} fill="gray">
          <title>{labels.get(point.key)}</title>
        </circle>;
      })}
      {depot && <rect x={depotX - 5} y={depotY - 5} width="10" height="10" fill="currentColor"><title>{t('Kho')}</title></rect>}
    </svg>
    {basemap && <small><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a></small>}
  </section>;
}
