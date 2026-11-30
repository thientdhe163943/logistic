import { useLanguage } from './localization';
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppstoreOutlined, ArrowDownOutlined, ArrowUpOutlined, CarOutlined, FilterOutlined, FullscreenOutlined, InboxOutlined, ReloadOutlined, UnorderedListOutlined } from '@ant-design/icons';
import { Alert, Button, Checkbox, Input, Modal, Progress, Select, Space, Table, Tag } from 'antd';
import { useCallback, useState } from 'react';
import { api, ApiError, errorMessage } from './api';
import { DispatchMap } from './dispatch-map';
import { LearningPanel } from './learning-panel';
import { ShadowPanel } from './shadow-panel';
import { DocumentPanel } from './document-panel';
import { BusinessDialog, DetailDrawer, Surface } from './design-system';

type Shipment = { key: string; owner: string; store_name: string; store_code: string; product_code: string;
  lot: string; quantity: string; weight: string | null; saisu?: string | null; kanzan?: string | null };
type PickingLine = {
  key: string; product_code: string; warnings: string[]; shortage?: string; designated_lot_shortage?: string;
  picks: { receipt_id: number; location: string; lot: string; quantity: string; mode: string }[];
};
const pickingLabels: Record<string, string> = {
  missing_product: 'Thiếu danh mục sản phẩm', invalid_pick_configuration: 'Cấu hình phân bổ không hợp lệ',
  unconfigured_stock_location: 'Có vị trí kho chưa cấu hình phân bổ',
  designated: 'Lô chỉ định', different_lot: 'Lô thay thế', pallet: 'Pallet', loose: 'Hàng lẻ', break_pallet: 'Tách pallet',
};
type Dispatch = {
  shipped_keys?: string[]; shipped_vehicle_ids?: number[];
  revision: number; assignments: Record<string, number>; can_edit: boolean;
  confirmed: boolean; can_manage_shipment: boolean; can_confirm_shipment: boolean; can_read_picking: boolean;
  shipments: Shipment[]; vehicles: { id: number; name: string }[];
  solver_result: SolverResult | null;
  manual_orders?: Record<string, string[]>;
  external_assignments: ExternalAssignment[];
};
type ExternalAssignment = { key: string; kind: 'trunk' | 'vendor' | 'long_distance'; target: string };
type SolverResult = {
  elapsed_ms: number; stale?: boolean; warnings: { key: string; code: string }[];
  unassigned: string[];
  external_assignments?: ExternalAssignment[];
  depot?: { lat: number; lng: number };
  points?: { key: string; lat: number; lng: number }[];
  routes: { vehicle_id: number; feasible: boolean; distance_km: number; returning_minute: number;
    stops: { key: string; arrival_minute: number; departure_minute?: number; waiting_minutes?: number }[] }[];
};
type Route = SolverResult['routes'][number];

function orderedStopKeys(route?: Route, manual: string[] = []) {
  const keys = route?.stops.map(stop => stop.key) ?? [];
  const locked = new Set(manual);
  if (keys.filter(key => locked.has(key)).length !== manual.length) {
    return [...manual, ...keys.filter(key => !locked.has(key))];
  }
  let index = 0;
  return keys.map(key => locked.has(key) ? manual[index++] : key);
}

function hasCurrentTiming(route: Route, manual?: string[]) {
  return orderedStopKeys(route, manual).every((key, index) => key === route.stops[index]?.key);
}
const displayMinute = (value?: number) => typeof value === 'number' && Number.isFinite(value)
  ? `${String(Math.floor(Math.round(value) / 60)).padStart(2, '0')}:${String(Math.round(value) % 60).padStart(2, '0')}` : '—';

function RouteInspection({ result, data }: { result: SolverResult; data?: Dispatch }) {
  const { t } = useLanguage();
  const [vehicle, setVehicle] = useState<number>();
  const [selected, setSelected] = useState<string>();
  const labels = new Map(data?.shipments.map(row => [row.key, row.store_name]));
  const vehicles = data?.vehicles ?? [];
  const shown = result.routes.filter(route => vehicle === undefined || vehicle === route.vehicle_id);
  const selectVehicle = (id?: number) => { setVehicle(id); setSelected(undefined); };
  return <>
    <div className="route-inspector-grid">
      <div className="dispatch-route-list">
        <h3>{t('Tuyến theo xe')}</h3>
        {!result.routes.length && <p>{t('Chưa có tuyến để hiển thị.')}</p>}
        {result.routes.map(route => <button type="button" className="route-choice" key={route.vehicle_id}
          aria-pressed={vehicle === route.vehicle_id}
          onClick={() => selectVehicle(vehicle === route.vehicle_id ? undefined : route.vehicle_id)}>
          <strong>{vehicles.find(item => item.id === route.vehicle_id)?.name ?? route.vehicle_id}</strong>
          <span>{route.distance_km.toFixed(1)} km · {t('{count} lô', { count: route.stops.length })}</span>
          <Tag color={route.feasible ? 'green' : 'red'}>{t(route.feasible ? 'Tuyến khả thi' : 'Tuyến vi phạm ràng buộc')}</Tag>
        </button>)}
      </div>
      {!result.stale && result.depot && !!result.points?.length && <DispatchMap
        depot={result.depot} points={result.points} routes={result.routes} vehicles={vehicles} labels={labels}
        vehicle={vehicle} selected={selected} onVehicle={selectVehicle} onSelect={setSelected} />}
    </div>
    {!!shown.length && <Table size="small" rowKey="identity" scroll={{ x: 680 }} pagination={{ pageSize: 10 }}
      rowClassName={row => selected === row.key ? 'route-stop-selected' : ''}
      dataSource={shown.flatMap(route => route.stops.map((stop, index) => ({ ...stop,
        identity: `${route.vehicle_id}:${stop.key}`, sequence: index + 1, vehicle: route.vehicle_id })))}
      columns={[
        { title: t('Xe'), render: (_, row) => vehicles.find(item => item.id === row.vehicle)?.name ?? row.vehicle },
        { title: t('Thứ tự giao'), dataIndex: 'sequence', align: 'right' },
        { title: t('Điểm giao'), render: (_, row) => <Button type="link" aria-pressed={selected === row.key}
          onClick={() => setSelected(row.key)}>{labels.get(row.key) ?? row.key}</Button> },
        { title: t('Đến dự kiến'), render: (_, row) => displayMinute(row.arrival_minute), align: 'right' },
        { title: t('Giờ rời điểm'), render: (_, row) => displayMinute(row.departure_minute), align: 'right' },
      ]} />}
  </>;
}
const warnings: Record<string, string> = {
  missing_route_inputs: 'Thiếu tọa độ hoặc thông số tải',
  fixed_vehicle_unavailable: 'Không xác định được xe của tài xế cố định',
  manual_vehicle_ineligible: 'Xe phân thủ công không đủ thông số',
  vendor_routing_pending: 'Mã nhà vận chuyển chưa khớp duy nhất',
};
const externalLabels = { trunk: 'Tuyến trục', vendor: 'Nhà vận chuyển', long_distance: 'Tuyến đi xa' };

function useDispatch(tenant: string, day: string) {
  return useQuery({ queryKey: ['dispatch', tenant, day], queryFn: () => api<Dispatch>(`/dispatch/${day}`, tenant), enabled: Boolean(day) });
}

