import { Alert, Button, Input, Select, Skeleton, Space, Tag } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '../infrastructure/api';
import { routeActivities, type OperationStop } from '../domain/driver-operation';
import { demoDrivers } from '../domain/demo-driver';
import { DetailDrawer } from './design-system';
import { DocumentPanel } from './document-panel';
import { useLanguage } from './localization';

type Config = { start: string; end: string; speed: number; svcBase: number; svcPer: number };
type Master = { id: number; code: string; name: string; attributes: Record<string, unknown> };
type Route = { vehicle_id: number; returning_minute: number; distance_km: number; feasible: boolean;
  violations?: Record<string, unknown>; stops: OperationStop[] };
type RoutePlan = { stale?: boolean; routes: Route[]; operation_config?: Config };
type Dispatch = { vehicles: { id: number; name: string }[]; operation_config_changed?: boolean;
  shipments: { key: string; owner: string; store_code: string; store_name: string; address?: string; weight?: string; saisu?: string }[];
  shipped_vehicle_ids?: number[]; manual_orders?: Record<string, string[]>;
  solver_result?: RoutePlan; route_evaluation?: RoutePlan | null };

async function masters(tenant: string, kind: string, signal: AbortSignal) {
  const result: Master[] = [];
  for (;;) {
    const page = await api<{ items: Master[]; has_more: boolean }>(`/masters/${kind}?active=true&offset=${result.length}`, tenant, { signal });
    result.push(...page.items);
    if (!page.has_more || !page.items.length) return result;
  }
}
const clock = (value: number) => {
  const whole = Math.round(value);
  return `${String(Math.floor(whole / 60)).padStart(2, '0')}:${String(whole % 60).padStart(2, '0')}`;
};
const minute = (value?: string) => {
  if (!value || !/^\d{2}:\d{2}$/.test(value)) return NaN;
  const [hour, min] = value.split(':').map(Number);
  return hour * 60 + min;
};
const activities = {
  drive: ['🚚', 'Di chuyển', '走行'], wait: ['◷', 'Chờ giao hàng', '待機'],
  unload: ['▣', 'Dỡ hàng', '荷降ろし'], return: ['↩', 'Quay về kho', '帰庫'],
} as const;
const fleetNames: Record<string, [string, string]> = {
  REGULAR: ['Xe định kỳ', '定期便'], SPOT: ['Xe thuê', 'スポット便'], LINKER: ['Xe bổ sung', '増車'],
};

