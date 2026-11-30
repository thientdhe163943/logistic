import { ArrowRightOutlined, CalendarOutlined, CarOutlined, InboxOutlined, SendOutlined, TeamOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { Alert, Skeleton, Tag } from 'antd';
import { Link } from 'react-router-dom';
import { api, errorMessage } from './api';
import { Metric, Surface } from './design-system';
import { useLanguage } from './localization';

type Dispatch = { shipments: { key: string; store_name: string; owner: string }[]; confirmed: boolean;
  assignments: Record<string, number>; external_assignments: { key: string }[]; vehicles: { id: number }[] };
type Operation = { status: string };

export function Dashboard({ tenant, day }: { tenant: string; day: string }) {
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
  </div>;
}