export function LoadingPage({ tenant, day }: { tenant: string; day: string }) {
  const { t } = useLanguage();
  const [search, setSearch] = useState('');
  const [vehicleFilter, setVehicleFilter] = useState<number>();
  const [ownerFilter, setOwnerFilter] = useState<string>();
  const [warningsOnly, setWarningsOnly] = useState(false);
  const [collapsed, setCollapsed] = useState<number[]>([]);
  const [selected, setSelected] = useState<string>();
  const draft = useDispatch(tenant, day);
  const data = draft.data;
  const rows = (data?.shipments ?? []).filter(shipment => Boolean(data?.assignments[shipment.key]));
  const vehicleNames = new Map(data?.vehicles.map(vehicle => [vehicle.id, vehicle.name]));
  const picking = useQuery({
    queryKey: ['picking-preview', tenant, day, data?.revision],
    enabled: Boolean(day && data?.can_read_picking && rows.length),
    queryFn: () => api<PickingLine[]>(`/warehouse/picking-preview/${day}?revision=${data?.revision}`, tenant),
    staleTime: 0,
  });
  const picksByShipment = new Map(picking.data?.map(line => [line.key, line]));
  function hasWarning(row: Shipment) {
    const line = picksByShipment.get(row.key);
    return Boolean(line && (line.warnings.length || Number(line.shortage) > 0
      || Number(line.designated_lot_shortage) > 0 || line.picks.some(pick => pick.mode === 'different_lot')));
  }
  const groups = new Map<number, Shipment[]>();
  const routeOrder = new Map<string, { vehicle: number; sequence: number }>();
  if (!data?.solver_result?.stale) {
    for (const route of data?.solver_result?.routes ?? []) {
      orderedStopKeys(route, data?.manual_orders?.[route.vehicle_id])
        .forEach((key, index) => routeOrder.set(key, { vehicle: route.vehicle_id, sequence: index + 1 }));
    }
  }
  for (const [vehicle, keys] of Object.entries(data?.manual_orders ?? {})) {
    keys.forEach((key, index) => {
      if (!routeOrder.has(key)) routeOrder.set(key, { vehicle: Number(vehicle), sequence: index + 1 });
    });
  }
  for (const row of rows) {
    const id = data!.assignments[row.key];
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id)!.push(row);
  }
  const visible = [...groups].filter(([id]) => vehicleFilter === undefined || id === vehicleFilter)
    .map(([id, shipments]) => ({ id, shipments: shipments.filter(row =>
      (!ownerFilter || ownerFilter === row.owner) && (!warningsOnly || hasWarning(row)) &&
      [row.store_name, row.key, row.product_code].some(value =>
        value.toLowerCase().includes(search.trim().toLowerCase()))) }));
  const detail = rows.find(row => row.key === selected);
  const detailPicking = selected ? picksByShipment.get(selected) : undefined;
  const vehicleName = (id: number) => vehicleNames.get(id) ?? t('Xe không còn khả dụng');
  function allocation(line?: PickingLine) {
    if (!line) return t('Chưa có dữ liệu');
    return <>
      <strong>{line.product_code}</strong>
      {line.picks.map((pick, index) => <div key={`${pick.receipt_id}-${index}`}>
        {pick.location} · {pick.lot} · {pick.quantity} · {t(pickingLabels[pick.mode] ?? pick.mode)}
      </div>)}
      {line.warnings.map(code => <Tag color="orange" key={code}>{t(pickingLabels[code] ?? code)}</Tag>)}
      {Number(line.designated_lot_shortage) > 0 && <Tag color="orange">{t('Thiếu lô chỉ định')}: {line.designated_lot_shortage}</Tag>}
      {Number(line.shortage) > 0 && <Tag color="red">{t('Thiếu hàng')}: {line.shortage}</Tag>}
    </>;
  }
  const columns = (id: number) => [
    { title: t('Xe'), render: () => vehicleName(id) },
    { title: t('Thứ tự giao'), align: 'right' as const, render: (_: unknown, row: Shipment) => {
      const stop = routeOrder.get(row.key);
      return stop && stop.vehicle === id ? stop.sequence : '—';
    } },
    { title: t('Chủ hàng'), dataIndex: 'owner' }, { title: t('Điểm giao'), dataIndex: 'store_name' },
    { title: t('Số lượng'), dataIndex: 'quantity', align: 'right' as const },
    { title: t('Khối lượng (kg)'), dataIndex: 'weight', align: 'right' as const, render: (value: string | null) => value ?? '—' },
    { title: t('Phân bổ dự kiến'), render: (_: unknown, row: Shipment) => allocation(picksByShipment.get(row.key)) },
    { title: t('Thao tác'), className: 'loading-detail-action', render: (_: unknown, row: Shipment) =>
      <Button size="small" onClick={() => setSelected(row.key)}>{t('Chi tiết phân bổ')}</Button> },
  ];
  return <div className="loading-sheet">
    <div className="toolbar">
      <Tag color="orange">{t("Phiếu tạm")}</Tag><span>{t("Ngày giao")} {day || '—'}</span>
      {data && <Tag color={data.confirmed ? 'green' : 'blue'}>{t(data.confirmed ? 'Đã xác nhận xuất hàng' : 'Bản nháp')}</Tag>}
      <Button disabled={!visible.some(group => group.shipments.length)} onClick={() => window.print()}>{t("In hoặc lưu PDF")}</Button>
      <DocumentPanel tenant={tenant} day={day} vehicles={data?.vehicles ?? []} />
    </div>
    <Alert type="info" showIcon message={t('Phân bổ dự kiến từ phiếu nhập. Chưa giữ hàng hoặc trừ tồn kho.')} />
    {picking.error && <Alert type="error" showIcon message={t(errorMessage(picking.error))}
      action={<Button onClick={() => void draft.refetch().then(() => picking.refetch())}>{t('Thử lại')}</Button>} />}
    {draft.error && <Alert type="error" showIcon message={t(errorMessage(draft.error))} />}
    <div className="loading-summary">
      <span>{t('Xe')} <strong>{data ? groups.size : '—'}</strong></span>
      <span>{t('Điểm giao')} <strong>{data ? new Set(rows.map(row => JSON.stringify([row.owner, row.store_code]))).size : '—'}</strong></span>
      <span>{t('Dòng xuất hàng')} <strong>{data ? rows.length : '—'}</strong></span>
      <span>{t('Cảnh báo')} <strong>{picking.data ? rows.filter(hasWarning).length : '—'}</strong></span>
    </div>
    <div className="toolbar loading-filters">
      <Input allowClear aria-label={t('Tìm kiếm')} placeholder={t('Điểm giao hoặc mã sản phẩm')}
        value={search} onChange={event => setSearch(event.target.value)} />
      <Select allowClear aria-label={t('Xe')} placeholder={t('Xe')} value={vehicleFilter} onChange={setVehicleFilter}
        options={[...groups.keys()].map(id => ({ value: id, label: vehicleName(id) }))} />
      <Select allowClear aria-label={t('Chủ hàng')} placeholder={t('Chủ hàng')} value={ownerFilter} onChange={setOwnerFilter}
        options={[...new Set(rows.map(row => row.owner))].map(owner => ({ value: owner, label: owner }))} />
      <Checkbox checked={warningsOnly} onChange={event => setWarningsOnly(event.target.checked)}>{t('Chỉ hiện cảnh báo')}</Checkbox>
      <Button onClick={() => setCollapsed([])}>{t('Mở tất cả')}</Button>
      <Button onClick={() => setCollapsed([...groups.keys()])}>{t('Thu gọn tất cả')}</Button>
    </div>
    <div className="loading-groups">
      {visible.filter(group => group.shipments.length).map(({ id, shipments }) => {
        const expanded = !collapsed.includes(id);
        return <section className="loading-group" key={id}>
          <div className="loading-group-header">
            <h2>{vehicleName(id)}</h2>
            <Tag>{t('{count} dòng', { count: shipments.length })}</Tag>
            {shipments.some(hasWarning) && <Tag color="orange">{t('Cảnh báo')}</Tag>}
            <Button size="small" aria-expanded={expanded} aria-controls={`loading-group-${id}`}
              onClick={() => setCollapsed(previous => expanded ? [...previous, id] : previous.filter(key => key !== id))}>
              {t(expanded ? 'Thu gọn' : 'Mở nhóm')}
            </Button>
          </div>
          <div id={`loading-group-${id}`} className={expanded ? undefined : 'loading-group-collapsed'}>
            <Table size="small" rowKey="key" loading={draft.isFetching || picking.isFetching} columns={columns(id)}
              dataSource={[...shipments].sort((a, b) =>
                (routeOrder.get(a.key)?.sequence ?? Infinity) - (routeOrder.get(b.key)?.sequence ?? Infinity))}
              pagination={false} scroll={{ x: 900 }} />
          </div>
        </section>;
      })}
      {!visible.some(group => group.shipments.length) && <Table size="small" rowKey="key"
        loading={draft.isFetching} columns={columns(0)} dataSource={[]} pagination={false} scroll={{ x: 900 }} />}
    </div>
    <DetailDrawer title={t('Chi tiết phân bổ')} open={!!detail} onClose={() => setSelected(undefined)}>
      {detail && <Space direction="vertical" size="middle">
        <div><strong>{detail.store_name}</strong> · {detail.owner} · {detail.key}</div>
        <div>{t('Số lượng')} · {detail.quantity}</div>
        <div>{t('Mã sản phẩm')} · {detail.product_code} · {t('Lô chỉ định')} {detail.lot || '—'}</div>
        <div>{t('Phân bổ dự kiến')} · {allocation(detailPicking)}</div>
        {detailPicking?.picks.map((pick, index) => <div key={`${pick.receipt_id}-${index}`}>
          {t('ID phiếu nhập')} #{pick.receipt_id} · {pick.location} · {pick.lot} · {pick.quantity}
        </div>)}
      </Space>}
    </DetailDrawer>
  </div>;
}

