import { ArrowRightOutlined, CalendarOutlined, CarOutlined, InboxOutlined, SendOutlined, TeamOutlined } from '@ant-design/icons';
import { useQueries, useQuery } from '@tanstack/react-query';
import { CheckCircleOutlined, DatabaseOutlined, WarningOutlined } from '@ant-design/icons';
import type { LocationNode } from './warehouse-map';
import { Alert, Skeleton, Tag } from 'antd';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '../infrastructure/api';
import { Metric, Surface } from './design-system';
import { useLanguage } from './localization';

type Dispatch = { shipments: { key: string; store_name: string; owner: string }[]; confirmed: boolean;
  assignments: Record<string, number>; external_assignments: { key: string }[]; vehicles: { id: number }[] };
type Operation = { status: string };
type AdminDispatch = Dispatch & { shipped_keys?: string[] };
type Stock = { location: string; available: string };

function summarize(data: AdminDispatch) {
  const shipped = new Set(data.shipped_keys ?? []);
  const external = new Set(data.external_assignments.map(item => item.key));
  const active = data.shipments.filter(item => !shipped.has(item.key));
  const working = active.filter(item => data.assignments[item.key] || external.has(item.key)).length;
  return { done: data.shipments.length - active.length, working, waiting: active.length - working };
}

function activePositions(nodes: LocationNode[]): string[] {
  return nodes.flatMap(node => !node.active ? [] : node.kind === 'warehouse-location' ? [node.code] : activePositions(node.children));
}

function AdminOverview({ tenant, day }: { tenant: string; day: string }) {
  const { language } = useLanguage();
  const ja = language === 'ja';
  const label = (vi: string, jp: string) => ja ? jp : vi;
  const locale = ja ? 'ja-JP' : 'vi-VN';
  const format = new Intl.NumberFormat(locale);
  const days = Array.from({ length: 5 }, (_, i) => {
    const date = new Date(day + 'T00:00:00Z');
    date.setUTCDate(date.getUTCDate() + i - 4);
    return date.toISOString().slice(0, 10);
  });
  const history = useQueries({ queries: days.map(date => ({
    queryKey: ['dispatch', tenant, date], queryFn: () => api<AdminDispatch>(`/dispatch/${date}`, tenant),
  })) });
  const current = history[4].data;
  const counts = current && summarize(current);
  const inventory = useQuery({ queryKey: ['admin-dashboard-stock', tenant], queryFn: async ({ signal }) => {
    const rows: Stock[] = [];
    for (let offset = 0; ; offset += 50) {
      const page = await api<{ items: Stock[]; has_more: boolean }>(`/warehouse?offset=${offset}`, tenant, { signal });
      rows.push(...page.items);
      if (!page.has_more || !page.items.length) return rows;
    }
  } });
  const hierarchy = useQuery({ queryKey: ['warehouse-hierarchy', tenant],
    queryFn: () => api<LocationNode[]>('/warehouse/hierarchy', tenant) });
  const incidents = useQuery({ queryKey: [tenant, '/incidents/insurance', day, day],
    queryFn: () => api<Operation[]>(`/incidents/insurance?start=${day}&end=${day}`, tenant) });
  const slots = activePositions(hierarchy.data ?? []);
  const stocked = new Set(inventory.data?.filter(row => Number(row.available) > 0).map(row => row.location));
  const metrics = [
    [label('Tổng dòng xuất hàng', '出荷明細合計'), current?.shipments.length, <InboxOutlined />],
    [label('Đã xuất hàng', '出荷済み'), counts?.done, <CheckCircleOutlined />],
    [label('Xe đã phân hàng', '配車済み車両'), current && `${new Set(Object.values(current.assignments).filter(Boolean)).size}/${current.vehicles.length}`, <CarOutlined />],
    [label('Tổng tồn khả dụng', '利用可能在庫'), inventory.data?.reduce((sum, row) => sum + Number(row.available), 0), <DatabaseOutlined />],
    [label('Vị trí kho có hàng', '保管場所使用率'), inventory.data && slots.length ? `${Math.round(slots.filter(code => stocked.has(code)).length / slots.length * 100)}%` : undefined, <InboxOutlined />],
    [label('Yêu cầu bồi thường chưa xử lý', '未処理の補償申請'), incidents.data?.filter(row => ['draft', 'under_review'].includes(row.status)).length, <WarningOutlined />],
  ] as const;
  const series = history.map(query => query.data && summarize(query.data));
  const max = Math.max(1, ...history.map(query => query.data?.shipments.length ?? 0));
  const legend = [label('Đã xuất hàng', '出荷済み'), label('Còn lại', '残り')];
  const error = history.find(query => query.error)?.error ?? inventory.error ?? hierarchy.error ?? incidents.error;
  return <Surface title={label('Tổng quan quản trị', '管理概要')} action={<time dateTime={day}>{day}</time>}>
    {error && <Alert type="error" showIcon message={label('Một số số liệu chưa tải được.', '一部のデータを取得できませんでした。')} />}
    <div className="admin-metrics">{metrics.map(([name, value, icon]) =>
      <Metric key={name} label={name} value={typeof value === 'number' ? format.format(value) : value ?? '—'} icon={icon} />)}</div>
    <div className="admin-charts">
      <Surface title={label('Hiệu suất vận hành', '業務実績')}>
        <div className="admin-bars">{series.map((row, i) => <div key={days[i]}>
          <div className="admin-bar-pair">{row ? [row.done, row.working + row.waiting].map((value, j) =>
            <span key={j} title={`${legend[j]}: ${value}`}
              style={{ height: `${value / max * 100}%` }}>{value || ''}</span>) : '—'}</div>
          <time dateTime={days[i]}>{new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'numeric', timeZone: 'UTC' }).format(new Date(days[i]))}</time>
        </div>)}</div>
        <div className="admin-legend">{legend.map(name => <span key={name}>{name}</span>)}</div>
      </Surface>
    </div>
  </Surface>;
}

