import { useLanguage } from './localization';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Checkbox, Modal, Select, Table, Tag } from 'antd';
import { useState } from 'react';
import { api, ApiError, errorMessage } from './api';
import { DispatchMap } from './dispatch-map';
import { LearningPanel } from './learning-panel';
import { ShadowPanel } from './shadow-panel';
import { DocumentPanel } from './document-panel';

type Shipment = { key: string; owner: string; store_name: string; quantity: string; weight: string | null };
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
    stops: { key: string; arrival_minute: number }[] }[];
};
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
  return <div className="loading-sheet">
    <div className="toolbar">
      <Tag color="orange">{t("Phiếu tạm")}</Tag><span>{t("Ngày giao")} {day || '—'}</span>
      <Button disabled={!rows.length} onClick={() => window.print()}>{t("In hoặc lưu PDF")}</Button>
      <DocumentPanel tenant={tenant} day={day} vehicles={data?.vehicles ?? []} />
    </div>
    <Alert type="info" showIcon message={t('Phân bổ dự kiến từ phiếu nhập. Chưa giữ hàng hoặc trừ tồn kho.')} />
    {picking.error && <Alert type="error" showIcon message={t(errorMessage(picking.error))}
      action={<Button onClick={() => void draft.refetch().then(() => picking.refetch())}>{t('Thử lại')}</Button>} />}
    {draft.error && <Alert type="error" showIcon message={t(errorMessage(draft.error))} />}
    <Table size="small" loading={Boolean(day) && (draft.isFetching || picking.isFetching)} dataSource={rows} pagination={false} scroll={{ x: 850 }}
      columns={[
        { title: t('Xe'), render: (_: unknown, row: Shipment) => vehicleNames.get(data?.assignments[row.key] ?? 0) ?? t('Xe không còn khả dụng') },
        { title: t('Chủ hàng'), dataIndex: 'owner' }, { title: t('Điểm giao'), dataIndex: 'store_name' },
        { title: t('Số lượng'), dataIndex: 'quantity' }, { title: t('Khối lượng (kg)'), dataIndex: 'weight', render: (value: string | null) => value ?? '—' },
        { title: t('Phân bổ dự kiến'), render: (_: unknown, shipment: Shipment) => {
          const line = picksByShipment.get(shipment.key);
          if (!line) return '—';
          return <>
            <strong>{line.product_code}</strong>
            {line.picks.map((pick, index) => <div key={`${pick.receipt_id}-${index}`}>
              {pick.location} · {pick.lot} · {pick.quantity} · {t(pickingLabels[pick.mode] ?? pick.mode)}
            </div>)}
            {line.warnings.map(code => <div key={code}><Tag color="orange">{t(pickingLabels[code] ?? code)}</Tag></div>)}
            {Number(line.designated_lot_shortage) > 0 && <Tag color="orange">{t('Thiếu lô chỉ định')}: {line.designated_lot_shortage}</Tag>}
            {Number(line.shortage) > 0 && <Tag color="red">{t('Thiếu hàng')}: {line.shortage}</Tag>}
          </>;
        } },
      ]} />
  </div>;
}

