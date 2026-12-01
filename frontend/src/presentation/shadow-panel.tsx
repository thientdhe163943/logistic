import { BusinessDialog } from './design-system';
import { Alert, Button, Select, Table } from 'antd';
import { useState } from 'react';
import { api, errorMessage } from '../infrastructure/api';
import { useLanguage } from './localization';

type Metrics = { vehicles: number; distance_km: number; infeasible_routes: number; unassigned: number };
const strategies = ['REGULAR_FIRST', 'HOME_BOUND', 'REGIONAL_OPTIMIZATION', 'COMBINED_ADVANCED'];
const labels: Record<string, string> = {
  REGULAR_FIRST: 'Ưu tiên xe định kỳ', HOME_BOUND: 'Tối ưu chặng về kho',
  REGIONAL_OPTIMIZATION: 'Tối ưu theo vùng', COMBINED_ADVANCED: 'Tối ưu kết hợp',
  REGULAR: 'Xe định kỳ', SPOT: 'Xe thuê theo chuyến', LINKER: 'Xe Linker', UNCLASSIFIED: 'Chưa phân loại',
  spot_consolidated: 'Đã gom tuyến xe thuê', insufficient_regular_capacity: 'Không tìm được phương án gom khả thi',
  distance_increase: 'Tăng khoảng cách', regional: 'Giảm lần đổi vùng', home_bound: 'Rút ngắn chặng về kho',
  higher_priority_objective: 'Xung đột mục tiêu ưu tiên',
};
type RouteChange = { vehicle_id: number; before: string[]; after: string[] };
type Fleet = Record<string, { available: number; used: number; remaining_saisu: number; remaining_kg: number }>;
type Comparison = {
  revision: number; elapsed_ms: number; baseline: Metrics; assisted: Metrics;
  trace: { id: string; status: string; reason: string }[];
  preferences: { id: string; a: string[]; b: string[]; evidence: { event_id: number; day: string }[] }[];
  route_changes: RouteChange[];
  labels: Record<string, string>;
  fleet: Fleet;
  advanced: Record<string, { metrics: Metrics; fleet: Fleet; route_changes: RouteChange[];
    assignment_changes: { key: string; before_vehicle_id: number; after_vehicle_id: number }[];
    decisions: { vehicle_id: number; reason: string; before_score?: number; after_score?: number; distance_delta_km: number | null }[] }>;
};

const reasons: Record<string, string> = {
  not_adjacent: 'Hai điểm không cùng tuyến', already_satisfied: 'Tuyến đã đúng thứ tự đề xuất',
  ambiguous_stops: 'Có nhiều vị trí khớp', protected_stop: 'Điểm dừng được bảo vệ',
  route_constraint: 'Không đạt ràng buộc tuyến', distance_increase: 'Tăng khoảng cách',
  feasible_adjacent_swap: 'Đổi thứ tự khả thi',
  feasible_relocation: 'Dời điểm giao khả thi',
};

const statuses = [
  ['applied', 'Đã áp dụng'], ['already_satisfied', 'Đã đúng thứ tự'],
  ['rejected', 'Bị từ chối'], ['not_applicable', 'Không áp dụng được'],
];

