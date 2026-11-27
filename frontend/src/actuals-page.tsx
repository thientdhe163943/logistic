import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Input, Table, Tag } from 'antd';
import { useState } from 'react';
import { api, errorMessage } from './api';
import { useLanguage } from './localization';

type Actual = {
  key: string; owner: string; store_name: string; product_code: string; quantity: string;
  vehicle: string | null; driver: string | null; external: { target: string } | null;
  saisu: string | null; weight: string | null;
  freight?: { status: string; amount: string | null };
};
type Event = { id: number; actor: string; created_at: number; reversed: boolean; lines: Actual[] };

export function ActualsPage({ tenant, day }: { tenant: string; day: string }) {
  const { t } = useLanguage();
  const history = useQuery({ queryKey: ['shipment-actuals', tenant, day], enabled: Boolean(day),
    queryFn: () => api<Event[]>(`/shipments/actuals/${day}`, tenant) });
  const rows = history.data?.flatMap(event => event.lines.map(line => ({
    ...line, record: `${event.id}:${line.key}`, actor: event.actor, reversed: event.reversed,
  })));
  return <>
    {history.error && <Alert type="error" message={t(errorMessage(history.error))} />}
    <Table size="small" rowKey="record" loading={history.isFetching} dataSource={rows} scroll={{ x: 880 }}
      columns={[
        { title: t('Chủ hàng'), dataIndex: 'owner' }, { title: t('Điểm giao'), dataIndex: 'store_name' },
        { title: t('Mã sản phẩm'), dataIndex: 'product_code' }, { title: t('Số lượng'), dataIndex: 'quantity' },
        { title: t('Xe'), render: (_: unknown, row: Actual) => row.vehicle ?? row.external?.target ?? '—' },
        { title: t('Tài xế'), dataIndex: 'driver' }, { title: t('Saisu'), dataIndex: 'saisu' },
        { title: t('Khối lượng (kg)'), dataIndex: 'weight' }, { title: t('Người thực hiện'), dataIndex: 'actor' },
        { title: t('Cước dự kiến'), render: (_: unknown, row: Actual) => row.freight?.amount != null
          ? `${row.freight.amount} JPY` : t(row.freight?.status === 'missing_tariff' ? 'Thiếu biểu cước' : 'Chưa có cước') },
        { title: t('Trạng thái'), dataIndex: 'reversed', render: (value: boolean) =>
          <Tag color={value ? 'orange' : 'green'}>{t(value ? 'Đã hủy xác nhận' : 'Đã xác nhận xuất hàng')}</Tag> },
      ]} />
  </>;
}

type BillingPreview = {
  owner: string; priced_lines: number; unpriced_lines: number; estimated: string | null;
  storage: string | null; handling_in: string | null; handling_out: string | null;
  fixed: string | null; subtotal: string | null; tax: string | null; total: string | null;
};

export function BillingPage({ tenant, day }: { tenant: string; day: string }) {
  const { t } = useLanguage();
  const [selectedMonth, setMonth] = useState<string>();
  const month = selectedMonth ?? day.slice(0, 7);
  const preview = useQuery({ queryKey: ['billing-preview', tenant, month], enabled: Boolean(month),
    queryFn: () => api<BillingPreview[]>(`/shipments/billing-preview/${month}`, tenant) });
  return <div className="billing-sheet">
    <Alert type="info" message={t('Bảng tạm tính development. Dấu gạch ngang cho biết khoản phí chưa đủ dữ liệu để tính.')} />
    <div className="toolbar">
      <label>{t('Tháng tính cước')} <Input type="month" value={month} onChange={event => setMonth(event.target.value)} /></label>
      <Button disabled={!preview.data?.length} onClick={() => window.print()}>{t('In hoặc lưu PDF')}</Button>
    </div>
    <p>{month} · PROVISIONAL_TEMPLATE</p>
    {preview.error && <Alert type="error" message={t(errorMessage(preview.error))} />}
    <Table size="small" rowKey="owner" dataSource={preview.data} loading={preview.isFetching} scroll={{ x: 1050 }} columns={[
      { title: t('Chủ hàng'), dataIndex: 'owner' }, { title: t('Dòng đã tính cước'), dataIndex: 'priced_lines' },
      { title: t('Dòng chưa có cước'), dataIndex: 'unpriced_lines' },
      { title: t('Cước dự kiến'), dataIndex: 'estimated', render: (amount: string | null) => amount === null ? '—' : `${amount} JPY` },
      ...([
        ['storage', 'Phí lưu kho'], ['handling_in', 'Phí nhập kho'], ['handling_out', 'Phí xuất kho'],
        ['fixed', 'Phí cố định'], ['subtotal', 'Cộng trước thuế'], ['tax', 'Thuế'], ['total', 'Tổng cộng'],
      ] as const).map(([dataIndex, title]) => ({
        title: t(title), dataIndex, render: (amount: string | null) => amount === null ? '—' : `${amount} JPY`,
      })),
    ]} />
  </div>;
}