export function DriverOperationTimeline({ tenant, day, onDayChange }: {
  tenant: string; day: string; onDayChange: (day: string) => void;
}) {
  const { language } = useLanguage();
  const ja = language === 'ja';
  const label = (vi: string, jp: string) => ja ? jp : vi;
  const [driver, setDriver] = useState<string>();
  const [vehicle, setVehicle] = useState<number>();
  const [fleet, setFleet] = useState<string>();
  const [filter, setFilter] = useState<string>();
  const [fullscreen, setFullscreen] = useState(false);
  const [selected, setSelected] = useState<{ day: string; id: number; key?: string }>();
  const dispatch = useQuery({ queryKey: ['dispatch', tenant, day], enabled: !!day,
    queryFn: ({ signal }) => api<Dispatch>(`/dispatch/${day}`, tenant, { signal }) });
  const catalog = useQuery({ queryKey: ['driver-operation-catalog', tenant],
    queryFn: ({ signal }) => Promise.all(['driver', 'vehicle', 'store'].map(kind => masters(tenant, kind, signal))) });
  const saved = dispatch.data?.solver_result;
  const evaluation = dispatch.data?.route_evaluation;
  const plan = evaluation && (!saved || saved.stale || dispatch.data?.operation_config_changed ||
    Object.keys(dispatch.data?.manual_orders ?? {}).length) ? evaluation : saved;
  const stale = plan === saved && (saved?.stale || dispatch.data?.operation_config_changed);
  const config = plan?.operation_config;
  const start = minute(config?.start);
  const configuredEnd = minute(config?.end);
  const [allDrivers = [], vehicles = [], stores = []] = catalog.data ?? [];
  const drivers = demoDrivers(tenant, allDrivers);
  const demoOnly = drivers !== allDrivers;
  const byVehicle = new Map(vehicles.map(item => [item.id, item]));
  const shipments = new Map(dispatch.data?.shipments.map(row => [row.key, row]));
  const destinations = new Map(stores.map(item => [JSON.stringify([(item as Master & { owner_scope?: string }).owner_scope, item.code]), item.attributes]));
  const shipped = new Set(dispatch.data?.shipped_vehicle_ids);
  const plannedRoutes = stale ? [] : plan?.routes ?? [];
  const plannedIds = new Set(plannedRoutes.map(route => route.vehicle_id));
  const routes = [...plannedRoutes, ...(saved?.routes ?? []).filter(route =>
    shipped.has(route.vehicle_id) && !plannedIds.has(route.vehicle_id))].filter(route =>
    !demoOnly || /^KNT-\d{2}$/.test(byVehicle.get(route.vehicle_id)?.code ?? ''),
  ).map(route => {
    const master = byVehicle.get(route.vehicle_id);
    const rawDriver = typeof master?.attributes.driver === 'string' ? master.attributes.driver.trim() : '';
    const matches = drivers.filter(item => item.name === rawDriver || item.code === rawDriver);
    const match = matches.length === 1 ? matches[0] : undefined;
    const vehicleName = master?.name ?? dispatch.data?.vehicles.find(item => item.id === route.vehicle_id)?.name ?? String(route.vehicle_id);
    return { route, vehicleName, code: master?.code, driverName: match?.name ?? (rawDriver || label('Chưa gán tài xế', '運転者未割当')),
      driverKey: match ? `driver:${match.id}` : rawDriver ? `name:${rawDriver}` : undefined,
      fleet: String(master?.attributes.fleet_category ?? ''), activities: routeActivities(start, route.returning_minute, route.stops) };
  });
  const assigned = new Set(routes.flatMap(row => row.driverKey ? [row.driverKey] : []));
  const idle = drivers.filter(item => !assigned.has(`driver:${item.id}`));
  const shown = routes.filter(row => (!driver || row.driverKey === driver) && (!vehicle || row.route.vehicle_id === vehicle)
    && (!fleet || row.fleet === fleet) && filter !== 'idle' && (filter !== 'warning' || !row.route.feasible));
  const shownIdle = !vehicle && !fleet && (!filter || filter === 'idle') ? idle.filter(item => !driver || driver === `driver:${item.id}`) : [];
  const detail = selected?.day === day ? routes.find(row => row.route.vehicle_id === selected.id) : undefined;
  const minHour = Math.floor(start / 60);
  const maxHour = Math.ceil(Math.max(configuredEnd, ...routes.filter(row => row.activities).map(row => row.route.returning_minute)) / 60);
  const hours = Number.isFinite(maxHour - minHour) && maxHour > minHour ? maxHour - minHour : 0;
  const shift = (days: number) => onDayChange(new Date(Date.parse(day) + days * 86400000).toISOString().slice(0, 10));
  const refresh = () => { void dispatch.refetch(); void catalog.refetch(); };
  const type = (key: keyof typeof activities) => activities[key][ja ? 2 : 1];
  const warningText: Record<string, string> = {
    late: label('Trễ giờ giao', '納品遅延'), overTime: label('Vượt giờ về', '帰庫時刻超過'),
    overLoad: label('Vượt tải', '積載上限超過'), overKg: label('Vượt khối lượng', '重量超過'), vehNG: label('Sai cỡ xe', '車格制限違反'),
  };
  const duration = (row: typeof routes[number]) => row.activities ? row.route.returning_minute - start : 0;
  const issue = dispatch.error || catalog.error;
  const title = label('Lịch vận hành dự kiến', '運行予定');
  return <section className={`driver-operation ${fullscreen ? 'driver-operation-fullscreen' : ''}`}>
    <h3>{title}</h3>
    <Space wrap className="driver-schedule-toolbar">
      <Button disabled={!day} onClick={() => shift(-1)} aria-label={label('Ngày trước', '前日')}>‹</Button>
      <Input type="date" aria-label={label('Ngày vận hành', '運行日')} value={day} onChange={event => event.target.value && onDayChange(event.target.value)} />
      <Button disabled={!day} onClick={() => shift(1)} aria-label={label('Ngày sau', '翌日')}>›</Button>
      <Button onClick={() => onDayChange(new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tokyo' }).format(new Date()))}>{label('Hôm nay', '今日')}</Button>
      <Select allowClear value={driver} onChange={setDriver} placeholder={label('Tài xế', '運転者')}
        options={[...new Map([...drivers.map(item => [`driver:${item.id}`, item.name] as const),
          ...routes.flatMap(row => row.driverKey ? [[row.driverKey, row.driverName] as const] : [])])]
          .map(([value, name]) => ({ value, label: name }))} />
      <Select allowClear value={vehicle} onChange={setVehicle} placeholder={label('Xe', '車両')}
        options={dispatch.data?.vehicles.map(item => ({ value: item.id, label: item.name }))} />
      <Select allowClear value={fleet} onChange={setFleet} placeholder={label('Loại xe', '車両区分')}
        options={Object.entries(fleetNames).map(([value, names]) => ({ value, label: names[ja ? 1 : 0] }))} />
      <Select allowClear value={filter} onChange={setFilter} placeholder={label('Tình trạng tuyến', 'ルート状態')}
        options={[['assigned', label('Có tuyến', '割当済み')], ['idle', label('Chưa phân công', '未割当')],
          ['warning', label('Có cảnh báo', '警告あり')]].map(([value, name]) => ({ value, label: name }))} />
      <Button onClick={refresh} loading={dispatch.isFetching || catalog.isFetching}>{label('Làm mới', '更新')}</Button>
      <Button onClick={() => setFullscreen(!fullscreen)}>{fullscreen ? label('Thoát toàn màn hình', '全画面を終了') : label('Toàn màn hình', '全画面')}</Button>
    </Space>
    {issue && <Alert type="error" message={errorMessage(issue)} action={<Button onClick={refresh}>{label('Thử lại', '再試行')}</Button>} />}
    {(dispatch.isLoading || catalog.isLoading) && <Skeleton active paragraph={{ rows: 3 }} />}
    {!issue && !dispatch.isLoading && (!plan || stale || !hours || !routes.length) && <Alert type="info"
      message={stale ? label('Tuyến hoặc cấu hình đã thay đổi. Hãy tính lại điều xe.', 'ルートまたは設定が変更されました。再計算してください。')
        : !plan || !routes.length ? label('Chưa có lịch trình trong ngày.', '当日の運行予定がありません。')
          : label('Chưa có dữ liệu thời gian của tuyến. Hãy tính lại điều xe.', '運行時刻がありません。再計算してください。')}
      action={<Link to="/dispatch" onClick={() => setFullscreen(false)}>{label('Mở điều xe', '配車を開く')}</Link>} />}
    <div className="driver-schedule-legend">
      {Object.keys(activities).map(key => <span key={key} className={`operation-${key}`}>{activities[key as keyof typeof activities][0]} {type(key as keyof typeof activities)}</span>)}
      <span className="operation-violation">⚠ {label('Vi phạm', '警告')}</span>
    </div>
    <div className="driver-operation-scroll" tabIndex={0} aria-label={title}>
      <div style={{ minWidth: 210 + hours * 110 }}>
        <div className="driver-operation-row operation-header"><strong>{label('Tài xế / Xe', '運転者 / 車両')}</strong>
          <div className="operation-hours">{Array.from({ length: hours }, (_, index) => <span key={index}>{clock((minHour + index) * 60)}</span>)}</div></div>
        {shown.map(row => <div className="driver-operation-row" key={row.route.vehicle_id}>
          <button type="button" className="operation-driver" onClick={() => setSelected({ day, id: row.route.vehicle_id })}>
            <strong>{row.driverName}</strong><small>{[row.code, row.vehicleName].filter(Boolean).join(' · ')}</small>
            {fleetNames[row.fleet] && <small>{fleetNames[row.fleet][ja ? 1 : 0]}</small>}
            {!row.route.feasible && <small>⚠ {label('Vi phạm', '警告')}</small>}
          </button>
          <div className="operation-track">{row.activities?.map((activity, index) => {
            const name = activity.key ? shipments.get(activity.key)?.store_name : undefined;
            const caption = `${type(activity.kind)} · ${clock(activity.from)}–${clock(activity.to)}${name ? ` · ${name}` : ''}`;
            const violation = activity.kind === 'unload' && row.route.stops.some(stop => stop.key === activity.key && stop.late)
              || activity.kind === 'return' && Boolean(row.route.violations?.overTime);
            return <button key={index} type="button" className={`operation-activity operation-${activity.kind}${violation ? ' is-violation' : ''}`}
              style={{ left: (activity.from - minHour * 60) * 110 / 60, width: (activity.to - activity.from) * 110 / 60 }}
              title={caption} aria-label={violation ? `⚠ ${caption}` : caption} onClick={() => setSelected({ day, id: row.route.vehicle_id, key: activity.key })}>
              {violation ? '⚠ ' : ''}{activities[activity.kind][0]} {name ?? type(activity.kind)}
            </button>;
          })}</div>
        </div>)}
        {shownIdle.map(item => <div className="driver-operation-row" key={item.id}>
          <div className="operation-driver"><strong>{item.name}</strong><small>{item.code} · {label('Chưa phân công', '未割当')}</small></div>
          <div className="operation-track" />
        </div>)}
        {!shown.length && !shownIdle.length && !catalog.isLoading && <p>{label('Không tìm thấy tài xế phù hợp.', '対象の運転者がいません。')}</p>}
      </div>
    </div>
    <Space wrap className="driver-schedule-toolbar" aria-label={label('Tổng hợp cả ngày', '当日集計')}>
      <strong>{label('Cả ngày', '当日合計')}</strong>
      <span>{label('Tài xế', '運転者')} {assigned.size + idle.length}</span>
      <span>{label('Có tuyến', '割当済み')} {assigned.size}</span>
      <span>{label('Chưa phân công', '未割当')} {idle.length}</span>
      <span>{label('Tuyến vi phạm', '警告ルート')} {routes.filter(row => !row.route.feasible).length}</span>
      <span>{routes.reduce((sum, row) => sum + row.route.distance_km, 0).toFixed(1)} km</span>
      <span>{clock(routes.reduce((sum, row) => sum + duration(row), 0))}</span>
    </Space>
    <details><summary>{label('Quy tắc vận hành', '運行条件')}</summary>
      {config && <p>{config.start}–{config.end} · {config.speed} km/h · {config.svcBase} + {config.svcPer} × Saisu ({label('phút dỡ hàng', '荷降ろし分')})</p>}
      <p>{label('Đề xuất chưa xác nhận: 13 giờ, kéo dài tối đa 15 giờ và nghỉ 30 phút sau 4 giờ lái liên tục.',
        '未承認の提案：拘束13時間、最大15時間、連続運転4時間後に30分休憩。')}</p>
    </details>
    <DetailDrawer title={detail?.driverName ?? title} open={!!detail} onClose={() => setSelected(undefined)} width={440}>
      {detail && <>
        <p>{day} · {detail.vehicleName} · {detail.route.distance_km.toFixed(1)} km</p>
        {detail.activities && <p>{clock(start)}–{clock(detail.route.returning_minute)} · {clock(duration(detail))}</p>}
        {detail.activities && <Space wrap>{(['drive', 'wait', 'unload', 'return'] as const).map(kind =>
          <Tag key={kind}>{type(kind)} {clock(detail.activities!.reduce((sum, item) => sum + (item.kind === kind ? item.to - item.from : 0), 0))}</Tag>)}</Space>}
        {Object.keys(detail.route.violations ?? {}).map(key => <Tag key={key} color="red">{warningText[key] ?? key}</Tag>)}
        <ol>{detail.route.stops.map(stop => {
          const shipment = shipments.get(stop.key);
          const attrs = shipment && destinations.get(JSON.stringify([shipment.owner, shipment.store_code]));
          const ws = stop.window_start === undefined ? attrs?.ws : stop.window_start;
          const we = stop.window_end === undefined ? attrs?.we : stop.window_end;
          return <li key={stop.key} className={selected?.key === stop.key ? 'operation-stop-focused' : undefined}>
            <strong>{clock(stop.arrival_minute)} · {shipment?.store_name ?? stop.key}</strong>
            {stop.late && <Tag color="red">{warningText.late}</Tag>}
            <div>{shipment?.address}</div>
            <div>{shipment?.owner} · {shipment?.weight ?? '—'} kg · Saisu {shipment?.saisu ?? '—'}</div>
            {(typeof ws === 'number' || typeof we === 'number') && <div>{label('Giờ giao', '納品時間')} {typeof ws === 'number' ? clock(ws) : '—'}–{typeof we === 'number' ? clock(we) : '—'}</div>}
            {stop.departure_minute !== undefined && stop.waiting_minutes !== undefined && <div>
              {type('unload')} {clock(stop.arrival_minute + stop.waiting_minutes)}–{clock(stop.departure_minute)}</div>}
          </li>;
        })}</ol>
        <Space wrap><Link to="/dispatch" onClick={() => setFullscreen(false)}>{label('Mở điều xe', '配車を開く')}</Link>
          <DocumentPanel tenant={tenant} day={day} vehicles={[{ id: detail.route.vehicle_id, name: detail.vehicleName }]} fixedVehicleId={detail.route.vehicle_id} compact />
        </Space>
      </>}
    </DetailDrawer>
  </section>;
}
