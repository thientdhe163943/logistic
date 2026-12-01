import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Checkbox, Input, Select, Table, Tag } from 'antd';
import { useState } from 'react';
import { CheckCircleOutlined, ExclamationCircleOutlined, TeamOutlined } from '@ant-design/icons';
import { api, errorMessage } from '../infrastructure/api';
import { useLanguage } from './localization';
import { ShipmentChanges } from './shipment-changes';
import { BusinessDialog, DetailDrawer, Metric } from './design-system';

type Actual = {
  key: string; owner: string; store_name: string; product_code: string; quantity: string;
  vehicle: string | null; driver: string | null; external: { target: string } | null;
  saisu: string | null; weight: string | null;
  freight?: { status: string; amount: string | null };
};
type Event = { id: number; actor: string; created_at: number; reversed: boolean; lines: Actual[] };
type ActualRow = Actual & { record: string; actor: string; reversed: boolean };

export function ActualsPage({ tenant, day, canEdit }: { tenant: string; day: string; canEdit: boolean }) {
  const { t } = useLanguage();
  const [showChanges, setShowChanges] = useState(false);
  const [detail, setDetail] = useState<ActualRow>();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'confirmed' | 'reversed'>();
  const history = useQuery({ queryKey: ['shipment-actuals', tenant, day], enabled: Boolean(day),
    queryFn: () => api<Event[]>(`/shipments/actuals/${day}`, tenant) });
  const rows = history.data?.flatMap(event => event.lines.map(line => ({
    ...line, record: `${event.id}:${line.key}`, actor: event.actor, reversed: event.reversed,
  })));
  return <>
    <div className="toolbar dispatch-filters">
      <Input allowClear aria-label={t('Tìm kiếm')} placeholder={t('Điểm giao hoặc mã sản phẩm')} value={search}
        onChange={event => setSearch(event.target.value)} />
      <Select allowClear aria-label={t('Trạng thái')} placeholder={t('Trạng thái')} value={status} onChange={setStatus}
        options={[{ value: 'confirmed', label: t('Đã xác nhận xuất hàng') }, { value: 'reversed', label: t('Đã hủy xác nhận') }]} />
      <Button onClick={() => setShowChanges(true)}>{t('Lịch sử thay đổi xuất hàng')}</Button>
    </div>
    <BusinessDialog width={900} open={showChanges} title={t('Lịch sử thay đổi xuất hàng')}
      onCancel={() => setShowChanges(false)} footer={null}>
      {showChanges && <ShipmentChanges tenant={tenant} day={day} canEdit={canEdit} />}
    </BusinessDialog>
    {history.error && <Alert type="error" message={t(errorMessage(history.error))} />}
    <Table<ActualRow> size="small" rowKey="record" loading={history.isFetching} dataSource={rows?.filter(row =>
      (!status || row.reversed === (status === 'reversed')) &&
      [row.key, row.product_code, row.store_name, row.owner].some(value => value.toLowerCase().includes(search.trim().toLowerCase()))
    )} scroll={{ x: 880 }}
      columns={[
        { title: t('Mã dòng xuất hàng'), render: (_, row) => <Button type="link" onClick={() => setDetail(row)}>{row.key}</Button> },
        { title: t('Chủ hàng'), dataIndex: 'owner' }, { title: t('Điểm giao'), dataIndex: 'store_name' },
        { title: t('Mã sản phẩm'), dataIndex: 'product_code' }, { title: t('Số lượng'), dataIndex: 'quantity', align: 'right' },
        { title: t('Xe'), render: (_: unknown, row: Actual) => row.vehicle ?? row.external?.target ?? '—' },
        { title: t('Tài xế'), dataIndex: 'driver' }, { title: t('Saisu'), dataIndex: 'saisu' },
        { title: t('Khối lượng (kg)'), dataIndex: 'weight' }, { title: t('Người thực hiện'), dataIndex: 'actor' },
        { title: t('Cước dự kiến'), render: (_: unknown, row: Actual) => row.freight?.amount != null
          ? `${row.freight.amount} JPY` : t(row.freight?.status === 'missing_tariff' ? 'Thiếu biểu cước' : 'Chưa có cước') },
        { title: t('Trạng thái'), dataIndex: 'reversed', render: (value: boolean) =>
          <Tag color={value ? 'orange' : 'green'}>{t(value ? 'Đã hủy xác nhận' : 'Đã xác nhận xuất hàng')}</Tag> },
      ]} />
    <DetailDrawer open={!!detail} title={t('Thực tế xuất hàng')} onClose={() => setDetail(undefined)}>
      {detail && <dl className="operation-detail">
        <dt>{t('Mã dòng xuất hàng')}</dt><dd>{detail.key}</dd>
        <dt>{t('Chủ hàng')}</dt><dd>{detail.owner}</dd>
        <dt>{t('Điểm giao')}</dt><dd>{detail.store_name}</dd>
        <dt>{t('Mã sản phẩm')}</dt><dd>{detail.product_code}</dd>
        <dt>{t('Số lượng')}</dt><dd>{detail.quantity}</dd>
        <dt>{t('Xe')}</dt><dd>{detail.vehicle ?? detail.external?.target ?? '—'}</dd>
        <dt>{t('Tài xế')}</dt><dd>{detail.driver ?? '—'}</dd>
        <dt>{t('Người thực hiện')}</dt><dd>{detail.actor}</dd>
        <dt>{t('Trạng thái')}</dt><dd>{t(detail.reversed ? 'Đã hủy xác nhận' : 'Đã xác nhận xuất hàng')}</dd>
      </dl>}
    </DetailDrawer>
  </>;
}