export function Dashboard({ tenant, day, admin }: { tenant: string; day: string; admin: boolean }) {
  const { t, language } = useLanguage();
  const dispatch = useQuery({ queryKey: ['dispatch', tenant, day], queryFn: () => api<Dispatch>(`/dispatch/${day}`, tenant) });
  const schedule = useQuery({ queryKey: [tenant, '/operations/schedules', day, day],
    queryFn: () => api<Operation[]>(`/operations/schedules?start=${day}&end=${day}`, tenant) });
  const booking = useQuery({ queryKey: [tenant, '/operations/bookings', day, day],
    queryFn: () => api<Operation[]>(`/operations/bookings?start=${day}&end=${day}`, tenant) });
  const data = dispatch.data;
  const routed = new Set(data?.external_assignments.map(item => item.key));
  const assigned = data?.shipments.filter(item => data.assignments[item.key] || routed.has(item.key)).length ?? 0;
  const total = data?.shipments.length ?? 0;
  const missing = total - assigned;
  const percentage = total ? Math.round(100 * assigned / total) : 0;
  const number = new Intl.NumberFormat(language === 'ja' ? 'ja-JP' : 'vi-VN');
  const error = dispatch.error ?? schedule.error ?? booking.error;
  const recent = data?.shipments.slice(-5).reverse();
  const bookingCount = booking.data?.filter(item => item.status === 'reserved').length;
  const readyCount = schedule.data?.filter(item => ['available', 'assigned'].includes(item.status)).length;
  return <div className="dashboard">
    {admin ? <AdminOverview tenant={tenant} day={day} /> : <>
    {error && <Alert type="error" showIcon message={t(errorMessage(error))} />}
    {dispatch.isPending ? <Skeleton active /> : <div className="metric-grid">
      <Metric label={t('Dòng xuất hàng')} value={data ? number.format(total) : '—'} icon={<InboxOutlined />}
        footer={<><span>{t('Đã lập tuyến')}</span><b>{data ? number.format(assigned) : '—'}</b></>} />
      <Metric label={t('Đã lập tuyến')} value={data ? number.format(assigned) : '—'} icon={<SendOutlined />}
        footer={<><span>{t('Tiến độ điều xe')}</span><b>{data ? `${percentage}%` : '—'}</b></>} />
      <Metric label={t('Chưa phân xe')} value={data ? number.format(missing) : '—'} icon={<CalendarOutlined />}
        footer={<><span>{t('Dòng xuất hàng')}</span><b>{data ? number.format(total) : '—'}</b></>} />
      <Metric label={t('Xe trong danh mục')} value={data ? number.format(data.vehicles.length) : '—'} icon={<CarOutlined />}
        footer={<><span>{t('Tài xế sẵn sàng')}</span><b>{readyCount ?? '—'}</b></>} />
    </div>}
    <Surface title={t('Điều hành trong ngày')} className="dashboard-actions">
      <div className="dashboard-action-grid">
        <Link className="operation-link" to="/import"><InboxOutlined /><span>{t('Nhập dữ liệu')}</span></Link>
        <Link className="operation-link" to="/schedules"><TeamOutlined />
          <span>{t('Tài xế sẵn sàng')}</span><strong>{readyCount ?? '—'}</strong></Link>
        <Link className="operation-link" to="/bookings"><CalendarOutlined />
          <span>{t('Đặt hẹn giao hàng')}</span><strong>{bookingCount ?? '—'}</strong></Link>
        <Link className="operation-link" to="/locations"><InboxOutlined />
          <span>{t('Tồn kho theo vị trí')}</span><ArrowRightOutlined /></Link>
      </div>
    </Surface>
    <div className="dashboard-panels">
      <Surface title={t('Tiến độ điều xe')} className="dispatch-overview" action={<Link className="surface-link" to="/dispatch">{t('Điều xe')} <ArrowRightOutlined /></Link>}>
        {dispatch.isPending ? <Skeleton active paragraph={{ rows: 2 }} /> : data && <>
          <div className="progress-summary"><strong>{percentage}%</strong>
            <Tag color={data.confirmed ? 'green' : 'blue'}>{t(data.confirmed ? 'Đã xác nhận xuất hàng' : 'Bản nháp')}</Tag>
          </div>
          <progress className="dispatch-progress" aria-label={t('Tiến độ điều xe')} value={assigned} max={total || 1} />
          <div className="progress-legend">
            <span><i />{t('Đã lập tuyến')} <b>{number.format(assigned)}</b></span>
            <span><i />{t('Chưa phân xe')} <b>{number.format(missing)}</b></span>
          </div>
        </>}
      </Surface>
      <Surface title={t('Dòng xuất hàng gần đây')}>
        {dispatch.isPending ? <Skeleton active paragraph={{ rows: 2 }} /> : recent?.length ? <ul className="shipment-list">
          {recent.map(item => <li key={item.key}><span><strong>{item.store_name}</strong><small>{item.owner} · {item.key}</small></span>
            <Tag color={data?.assignments[item.key] || routed.has(item.key) ? 'green' : 'default'}>
              {t(data?.assignments[item.key] || routed.has(item.key) ? 'Đã lập tuyến' : 'Chưa phân xe')}
            </Tag></li>)}
        </ul> : <p className="empty-copy">{t('Chưa có dòng xuất hàng cho ngày đã chọn.')}</p>}
      </Surface>
    </div>
    </>}
  </div>;
}
