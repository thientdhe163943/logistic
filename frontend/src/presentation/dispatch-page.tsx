import { useLanguage } from './localization';
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppstoreOutlined, ArrowDownOutlined, ArrowUpOutlined, CarOutlined, ClockCircleOutlined, FilterOutlined, FullscreenOutlined, InboxOutlined, ReloadOutlined, UnorderedListOutlined } from '@ant-design/icons';
import { Alert, Button, Checkbox, Form, Input, Popover, Progress, Select, Space, Table, Tag, notification } from 'antd';
import { Fragment, useCallback, useEffect, useState } from 'react';
import { api, ApiError, errorMessage } from '../infrastructure/api';
import { DispatchMap } from './dispatch-map';
import { capacityBand } from '../domain/dispatch-capacity';
import { LearningPanel } from './learning-panel';
import { ShadowPanel } from './shadow-panel';
import { DocumentPanel } from './document-panel';
import { BusinessDialog, DetailDrawer, Surface } from './design-system';

type Shipment = { key: string; owner: string; store_name: string; store_code: string; product_code: string;
  lot: string; quantity: string; weight: string | null; saisu?: string | null; kanzan?: string | null;
  appointment_window?: { start: number; end: number }; map_window?: { start: number | null; end: number | null };
  region?: string; depot_distance_km?: number };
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
  shipments: Shipment[]; vehicles: { id: number; name: string; no_limit?: boolean;
    capacity?: { cap_saisu: number; cap_kg: number; tons: number } | null }[];
  solver_result: SolverResult | null;
  route_evaluation?: Omit<SolverResult, 'elapsed_ms'> | null;
  top_vehicles?: unknown;
  can_create_vehicle?: boolean;
  can_edit_appointments?: boolean;
  manual_orders?: Record<string, string[]>;
  external_assignments: ExternalAssignment[];
};
type ExternalAssignment = { key: string; kind: 'trunk' | 'vendor' | 'long_distance'; target: string };
type PairOption = { vehicle_ids: number[]; distance_km: number };
type DispatchBooking = {
  id: number; revision: number; reference: string; shipment_key?: string; status: string;
  window: { start: number; end: number }; notes: string;
};
type AppointmentFields = { reference: string; start: string; end: string; notes?: string };
type SolverResult = {
  elapsed_ms: number; stale?: boolean; warnings: { key: string; code: string }[];
  unassigned: string[];
  external_assignments?: ExternalAssignment[];
  comparison?: { combined: PairOption | null; separate: PairOption | null };
  depot?: { lat: number; lng: number };
  points?: { key: string; lat: number; lng: number }[];
  routes: { vehicle_id: number; feasible: boolean; distance_km: number; returning_minute: number;
    violations?: { late?: number; overTime?: boolean; overLoad?: boolean; overKg?: boolean; vehNG?: number };
    stops: { key: string; arrival_minute: number; departure_minute?: number; waiting_minutes?: number;
      window_start?: number | null; window_end?: number | null; shared_window?: boolean }[] }[];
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
  delivery_window_conflict: 'Các điểm giao cùng địa chỉ có khung giờ không giao nhau',
  manual_vehicle_ineligible: 'Xe phân thủ công không đủ thông số',
  vendor_routing_pending: 'Mã nhà vận chuyển chưa khớp duy nhất',
  no_automatic_vehicle: 'Không có xe khả dụng để điều tự động',
  automatic_delivery_late: 'Không thể đến trước giờ giao',
  automatic_no_feasible_vehicle: 'Không có xe đáp ứng ràng buộc của đơn',
  automatic_vehicle_size: 'Không có xe phù hợp giới hạn cỡ xe',
  automatic_overload: 'Lô hàng vượt tải của các xe ứng viên',
  automatic_return_late: 'Các xe ứng viên đều về kho muộn',
  automatic_no_feasible_insertion: 'Không tìm được vị trí phù hợp trong các tuyến đã tính',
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
    <div hidden={mode !== 'day'}><DispatchDay key={JSON.stringify([tenant, day])} tenant={tenant} day={day} filtersOpen={filtersOpen} visible={mode === 'day'} /></div>
  </div>;
}