type BillingPreview = {
  owner: string; priced_lines: number; unpriced_lines: number; estimated: string | null;
  storage: string | null; handling_in: string | null; handling_out: string | null;
  fixed: string | null; subtotal: string | null; tax: string | null; total: string | null;
  small_lot_replacements?: number;
};
type SmallLot = {
  key: string; owner: string; destination: string; classification: string; freight_status: string | null;
  amount: string | null; inputs: Record<string, string | null>; checks?: Record<string, boolean | null>;
  policy?: { id: number; revision: number; operator: string };
  tariff?: { id: number; revision: number; method: string; unit_price: string; multiplier: string; payer: string };
};
const smallLotLabels: Record<string, string> = {
  PENDING_POLICY: 'Chờ chính sách C10', SMALL_LOT: 'Lô nhỏ', NORMAL_DELIVERY: 'Giao thông thường',
  MISSING_DATA: 'Thiếu dữ liệu', MISSING_TARIFF: 'Thiếu biểu cước', OVERLAPPING_TARIFF: 'Biểu cước chồng lấn',
  EXCLUDED_FREIGHT: 'Cước thuộc tuyến hoặc nhà vận chuyển khác', ESTIMATED: 'Cước dự kiến',
};
const billingAmounts = [
  ['estimated', 'Cước dự kiến'], ['storage', 'Phí lưu kho'], ['handling_in', 'Phí nhập kho'],
  ['handling_out', 'Phí xuất kho'], ['fixed', 'Phí cố định'], ['subtotal', 'Cộng trước thuế'],
  ['tax', 'Thuế'], ['total', 'Tổng cộng'],
] as const;
const yen = (amount: string | null) => amount === null ? '—' : `${amount} JPY`;