function shiftDay(day: string, offset: number) {
  const date = new Date(day + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

type DispatchMaster = { id: number; code: string; name: string; owner_scope: string; attributes: Record<string, unknown> };

async function dispatchMasters(tenant: string, kind: string, signal: AbortSignal) {
  const records: DispatchMaster[] = [];
  for (;;) {
    const page = await api<{ items: DispatchMaster[]; has_more: boolean }>(
      `/masters/${kind}?active=true&offset=${records.length}`, tenant, { signal });
    records.push(...page.items);
    if (!page.has_more || !page.items.length) return records;
  }
}

const fleetLabels = { REGULAR: 'Xe định kỳ', SPOT: 'Xe thuê theo chuyến', LINKER: 'Xe Linker' } as const;

function capacityUtilization(load: number | undefined, capacity: unknown) {
  const limit = typeof capacity === 'number' || typeof capacity === 'string' ? Number(capacity) : NaN;
  return load !== undefined && Number.isFinite(limit) && limit > 0 ? load / limit * 100 : undefined;
}

const shipmentDragType = 'application/x-lac-shipment';

function setShipmentDragImage(transfer: DataTransfer, shipment: Shipment) {
  const card = document.createElement('canvas');
  card.width = 236;
  card.height = 52;
  const context = card.getContext('2d');
  if (!context) return;
  context.fillStyle = '#e8f3fc';
  context.fillRect(0, 0, card.width, card.height);
  context.fillStyle = '#0b5cad';
  context.fillRect(0, 0, 4, card.height);
  context.font = 'bold 13px sans-serif';
  context.fillText(shipment.store_name, 12, 21, 212);
  context.font = '12px sans-serif';
  context.fillText(`${shipment.key} · ${shipment.owner}`, 12, 39, 212);
  transfer.setDragImage(card, 12, 16);
}

export function DispatchPage({ tenant, day, onDayChange }: { tenant: string; day: string; onDayChange: (day: string) => void }) {
  const { language, t } = useLanguage();
  const [mode, setMode] = useState<'week' | 'day'>('day');
  const [vehicle, setVehicle] = useState<number>();
  const [fullscreen, setFullscreen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(true);
  const queryClient = useQueryClient();
  const monday = shiftDay(day, -((new Date(day + 'T00:00:00Z').getUTCDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, index) => shiftDay(monday, index));
  const queries = useQueries({ queries: days.map(date => ({
    queryKey: ['dispatch', tenant, date], queryFn: () => api<Dispatch>(`/dispatch/${date}`, tenant),
    enabled: mode === 'week',
  })) });
  const vehicles = [...new Map(queries.flatMap(query => query.data?.vehicles ?? [])
    .map(row => [row.id, row])).values()];
  const filteredVehicles = vehicles.filter(row => vehicle === undefined || row.id === vehicle);
  const format = new Intl.DateTimeFormat(language === 'ja' ? 'ja-JP' : 'vi-VN',
    { day: 'numeric', month: 'numeric', timeZone: 'UTC' });
  const dateLabel = (date: string) => format.format(new Date(date + 'T00:00:00Z'));
  const open = (date: string) => { onDayChange(date); setMode('day'); };
  const pending = queries.flatMap((query, index) => (query.data?.shipments ?? [])
    .filter(row => !query.data?.assignments[row.key] &&
      !query.data?.external_assignments.some(item => item.key === row.key))
    .map(row => ({ row, date: days[index] })));
  const totalShipments = queries.reduce((sum, query) => sum + (query.data?.shipments.length ?? 0), 0);
  const assignedShipments = queries.reduce((sum, query) => sum + (query.data?.shipments.filter(row =>
    Boolean(query.data?.assignments[row.key]) || query.data?.external_assignments.some(item => item.key === row.key)).length ?? 0), 0);
  const vehiclesInUse = new Set(queries.flatMap(query => Object.values(query.data?.assignments ?? {}))).size;
  const failed = queries.find(query => query.error);
  return <div className={`dispatch-workspace${fullscreen ? ' is-fullscreen' : ''}`}
    onKeyDown={event => { if (event.key === 'Escape' && !event.defaultPrevented) setFullscreen(false); }}>
    <div className="dispatch-calendar-toolbar">
      <Button aria-label={language === 'ja' ? '前へ' : 'Lùi ngày hoặc tuần'} onClick={() => onDayChange(shiftDay(day, mode === 'week' ? -7 : -1))}>‹</Button>
      <input type="date" aria-label={language === 'ja' ? '配車日' : 'Ngày điều xe'} value={day} onChange={event => {
        if (event.target.value) onDayChange(event.target.value);
      }} />
      {mode === 'week' && <strong>{dateLabel(days[0])} – {dateLabel(days[6])}</strong>}
      <Button aria-label={language === 'ja' ? '次へ' : 'Tiến ngày hoặc tuần'} onClick={() => onDayChange(shiftDay(day, mode === 'week' ? 7 : 1))}>›</Button>
      <Select aria-label={language === 'ja' ? '表示' : 'Chế độ xem'} value={mode} onChange={setMode}
        options={[{ value: 'week', label: language === 'ja' ? '週' : 'Tuần' }, { value: 'day', label: language === 'ja' ? '日' : 'Ngày' }]} />
      <Space className="dispatch-schedule-actions">
        {mode === 'day' && <Button icon={<FilterOutlined />} aria-expanded={filtersOpen} aria-controls="dispatch-day-filters"
          onClick={() => setFiltersOpen(value => !value)}>{language === 'ja' ? '絞り込み' : 'Lọc'}</Button>}
        <Button icon={<ReloadOutlined />} onClick={() => void Promise.all([
          mode === 'week' ? Promise.all(queries.map(query => query.refetch())) :
            queryClient.invalidateQueries({ queryKey: ['dispatch', tenant, day], exact: true }),
          queryClient.invalidateQueries({ queryKey: ['dispatch-catalog', tenant] }),
        ])} aria-label={t('Làm mới')} />
        <Button icon={<FullscreenOutlined />} onClick={() => setFullscreen(value => !value)} aria-pressed={fullscreen} aria-label={t('Toàn màn hình')} />
      </Space>
      {mode === 'week' && <Select className="dispatch-calendar-filter" allowClear showSearch optionFilterProp="label"
        aria-label={language === 'ja' ? '車両で絞り込み' : 'Lọc theo xe'} placeholder={t('Xe')} value={vehicle}
        onChange={setVehicle}
        options={vehicles.map(row => ({ value: row.id, label: row.name }))} />}
    </div>
    {mode === 'week' ? <>
      <div className="dispatch-status-strip">
        <span><strong>{totalShipments}</strong> {t('Tổng lô')}</span>
        <span><strong>{assignedShipments}</strong> {t('Đã phân xe')}</span>
        <span><strong>{pending.length}</strong> {t('Chưa phân xe')}</span>
        <span><strong>{vehiclesInUse}</strong> {t('Xe đang dùng')}</span>
        <span className="dispatch-legend"><i className="is-unassigned" />{t('Chưa phân xe')}</span>
        <span className="dispatch-legend"><i className="is-assigned" />{t('Đã phân xe')}</span>
        <span className="dispatch-legend"><i className="is-complete" />{t('Hoàn tất')}</span>
      </div>
      {failed && <Alert type="error" showIcon message={t(errorMessage(failed.error))}
        action={<Button onClick={() => void Promise.all(queries.filter(query => query.isError).map(query => query.refetch()))}>{t('Thử lại')}</Button>} />}
      {queries.some(query => query.isPending) && !failed && <span role="status">{language === 'ja' ? '読み込み中…' : 'Đang tải lịch…'}</span>}
      <div className="dispatch-calendar-scroll" tabIndex={0} aria-label={language === 'ja' ? '週間配車表' : 'Lịch điều xe theo tuần'}>
        <table className="dispatch-calendar">
          <thead><tr><th scope="col">{t('Xe')}</th>{days.map((date, index) => <th scope="col" key={date}
            className={date === day ? 'is-selected' : undefined}>
            <button onClick={() => open(date)}>{dateLabel(date)}</button>
            <small>{queries[index].data ? t('{count} lô', { count: queries[index].data.shipments.length }) : '—'}</small>
          </th>)}</tr></thead>
          <tbody>{filteredVehicles.map(row => <tr key={row.id}>
            <th scope="row">{row.name}</th>
            {queries.map((query, index) => {
              const draft = query.data;
              const lines = draft?.shipments.filter(line => draft.assignments[line.key] === row.id) ?? [];
              return <td key={days[index]}>{lines.length > 0 && <button className={`dispatch-calendar-card${draft?.confirmed ? ' is-confirmed' : ''}`}
                onClick={() => open(days[index])} title={lines.map(line => line.store_name).join(', ')}>
                <strong>{lines[0].store_name}</strong>
                <small>{t('{count} lô', { count: lines.length })} · {t(draft?.confirmed ? 'Đã xác nhận xuất hàng' : 'Bản nháp')}</small>
              </button>}</td>;
            })}
          </tr>)}</tbody>
        </table>
      </div>
      <div className="dispatch-calendar-backlog"><strong>{t('Chưa phân xe')}</strong> <Tag color="gold">{pending.length}</Tag>
        {pending.map(({ row, date }) => <Button key={`${date}:${row.key}`} size="small" onClick={() => open(date)}>
          {dateLabel(date)} · {row.store_name}
        </Button>)}
      </div>
    </> : null}
    <div hidden={mode !== 'day'}><DispatchDay key={day} tenant={tenant} day={day} filtersOpen={filtersOpen} /></div>
  </div>;
}

function DispatchDay({ tenant, day, filtersOpen }: { tenant: string; day: string; filtersOpen: boolean }) {
  const positionTimeline = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    const morning = node.querySelector<HTMLElement>('[data-dispatch-hour="7"]');
    const first = node.querySelector<HTMLElement>('[data-dispatch-hour="0"]');
    if (morning && first) node.scrollLeft = morning.offsetLeft - first.offsetLeft;
  }, []);
  const [detailVehicleId, setDetailVehicleId] = useState<number>();
  const [exportVehicleId, setExportVehicleId] = useState<number>();
  const [view, setView] = useState<'board' | 'table'>('board');
  const [selected, setSelected] = useState<string>();
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<SolverResult>();
  const [operation, setOperation] = useState<'confirm' | 'undo'>();
  const [acceptLot, setAcceptLot] = useState(false);
  const [search, setSearch] = useState('');
  const [ownerFilter, setOwnerFilter] = useState<string>();
  const [vehicleFilter, setVehicleFilter] = useState<number>();
  const [typeFilter, setTypeFilter] = useState<string>();
  const [regionFilter, setRegionFilter] = useState<string>();
  const [statusFilter, setStatusFilter] = useState<'assigned' | 'unassigned' | 'external'>();
  const [activeDrag, setActiveDrag] = useState<string>();
  const [hoverLane, setHoverLane] = useState<number>();
  const [routeOpen, setRouteOpen] = useState(true);
  const [backlogOpen, setBacklogOpen] = useState(true);
  const [slotWarning, setSlotWarning] = useState(false);
  const path = `/dispatch/${day}`;
  const { t, language } = useLanguage();
  const draft = useDispatch(tenant, day);
  const data = draft.data;
  const shippedKeys = new Set(data?.shipped_keys);
  const shippedVehicles = new Set(data?.shipped_vehicle_ids);
  const catalog = useQuery({
    queryKey: ['dispatch-catalog', tenant],
    queryFn: async ({ signal }) => {
      const [vehicles, types, stores] = await Promise.all(['vehicle', 'vehicle-type', 'store']
        .map(kind => dispatchMasters(tenant, kind, signal)));
      return { vehicles, types, stores };
    },
  });
  const vehicleMasters = new Map(catalog.data?.vehicles.map(row => [row.id, row]));
  const typeMasters = new Map(catalog.data?.types.map(row => [row.code, row]));
  const stores = new Map(catalog.data?.stores.map(row => [JSON.stringify([row.owner_scope, row.code]), row]));
  function deliveryWindow(row: Shipment) {
    const attrs = stores.get(JSON.stringify([row.owner, row.store_code]))?.attributes;
    const minute = (value: unknown) => typeof value === 'number' && value >= 0 && value <= 1440 ? value : undefined;
    return { start: minute(attrs?.ws), end: minute(attrs?.we) };
  }
  const hourOf = (minute?: number) => minute === undefined ? 24 : Math.min(23, Math.floor(minute / 60));
  function reserveHour(row: Shipment, counts: Map<number, number>, arrival?: number) {
    const { start, end } = deliveryWindow(row);
    const first = hourOf(arrival ?? start ?? end);
    const last = first < 24 && end !== undefined ? Math.max(first, hourOf(end)) : first;
    for (let hour = first; hour <= last; hour++) {
      if (hour > first && end !== undefined && hour * 60 >= end) break;
      const count = counts.get(hour) ?? 0;
      if (count < 3) {
        counts.set(hour, count + 1);
        return hour;
      }
    }
    return 25;
  }
  const hours = Array.from({ length: 26 }, (_, hour) => hour);
  const hourLabel = (hour: number) => hour === 25
    ? (language === 'ja' ? '時間枠に空きなし' : 'Hết chỗ trong khung')
    : hour === 24
    ? (language === 'ja' ? '時間未定' : 'Chưa có giờ')
    : `${displayMinute(hour * 60)} – ${displayMinute((hour + 1) * 60)}`;
  const regionOf = (row: Shipment) => {
    const attrs = stores.get(JSON.stringify([row.owner, row.store_code]))?.attributes;
    const region = attrs?.region || attrs?.area;
    return typeof region === 'string' ? region : '';
  };
  const savedResult = data?.solver_result;
  const savedRoutes = savedResult?.routes.filter(route => hasCurrentTiming(route, data?.manual_orders?.[route.vehicle_id]));
  const orderNeedsSolve = savedResult && savedRoutes?.length !== savedResult.routes.length;
  const result = preview ?? (orderNeedsSolve && savedRoutes ? { ...savedResult, routes: savedRoutes, stale: true } : savedResult);
  const external = new Map(data?.external_assignments.map(assignment => [assignment.key, assignment]));
  const matching = (data?.shipments ?? []).filter(row => (!ownerFilter || row.owner === ownerFilter) &&
    (!regionFilter || regionOf(row) === regionFilter) &&
    (!statusFilter || (external.has(row.key) ? 'external' : data?.assignments[row.key] ? 'assigned' : 'unassigned') === statusFilter) &&
    [row.store_name, row.key, row.product_code].some(value => value.toLowerCase().includes(search.trim().toLowerCase())));
  const matchingKeys = new Set(matching.map(row => row.key));
  const tableRows = matching.filter(row => (!typeFilter ||
    vehicleMasters.get(data?.assignments[row.key] ?? 0)?.attributes.vehicle_type === typeFilter) && (vehicleFilter === undefined || (
    !external.has(row.key) && (data?.assignments[row.key] ?? 0) === vehicleFilter
  )));
  const unassignedCount = (data?.shipments ?? []).filter(row => !data?.assignments[row.key] && !external.has(row.key)).length;
  const assignedCount = (data?.shipments ?? []).length - unassignedCount;
  const activeVehicleCount = new Set(Object.values(data?.assignments ?? {})).size;
  const assignedRows = data?.shipments.filter(row => data.assignments[row.key]) ?? [];
  const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
  const sum = (rows: Shipment[], field: 'weight' | 'saisu') => rows.every(row => row[field] != null)
    ? rows.reduce((value, row) => value + Number(row[field]), 0) : undefined;
  const display = (value: number | undefined) => value !== undefined && Number.isFinite(value) ? number.format(value) : '—';
  const total = (rows: Shipment[], field: 'weight' | 'saisu') => display(sum(rows, field));
  const loads = new Map((data?.vehicles ?? []).map(vehicle => {
    const master = vehicleMasters.get(vehicle.id);
    const type = typeMasters.get(String(master?.attributes.vehicle_type ?? ''));
    const attrs = { ...type?.attributes, ...master?.attributes };
    const rows = assignedRows.filter(row => data?.assignments[row.key] === vehicle.id);
    const weight = sum(rows, 'weight');
    const saisu = sum(rows, 'saisu');
    const weightUtil = capacityUtilization(weight, attrs.cap_kg);
    const saisuUtil = capacityUtilization(saisu, attrs.cap_saisu);
    return [vehicle.id, { master, type, attrs, rows, weight, saisu, utilization:
      weightUtil === undefined || saisuUtil === undefined ? undefined : Math.max(weightUtil, saisuUtil) }] as const;
  }));
  const usedLoads = [...loads.values()].filter(load => load.rows.length);
  const average = usedLoads.length && usedLoads.every(load => load.utilization !== undefined)
    ? usedLoads.reduce((value, load) => value + load.utilization!, 0) / usedLoads.length : undefined;
  const selectedRow = data?.shipments.find(row => row.key === selected);
  const detailVehicle = data?.vehicles.find(row => row.id === detailVehicleId);
  const detailRoute = savedResult?.stale ? undefined : savedRoutes?.find(route => route.vehicle_id === detailVehicleId);
  const detailStops = new Set(detailRoute?.stops.map(stop => stop.key));
  const fleetRank = (id: number) => {
    const category = loads.get(id)?.attrs.fleet_category;
    return category === 'REGULAR' ? 0 : category === 'SPOT' || category === 'LINKER' ? 1 : 2;
  };
  const boardVehicles = (data?.vehicles ?? []).filter(row => (vehicleFilter === undefined || row.id === vehicleFilter) &&
    (!typeFilter || loads.get(row.id)?.attrs.vehicle_type === typeFilter))
    .sort((a, b) => fleetRank(a.id) - fleetRank(b.id) ||
      Number(Boolean(loads.get(b.id)?.rows.length)) - Number(Boolean(loads.get(a.id)?.rows.length)));
  const validationCount = result && !result.stale
    ? result.warnings.length + result.routes.filter(route => !route.feasible).length : undefined;
  async function changeShipment() {
    if (!operation || !data || busy) return;
    setBusy(true);
    setNotice('');
    try {
      await api(`/shipments/${day}/${operation}`, tenant, {
        method: 'POST', body: JSON.stringify({ revision: data.revision, accept_alternative_lot: acceptLot,
          vehicle_id: exportVehicleId }),
      });
      setOperation(undefined);
      setExportVehicleId(undefined);
      setPreview(undefined);
      await draft.refetch();
    } catch (cause) {
      setNotice(errorMessage(cause));
      await draft.refetch();
    } finally {
      setBusy(false);
    }
  }
  async function solve(save: boolean) {
    if (!data?.can_edit || busy) return;
    setBusy(true);
    setNotice('');
    try {
      const response = await api<SolverResult>(`${path}/solve?save=${save}`, tenant, {
        method: 'POST', body: JSON.stringify({ revision: data.revision, include_manually_unassigned: true }),
      });
      setPreview(save ? undefined : response);
      if (save) await draft.refetch();
    } catch (cause) {
      setNotice(errorMessage(cause));
      if (cause instanceof ApiError && cause.status === 409) await draft.refetch();
    } finally {
      setBusy(false);
    }
  }
  function openVehicleConfirmation(vehicleId: number) {
    setNotice('');
    setAcceptLot(false);
    setExportVehicleId(vehicleId);
    setDetailVehicleId(undefined);
    setOperation('confirm');
  }

  async function move(shipmentId: string, vehicleId: number | null) {
    if (!data?.can_edit || busy || shippedKeys.has(shipmentId) || (vehicleId !== null && shippedVehicles.has(vehicleId))) return;
    if (vehicleId !== null && data.assignments[shipmentId] !== vehicleId) {
      const shipment = data.shipments.find(row => row.key === shipmentId);
      if (!shipment) return;
      const counts = new Map<number, number>();
      const manual = data.manual_orders?.[vehicleId];
      const route = data.solver_result?.stale ? undefined : data.solver_result?.routes.find(item => item.vehicle_id === vehicleId);
      const timing = route && hasCurrentTiming(route, manual) ? route : undefined;
      const sequence = new Map(orderedStopKeys(route, manual).map((key, index) => [key, index]));
      const existing = data.shipments.filter(row => data.assignments[row.key] === vehicleId && !external.has(row.key))
        .sort((a, b) => (sequence.get(a.key) ?? Infinity) - (sequence.get(b.key) ?? Infinity));
      for (const row of existing) reserveHour(row, counts, timing?.stops.find(stop => stop.key === row.key)?.arrival_minute);
      if (reserveHour(shipment, counts) === 25) {
        setSlotWarning(true);
        return;
      }
    }
    setBusy(true);
    setNotice('');
    setPreview(undefined);
    try {
      await api(path, tenant, {
        method: 'PUT',
        body: JSON.stringify({ shipment_id: shipmentId, vehicle_id: vehicleId, revision: data.revision }),
      });
      await draft.refetch();
    } catch (cause) {
      setNotice(errorMessage(cause));
      if (cause instanceof ApiError && cause.status === 409) await draft.refetch();
    } finally {
      setBusy(false);
    }
  }
  async function saveOrder(vehicleId: number, shipmentIds: string[]) {
    if (!data?.can_edit || busy || shippedVehicles.has(vehicleId)) return;
    setBusy(true);
    setNotice('');
    setPreview(undefined);
    try {
      await api(`${path}/order`, tenant, {
        method: 'PUT',
        body: JSON.stringify({ vehicle_id: vehicleId, shipment_ids: shipmentIds, revision: data.revision }),
      });
      await draft.refetch();
    } catch (cause) {
      setNotice(errorMessage(cause));
      if (cause instanceof ApiError && cause.status === 409) await draft.refetch();
    } finally {
      setBusy(false);
    }
  }
  return <>
    <Alert type="warning" showIcon message={t('Quy trình phát triển, chờ phê duyệt nghiệp vụ. Khoảng cách là ước tính.')} />
    {!day && <Alert type="info" message={t("Vui lòng chọn ngày giao.")} />}
    <Modal open={slotWarning} title={language === 'ja' ? '納品時間枠に空きがありません' : 'Hết chỗ trong khung giờ giao'}
      onCancel={() => setSlotWarning(false)}
      footer={<Button type="primary" onClick={() => setSlotWarning(false)}>{language === 'ja' ? '閉じる' : 'Đóng'}</Button>}>
      <p>{language === 'ja' ? '貨物は元の位置に残ります。' : 'Đơn hàng vẫn ở vị trí cũ. Bạn có thể chọn xe khác.'}</p>
    </Modal>
    {(notice || draft.error) && <Alert type="error" showIcon message={t(notice || errorMessage(draft.error))} />}
    {catalog.error && <Alert type="warning" showIcon message={t(errorMessage(catalog.error))}
      action={<Button size="small" onClick={() => void catalog.refetch()}>{t('Thử lại')}</Button>} />}
    <div className="toolbar">
      <Tag color={data?.confirmed ? 'green' : 'blue'}>{t(data?.confirmed ? 'Đã xác nhận xuất hàng' : 'Bản nháp')}</Tag>
      {data?.can_manage_shipment && <LearningPanel tenant={tenant} />}
      {data?.can_edit && <ShadowPanel key={`${tenant}/${day}`} tenant={tenant} day={day} revision={data.revision} />}
      {data && <span>{t("Chưa phân xe")} {t('{count} lô', { count: data.shipments.filter(row => !data.assignments[row.key] && !external.has(row.key)).length })}</span>}
      {data?.can_edit && <Button onClick={() => void solve(false)} loading={busy}>{t('Xem trước điều xe tự động')}</Button>}
      {data?.can_edit && <Button type="primary" onClick={() => void solve(true)} loading={busy}>{t('Tính và lưu điều xe tự động')}</Button>}
      <DocumentPanel tenant={tenant} day={day} vehicles={data?.vehicles ?? []} />
      {data && (data.confirmed ? data.can_manage_shipment : data.can_confirm_shipment) && Boolean(data.revision) && <Button disabled={busy}
        onClick={() => { setNotice(''); setAcceptLot(false); setExportVehicleId(undefined); setOperation(data.confirmed ? 'undo' : 'confirm'); }}>
        {t(data.confirmed ? 'Hủy xác nhận xuất hàng' : 'Xác nhận xuất hàng')}
      </Button>}
    </div>
    <div className="dispatch-status-strip dispatch-day-summary">
      <span><strong>{data?.shipments.length ?? 0}</strong> {t('Tổng lô')}</span>
      <span><strong>{assignedCount}</strong> {t('Đã phân xe')}</span>
      <span><strong>{unassignedCount}</strong> {t('Chưa phân xe')}</span>
      <span><strong>{activeVehicleCount}</strong> {t('Xe đang dùng')}</span>
      <span className="dispatch-legend"><i className="is-unassigned" />{t('Kéo lô vào xe')}</span>
    </div>
    <BusinessDialog open={Boolean(operation)} title={t(operation === 'undo' ? 'Hủy xác nhận xuất hàng' : 'Xác nhận xuất hàng')}
      okText={t('Đồng ý')} confirmLoading={busy} onOk={() => void changeShipment()}
      okButtonProps={{ danger: operation === 'undo' }}
      onCancel={() => { if (!busy) { setOperation(undefined); setExportVehicleId(undefined); } }}>
      <p>{t('Ngày giao')} · {day}</p>
      {exportVehicleId !== undefined && <p><strong>{data?.vehicles.find(row => row.id === exportVehicleId)?.name}</strong>
        {' · '}{t('{count} lô', { count: loads.get(exportVehicleId)?.rows.length ?? 0 })}</p>}
      {operation === 'confirm' && data && exportVehicleId === undefined && <div className="dispatch-status-strip">
        <span>{t('Tổng lô')} <strong>{data.shipments.length}</strong></span>
        <span>{t('Đã phân xe')} <strong>{assignedCount}</strong></span>
        <span>{t('Chưa phân xe')} <strong>{unassignedCount}</strong></span>
        <span>{t('Xe đang dùng')} <strong>{activeVehicleCount}</strong></span>
      </div>}
      <p>{t(operation === 'undo' ? 'Hoàn lại tồn kho và giữ lịch sử thực tích.' : 'Ghi thực tích và trừ tồn kho của các dòng đã phân bổ.')}</p>
      {operation === 'confirm' && <Checkbox checked={acceptLot} disabled={busy} onChange={event => setAcceptLot(event.target.checked)}>
        {t('Chấp nhận lô thay thế nếu thiếu lô chỉ định')}
      </Checkbox>}
      {notice && <Alert type="error" message={t(notice)} />}
    </BusinessDialog>
    {preview && result && <Surface className="dispatch-result" title={t('Kết quả xem trước')}
      action={<Space><span className="result-timing">{result.elapsed_ms} ms</span>
        <Button size="small" aria-expanded={routeOpen} aria-controls="dispatch-inspection" onClick={() => setRouteOpen(!routeOpen)}>
          {t(routeOpen ? 'Thu gọn' : 'Mở nhóm')}
        </Button></Space>}>
      {result.stale && <Alert type="warning" message={t('Bản nháp đã thay đổi. Hãy tính lại tuyến.')} />}
      <div id="dispatch-inspection" className="dispatch-inspection" hidden={!routeOpen}>
      <div className="dispatch-route-list">
      {result.warnings.map(warning => <div key={`${warning.key}:${warning.code}`}>
        {data?.shipments.find(row => row.key === warning.key)?.store_name ?? warning.key}: {t(warnings[warning.code] ?? warning.code)}
      </div>)}
      {(preview?.external_assignments ?? data?.external_assignments ?? []).map(assignment => <div key={assignment.key}>
        <Tag>{t(externalLabels[assignment.kind])}</Tag>
        {data?.shipments.find(row => row.key === assignment.key)?.store_name ?? assignment.key} · {assignment.target}
      </div>)}
      </div>
      <RouteInspection key={`${data?.revision}-${Boolean(preview)}`} result={result} data={data} />
      </div>
    </Surface>}
    <div id="dispatch-day-filters" className="toolbar dispatch-filters" hidden={!filtersOpen}>
      <Input allowClear aria-label={t('Tìm kiếm')} placeholder={t('Điểm giao')} value={search}
        onChange={event => setSearch(event.target.value)} />
      <Select allowClear aria-label={t('Chủ hàng')} placeholder={t('Chủ hàng')} value={ownerFilter} onChange={setOwnerFilter}
        options={[...new Set(data?.shipments.map(row => row.owner))].map(owner => ({ value: owner, label: owner }))} />
      <Select allowClear aria-label={t('Khu vực')} placeholder={t('Khu vực')} value={regionFilter} onChange={setRegionFilter}
        options={[...new Set(data?.shipments.map(regionOf).filter(Boolean))].map(region => ({ value: region, label: region }))} />
      <Select allowClear aria-label={t('Loại xe')} placeholder={t('Loại xe')} value={typeFilter}
        onChange={setTypeFilter}
        options={catalog.data?.types.map(type => ({ value: type.code, label: type.name }))} />
      <Select allowClear aria-label={t('Trạng thái')} placeholder={t('Trạng thái')} value={statusFilter} onChange={setStatusFilter}
        options={[
          { value: 'assigned', label: t('Đã phân xe') }, { value: 'unassigned', label: t('Chưa phân xe') },
          { value: 'external', label: t('Phân tuyến ngoài đội xe') },
        ]} />
      <Select allowClear aria-label={t('Xe')} placeholder={t('Xe')} value={vehicleFilter} onChange={setVehicleFilter}
        options={[{ value: 0, label: t('Chưa phân xe') }, ...(data?.vehicles ?? []).map(vehicle => ({ value: vehicle.id, label: vehicle.name }))]} />
      <Button onClick={() => {
        setSearch(''); setOwnerFilter(undefined); setRegionFilter(undefined); setTypeFilter(undefined);
        setStatusFilter(undefined); setVehicleFilter(undefined);
      }}>{t('Đặt lại bộ lọc')}</Button>
      <Space.Compact className="dispatch-view-switch">
        <Button type={view === 'board' ? 'primary' : 'default'} icon={<AppstoreOutlined />} onClick={() => setView('board')}>{t('Theo xe')}</Button>
        <Button type={view === 'table' ? 'primary' : 'default'} icon={<UnorderedListOutlined />} onClick={() => setView('table')}>{t('Danh sách')}</Button>
      </Space.Compact>
    </div>
    {data && view === 'board' && <div className="dispatch-daily-grid">
      <div className="dispatch-schedule-legend">
        <span className="dispatch-legend"><i />{t('Chưa phân xe')}</span>
        <span className="dispatch-legend"><i className="is-assigned" />{t('Đã phân xe')}</span>
        <span className="dispatch-legend"><i className="is-complete" />{t('Đã xác nhận xuất hàng')}</span>
      </div>
      {[boardVehicles, [{ id: 0, name: t('Chưa phân xe') }]].map((group, index) =>
        <section key={index} className={index === 0 ? 'dispatch-fleet-panel' : 'dispatch-unassigned-panel'}>
          {index === 1 && <h2 className="dispatch-panel-title"><InboxOutlined />{t('Đơn hàng chưa phân xe')} <Tag color={unassignedCount ? 'gold' : 'default'}>{unassignedCount}</Tag>
            <Button type="text" size="small" aria-controls="dispatch-backlog" aria-expanded={backlogOpen}
              onClick={() => setBacklogOpen(open => !open)}>{t(backlogOpen ? 'Thu gọn' : 'Mở nhóm')}</Button>
          </h2>}
          <div id={index === 1 ? 'dispatch-backlog' : undefined} hidden={index === 1 && !backlogOpen}
            className="dispatch-panel-scroll" ref={index === 0 ? positionTimeline : undefined} tabIndex={index === 0 ? 0 : undefined}>
          {index === 0 && <div className="dispatch-time-header"><strong>{language === 'ja' ? '車両・積載量' : 'Xe / Khối lượng'}</strong>{hours.map(hour => <span key={hour} data-dispatch-hour={hour}>{hourLabel(hour)}</span>)}</div>}
          {group.map(vehicle => {
        const shipments = data.shipments.filter(row => !external.has(row.key) && (data.assignments[row.key] ?? 0) === vehicle.id);
        const manualOrder = data.manual_orders?.[vehicle.id];
        const route = data.solver_result?.stale ? undefined : data.solver_result?.routes.find(item => item.vehicle_id === vehicle.id);
        const timings = route && hasCurrentTiming(route, manualOrder) ? route : undefined;
        const sequence = new Map(orderedStopKeys(route, manualOrder).map((key, index) => [key, index]));
        const ordered = shipments.sort((a, b) => {
          if (!vehicle.id) return hourOf(deliveryWindow(a).start ?? deliveryWindow(a).end) - hourOf(deliveryWindow(b).start ?? deliveryWindow(b).end)
            || (deliveryWindow(a).start ?? deliveryWindow(a).end ?? Infinity) - (deliveryWindow(b).start ?? deliveryWindow(b).end ?? Infinity);
          return (sequence.get(a.key) ?? Infinity) - (sequence.get(b.key) ?? Infinity);
        });
        const visibleShipments = ordered.filter(row => matchingKeys.has(row.key));
        const slots = new Map<string, number>();
        const slotCounts = new Map<number, number>();
        if (vehicle.id) for (const row of ordered) {
          const arrival = timings?.stops.find(stop => stop.key === row.key)?.arrival_minute;
          slots.set(row.key, reserveHour(row, slotCounts, arrival));
        }
        const canOrder = vehicle.id !== 0 && data.can_edit && !shippedVehicles.has(vehicle.id);
        function reorder(key: string, end: number) {
          const keys = ordered.map(row => row.key);
          const start = keys.indexOf(key);
          if (start < 0 || end < 0 || end >= keys.length || start === end) return;
          keys.splice(start, 1);
          keys.splice(end, 0, key);
          void saveOrder(vehicle.id, keys);
        }
        const load = loads.get(vehicle.id);
        const utilization = load?.utilization;
        const category = load?.attrs.fleet_category;
        return <section key={vehicle.id} className={`dispatch-vehicle-row${hoverLane === vehicle.id ? ' is-drop-target' : ''}`} aria-label={vehicle.name}
          onDragOver={event => {
            if (!activeDrag || !data.can_edit || busy || shippedVehicles.has(vehicle.id) ||
                (data.assignments[activeDrag] ?? 0) === vehicle.id) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = 'move';
            setHoverLane(vehicle.id);
          }}
          onDragLeave={event => { if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setHoverLane(undefined); }}
          onDrop={event => {
            event.preventDefault();
            const shipment = event.dataTransfer.getData(shipmentDragType);
            setHoverLane(undefined);
            setActiveDrag(undefined);
            if (shipment && shipment === activeDrag && (data.assignments[shipment] ?? 0) !== vehicle.id) {
              void move(shipment, vehicle.id || null);
            }
          }}>
          {vehicle.id !== 0 && <div className="dispatch-vehicle-label"><Button type="link" className="dispatch-vehicle-detail-link"
            onClick={() => setDetailVehicleId(vehicle.id)}><CarOutlined /> {vehicle.name}</Button>
            {shippedVehicles.has(vehicle.id) && <Tag color="green">{t('Đã xác nhận xuất hàng')}</Tag>}
            {data.can_confirm_shipment && data.can_edit && !shippedVehicles.has(vehicle.id) && <Button size="small" type="primary"
              disabled={busy || !load?.rows.length} onClick={() => openVehicleConfirmation(vehicle.id)}>
              {t('Xuất hàng')}
            </Button>}
            <small>{[load?.master?.code, load?.attrs.driver, load?.type?.name].filter(Boolean).join(' · ')}</small>
            {typeof category === 'string' && category in fleetLabels && <Tag color="blue">{t(fleetLabels[category as keyof typeof fleetLabels])}</Tag>}
            <small>{t('{count} lô', { count: load?.rows.length ?? 0 })} · {display(load?.weight)} / {display(Number(load?.attrs.cap_kg ?? NaN))} kg</small>
            <small>Saisu {display(load?.saisu)} / {display(Number(load?.attrs.cap_saisu ?? NaN))}{timings ? ` · ${number.format(timings.distance_km)} km` : ''}</small>
            {utilization !== undefined && <Progress size="small" percent={Math.min(100, utilization)}
              format={() => `${display(utilization)}%`} status={utilization > 100 ? 'exception' : 'normal'}
              strokeColor={utilization > 100 ? '#cf2525' : utilization > 95 ? '#c56b00' : utilization >= 80 ? '#176ab0' : '#258a48'} />}
            {data.can_edit && !shippedVehicles.has(vehicle.id) && <Select<string> className="dispatch-add-cargo" showSearch optionFilterProp="label"
              aria-label={`${t('Thêm hàng hóa')} · ${vehicle.name}`} placeholder={`+ ${t('Thêm hàng hóa')}`}
              value={undefined} disabled={busy || unassignedCount === 0}
              options={data.shipments.filter(row => !data.assignments[row.key] && !external.has(row.key))
                .map(row => ({ value: row.key, label: `${row.key} · ${row.store_name}` }))}
              onChange={key => void move(key, vehicle.id)} />}
          </div>}
          <div className="dispatch-lane-cargo">
          {vehicle.id === 0 && visibleShipments.length === 0 && <p className="dispatch-backlog-empty">
            {unassignedCount === 0
              ? (language === 'ja' ? '未配車の貨物はありません。' : 'Mọi lô hàng đều đã được phân tuyến.')
              : (language === 'ja' ? '条件に合う貨物はありません。' : 'Không có đơn chưa phân xe khớp bộ lọc.')}
          </p>}
          {manualOrder && <div className="dispatch-order-status">
            <Tag color="blue">{t('Thứ tự thủ công')}</Tag>
            {canOrder && <Button size="small" disabled={busy} onClick={() => void saveOrder(vehicle.id, [])}>{t('Về thứ tự tự động')}</Button>}
          </div>}
          <ul>{visibleShipments.map(row => {
            const index = ordered.indexOf(row);
            const { start, end } = deliveryWindow(row);
            const delivery = start !== undefined && end !== undefined ? `${displayMinute(start)} – ${displayMinute(end)}`
              : displayMinute(start ?? end) || hourLabel(24);
            return <li key={row.key} draggable={data.can_edit && !busy && !shippedKeys.has(row.key)}
            style={vehicle.id ? { gridColumn: (slots.get(row.key) ?? 25) + 1 } : undefined}
            className={`${activeDrag === row.key ? 'is-dragging' : ''}${shippedKeys.has(row.key) ? ' is-shipped' : ''}`}
            onDragOver={event => {
              if (!canOrder || busy || !activeDrag || activeDrag === row.key || data.assignments[activeDrag] !== vehicle.id) return;
              event.preventDefault();
              event.stopPropagation();
              event.dataTransfer.dropEffect = 'move';
            }}
            onDrop={event => {
              const key = event.dataTransfer.getData(shipmentDragType);
              if (!canOrder || busy || key !== activeDrag || data.assignments[key] !== vehicle.id) return;
              event.preventDefault();
              event.stopPropagation();
              setActiveDrag(undefined);
              setHoverLane(undefined);
              reorder(key, index);
            }}
            onDragEnd={() => { setHoverLane(undefined); setActiveDrag(undefined); }}
            onDragStart={event => {
              if (!data.can_edit || busy) { event.preventDefault(); return; }
              event.stopPropagation();
              event.dataTransfer.effectAllowed = 'move';
              event.dataTransfer.setData(shipmentDragType, row.key);
              setShipmentDragImage(event.dataTransfer, row);
              setActiveDrag(row.key);
            }}><button type="button" onClick={() => setSelected(row.key)}>
              {vehicle.id === 0 ? <>
                <span><strong>{row.key}</strong><small>{row.owner}</small></span>
                <span><strong>{row.store_name}</strong>
                  <small>{[regionOf(row), `${row.weight ?? '—'} kg · Saisu ${row.saisu ?? '—'}`].filter(Boolean).join(' · ')}</small>
                  <small>{language === 'ja' ? '納品時間' : 'Giờ giao'}: {delivery}</small>
                </span>
              </> : <>
                <strong className="dispatch-compact-cargo-name" title={row.store_name}>{row.store_name}</strong>
                <small>{row.weight ?? '—'} kg · Saisu {row.saisu ?? '—'}</small>
              </>}
            </button>
            {canOrder && ordered.length > 1 && <Space className="dispatch-stop-order">
              <Button size="small" icon={<ArrowUpOutlined />} aria-label={`${t('Chuyển lên')}: ${row.store_name}`}
                disabled={busy || index === 0} onClick={() => reorder(row.key, index - 1)} />
              <Button size="small" icon={<ArrowDownOutlined />} aria-label={`${t('Chuyển xuống')}: ${row.store_name}`}
                disabled={busy || index === ordered.length - 1} onClick={() => reorder(row.key, index + 1)} />
            </Space>}</li>;
          })}</ul>
          </div>
        </section>;
      })}</div>
      </section>)}
    </div>}
    {view === 'table' && <Table size="small" rowKey="key" dataSource={tableRows} loading={draft.isFetching} scroll={{ x: 580 }}
      pagination={{ pageSize: 20 }} columns={[
        { title: t('Chủ hàng'), dataIndex: 'owner', filters: [...new Set(data?.shipments.map(row => row.owner))].map(owner => ({ text: owner, value: owner })),
          onFilter: (value, row) => row.owner === value },
        { title: t('Điểm giao'), dataIndex: 'store_name' }, { title: t('Số lượng'), dataIndex: 'quantity', align: 'right' },
        { title: t('Khối lượng (kg)'), dataIndex: 'weight', align: 'right', render: (weight: string | null) => weight ?? '—' },
        { title: t('Phân tuyến ngoài đội xe'), render: (_: unknown, row: Shipment) => external.get(row.key)?.target ?? '—' },
        { title: t('Xe'), render: (_: unknown, row: Shipment) => {
          const assigned = data?.assignments[row.key] ?? 0;
          const vehicles = (data?.vehicles ?? []).filter(v => v.id === assigned || !shippedVehicles.has(v.id)).map(v => ({ value: v.id, label: v.name }));
          if (assigned && !vehicles.some(vehicle => vehicle.value === assigned)) {
            vehicles.push({ value: assigned, label: t('Xe không còn khả dụng') });
          }
          return <Select aria-label={t('Xe giao đến {name}', { name: row.store_name })} value={assigned} className="vehicle-select"
            disabled={!data?.can_edit || busy || shippedKeys.has(row.key)} options={[{ value: 0, label: t('Chưa phân xe') }, ...vehicles]}
            onChange={value => void move(row.key, value || null)} />;
        } },
      ]} />}
    {data && <div className="dispatch-summary-bar">
      <strong>{t('Tổng tải trong kế hoạch')}</strong>
      <span>{t('Xe đang dùng')} <strong>{activeVehicleCount}</strong></span>
      <span>{t('Khối lượng (kg)')} <strong>{total(assignedRows, 'weight')}</strong></span>
      <span>Saisu <strong>{total(assignedRows, 'saisu')}</strong></span>
      <span>{t('Tỷ lệ tải trung bình')} <strong>{average === undefined ? '—' : `${display(average)}%`}</strong></span>
      <span>{t('Cảnh báo')} <strong>{validationCount ?? '—'}</strong></span>
    </div>}
    <DetailDrawer title={detailVehicle?.name ?? t('Xe')} width={860} open={Boolean(detailVehicle)} onClose={() => setDetailVehicleId(undefined)}>
      {detailVehicle && <>
        <div className="toolbar"><DocumentPanel key={detailVehicle.id} tenant={tenant} day={day}
          vehicles={[detailVehicle]} fixedVehicleId={detailVehicle.id} />
          {data?.can_confirm_shipment && data.can_edit && !shippedVehicles.has(detailVehicle.id) && <Button type="primary"
            disabled={busy || !loads.get(detailVehicle.id)?.rows.length}
            onClick={() => openVehicleConfirmation(detailVehicle.id)}>{t('Xác nhận xuất hàng xe này')}</Button>}
          {shippedVehicles.has(detailVehicle.id) && <Tag color="green">{t('Đã xác nhận xuất hàng')}</Tag>}
        </div>
        <p>{t('Hóa đơn hiện được tổng hợp theo tháng và chủ hàng.')}</p>
        {detailRoute && savedResult ? <RouteInspection key={detailVehicle.id} data={data}
          result={{ ...savedResult, routes: [detailRoute], points: savedResult.points?.filter(point => detailStops.has(point.key)) }} /> :
          <Alert type="info" message={t('Chưa có tuyến đã tính cho xe này.')} />}
      </>}
    </DetailDrawer>
    <DetailDrawer title={t('Điểm giao')} open={Boolean(selectedRow)} onClose={() => setSelected(undefined)}>
      {selectedRow && <Space direction="vertical">
        <strong>{selectedRow.store_name}</strong>
        <span>{selectedRow.key} · {selectedRow.owner} · {selectedRow.product_code}</span>
        <span>{t('Số lượng')} {selectedRow.quantity} · {selectedRow.weight ?? '—'} kg · Saisu {selectedRow.saisu ?? '—'}</span>
        <Select aria-label={t('Xe')} value={data?.assignments[selectedRow.key] ?? 0}
          disabled={!data?.can_edit || busy || shippedKeys.has(selectedRow.key)} onChange={value => void move(selectedRow.key, value || null)}
          options={[{ value: 0, label: t('Chưa phân xe') }, ...(data?.vehicles ?? [])
            .filter(row => row.id === data?.assignments[selectedRow.key] || !shippedVehicles.has(row.id))
            .map(row => ({ value: row.id, label: row.name }))]} />
      </Space>}
    </DetailDrawer>
  </>;
}
