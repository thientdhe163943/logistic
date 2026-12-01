import { useQuery } from '@tanstack/react-query';
import { Alert, Checkbox, Input, Space, Table } from 'antd';
import { useState } from 'react';
import { api, errorMessage } from '../infrastructure/api';
import { useLanguage } from './localization';

type Source = { movement_id: number; day: string; kind: string; delta: string };
type Balance = {
  receipt_id: number; owner: string; product_id: number; lot: string; warehouse_id: number; location_id: number;
  opening: string | null; inbound: string; outbound: string; reversal: string; expected_closing: string | null;
  recorded_closing: string | null; difference: string | null; warnings: string[]; status: string; sources: Source[];
};
const warnings: Record<string, string> = {
  negative_inventory: 'Tồn kho âm', unknown_opening_balance: 'Không xác định tồn đầu kỳ',
  incorrect_outbound_quantity: 'Bút toán xuất có dấu sai', missing_reversal_reference: 'Thiếu tham chiếu hoàn kho',
  invalid_reversal_reference: 'Tham chiếu hoàn kho không hợp lệ', unexpected_movement_kind: 'Loại bút toán chưa hỗ trợ',
};

export function WarehouseReconciliation({ tenant, start, end, owner }: {
  tenant: string; start: string; end: string; owner: string;
}) {
  const { t } = useLanguage();
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [warningsOnly, setWarningsOnly] = useState(false);
  const path = '/warehouse/reconciliation?' + new URLSearchParams({
    start, end, owner, ...filters, mismatches_only: String(warningsOnly),
  });
  const report = useQuery({
    queryKey: [tenant, path], enabled: !!start && !!end,
    queryFn: () => api<{ items: Balance[]; missing_receipt_sources: Source[] }>(path, tenant),
  });
  return <>
    <Alert type="info" message={t('Số dư dự kiến lấy từ sổ kho. Chưa có nguồn số dư độc lập để đối soát.')} />
    <Space wrap>
      {[['warehouse_id', 'ID kho'], ['location_id', 'ID vị trí'], ['product_id', 'ID sản phẩm'], ['lot', 'Mã lô']]
        .map(([key, label]) => <Input.Search key={key} placeholder={t(label)} aria-label={t(label)} allowClear
          onSearch={value => setFilters(previous => {
            const next = { ...previous };
            if (value.trim()) next[key] = value.trim();
            else delete next[key];
            return next;
          })} />)}
      <Checkbox checked={warningsOnly} onChange={event => setWarningsOnly(event.target.checked)}>
        {t('Chỉ hiện cảnh báo')}
      </Checkbox>
    </Space>
    {report.error && <Alert type="error" message={t(errorMessage(report.error))} />}
    {!!report.data?.missing_receipt_sources.length && <Alert type="warning"
      message={t('Có bút toán thiếu phiếu nhập nguồn.')}
      description={report.data.missing_receipt_sources.map(source => `#${source.movement_id} · ${source.day}`).join(', ')} />}
    <Table size="small" rowKey="receipt_id" scroll={{ x: true }} dataSource={report.data?.items} loading={report.isFetching}
      expandable={{ expandedRowRender: row => <ul>
        {row.sources.map(source => <li key={source.movement_id}>
          #{source.movement_id} · {source.day} · {t(source.kind === 'undo' ? 'Hoàn kho' : 'Xuất kho')} · {source.delta}
        </li>)}
      </ul>, rowExpandable: row => !!row.sources.length }}
      columns={[
        { title: t('Chủ hàng'), dataIndex: 'owner' }, { title: t('ID sản phẩm'), dataIndex: 'product_id' },
        { title: t('Mã lô'), dataIndex: 'lot' }, { title: t('ID kho'), dataIndex: 'warehouse_id' },
        { title: t('ID vị trí'), dataIndex: 'location_id' },
        ...([['opening', 'Tồn đầu kỳ'], ['inbound', 'Nhập kho'], ['outbound', 'Xuất kho'], ['reversal', 'Hoàn kho'],
          ['expected_closing', 'Tồn cuối kỳ dự kiến'], ['recorded_closing', 'Tồn ghi nhận'], ['difference', 'Chênh lệch']] as const)
          .map(([dataIndex, label]) => ({ title: t(label), dataIndex, render: (value: string | null) => value ?? t('Chưa có dữ liệu') })),
        { title: t('Trạng thái'), render: (_, row) => t(row.status === 'PENDING_REVIEW' ? 'Cần kiểm tra' : 'Chờ số dư độc lập') },
        { title: t('Cảnh báo'), render: (_, row) => row.warnings.map(value => t(warnings[value] ?? value)).join(' · ') },
      ]} />
  </>;
}