function DispatchDay({ tenant, day, filtersOpen, visible }: { tenant: string; day: string; filtersOpen: boolean; visible: boolean }) {
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);
  const elapsedMinute = useCallback((at: number) => {
    const parts = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(at);
    const part = (name: string) => parts.find(item => item.type === name)?.value ?? '';
    const today = `${part('year')}-${part('month')}-${part('day')}`;
    return day < today ? 1440 : day > today ? -1 : Number(part('hour')) * 60 + Number(part('minute'));
  }, [day]);
  const elapsed = elapsedMinute(clock);
  const positionTimeline = useCallback((node: HTMLDivElement | null) => {
    if (!node || !visible) return;
    const minute = elapsedMinute(Date.now());
    const openingHour = minute >= 0 && minute < 1440 ? Math.floor(minute / 60) : 6;
    const target = node.querySelector<HTMLElement>(`[data-dispatch-hour="${openingHour}"]`);
    const first = node.querySelector<HTMLElement>('[data-dispatch-hour="0"]');
    if (target && first) node.scrollLeft = target.offsetLeft - first.offsetLeft;
  }, [elapsedMinute, visible]);
  const [detailVehicleId, setDetailVehicleId] = useState<number>();
  const [exportVehicleId, setExportVehicleId] = useState<number>();
  const [view, setView] = useState<'board' | 'table'>('board');
  const [selected, setSelected] = useState<string>();
  const [notice, setNotice] = useState('');
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareKeys, setCompareKeys] = useState<string[]>([]);
  const [comparePickerOpen, setComparePickerOpen] = useState(false);
  const [pairComparison, setPairComparison] = useState<SolverResult['comparison']>();
  const [appointmentOpen, setAppointmentOpen] = useState(false);
  const [appointmentForm] = Form.useForm<AppointmentFields>();
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<SolverResult>();
  const [operation, setOperation] = useState<'confirm' | 'undo'>();
  const [unloadVehicleId, setUnloadVehicleId] = useState<number>();
  const [createVehicleOpen, setCreateVehicleOpen] = useState(false);
  const [vehicleForm] = Form.useForm<{ code: string; name: string; driver?: string; company?: string; type: string }>();
  const [vehicleError, setVehicleError] = useState('');
  const [acceptLot, setAcceptLot] = useState(false);
  const [search, setSearch] = useState('');
  const [ownerFilter, setOwnerFilter] = useState<string>();
  const [vehicleFilter, setVehicleFilter] = useState<number>();
  const [typeFilter, setTypeFilter] = useState<string>();
  const [regionFilter, setRegionFilter] = useState<string>();
  const [backlogSort, setBacklogSort] = useState<'time' | 'weight' | 'quantity' | 'kanzan' | 'distance'>('time');
  const [statusFilter, setStatusFilter] = useState<'assigned' | 'unassigned' | 'external'>();
  const [activeDrag, setActiveDrag] = useState<string>();
  const [hoverLane, setHoverLane] = useState<number>();
  const [routeOpen, setRouteOpen] = useState(true);
  const [backlogOpen, setBacklogOpen] = useState(true);
  const path = `/dispatch/${day}`;
  const { t, language } = useLanguage();
  const [notifications, notificationContext] = notification.useNotification();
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
  const freshRoutes = data?.route_evaluation?.routes ?? (data?.solver_result?.stale ? [] : data?.solver_result?.routes);
  const routeStops = new Map(freshRoutes?.flatMap(route => route.stops.map(stop => [stop.key, stop])));
  function deliveryWindow(row: Shipment) {
    const shared = routeStops.get(row.key);
    if (shared?.shared_window) return { start: shared.window_start ?? undefined, end: shared.window_end ?? undefined };
    if (row.appointment_window && row.appointment_window.start <= row.appointment_window.end) return row.appointment_window;
    const attrs = stores.get(JSON.stringify([row.owner, row.store_code]))?.attributes;
    const minute = (value: unknown) => typeof value === 'number' && value >= 0 && value <= 1440 ? value : undefined;
    return { start: minute(attrs?.ws) ?? minute(row.map_window?.start), end: minute(attrs?.we) ?? minute(row.map_window?.end) };
  }
  const hourOf = (minute?: number) => minute === undefined ? 24 : Math.min(23, Math.floor(minute / 60));
  const placementKey = `dispatch-placements:${JSON.stringify([tenant, day])}`;
  const [placements, setPlacements] = useState<Record<string, { vehicleId: number; minute: number }>>(() => {
    try { return JSON.parse(localStorage.getItem(placementKey) ?? '{}') ?? {}; }
    catch { return {}; }
  });
  function shipmentColumns(start?: number, end?: number, arrival?: number, placement?: number) {
    const minute = placement ?? start ?? arrival ?? end;
    if (minute === undefined) return '289 / span 12';
    const first = Math.floor(Math.max(0, Math.min(1435, minute)) / 5);
    const last = start !== undefined && end !== undefined && end > start
      ? Math.min(288, Math.ceil(((placement ?? start) + end - start) / 5)) : Math.min(288, first + 12);
    return `${first + 1} / ${Math.max(first + 2, last + 1)}`;
  }
  const hours = Array.from({ length: 25 }, (_, hour) => hour);
  const hourLabel = (hour: number) => hour === 24
    ? (language === 'ja' ? '時間未定' : 'Chưa có giờ')
    : `${displayMinute(hour * 60)} – ${displayMinute((hour + 1) * 60)}`;
  const regionOf = (row: Shipment) => {
    if (row.region) return row.region;
    const attrs = stores.get(JSON.stringify([row.owner, row.store_code]))?.attributes;
    const region = attrs?.region || attrs?.area;
    return typeof region === 'string' ? region : '';
  };
  const compareBacklog = (a: Shipment, b: Shipment) =>
    (regionOf(a) || '\uffff').localeCompare(regionOf(b) || '\uffff')
    || (backlogSort === 'distance' ? (a.depot_distance_km ?? Infinity) - (b.depot_distance_km ?? Infinity)
      : backlogSort === 'time' ? 0 : Number(b[backlogSort] ?? 0) - Number(a[backlogSort] ?? 0))
    || (deliveryWindow(a).start ?? deliveryWindow(a).end ?? Infinity) -
      (deliveryWindow(b).start ?? deliveryWindow(b).end ?? Infinity)
    || a.store_name.localeCompare(b.store_name);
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
  const sum = (rows: Shipment[], field: 'weight' | 'saisu' | 'quantity' | 'kanzan') => rows.every(row => row[field] != null)
    ? rows.reduce((value, row) => value + Number(row[field]), 0) : undefined;
  const display = (value: number | undefined) => value !== undefined && Number.isFinite(value) ? number.format(value) : '—';
  const total = (rows: Shipment[], field: 'weight' | 'saisu') => display(sum(rows, field));
  const loads = new Map((data?.vehicles ?? []).map(vehicle => {
    const master = vehicleMasters.get(vehicle.id);
    const type = typeMasters.get(String(master?.attributes.vehicle_type ?? ''));
    const attrs: Record<string, unknown> = { ...type?.attributes, ...master?.attributes,
      ...vehicle.capacity, ...(vehicle.no_limit ? { cap_saisu: undefined, cap_kg: undefined } : {}) };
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
  const selectedStore = selectedRow && stores.get(JSON.stringify([selectedRow.owner, selectedRow.store_code]));
  const bookingQuery = useQuery({
    queryKey: ['dispatch-appointments', tenant, day],
    queryFn: () => api<DispatchBooking[]>(`/operations/bookings?start=${day}&end=${day}`, tenant),
    enabled: !!selectedRow && !!data?.can_edit_appointments && !!day,
  });
  const selectedBookings = bookingQuery.data?.filter(row =>
    row.shipment_key === selectedRow?.key && row.status === 'reserved') ?? [];
  const detailVehicle = data?.vehicles.find(row => row.id === detailVehicleId);
  const detailResult = data?.route_evaluation ?? (savedResult?.stale ? undefined : savedResult);
  const detailRoute = detailResult?.routes.find(route => route.vehicle_id === detailVehicleId);
  const detailStops = new Set(detailRoute?.stops.map(stop => stop.key));
  const detailOrder = new Map((detailVehicleId === undefined ? [] : data?.manual_orders?.[detailVehicleId] ?? [])
    .map((key, index) => [key, index]));
  const detailShipments = (detailVehicleId === undefined ? [] : loads.get(detailVehicleId)?.rows ?? [])
    .map(row => {
      const { start, end } = deliveryWindow(row);
      const placement = placements[row.key];
      const planned = placement?.vehicleId === detailVehicleId ? placement?.minute : undefined;
      return { ...row, start, end, planned };
    })
    .sort((a, b) => (detailOrder.get(a.key) ?? Infinity) - (detailOrder.get(b.key) ?? Infinity) ||
      (a.planned ?? a.start ?? a.end ?? Infinity) - (b.planned ?? b.start ?? b.end ?? Infinity));
  const detailPoints = detailShipments.flatMap(row => {
    const attrs = stores.get(JSON.stringify([row.owner, row.store_code]))?.attributes;
    const saved = savedResult?.points?.find(point => point.key === row.key);
    if (saved) return [saved];
    const { lat, lng } = attrs ?? {};
    return typeof lat === 'number' && Math.abs(lat) <= 90 && typeof lng === 'number' && Math.abs(lng) <= 180
      ? [{ key: row.key, lat, lng }] : [];
  });
  const fleetRank = (id: number) => {
    const category = loads.get(id)?.attrs.fleet_category;
    return category === 'SPOT' || category === 'LINKER' ? 1 : 0;
  };
  const configuredPins = data?.top_vehicles;
  const pins = (Array.isArray(configuredPins) ? configuredPins :
    typeof configuredPins === 'string' ? configuredPins.split(/[,、]/) : [])
    .filter((value): value is string => typeof value === 'string').map(value => value.trim()).filter(Boolean);
  const pinnedRank = (id: number, name: string) => {
    const load = loads.get(id);
    const index = pins.findIndex(pin => pin === load?.attrs.driver || pin === load?.master?.code || pin === name);
    return index === -1 ? pins.length : index;
  };
  const boardVehicles = (data?.vehicles ?? []).filter(row => (vehicleFilter === undefined || row.id === vehicleFilter) &&
    (!typeFilter || loads.get(row.id)?.attrs.vehicle_type === typeFilter))
    .sort((a, b) => fleetRank(a.id) - fleetRank(b.id) ||
      pinnedRank(a.id, a.name) - pinnedRank(b.id, b.name) ||
      (loads.get(a.id)?.master?.code || a.name).localeCompare(
        loads.get(b.id)?.master?.code || b.name, undefined, { numeric: true },
      ) || a.id - b.id);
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
        method: 'POST', body: JSON.stringify({ revision: data.revision }),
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
  async function comparePair() {
    if (!data?.can_edit || busy || compareKeys.length !== 2) return;
    setBusy(true);
    setNotice('');
    try {
      const response = await api<SolverResult>(`${path}/solve`, tenant, {
        method: 'POST',
        body: JSON.stringify({ revision: data.revision, comparison_keys: compareKeys, include_manually_unassigned: true }),
      });
      setPairComparison(response.comparison);
    } catch (cause) {
      setNotice(errorMessage(cause));
      if (cause instanceof ApiError && cause.status === 409) await draft.refetch();
    } finally {
      setBusy(false);
    }
  }
  async function saveAppointment(fields: AppointmentFields) {
    if (!selectedRow || !selectedStore || !data?.can_edit_appointments || busy || selectedBookings.length > 1) return;
    setBusy(true);
    setNotice('');
    const booking = selectedBookings[0];
    const minutes = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
    try {
      await api(`/operations/bookings${booking ? `/${booking.id}` : ''}`, tenant, {
        method: booking ? 'PUT' : 'POST',
        body: JSON.stringify({ day, destination_id: selectedStore.id, shipment_key: selectedRow.key,
          reference: fields.reference.trim(), notes: fields.notes ?? '', revision: booking?.revision,
          window: { start: minutes(fields.start), end: minutes(fields.end) } }),
      });
      setAppointmentOpen(false);
      setPreview(undefined);
      await Promise.all([draft.refetch(), bookingQuery.refetch()]);
    } catch (cause) {
      setNotice(errorMessage(cause));
      if (cause instanceof ApiError && cause.status === 409) await bookingQuery.refetch();
    } finally {
      setBusy(false);
    }
  }
  function openVehicleConfirmation(vehicleId: number, action: 'confirm' | 'undo' = 'confirm') {
    setNotice('');
    setAcceptLot(false);
    setExportVehicleId(vehicleId);
    setDetailVehicleId(undefined);
    setOperation(action);
  }

  function rememberPlacement(shipmentId: string, vehicleId: number | null, minute?: number) {
    const next = { ...placements };
    if (vehicleId !== null && minute !== undefined) next[shipmentId] = { vehicleId, minute };
    else delete next[shipmentId];
    setPlacements(next);
    try { localStorage.setItem(placementKey, JSON.stringify(next)); } catch { /* Storage may be unavailable. */ }
  }

  async function move(shipmentId: string, vehicleId: number | null, minute?: number) {
    if (!data?.can_edit || busy || shippedKeys.has(shipmentId) || (vehicleId !== null && shippedVehicles.has(vehicleId))) return;
    if (vehicleId !== null && vehicleId === data.assignments[shipmentId] && minute !== undefined) {
      rememberPlacement(shipmentId, vehicleId, minute);
      return;
    }
    setBusy(true);
    setNotice('');
    setPreview(undefined);
    try {
      await api(path, tenant, {
        method: 'PUT',
        body: JSON.stringify({ shipment_id: shipmentId, vehicle_id: vehicleId, revision: data.revision }),
      });
      rememberPlacement(shipmentId, vehicleId, minute);
      const refreshed = await draft.refetch();
      const affected = new Set([vehicleId, data.assignments[shipmentId]]);
      const messages = refreshed.data?.route_evaluation?.routes.filter(route => affected.has(route.vehicle_id))
        .flatMap(route => {
          const vehicle = data.vehicles.find(row => row.id === route.vehicle_id)?.name ?? route.vehicle_id;
          const issues = [
            route.violations?.overLoad && (language === 'ja' ? '積載超過' : 'Vượt tải'),
            route.violations?.late && (language === 'ja' ? '納品遅延' : 'Giao muộn dự kiến'),
            route.violations?.overTime && (language === 'ja' ? '帰着遅延' : 'Về kho muộn dự kiến'),
          ].filter(Boolean);
          return issues.length ? [`${vehicle} · ${issues.join(' · ')}`] : [];
        });
      if (messages?.length) notifications.warning({
        message: language === 'ja' ? '配車の警告' : 'Cảnh báo điều xe',
        description: messages.map(message => <div key={message}>{message}</div>),
      });
    } catch (cause) {
      setNotice(errorMessage(cause));
      if (cause instanceof ApiError && cause.status === 409) await draft.refetch();
    } finally {
      setBusy(false);
    }
  }
  async function createVehicle() {
    if (!data?.can_create_vehicle || busy) return;
    const values = await vehicleForm.validateFields().catch(() => undefined);
    if (!values) return;
    setBusy(true);
    setVehicleError('');
    try {
      await api('/masters/vehicle', tenant, { method: 'POST', body: JSON.stringify({
        code: values.code.trim(), name: values.name.trim(), active: true,
        attributes: { driver: values.driver?.trim() || undefined, company: values.company?.trim() || undefined,
          vehicle_type: values.type },
      }) });
      setCreateVehicleOpen(false);
      await Promise.all([catalog.refetch(), draft.refetch()]);
    } catch (cause) {
      setVehicleError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  async function unloadVehicle() {
    if (unloadVehicleId === undefined || !data?.can_edit || busy || shippedVehicles.has(unloadVehicleId)) return;
    setBusy(true);
    setNotice('');
    try {
      await api(`${path}/vehicles/${unloadVehicleId}/unassign`, tenant, {
        method: 'POST', body: JSON.stringify({ revision: data.revision }),
      });
      const next = Object.fromEntries(Object.entries(placements).filter(([, value]) => value.vehicleId !== unloadVehicleId));
      setPlacements(next);
      try { localStorage.setItem(placementKey, JSON.stringify(next)); } catch { /* Storage may be unavailable. */ }
      setUnloadVehicleId(undefined);
      setPreview(undefined);
      await draft.refetch();
    } catch (cause) {
      setNotice(errorMessage(cause));
      if (cause instanceof ApiError && cause.status === 409) {
        setUnloadVehicleId(undefined);
        await draft.refetch();
      }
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
    {notificationContext}
    {(notice || draft.error) && <Alert type="error" showIcon message={t(notice || errorMessage(draft.error))} />}
    {catalog.error && <Alert type="warning" showIcon message={t(errorMessage(catalog.error))}
      action={<Button size="small" onClick={() => void catalog.refetch()}>{t('Thử lại')}</Button>} />}
    <div className="toolbar">
      <Tag color={data?.confirmed ? 'green' : 'blue'}>{t(data?.confirmed ? 'Đã xác nhận xuất hàng' : 'Bản nháp')}</Tag>
      {data?.can_manage_shipment && <LearningPanel tenant={tenant} />}
      {data?.can_edit && <ShadowPanel key={`${tenant}/${day}`} tenant={tenant} day={day} revision={data.revision} />}
      {data && <span>{t("Chưa phân xe")} {t('{count} lô', { count: data.shipments.filter(row => !data.assignments[row.key] && !external.has(row.key)).length })}</span>}
      {data?.can_edit && <Button onClick={() => void solve(false)} loading={busy}>{t('Xem trước điều xe tự động')}</Button>}
      {data?.can_edit && <Button disabled={busy || data.shipments.length < 2} onClick={() => {
        setCompareKeys([]); setPairComparison(undefined); setComparePickerOpen(false); setCompareOpen(true);
      }}>{language === 'ja' ? '同載を比較' : 'So sánh ghép xe'}</Button>}
      {data?.can_create_vehicle && <Button disabled={busy} onClick={() => {
        vehicleForm.resetFields(); setVehicleError(''); setCreateVehicleOpen(true);
      }}>{t('Thêm xe')}</Button>}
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
    <BusinessDialog open={compareOpen} title={language === 'ja' ? '同載を比較' : 'So sánh ghép xe'}
      busy={busy} okButtonProps={{ disabled: compareKeys.length !== 2 }}
      okText={language === 'ja' ? '比較する' : 'So sánh'} cancelText={t('Đóng')}
      onOk={() => void comparePair()} onCancel={() => setCompareOpen(false)}>
      {notice && <Alert type="error" message={t(notice)} />}
      <p>{language === 'ja' ? '選んだ2件だけを対象に走行距離を試算します。' :
        'Ước tính quãng đường riêng cho hai lô hàng được chọn.'}</p>
      <Select mode="multiple" maxCount={2} style={{ width: '100%' }} value={compareKeys}
        aria-label={language === 'ja' ? '貨物を2件選択' : 'Chọn hai lô hàng'}
        placeholder={language === 'ja' ? '貨物を2件選択' : 'Chọn hai lô hàng'}
        optionFilterProp="label" disabled={busy}
        open={comparePickerOpen} onOpenChange={setComparePickerOpen}
        onChange={keys => {
          setCompareKeys(keys);
          setPairComparison(undefined);
          if (keys.length === 2) setComparePickerOpen(false);
        }}
        options={data?.shipments.filter(row => !shippedKeys.has(row.key)).map(row => ({
          value: row.key, label: `${row.store_name} · #${row.key}`,
        }))} />
      {pairComparison && <dl className="operation-detail">
        {(['combined', 'separate'] as const).map(key => {
          const option = pairComparison[key];
          return <Fragment key={key}>
            <dt>{key === 'combined' ? (language === 'ja' ? '同じ車両' : 'Cùng một xe') : (language === 'ja' ? '別の車両' : 'Hai xe riêng')}</dt>
            <dd>{option ? `${display(option.distance_km)} km · ${option.vehicle_ids.map(id =>
              data?.vehicles.find(vehicle => vehicle.id === id)?.name ?? id).join(', ')}`
              : (language === 'ja' ? '実行可能な車両なし' : 'Không có phương án khả thi')}</dd>
          </Fragment>;
        })}
        {pairComparison.combined && pairComparison.separate && <>
          <dt>{language === 'ja' ? '距離差（別車両 − 同載）' : 'Chênh lệch (hai xe − ghép xe)'}</dt>
          <dd>{display(pairComparison.separate.distance_km - pairComparison.combined.distance_km)} km</dd>
        </>}
      </dl>}
    </BusinessDialog>
    <BusinessDialog open={createVehicleOpen} title={t('Thêm xe')} okText={t('Lưu')}
      confirmLoading={busy} onOk={() => void createVehicle()} onCancel={() => setCreateVehicleOpen(false)}>
      {vehicleError && <Alert type="error" message={t(vehicleError)} />}
      <Form form={vehicleForm} layout="vertical">
        <Form.Item name="code" label={t('Mã')} rules={[{ required: true, whitespace: true }]}><Input maxLength={80} /></Form.Item>
        <Form.Item name="name" label={t('Tên')} rules={[{ required: true, whitespace: true }]}><Input maxLength={160} /></Form.Item>
        <Form.Item name="driver" label={t('Tài xế')}><Input /></Form.Item>
        <Form.Item name="company" label={language === 'ja' ? '会社' : 'Công ty'}><Input /></Form.Item>
        <Form.Item name="type" label={t('Loại xe')} rules={[{ required: true }]}>
          <Select options={catalog.data?.types.map(type => ({ value: type.code, label: type.name }))} />
        </Form.Item>
      </Form>
    </BusinessDialog>
    <BusinessDialog open={unloadVehicleId !== undefined} title={language === 'ja' ? '積荷の割当解除' : 'Gỡ toàn bộ hàng khỏi xe'}
      okText={language === 'ja' ? '割当解除' : 'Gỡ hàng'} confirmLoading={busy} okButtonProps={{ danger: true }}
      onOk={() => void unloadVehicle()} onCancel={() => { if (!busy) setUnloadVehicleId(undefined); }}>
      <p><strong>{data?.vehicles.find(vehicle => vehicle.id === unloadVehicleId)?.name}</strong></p>
      <p>{language === 'ja' ? 'この車両の貨物はすべて未配車に戻ります。' : 'Toàn bộ hàng trên xe này sẽ trở về mục Chưa phân xe.'}</p>
    </BusinessDialog>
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
    {data && view === 'board' && <div className="dispatch-daily-grid dispatch-operational-board">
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
          {index === 0 && <div className="dispatch-time-header"><strong>{language === 'ja' ? '車両' : 'Phương tiện'} · JST</strong>{hours.map(hour => <span key={hour} data-dispatch-hour={hour}>{hourLabel(hour)}</span>)}</div>}
          {group.map(vehicle => {
        const shipments = data.shipments.filter(row => !external.has(row.key) && (data.assignments[row.key] ?? 0) === vehicle.id);
        const manualOrder = data.manual_orders?.[vehicle.id];
        const route = data.solver_result?.stale ? undefined : data.solver_result?.routes.find(item => item.vehicle_id === vehicle.id);
        const timings = route && hasCurrentTiming(route, manualOrder) ? route : undefined;
        const sequence = new Map(orderedStopKeys(route, manualOrder).map((key, index) => [key, index]));
        const ordered = shipments.sort(!vehicle.id ? compareBacklog :
          (a, b) => (sequence.get(a.key) ?? Infinity) - (sequence.get(b.key) ?? Infinity));
        const visibleShipments = ordered.filter(row => matchingKeys.has(row.key));
        const regions = new Map<string, Shipment[]>();
        if (!vehicle.id) for (const row of visibleShipments) {
          const region = regionOf(row);
          const rows = regions.get(region) ?? [];
          rows.push(row);
          regions.set(region, rows);
        }
        const regionId = (region: string) => `dispatch-region-${encodeURIComponent(region)}`;
        const canOrder = vehicle.id !== 0 && data.can_edit && !shippedVehicles.has(vehicle.id);
        function dropHour(lane: Element | null, x: number) {
          const cargo = lane?.querySelector('.dispatch-lane-cargo')?.getBoundingClientRect();
          if (!cargo || cargo.width <= 0 || x < cargo.left || x >= cargo.right) return undefined;
          return Math.floor((x - cargo.left) / (cargo.width / hours.length));
        }
        function displayedHour(row: Shipment) {
          const placement = placements[row.key];
          if (placement?.vehicleId === vehicle.id) return hourOf(placement.minute);
          const { start, end } = deliveryWindow(row);
          return hourOf(start ?? timings?.stops.find(stop => stop.key === row.key)?.arrival_minute ?? end);
        }
        function reorder(key: string, end: number) {
          const keys = ordered.map(row => row.key);
          const start = keys.indexOf(key);
          if (start < 0 || end < 0 || end >= keys.length || start === end) return;
          keys.splice(start, 1);
          keys.splice(end, 0, key);
          void saveOrder(vehicle.id, keys);
        }
        const load = loads.get(vehicle.id);
        const category = load?.attrs.fleet_category;
        const typeName = load?.type?.name || String(load?.attrs.vehicle_type ?? '');
        const size = typeName.match(/(?:^|[^\d.])(10|4|2)\s*(?:t|トン|tấn)(?![a-z])/iu)?.[1];
        const capacity = Number(load?.attrs.cap_kg);
        const sizeLabel = size ? `${size}T` : typeName || (capacity > 0 ? `${display(capacity / 1000)}T` : '');
        return <section key={vehicle.id} className={`dispatch-vehicle-row${hoverLane === vehicle.id ? ' is-drop-target' : ''}`} aria-label={vehicle.name}
          onDragOver={event => {
            if (!activeDrag || !data.can_edit || busy || shippedVehicles.has(vehicle.id) ||
                (!vehicle.id && !data.assignments[activeDrag])) return;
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
            if (shipment && shipment === activeDrag) {
              if (!vehicle.id) {
                if (data.assignments[shipment]) void move(shipment, null);
              } else {
                const hour = dropHour(event.currentTarget, event.clientX);
                if (hour !== undefined && hour < 24) void move(shipment, vehicle.id, hour * 60);
              }
            }
          }}>
          {vehicle.id !== 0 && <div className="dispatch-vehicle-label dispatch-vehicle-compact">
            <div className="dispatch-vehicle-heading"><Button type="link" className="dispatch-vehicle-detail-link" title={vehicle.name}
              onClick={() => setDetailVehicleId(vehicle.id)}><CarOutlined /> {load?.master?.code || vehicle.name.split('|')[0].trim()}</Button>
            <Popover trigger="click" placement="rightTop" content={<div className="dispatch-vehicle-tools">
            {shippedVehicles.has(vehicle.id) && <Tag color="green">{t('Đã xác nhận xuất hàng')}</Tag>}
            {typeof category === 'string' && category in fleetLabels && <Tag color="blue">{t(fleetLabels[category as keyof typeof fleetLabels])}</Tag>}
            <small>{t('{count} lô', { count: load?.rows.length ?? 0 })} · {display(load?.weight)} / {display(Number(load?.attrs.cap_kg ?? NaN))} kg</small>
            <small>Saisu {display(load?.saisu)} / {display(Number(load?.attrs.cap_saisu ?? NaN))}{timings ? ` · ${number.format(timings.distance_km)} km` : ''}</small>
            {data.can_edit && !shippedVehicles.has(vehicle.id) && <Select<string> className="dispatch-add-cargo" showSearch optionFilterProp="label"
              aria-label={`${t('Thêm hàng hóa')} · ${vehicle.name}`} placeholder={`+ ${t('Thêm hàng hóa')}`}
              value={undefined} disabled={busy || unassignedCount === 0}
              options={data.shipments.filter(row => !data.assignments[row.key] && !external.has(row.key))
                .map(row => ({ value: row.key, label: `${row.key} · ${row.store_name}` }))}
              onChange={key => void move(key, vehicle.id)} />}
            </div>}><Button type="text" size="small" className="dispatch-vehicle-menu" aria-label={`${t('Xe')} ${vehicle.name}`}>⋯</Button></Popover></div>
            <small className="dispatch-vehicle-subtitle" title={[load?.attrs.driver, load?.type?.name].filter(Boolean).join(' · ')}>
              {[vehicle.name.includes('|') ? vehicle.name.split('|').slice(1).join('|').trim() : vehicle.name === load?.master?.code ? '' : vehicle.name,
                String(load?.attrs.driver || '')].filter(Boolean).join(' · ') || '—'}
            </small>
            <div className="dispatch-vehicle-badges">
              <span className="dispatch-vehicle-badge">{t('{count} lô', { count: load?.rows.length ?? 0 })}</span>
              {sizeLabel && <span className="dispatch-vehicle-badge" data-size={sizeLabel} title={typeName || sizeLabel}>{sizeLabel}</span>}
              {category === 'SPOT' && <span className="dispatch-vehicle-badge is-rental">{language === 'ja' ? '傭車' : 'Xe thuê'}</span>}
              {category === 'LINKER' && <span className="dispatch-vehicle-badge is-extra">{language === 'ja' ? '増車' : 'Xe bổ sung'}</span>}
              {shippedVehicles.has(vehicle.id) ? <Space size={4} className="dispatch-shipment-actions">
                {data.can_manage_shipment && !data.confirmed && <Button size="small" danger disabled={busy}
                  onClick={() => openVehicleConfirmation(vehicle.id, 'undo')}>{language === 'ja' ? '取消' : 'Hoàn tác'}</Button>}
                <DocumentPanel tenant={tenant} day={day} vehicles={data.vehicles} fixedVehicleId={vehicle.id} compact />
              </Space> : data.can_edit && <Space size={4} className="dispatch-shipment-actions">
                {data.can_confirm_shipment && <Button size="small" type="primary"
                  disabled={busy || !load?.rows.length} onClick={() => openVehicleConfirmation(vehicle.id)}>{t('Xuất hàng')}</Button>}
                <Button size="small" danger disabled={busy || !load?.rows.length} onClick={() => setUnloadVehicleId(vehicle.id)}>
                  {language === 'ja' ? '割当解除' : 'Gỡ hàng'}
                </Button>
              </Space>}
            </div>
            {'no_limit' in vehicle && vehicle.no_limit ? <small>
              {language === 'ja' ? '積載制限なし' : 'Không giới hạn tải'} · {display(load?.weight)} kg · Saisu {display(load?.saisu)}
              {' · '}{language === 'ja' ? '換算' : 'Quy đổi'} {display(load?.saisu === undefined ? undefined : load.saisu / 1.72)}
            </small> : <div className="dispatch-dual-capacity">{([
              { label: language === 'ja' ? '積載重量' : 'Khối lượng', value: load?.weight, capacity: load?.attrs.cap_kg, color: '#1ba36f' },
              { label: 'Saisu', value: load?.saisu, capacity: load?.attrs.cap_saisu, color: '#2d68ff' },
            ]).map(metric => {
              const percent = capacityUtilization(metric.value, metric.capacity);
              const band = capacityBand(percent);
              return <div className="dispatch-vehicle-load" key={metric.label}>
                <div className="dispatch-vehicle-load-caption"><span>{metric.label}</span>
                  <small>{display(metric.value)} / {display(Number(metric.capacity ?? NaN))}</small></div>
                <Progress size="small" percent={Math.min(100, percent ?? 0)}
                  format={() => `${display(percent)}${percent === undefined ? '' : '%'}`}
                  status={band === 'overload' ? 'exception' : 'normal'}
                  strokeColor={band === 'overload' ? '#cf2525' : band === 'full' ? '#c56b00' :
                    band === 'warning' ? '#d4a017' : metric.color} />
              </div>;
            })}
              <small>{language === 'ja' ? '換算' : 'Quy đổi'} {display(load?.saisu === undefined ? undefined : load.saisu / 1.72)}
                {' / '}{display(Number(load?.attrs.cap_saisu ?? NaN) / 1.72)}</small>
            </div>}
          </div>}
          <div className="dispatch-lane-cargo">
          {vehicle.id !== 0 && ordered.length === 0 && <div className="dispatch-empty-vehicle-hint">
            {language === 'ja' ? '+ 貨物をドラッグして配車' : '+ Kéo đơn hàng vào để phân xe'}
          </div>}
          {vehicle.id === 0 && visibleShipments.length === 0 && <p className="dispatch-backlog-empty">
            {unassignedCount === 0
              ? (language === 'ja' ? '未配車の貨物はありません。' : 'Mọi lô hàng đều đã được phân tuyến.')
              : (language === 'ja' ? '条件に合う貨物はありません。' : 'Không có đơn chưa phân xe khớp bộ lọc.')}
          </p>}
          {manualOrder && <div className="dispatch-order-status">
            <Tag color="blue">{t('Thứ tự thủ công')}</Tag>
            {canOrder && <Button size="small" disabled={busy} onClick={() => void saveOrder(vehicle.id, [])}>{t('Về thứ tự tự động')}</Button>}
          </div>}
          {!vehicle.id && regions.size > 1 && <Select size="small"
            aria-label={language === 'ja' ? '地域へ移動' : 'Đến khu vực'}
            placeholder={language === 'ja' ? '地域へ移動' : 'Đến khu vực'}
            options={[...regions.keys()].map(region => ({ value: region, label: region || (language === 'ja' ? '地域未設定' : 'Chưa xác định khu vực') }))}
            onChange={region => document.getElementById(regionId(region))?.scrollIntoView({ block: 'nearest' })} />}
          {!vehicle.id && visibleShipments.length > 1 && <Select size="small"
            aria-label={language === 'ja' ? '未配車の並べ替え' : 'Sắp xếp lô chưa phân xe'}
            value={backlogSort} onChange={setBacklogSort} options={[
              { value: 'time', label: language === 'ja' ? '納品時間順' : 'Giờ giao' },
              { value: 'weight', label: language === 'ja' ? '重量順' : 'Khối lượng giảm dần' },
              { value: 'quantity', label: language === 'ja' ? '数量順' : 'Số lượng giảm dần' },
              { value: 'kanzan', label: language === 'ja' ? '換算順' : 'Quy đổi giảm dần' },
              { value: 'distance', label: language === 'ja' ? '距離順' : 'Khoảng cách tăng dần' },
            ]} />}
          <ul>{visibleShipments.map(row => {
            const index = ordered.indexOf(row);
            const { start, end } = deliveryWindow(row);
            const placement = placements[row.key]?.vehicleId === vehicle.id ? placements[row.key].minute : undefined;
            const shipped = shippedKeys.has(row.key);
            const deadline = end ?? (start === undefined ? Infinity : (hourOf(start) + 1) * 60);
            const overdue = vehicle.id !== 0 && !shipped && (elapsed >= 1440 || elapsed >= deadline);
            const delivery = start !== undefined && end !== undefined ? `${displayMinute(start)} – ${displayMinute(end)}`
              : displayMinute(start ?? end) || hourLabel(24);
            const region = !vehicle.id ? regionOf(row) : '';
            const regionRows = regions.get(region);
            return <Fragment key={row.key}>
            {regionRows?.[0]?.key === row.key && <li id={regionId(region)}
              className="dispatch-region-heading" style={{ gridColumn: '1 / -1' }}>
              <strong>{region || (language === 'ja' ? '地域未設定' : 'Chưa xác định khu vực')}</strong>
              <span>{t('{count} lô', { count: regionRows.length })} · {t('Số lượng')} {display(sum(regionRows, 'quantity'))}
                {' · '}{display(sum(regionRows, 'weight'))} kg · Saisu {display(sum(regionRows, 'saisu'))}
                {sum(regionRows, 'kanzan') !== undefined && <> · {language === 'ja' ? '換算' : 'Quy đổi'} {display(sum(regionRows, 'kanzan'))}</>}
              </span>
            </li>}
            <li draggable={data.can_edit && !busy && !shippedKeys.has(row.key)}
            onDrop={event => {
              const shipment = event.dataTransfer.getData(shipmentDragType);
              if (!canOrder || busy || !shipment || shipment !== activeDrag ||
                data.assignments[shipment] !== vehicle.id) return;
              const source = shipments.find(item => item.key === shipment);
              const hour = dropHour(event.currentTarget.closest('.dispatch-vehicle-row'), event.clientX);
              if (!source || hour === undefined || hour !== displayedHour(source) || hour !== displayedHour(row)) return;
              event.preventDefault();
              event.stopPropagation();
              setHoverLane(undefined);
              setActiveDrag(undefined);
              reorder(shipment, index);
            }}
            style={vehicle.id ? { gridColumn: shipmentColumns(start, end, timings?.stops.find(stop => stop.key === row.key)?.arrival_minute,
              placement) } : undefined}
            className={`${activeDrag === row.key ? 'is-dragging' : ''}${shipped ? ' is-shipped' : ''}${overdue ? ' is-overdue' : ''}${selected === row.key ? ' is-selected' : ''}`}
            onDragEnd={event => {
              setHoverLane(undefined);
              setActiveDrag(undefined);
              const board = event.currentTarget.closest('.dispatch-fleet-panel')?.getBoundingClientRect();
              const { clientX: x, clientY: y } = event;
              if (board && event.dataTransfer.dropEffect === 'none' && (x || y) &&
                  (x < board.left || x >= board.right || y < board.top || y >= board.bottom)) {
                void move(row.key, null);
              }
            }}
            onDragStart={event => {
              if (!data.can_edit || busy) { event.preventDefault(); return; }
              event.stopPropagation();
              event.dataTransfer.effectAllowed = 'move';
              event.dataTransfer.setData(shipmentDragType, row.key);
              setShipmentDragImage(event.dataTransfer, row);
              setActiveDrag(row.key);
            }}><button type="button" onClick={() => setSelected(row.key)}>
              {vehicle.id === 0 ? <>
                <small className="dispatch-backlog-meta dispatch-order-id"><span>#{row.key}</span><span aria-hidden="true">⠿</span></small>
                <strong className="dispatch-backlog-name" title={row.store_name}>{row.store_name}</strong>
                <small className="dispatch-backlog-meta" title={[row.owner, regionOf(row)].filter(Boolean).join(' · ')}>{[row.owner, regionOf(row)].filter(Boolean).join(' · ')}</small>
                <span className="dispatch-backlog-footer">
                  <span className="dispatch-backlog-time" aria-label={`${language === 'ja' ? '納品時間' : 'Giờ giao'}: ${delivery}`}><ClockCircleOutlined /> {delivery}</span>
                  <span>{row.weight ?? '—'} kg · Saisu {row.saisu ?? '—'}</span>
                </span>
              </> : <>
                <strong className="dispatch-compact-cargo-name" title={row.store_name}>{row.store_name}</strong>
                <small>{row.weight ?? '—'} kg · Saisu {row.saisu ?? '—'}</small>
                {placement !== undefined && <small>{language === 'ja' ? '配車予定' : 'Giờ xếp'} {displayMinute(placement)}</small>}
                <small title={`#${row.key} · ${delivery}`}>{delivery} · #{row.key}
                  {routeStops.get(row.key)?.shared_window && (language === 'ja' ? ' · 同一住所・近接' : ' · Cùng địa chỉ hoặc gần nhau')}
                </small>
                {shipped && <small>{t('Đã xác nhận xuất hàng')}</small>}
                {overdue && <small className="dispatch-overdue-label">{language === 'ja' ? '納品期限超過' : 'Quá giờ giao'}</small>}
              </>}
            </button>
            {canOrder && ordered.length > 1 && <Space className="dispatch-stop-order">
              <Button size="small" icon={<ArrowUpOutlined />} aria-label={`${t('Chuyển lên')}: ${row.store_name}`}
                disabled={busy || index === 0} onClick={() => reorder(row.key, index - 1)} />
              <Button size="small" icon={<ArrowDownOutlined />} aria-label={`${t('Chuyển xuống')}: ${row.store_name}`}
                disabled={busy || index === ordered.length - 1} onClick={() => reorder(row.key, index + 1)} />
            </Space>}</li></Fragment>;
          })}</ul>
          </div>
        </section>;
      })}</div>
      </section>)}
    </div>}
    {view === 'table' && <Table size="small" rowKey="key"
      dataSource={statusFilter === 'unassigned' ? tableRows.sort(compareBacklog) : tableRows}
      loading={draft.isFetching} scroll={{ x: 580 }}
      pagination={{ pageSize: 20 }} columns={[
        { title: t('Chủ hàng'), dataIndex: 'owner', filters: [...new Set(data?.shipments.map(row => row.owner))].map(owner => ({ text: owner, value: owner })),
          onFilter: (value, row) => row.owner === value },
        { title: t('Điểm giao'), dataIndex: 'store_name' }, { title: t('Số lượng'), dataIndex: 'quantity', align: 'right' },
        { title: t('Khu vực'), render: (_, row) => regionOf(row) || '—' },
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
        <h3>{language === 'ja' ? 'この車両のルート' : 'Tuyến đường của xe'}</h3>
        {detailRoute && detailResult ? <>
          <Space wrap>
            {detailRoute.violations?.overLoad && <Tag color="orange">{language === 'ja' ? '積載超過' : 'Vượt tải'}</Tag>}
            {!!detailRoute.violations?.late && <Tag color="red">{language === 'ja' ? '納品遅延' : 'Giao muộn dự kiến'}</Tag>}
            {detailRoute.violations?.overTime && <Tag color="red">{language === 'ja' ? '帰着遅延' : 'Về kho muộn dự kiến'}</Tag>}
          </Space>
          <RouteInspection key={detailVehicle.id} data={data}
            result={{ elapsed_ms: 0, ...detailResult, routes: [detailRoute],
              points: detailResult.points?.filter(point => detailStops.has(point.key)) }} />
        </> :
          detailShipments.length ? <>
            {detailPoints.length > 0 && <DispatchMap depot={savedResult?.depot} points={detailPoints}
              routes={[{ vehicle_id: detailVehicle.id, feasible: true, stops: detailShipments }]}
              vehicles={[detailVehicle]} labels={new Map(detailShipments.map(row => [row.key, row.store_name]))}
              vehicle={detailVehicle.id} selected={selected} onVehicle={() => {}} onSelect={setSelected} />}
            <Alert type="info" message={language === 'ja' ? '配車表の予定順です。到着時刻と地図を表示するにはルート計算が必要です。' :
              'Đây là thứ tự theo kế hoạch trên bảng xe. Tính tuyến để xem giờ đến dự kiến.'} />
            {detailPoints.length < detailShipments.length && <Alert type="warning" message={language === 'ja'
              ? '座標が未登録の納品先は地図に表示されません。' : 'Các điểm giao thiếu tọa độ không hiện trên bản đồ.'} />}
            <Table size="small" rowKey="key" pagination={false} dataSource={detailShipments} columns={[
              { title: t('Thứ tự giao'), render: (_, _row, index) => index + 1 },
              { title: t('Điểm giao'), dataIndex: 'store_name' },
              { title: language === 'ja' ? '配車予定' : 'Giờ xếp', render: (_, row) => displayMinute(row.planned) },
              { title: language === 'ja' ? '納品時間' : 'Khung giờ giao', render: (_, row) =>
                row.start !== undefined && row.end !== undefined
                  ? `${displayMinute(row.start)} – ${displayMinute(row.end)}` : displayMinute(row.start ?? row.end) },
            ]} />
          </> : <Alert type="info" message={language === 'ja' ? 'この車両に割り当てられた貨物はありません。' : 'Xe này chưa có đơn được phân.'} />}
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
        {data?.can_edit_appointments && selectedStore && !shippedKeys.has(selectedRow.key) && <Button
          disabled={busy || !bookingQuery.data || selectedBookings.length > 1}
          onClick={() => {
            const booking = selectedBookings[0];
            const window = booking?.window ?? deliveryWindow(selectedRow);
            setNotice('');
            appointmentForm.setFieldsValue({ reference: booking?.reference ?? '', notes: booking?.notes ?? '',
              start: displayMinute(window.start), end: displayMinute(window.end) });
            setAppointmentOpen(true);
          }}>
          {language === 'ja' ? '当日の納品予約' : 'Khung giờ hẹn trong ngày'}
        </Button>}
      </Space>}
    </DetailDrawer>
    <BusinessDialog open={appointmentOpen} title={language === 'ja' ? '当日の納品予約' : 'Khung giờ hẹn trong ngày'}
      zIndex={1100} forceRender busy={busy} okText={t('Lưu')} onOk={() => appointmentForm.submit()}
      onCancel={() => setAppointmentOpen(false)}>
      {notice && <Alert type="error" message={t(notice)} />}
      <Form form={appointmentForm} layout="vertical" onFinish={saveAppointment} disabled={busy}>
        <Form.Item name="reference" label={t('Mã đặt hẹn')} rules={[{ required: true, whitespace: true }]}>
          <Input maxLength={80} />
        </Form.Item>
        <Space>
          <Form.Item name="start" label={language === 'ja' ? '開始時刻' : 'Giờ bắt đầu'} rules={[{ required: true }]}>
            <Input type="time" />
          </Form.Item>
          <Form.Item name="end" label={language === 'ja' ? '終了時刻' : 'Giờ kết thúc'} rules={[{ required: true }]}>
            <Input type="time" />
          </Form.Item>
        </Space>
        <Form.Item name="notes" label={t('Ghi chú')}><Input.TextArea maxLength={500} /></Form.Item>
      </Form>
    </BusinessDialog>
  </>;
}
