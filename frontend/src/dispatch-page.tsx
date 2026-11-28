import { useLanguage } from './localization';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Checkbox, Input, Select, Space, Table, Tag } from 'antd';
import { useState } from 'react';
import { api, ApiError, errorMessage } from './api';
import { DispatchMap } from './dispatch-map';
import { LearningPanel } from './learning-panel';
import { ShadowPanel } from './shadow-panel';
import { DocumentPanel } from './document-panel';
import { BusinessDialog, DetailDrawer, Surface } from './design-system';

type Shipment = { key: string; owner: string; store_name: string; store_code: string; product_code: string;
  lot: string; quantity: string; weight: string | null };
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
  revision: number; assignments: Record<string, number>; can_edit: boolean;
  confirmed: boolean; can_manage_shipment: boolean;
  shipments: Shipment[]; vehicles: { id: number; name: string }[];
  solver_result: SolverResult | null;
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
    enabled: Boolean(day && data?.can_manage_shipment && rows.length),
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
      route.stops.forEach((stop, index) => routeOrder.set(stop.key, { vehicle: route.vehicle_id, sequence: index + 1 }));
    }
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
              dataSource={shipments} pagination={false} scroll={{ x: 900 }} />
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

export function DispatchPage({ tenant, day }: { tenant: string; day: string }) {
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<SolverResult>();
  const [operation, setOperation] = useState<'confirm' | 'undo'>();
  const [acceptLot, setAcceptLot] = useState(false);
  const [search, setSearch] = useState('');
  const [ownerFilter, setOwnerFilter] = useState<string>();
  const [vehicleFilter, setVehicleFilter] = useState<number>();
  const [activeDrag, setActiveDrag] = useState<string>();
  const [hoverLane, setHoverLane] = useState<number>();
  const [routeOpen, setRouteOpen] = useState(true);
  const path = `/dispatch/${day}`;
  const { t } = useLanguage();
  const draft = useDispatch(tenant, day);
  const data = draft.data;
  const result = preview ?? data?.solver_result;
  const external = new Map(data?.external_assignments.map(assignment => [assignment.key, assignment]));
  const matching = (data?.shipments ?? []).filter(row => (!ownerFilter || row.owner === ownerFilter) &&
    [row.store_name, row.key].some(value => value.toLowerCase().includes(search.trim().toLowerCase())));
  const tableRows = matching.filter(row => vehicleFilter === undefined || (
    !external.has(row.key) && (data?.assignments[row.key] ?? 0) === vehicleFilter
  ));
  async function changeShipment() {
    if (!operation || !data || busy) return;
    setBusy(true);
    setNotice('');
    try {
      await api(`/shipments/${day}/${operation}`, tenant, {
        method: 'POST', body: JSON.stringify({ revision: data.revision, accept_alternative_lot: acceptLot }),
      });
      setOperation(undefined);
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
  async function move(shipmentId: string, vehicleId: number | null) {
    if (!data?.can_edit || busy) return;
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
  return <>
    <Alert type="warning" showIcon message={t('Quy trình phát triển, chờ phê duyệt nghiệp vụ. Khoảng cách là ước tính.')} />
    {!day && <Alert type="info" message={t("Vui lòng chọn ngày giao.")} />}
    {(notice || draft.error) && <Alert type="error" showIcon message={t(notice || errorMessage(draft.error))} />}
    <div className="toolbar">
      <Tag color={data?.confirmed ? 'green' : 'blue'}>{t(data?.confirmed ? 'Đã xác nhận xuất hàng' : 'Bản nháp')}</Tag>
      {data?.can_manage_shipment && <LearningPanel tenant={tenant} />}
      {data?.can_edit && <ShadowPanel key={`${tenant}/${day}`} tenant={tenant} day={day} revision={data.revision} />}
      {data && <span>{t("Chưa phân xe")} {t('{count} lô', { count: data.shipments.filter(row => !data.assignments[row.key] && !external.has(row.key)).length })}</span>}
      {data?.can_edit && <Button onClick={() => void solve(false)} loading={busy}>{t('Xem trước điều xe tự động')}</Button>}
      {data?.can_edit && <Button type="primary" onClick={() => void solve(true)} loading={busy}>{t('Tính và lưu điều xe tự động')}</Button>}
      {data?.can_manage_shipment && Boolean(data.revision) && <Button disabled={busy}
        onClick={() => { setNotice(''); setAcceptLot(false); setOperation(data.confirmed ? 'undo' : 'confirm'); }}>
        {t(data.confirmed ? 'Hủy xác nhận xuất hàng' : 'Xác nhận xuất hàng')}
      </Button>}
    </div>
    <BusinessDialog open={Boolean(operation)} title={t(operation === 'undo' ? 'Hủy xác nhận xuất hàng' : 'Xác nhận xuất hàng')}
      okText={t('Đồng ý')} confirmLoading={busy} onOk={() => void changeShipment()}
      okButtonProps={{ danger: operation === 'undo' }}
      onCancel={() => { if (!busy) setOperation(undefined); }}>
      <p>{t('Ngày giao')} · {day}</p>
      <p>{t(operation === 'undo' ? 'Hoàn lại tồn kho và giữ lịch sử thực tích.' : 'Ghi thực tích và trừ tồn kho của các dòng đã phân bổ.')}</p>
      {operation === 'confirm' && <Checkbox checked={acceptLot} disabled={busy} onChange={event => setAcceptLot(event.target.checked)}>
        {t('Chấp nhận lô thay thế nếu thiếu lô chỉ định')}
      </Checkbox>}
      {notice && <Alert type="error" message={t(notice)} />}
    </BusinessDialog>
    {result && <Surface className="dispatch-result" title={t(preview ? 'Kết quả xem trước' : 'Kết quả đã lưu')}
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
    <div className="toolbar dispatch-filters">
      <Input allowClear aria-label={t('Tìm kiếm')} placeholder={t('Điểm giao')} value={search}
        onChange={event => setSearch(event.target.value)} />
      <Select allowClear aria-label={t('Chủ hàng')} placeholder={t('Chủ hàng')} value={ownerFilter} onChange={setOwnerFilter}
        options={[...new Set(data?.shipments.map(row => row.owner))].map(owner => ({ value: owner, label: owner }))} />
      <Select allowClear aria-label={t('Xe')} placeholder={t('Xe')} value={vehicleFilter} onChange={setVehicleFilter}
        options={[{ value: 0, label: t('Chưa phân xe') }, ...(data?.vehicles ?? []).map(vehicle => ({ value: vehicle.id, label: vehicle.name }))]} />
    </div>
    {data && <div className="dispatch-board-layout" role="region" tabIndex={0} aria-label={t("Bản nháp theo xe")}>
      {[{ id: 0, name: t('Chưa phân xe') }, ...data.vehicles].filter(vehicle =>
        vehicle.id === 0 || vehicleFilter === undefined || vehicle.id === vehicleFilter
      ).map(vehicle => {
        const shipments = matching.filter(row => !external.has(row.key) && (data.assignments[row.key] ?? 0) === vehicle.id);
        return <section key={vehicle.id} className={`vehicle-lane${hoverLane === vehicle.id ? ' vehicle-lane-drop' : ''}`} aria-label={vehicle.name}
          onDragOver={event => { if (activeDrag && data.can_edit && !busy) { event.preventDefault(); setHoverLane(vehicle.id); } }}
          onDragLeave={event => { if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setHoverLane(undefined); }}
          onDrop={event => {
            event.preventDefault();
            const shipment = event.dataTransfer.getData('application/x-lac-shipment');
            setHoverLane(undefined);
            setActiveDrag(undefined);
            if (data.shipments.some(row => row.key === shipment)) void move(shipment, vehicle.id || null);
          }}>
          <h2>{vehicle.name} <Tag>{t('{count} lô', { count: shipments.length })}</Tag></h2>
          <ul>{shipments.map(row => <li key={row.key} draggable={data.can_edit && !busy}
            onDragEnd={() => { setHoverLane(undefined); setActiveDrag(undefined); }}
            onDragStart={event => {
              event.dataTransfer.effectAllowed = 'move';
              event.dataTransfer.setData('application/x-lac-shipment', row.key);
              setActiveDrag(row.key);
            }}>{row.store_name}</li>)}</ul>
        </section>;
      })}
    </div>}
    <Table size="small" rowKey="key" dataSource={tableRows} loading={draft.isFetching} scroll={{ x: 580 }}
      pagination={{ pageSize: 20 }} columns={[
        { title: t('Chủ hàng'), dataIndex: 'owner', filters: [...new Set(data?.shipments.map(row => row.owner))].map(owner => ({ text: owner, value: owner })),
          onFilter: (value, row) => row.owner === value },
        { title: t('Điểm giao'), dataIndex: 'store_name' }, { title: t('Số lượng'), dataIndex: 'quantity', align: 'right' },
        { title: t('Khối lượng (kg)'), dataIndex: 'weight', align: 'right', render: (weight: string | null) => weight ?? '—' },
        { title: t('Phân tuyến ngoài đội xe'), render: (_: unknown, row: Shipment) => external.get(row.key)?.target ?? '—' },
        { title: t('Xe'), render: (_: unknown, row: Shipment) => {
          const assigned = data?.assignments[row.key] ?? 0;
          const vehicles = (data?.vehicles ?? []).map(v => ({ value: v.id, label: v.name }));
          if (assigned && !vehicles.some(vehicle => vehicle.value === assigned)) {
            vehicles.push({ value: assigned, label: t('Xe không còn khả dụng') });
          }
          return <Select aria-label={t('Xe giao đến {name}', { name: row.store_name })} value={assigned} className="vehicle-select"
            disabled={!data?.can_edit || busy} options={[{ value: 0, label: t('Chưa phân xe') }, ...vehicles]}
            onChange={value => void move(row.key, value || null)} />;
        } },
      ]} />
  </>;
}