export function ShadowPanel({ tenant, day, revision }: { tenant: string; day: string; revision: number }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<Comparison>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState(strategies);
  async function run() {
    setOpen(true);
    setBusy(true);
    setError('');
    setResult(undefined);
    try {
      setResult(await api<Comparison>(`/dispatch/${day}/shadow`, tenant, {
        method: 'POST', body: JSON.stringify({ revision, strategies: selected }),
      }));
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  function routes(changes: RouteChange[], labels: Record<string, string>) {
    return <ul>{changes.map(route => <li key={route.vehicle_id}>
      {t('Xe')} {route.vehicle_id} · {route.before.map(key => labels[key]).join(' → ')}
      {' ⇒ '}{route.after.map(key => labels[key]).join(' → ')}
    </li>)}</ul>;
  }
  return <>
    <Button disabled={revision === 0} loading={busy} onClick={() => void run()}>{t('So sánh shadow')}</Button>
    <BusinessDialog open={open} width={840} title={t('So sánh shadow')} onCancel={() => setOpen(false)} footer={null}>
      <Alert type="info" message={t('Chỉ so sánh thử nghiệm. Kế hoạch đã lưu giữ nguyên.')} />
      <Select mode="multiple" aria-label={t('Chiến lược')} value={selected} onChange={setSelected}
        disabled={busy} style={{ width: '100%' }} options={strategies.map(value => ({ value, label: t(labels[value]) }))} />
      <Button disabled={busy} onClick={() => void run()}>{t('Chạy lại')}</Button>
      {busy && <p>{t('Đang tính…')}</p>}
      {error && <Alert type="error" message={t(error)} />}
      {result && <>
        <p>v{result.revision} · {result.elapsed_ms} ms</p>
        {result.revision !== revision && <Alert type="warning" message={t('Kết quả đã cũ. Hãy chạy lại.')} />}
        <Table size="small" pagination={false} rowKey="label" scroll={{ x: 590 }}
          dataSource={[{ label: 'Solver gốc', ...result.baseline }, { label: 'Solver có Learning', ...result.assisted },
            ...Object.entries(result.advanced).map(([label, candidate]) => ({ label, ...candidate.metrics }))]}
          columns={[
            { title: t('Chiến lược'), dataIndex: 'label', render: (value: string) => t(labels[value] ?? value) },
            { title: t('Xe'), dataIndex: 'vehicles', align: 'right' },
            { title: 'km', dataIndex: 'distance_km', align: 'right', render: (value: number) => value.toFixed(2) },
            { title: t('Tuyến vi phạm ràng buộc'), dataIndex: 'infeasible_routes', align: 'right' },
            { title: t('Chưa phân xe'), dataIndex: 'unassigned', align: 'right' },
          ]} />
        {routes(result.route_changes, result.labels)}
        {Object.entries(result.advanced).map(([strategy, candidate]) => <details key={strategy}>
          <summary>{t(labels[strategy])}</summary>
          <p>{t('Chưa cấu hình chi phí vận tải')}</p>
          <ul>{Object.entries(candidate.fleet).map(([category, fleet]) => <li key={category}>
            {t(labels[category])} · {t('Xe sử dụng / khả dụng')} {fleet.used}/{fleet.available}
            {' · '}{t('Tải còn lại')} {fleet.remaining_saisu.toFixed(2)} 才 / {fleet.remaining_kg.toFixed(2)} kg
          </li>)}</ul>
          {routes(candidate.route_changes, result.labels)}
          <ul>{candidate.assignment_changes.map(change => <li key={change.key}>
            {result.labels[change.key]} · {t('Xe')} {change.before_vehicle_id} → {change.after_vehicle_id}
          </li>)}</ul>
          <ul>{candidate.decisions.map((decision, index) => <li key={index}>
            {t('Xe')} {decision.vehicle_id} · {t(labels[decision.reason] ?? decision.reason)}
            {decision.before_score !== undefined && ` · ${decision.before_score.toFixed(2)} → ${decision.after_score?.toFixed(2)}`}
            {decision.distance_delta_km != null && ` · Δ ${decision.distance_delta_km.toFixed(2)} km`}
          </li>)}</ul>
        </details>)}
        {!result.trace.length && <p>{t('Chưa có đề xuất thứ tự đã duyệt còn hiệu lực.')}</p>}
        {!!result.trace.length && <p>{statuses.map(([status, label]) =>
          `${t(label)} ${result.trace.filter(trace => trace.status === status).length}`).join(' · ')}</p>}
        {result.trace.map(trace => {
          const preference = result.preferences.find(value => value.id === trace.id);
          return <details key={trace.id}>
            <summary>{preference?.a.join('/')} → {preference?.b.join('/')} · {t(reasons[trace.reason] ?? trace.reason)}</summary>
            <ul>{preference?.evidence.map((entry, index) => <li key={index}>{entry.day} · #{entry.event_id}</li>)}</ul>
          </details>;
        })}
      </>}
    </BusinessDialog>
  </>;
}