export function DispatchPage({ tenant, day }: { tenant: string; day: string }) {
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<SolverResult>();
  const [operation, setOperation] = useState<'confirm' | 'undo'>();
  const [acceptLot, setAcceptLot] = useState(false);
  const path = `/dispatch/${day}`;
  const { t } = useLanguage();
  const draft = useDispatch(tenant, day);
  const data = draft.data;
  const result = preview ?? data?.solver_result;
  const external = new Map(data?.external_assignments.map(assignment => [assignment.key, assignment]));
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
    <Modal open={Boolean(operation)} title={t(operation === 'undo' ? 'Hủy xác nhận xuất hàng' : 'Xác nhận xuất hàng')}
      okText={t('Đồng ý')} confirmLoading={busy} onOk={() => void changeShipment()}
      onCancel={() => { if (!busy) setOperation(undefined); }}>
      <p>{t(operation === 'undo' ? 'Hoàn lại tồn kho và giữ lịch sử thực tích.' : 'Ghi thực tích và trừ tồn kho của các dòng đã phân bổ.')}</p>
      {operation === 'confirm' && <Checkbox checked={acceptLot} onChange={event => setAcceptLot(event.target.checked)}>
        {t('Chấp nhận lô thay thế nếu thiếu lô chỉ định')}
      </Checkbox>}
      {notice && <Alert type="error" message={t(notice)} />}
    </Modal>
    {result && <section>
      <h2>{t(preview ? 'Kết quả xem trước' : 'Kết quả đã lưu')} · {result.elapsed_ms} ms</h2>
      {result.stale && <Alert type="warning" message={t('Bản nháp đã thay đổi. Hãy tính lại tuyến.')} />}
      {result.warnings.map(warning => <div key={`${warning.key}:${warning.code}`}>
        {data?.shipments.find(row => row.key === warning.key)?.store_name ?? warning.key}: {t(warnings[warning.code] ?? warning.code)}
      </div>)}
      {result.routes.map(route => <div key={route.vehicle_id}>
        {data?.vehicles.find(vehicle => vehicle.id === route.vehicle_id)?.name}: {route.distance_km.toFixed(1)} km · {t('{count} lô', { count: route.stops.length })}
        {!route.feasible && <Tag color="red">{t('Tuyến vi phạm ràng buộc')}</Tag>}
      </div>)}
      {(preview?.external_assignments ?? data?.external_assignments ?? []).map(assignment => <div key={assignment.key}>
        <Tag>{t(externalLabels[assignment.kind])}</Tag>
        {data?.shipments.find(row => row.key === assignment.key)?.store_name ?? assignment.key} · {assignment.target}
      </div>)}
      {!result.stale && result.depot && !!result.points?.length && <DispatchMap
        key={`${data?.revision}-${Boolean(preview)}`} depot={result.depot} points={result.points} routes={result.routes}
        vehicles={data?.vehicles ?? []} labels={new Map(data?.shipments.map(row => [row.key, row.store_name]))} />}
    </section>}
    {!!data?.vehicles.length && <div className="vehicle-board" aria-label={t("Bản nháp theo xe")}>
      {[{ id: 0, name: t('Chưa phân xe') }, ...data.vehicles].map(vehicle => {
        const shipments = data.shipments.filter(row => !external.has(row.key) && (data.assignments[row.key] ?? 0) === vehicle.id);
        return <section key={vehicle.id} className="vehicle-lane" aria-label={vehicle.name}
          onDragOver={event => { if (data.can_edit && !busy) event.preventDefault(); }}
          onDrop={event => {
            event.preventDefault();
            const shipment = event.dataTransfer.getData('application/x-lac-shipment');
            if (data.shipments.some(row => row.key === shipment)) void move(shipment, vehicle.id || null);
          }}>
          <h2>{vehicle.name} <Tag>{t('{count} lô', { count: shipments.length })}</Tag></h2>
          <ul>{shipments.map(row => <li key={row.key} draggable={data.can_edit && !busy}
            onDragStart={event => {
              event.dataTransfer.effectAllowed = 'move';
              event.dataTransfer.setData('application/x-lac-shipment', row.key);
            }}>{row.store_name}</li>)}</ul>
        </section>;
      })}
    </div>}
    <Table size="small" dataSource={data?.shipments ?? []} loading={draft.isFetching} scroll={{ x: 580 }}
      pagination={{ pageSize: 20 }} columns={[
        { title: t('Chủ hàng'), dataIndex: 'owner', filters: [...new Set(data?.shipments.map(row => row.owner))].map(owner => ({ text: owner, value: owner })),
          onFilter: (value, row) => row.owner === value },
        { title: t('Điểm giao'), dataIndex: 'store_name' }, { title: t('Số lượng'), dataIndex: 'quantity' },
        { title: t('Khối lượng (kg)'), dataIndex: 'weight', render: (weight: string | null) => weight ?? '—' },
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