export function BillingPage({ tenant, day }: { tenant: string; day: string }) {
  const { t } = useLanguage();
  const [selectedMonth, setMonth] = useState<string>();
  const [smallLot, setSmallLot] = useState(false);
  const [showSmallLot, setShowSmallLot] = useState(false);
  const [detail, setDetail] = useState<BillingPreview>();
  const month = selectedMonth ?? day.slice(0, 7);
  const preview = useQuery({ queryKey: ['billing-preview', tenant, month, smallLot], enabled: Boolean(month),
    queryFn: () => api<BillingPreview[]>(`/shipments/billing-preview/${month}?include_small_lot=${smallLot}`, tenant) });
  const classified = useQuery({ queryKey: ['small-lot', tenant, day], enabled: showSmallLot && !!day,
    queryFn: () => api<SmallLot[]>(`/shipments/small-lot/${day}`, tenant) });
  return <div className="billing-sheet">
    <Alert type="info" message={t('Bảng tạm tính development. Dấu gạch ngang cho biết khoản phí chưa đủ dữ liệu để tính.')} />
    <div className="toolbar">
      <label>{t('Tháng tính cước')} <Input type="month" value={month} onChange={event => setMonth(event.target.value)} /></label>
      <Button disabled={!preview.data?.length} onClick={() => window.print()}>{t('In hoặc lưu PDF')}</Button>
      <Button onClick={() => setShowSmallLot(true)}>{t('Xem trước giao lô nhỏ')}</Button>
      <Checkbox checked={smallLot} onChange={event => setSmallLot(event.target.checked)}>{t('Thử cước lô nhỏ theo C10')}</Checkbox>
    </div>
    <p>{month} · PROVISIONAL_TEMPLATE</p>
    {preview.error && <Alert type="error" message={t(errorMessage(preview.error))} />}
    {!!preview.data?.length && <div className="metric-grid billing-metrics">
      <Metric label={t('Chủ hàng')} value={preview.data.length} icon={<TeamOutlined />} />
      <Metric label={t('Dòng đã tính cước')} value={preview.data.reduce((sum, row) => sum + row.priced_lines, 0)}
        icon={<CheckCircleOutlined />} tone="teal" />
      <Metric label={t('Dòng chưa có cước')} value={preview.data.reduce((sum, row) => sum + row.unpriced_lines, 0)}
        icon={<ExclamationCircleOutlined />} tone="amber" />
    </div>}
    <Table size="small" rowKey="owner" dataSource={preview.data} loading={preview.isFetching} scroll={{ x: 1050 }} columns={[
      { title: t('Chủ hàng'), render: (_, row) => <Button type="link" className="table-detail-link" onClick={() => setDetail(row)}>{row.owner}</Button> },
      { title: t('Dòng đã tính cước'), dataIndex: 'priced_lines', align: 'right' },
      { title: t('Dòng chưa có cước'), dataIndex: 'unpriced_lines', align: 'right' },
      { title: t('Cước dự kiến'), dataIndex: 'estimated', align: 'right', render: yen },
      ...(smallLot ? [{ title: t('Số dòng thay cước lô nhỏ'), render: (_: unknown, row: BillingPreview) =>
        row.small_lot_replacements ?? 0 }] : []),
      ...billingAmounts.slice(1).map(([dataIndex, title]) => ({
        title: t(title), dataIndex, align: 'right' as const, render: yen,
      })),
    ]} />
    <DetailDrawer open={!!detail} title={t('Hóa đơn')} onClose={() => setDetail(undefined)}>
      {detail && <dl className="operation-detail">
        <dt>{t('Chủ hàng')}</dt><dd>{detail.owner}</dd>
        <dt>{t('Tháng tính cước')}</dt><dd>{month}</dd>
        {billingAmounts.map(([field, label]) => <div key={field}><dt>{t(label)}</dt><dd>{yen(detail[field])}</dd></div>)}
      </dl>}
    </DetailDrawer>
    <BusinessDialog open={showSmallLot} width={900} title={t('Xem trước giao lô nhỏ')} onCancel={() => setShowSmallLot(false)} footer={null}>
      <Alert type="info" message={t('C10 thử nghiệm · chờ phê duyệt')} />
      {classified.error && <Alert type="error" message={t(errorMessage(classified.error))} />}
      <Table size="small" rowKey="key" scroll={{ x: true }} dataSource={classified.data} loading={classified.isFetching}
        columns={[
          { title: t('Mã dòng xuất hàng'), dataIndex: 'key' }, { title: t('Chủ hàng'), dataIndex: 'owner' },
          { title: t('Điểm giao'), dataIndex: 'destination' },
          { title: t('Số lượng / kg / saisu'), render: (_, row) =>
            [row.inputs.cases, row.inputs.weight, row.inputs.saisu].map(value => value ?? '—').join(' / ') },
          { title: t('Phân loại'), render: (_, row) => t(smallLotLabels[row.classification]) },
          { title: t('Cước dự kiến'), render: (_, row) => row.amount ? `${row.amount} JPY`
            : row.freight_status ? t(smallLotLabels[row.freight_status]) : '—' },
        ]} expandable={{ expandedRowRender: row => <>
          {row.policy && <p>C10 #{row.policy.id} · v{row.policy.revision} · {row.policy.operator.toUpperCase()}</p>}
          {row.checks && Object.entries(row.checks).map(([field, passed]) => <div key={field}>
            {t(({ cases: 'Số lượng', weight: 'Trọng lượng', saisu: 'Saisu' })[field] ?? field)} · {passed == null ? '—' : passed ? '✓' : '×'}
          </div>)}
          {row.tariff && <p>{t('Biểu cước')} #{row.tariff.id} · v{row.tariff.revision} · {row.tariff.unit_price} × {row.tariff.multiplier}</p>}
        </> }} />
    </BusinessDialog>
  </div>;
}
