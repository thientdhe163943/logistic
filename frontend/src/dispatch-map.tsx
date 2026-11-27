import { Select } from 'antd';
import { useState } from 'react';
import { useLanguage } from './localization';

type Coordinate = { lat: number; lng: number };
type Point = Coordinate & { key: string };
type Route = { vehicle_id: number; feasible: boolean; stops: { key: string }[] };

export function DispatchMap({ depot, points, routes, vehicles, labels }: {
  depot: Coordinate; points: Point[]; routes: Route[];
  vehicles: { id: number; name: string }[]; labels: Map<string, string>;
}) {
  const { t } = useLanguage();
  const [vehicle, setVehicle] = useState<number>();
  const [selected, setSelected] = useState<string>();
  const byKey = new Map(points.map(point => [point.key, point]));
  const displayed = routes.filter(route => vehicle === undefined || route.vehicle_id === vehicle);
  const assigned = new Set(routes.flatMap(route => route.stops.map(stop => stop.key)));
  const shown = vehicle === undefined ? points : points.filter(point =>
    displayed.some(route => route.stops.some(stop => stop.key === point.key)));
  const coordinates = [depot, ...points];
  const minLat = Math.min(...coordinates.map(point => point.lat));
  const maxLat = Math.max(...coordinates.map(point => point.lat));
  const minLng = Math.min(...coordinates.map(point => point.lng));
  const maxLng = Math.max(...coordinates.map(point => point.lng));
  const lngScale = Math.cos(depot.lat * Math.PI / 180);
  const scale = Math.min(560 / Math.max((maxLng - minLng) * lngScale, 0.000001),
    240 / Math.max(maxLat - minLat, 0.000001));
  const project = (point: Coordinate) => [
    300 + (point.lng - (minLng + maxLng) / 2) * lngScale * scale,
    140 - (point.lat - (minLat + maxLat) / 2) * scale,
  ];
  const [depotX, depotY] = project(depot);
  return <section>
    <div className="toolbar">
      <h3>{t('Sơ đồ tuyến ước tính')}</h3>
      <Select aria-label={t('Xe')} allowClear placeholder={t('Tất cả')} value={vehicle}
        onChange={value => { setVehicle(value); setSelected(undefined); }}
        options={vehicles.filter(item => routes.some(route => route.vehicle_id === item.id))
          .map(item => ({ value: item.id, label: item.name }))} />
      <Select aria-label={t('Điểm giao')} allowClear placeholder={t('Điểm giao')} value={selected}
        onChange={setSelected} options={shown.map(point => ({ value: point.key, label: labels.get(point.key) ?? point.key }))} />
    </div>
    <p>{t('Đường nối thẳng giữa các điểm, không phải tuyến đường bộ.')}</p>
    {selected && <p>{labels.get(selected) ?? selected} · {byKey.get(selected)?.lat}, {byKey.get(selected)?.lng}</p>}
    <svg viewBox="0 0 600 280" className="dispatch-map" role="img" aria-label={t('Sơ đồ tuyến ước tính')}>
      {displayed.map(route => {
        const color = `hsl(${(route.vehicle_id * 137.508) % 360} 65% 36%)`;
        const stops = route.stops.flatMap(stop => {
          const point = byKey.get(stop.key);
          return point ? [point] : [];
        });
        return <g key={route.vehicle_id} stroke={color}>
          <polyline fill="none" strokeWidth="2" strokeDasharray={route.feasible ? undefined : '5 4'}
            points={[depot, ...stops, depot].map(point => project(point).join(',')).join(' ')} />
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
      <rect x={depotX - 5} y={depotY - 5} width="10" height="10" fill="currentColor"><title>{t('Kho')}</title></rect>
    </svg>
  </section>;
}
