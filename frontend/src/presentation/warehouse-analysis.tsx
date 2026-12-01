import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Input, Select, Space, Table, Tabs, Tag } from 'antd';
import { useState } from 'react';
import { api, errorMessage } from '../infrastructure/api';
import { useLanguage } from './localization';
import { WarehouseReconciliation } from './warehouse-reconciliation';
import { BusinessDialog, DetailDrawer } from './design-system';

type Movement = { id: number; kind: string; day: string; quantity: string; lot: string; owner: string;
  reference: string; shipment_key: string | null; actor: string | null };
type Abc = { product_id: number; code: string; name: string; count: number; class: string; cumulative_percent: string };
type Proposal = { receipt_id: number; product: string; lot: string; current_location: string; proposed_location: string;
  class: string; outbound_lines: number; required_units: string };
type Snapshot = { id: number; actor: string; parameters: { start: string; end: string; owner: string };
  result: { items: Abc[] } };
type SavedProposal = { id: number; proposal: Proposal; review?: { status: string; reason: string; reviewed_by: string } };
const kinds: Record<string, string> = { inbound: 'Nhập kho', outbound: 'Xuất kho', reversal: 'Hoàn kho' };

export function WarehouseAnalysis({ tenant, day, canReview }: { tenant: string; day: string; canReview: boolean }) {
  const { t } = useLanguage();
  const [tab, setTab] = useState('movements');
  const [start, setStart] = useState(day);
  const [end, setEnd] = useState(day);
  const [owner, setOwner] = useState('');
  const [lot, setLot] = useState('');
  const [kind, setKind] = useState('');
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [aThreshold, setAThreshold] = useState('70');
  const [bThreshold, setBThreshold] = useState('90');
  const [productSearch, setProductSearch] = useState('');
  const [warehouse, setWarehouse] = useState<number>();
  const [abcWarehouse, setAbcWarehouse] = useState<number>();
  const [abcClass, setAbcClass] = useState<string>();
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [selectedSnapshot, setSelectedSnapshot] = useState<number>();
  const [reviewReason, setReviewReason] = useState('');
  const [abcDetail, setAbcDetail] = useState<Abc>();
  const [review, setReview] = useState<{ row: SavedProposal; decision: 'approved' | 'rejected' }>();
  const params = new URLSearchParams({ start, end, owner, lot, offset: String(offset), ...filters });
  if (kind) params.set('kind', kind);
  const ledgerPath = `/warehouse/movements?${params}`;
  const ledger = useQuery({
    queryKey: [tenant, ledgerPath], enabled: tab === 'movements' && !!start && !!end,
    queryFn: () => api<{ items: Movement[]; has_more: boolean }>(ledgerPath, tenant),
  });
  const abc = useQuery({
    queryKey: [tenant, 'warehouse-abc', start, end, owner, aThreshold, bThreshold, abcWarehouse],
    enabled: tab === 'abc' && !!owner && !!start && !!end && !!aThreshold && !!bThreshold,
    queryFn: () => api<{ items: Abc[] }>(`/warehouse/abc?${new URLSearchParams({
      start, end, owner, a_threshold: aThreshold, b_threshold: bThreshold,
      ...(abcWarehouse ? { warehouse_id: String(abcWarehouse) } : {}),
    })}`, tenant),
  });
  const warehouses = useQuery({
    queryKey: [tenant, 'warehouse-report-options'], enabled: tab === 'recommendations' || tab === 'abc',
    queryFn: () => api<{ id: number; code: string; name: string; kind: string }[]>('/warehouse/hierarchy', tenant),
  });
  const recommendations = useQuery({
    queryKey: [tenant, 'warehouse-recommendations', start, end, owner, warehouse],
    enabled: tab === 'recommendations' && !!warehouse && !!owner && !!start && !!end,
    queryFn: () => api<{ status: string; items: Proposal[] }>(`/warehouse/storage-recommendations?${new URLSearchParams({
      start, end, owner, warehouse_id: String(warehouse),
    })}`, tenant),
  });
  const snapshots = useQuery({
    queryKey: [tenant, 'warehouse-abc-history', owner], enabled: tab === 'abc',
    queryFn: () => api<Snapshot[]>(`/warehouse/abc-history?owner=${encodeURIComponent(owner)}`, tenant),
  });
  const saved = useQuery({
    queryKey: [tenant, 'warehouse-proposal-history'], enabled: tab === 'recommendations',
    queryFn: () => api<SavedProposal[]>('/warehouse/recommendation-history', tenant),
  });
  const snapshot = snapshots.data?.find(item => item.id === selectedSnapshot);
  const abcRows = snapshot?.result.items ?? abc.data?.items;
  const classes = ['A', 'B', 'C', 'no_activity'];
  const distribution = new Map(classes.map(value => [value, abcRows?.filter(item => item.class === value).length ?? 0]));
  async function write(path: string, body: object, refresh: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await api(path, tenant, { method: 'POST', body: JSON.stringify(body) });
      await refresh();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  async function download() {
    setError('');
    try {
      const response = await fetch(`/api${ledgerPath}&export=true`, { headers: { 'X-Tenant': tenant } });
      if (!response.ok) throw new Error();
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = 'warehouse-movements.csv';
      link.click();
      URL.revokeObjectURL(url);
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }
  const problem = tab === 'movements' ? ledger.error : tab === 'abc' ? abc.error ?? snapshots.error
    : tab === 'recommendations' ? warehouses.error ?? recommendations.error ?? saved.error : undefined;
  return <>
    <Space wrap>
      <label>{t('Bắt đầu')} <input type="date" value={start} onChange={event => { setStart(event.target.value); setOffset(0); }} /></label>
      <label>{t('Kết thúc')} <input type="date" value={end} onChange={event => { setEnd(event.target.value); setOffset(0); }} /></label>
      <Input.Search aria-label={t('Chủ hàng')} placeholder={t('Chủ hàng')} allowClear onSearch={value => { setOwner(value); setOffset(0); }} />
    </Space>
    {(problem || error) && <Alert type="error" message={t(error || errorMessage(problem))} />}
    <Tabs activeKey={tab} onChange={setTab} items={[
      { key: 'reconciliation', label: t('Đối soát tồn kho'), children: tab === 'reconciliation' &&
        <WarehouseReconciliation tenant={tenant} start={start} end={end} owner={owner} /> },
      { key: 'movements', label: t('Báo cáo biến động kho'), children: <>
        <Space wrap>
          <Input.Search aria-label={t('Mã lô')} placeholder={t('Mã lô')} allowClear onSearch={value => { setLot(value); setOffset(0); }} />
          <Select aria-label={t('Thao tác')} placeholder={t('Thao tác')} allowClear
            options={Object.entries(kinds).map(([value, label]) => ({ value, label: t(label) }))}
            onChange={value => { setKind(value ?? ''); setOffset(0); }} />
          <Button disabled={!start || !end} onClick={() => void download()}>{t('Tải CSV')}</Button>
        </Space>
        <Space wrap>
          {[['product_id', 'ID sản phẩm'], ['location_id', 'ID vị trí'], ['reference', 'Mã phiếu nhập'],
            ['actor', 'Người cập nhật']].map(([key, label]) =>
            <Input.Search key={key} aria-label={t(label)} placeholder={t(label)} allowClear onSearch={value => {
              setFilters(previous => {
                const next = { ...previous };
                if (value.trim()) next[key] = value.trim();
                else delete next[key];
                return next;
              });
              setOffset(0);
            }} />)}
        </Space>
        <Table size="small" rowKey={row => `${row.kind}:${row.id}`} scroll={{ x: true }} pagination={false}
          dataSource={ledger.data?.items} loading={ledger.isFetching} columns={[
            { title: t('Ngày'), dataIndex: 'day' },
            { title: t('Thao tác'), render: (_, row) => t(kinds[row.kind]) },
            { title: t('Mã phiếu nhập'), dataIndex: 'reference' },
            { title: t('Chủ hàng'), dataIndex: 'owner' },
            { title: t('Mã lô'), dataIndex: 'lot' },
            { title: t('Số lượng'), dataIndex: 'quantity', render: stockQuantity },
            { title: t('Mã dòng xuất hàng'), dataIndex: 'shipment_key' },
            { title: t('Người cập nhật'), dataIndex: 'actor' },
          ]} />
        <Button disabled={!offset} onClick={() => setOffset(offset - 50)}>{t('Trang trước')}</Button>
        <Button disabled={!ledger.data?.has_more} onClick={() => setOffset(offset + 50)}>{t('Trang sau')}</Button>
      </> },
      { key: 'abc', label: t('Phân tích ABC'), children: <>
        <Alert type="info" message={t(owner ? 'ABC thử nghiệm theo tần suất dòng xuất kho' : 'Nhập mã chủ hàng để xem phân tích ABC.')} />
        <Space wrap>
          <label>A (%) <input type="number" min="1" max="98" value={aThreshold} onChange={event => setAThreshold(event.target.value)} /></label>
          <label>B (%) <input type="number" min="2" max="99" value={bThreshold} onChange={event => setBThreshold(event.target.value)} /></label>
          <Input aria-label={t('Sản phẩm')} placeholder={t('Sản phẩm')} value={productSearch}
            onChange={event => setProductSearch(event.target.value)} />
          <Select allowClear aria-label={t('Kho')} placeholder={t('Kho')} value={abcWarehouse}
            onChange={setAbcWarehouse} options={warehouses.data?.filter(row => row.kind === 'warehouse')
              .map(row => ({ value: row.id, label: `${row.code} · ${row.name}` }))} />
          <Select allowClear aria-label={t('Phân loại')} placeholder={t('Phân loại')} value={abcClass}
            onChange={setAbcClass} options={classes.map(value => ({
              value, label: value === 'no_activity' ? t('Chưa có xuất kho') : value,
            }))} />
          {canReview && <Button loading={busy} disabled={!abc.data} onClick={() => void write('/warehouse/abc-history', {
            start, end, owner, a_threshold: Number(aThreshold), b_threshold: Number(bThreshold), warehouse_id: abcWarehouse,
          }, snapshots.refetch)}>{t('Lưu phân tích ABC')}</Button>}
          <Select allowClear aria-label={t('Lịch sử ABC')} placeholder={t('Lịch sử ABC')} value={selectedSnapshot}
            onChange={setSelectedSnapshot} options={snapshots.data?.map(item => ({
              value: item.id, label: `#${item.id} · ${item.parameters.start} – ${item.parameters.end} · ${item.parameters.owner} · ${item.actor}`,
            }))} />
        </Space>
        {abcRows && <section className="abc-distribution" aria-label={t('Phân bố nhóm ABC')}>
          <h3>{t('Phân bố nhóm ABC')}</h3>
          <ul>{classes.map(value => <li key={value}>
            <span>{value === 'no_activity' ? t('Chưa có xuất kho') : value}</span>
            <span className="abc-track" aria-hidden="true"><span className={`abc-bar abc-bar-${value}`}
              style={{ width: `${100 * (distribution.get(value) ?? 0) / Math.max(abcRows.length, 1)}%` }} /></span>
            <strong>{distribution.get(value)}</strong>
          </li>)}</ul>
        </section>}
        <Table size="small" rowKey="product_id" scroll={{ x: 560 }} dataSource={abcRows?.filter(item =>
          (!abcClass || item.class === abcClass) && `${item.code} ${item.name}`.toLowerCase().includes(productSearch.trim().toLowerCase()))}
          loading={abc.isFetching} columns={[
            { title: t('Mã'), render: (_, row) => <Button type="link" onClick={() => setAbcDetail(row)}>{row.code}</Button> },
            { title: t('Sản phẩm'), dataIndex: 'name' },
            { title: t('Dòng xuất kho'), dataIndex: 'count', align: 'right' },
            { title: t('Phân loại'), render: (_, row) => row.class === 'no_activity' ? t('Chưa có xuất kho')
              : <Tag color={({ A: 'blue', B: 'cyan', C: 'orange' })[row.class]}>{row.class}</Tag> },
            { title: t('Tỷ lệ tích lũy (%)'), dataIndex: 'cumulative_percent', align: 'right' },
            ...(snapshot ? [{ title: t('Phân loại hiện tại'), render: (_: unknown, item: Abc) =>
              abc.data?.items.find(row => row.product_id === item.product_id)?.class ?? '—' }] : []),
          ]} />
      </> },
      { key: 'recommendations', label: t('Đề xuất vị trí'), children: <>
        <Select aria-label={t('Kho')} placeholder={t('Kho')} value={warehouse} onChange={setWarehouse}
          options={warehouses.data?.filter(row => row.kind === 'warehouse')
            .map(row => ({ value: row.id, label: `${row.code} · ${row.name}` }))} />
        <Alert type="info" message={t(recommendations.data?.status === 'configuration_required'
          ? 'Cần cấu hình chính sách đề xuất vị trí.' : 'Xem trước vị trí lưu kho theo ABC')} />
        <Table size="small" rowKey="receipt_id" scroll={{ x: true }} dataSource={recommendations.data?.items}
          loading={recommendations.isFetching} columns={[
            { title: t('Sản phẩm'), dataIndex: 'product' }, { title: t('Mã lô'), dataIndex: 'lot' },
            { title: t('Vị trí hiện tại'), dataIndex: 'current_location' },
            { title: t('Vị trí đề xuất'), dataIndex: 'proposed_location' },
            { title: t('Phân loại'), dataIndex: 'class' }, { title: t('Dòng xuất kho'), dataIndex: 'outbound_lines' },
            { title: t('Số lượng'), dataIndex: 'required_units' },
            ...(canReview ? [{ title: t('Thao tác'), render: (_: unknown, proposal: Proposal) =>
              <Button loading={busy} onClick={() => void write('/warehouse/recommendation-history', {
                start, end, owner, warehouse_id: warehouse, receipt_id: proposal.receipt_id,
              }, saved.refetch)}>{t('Lưu đề xuất')}</Button> }] : []),
          ]} />
        {canReview && <Input aria-label={t('Lý do duyệt')} placeholder={t('Lý do duyệt')} value={reviewReason}
          maxLength={500} onChange={event => setReviewReason(event.target.value)} />}
        <Table size="small" rowKey="id" scroll={{ x: true }} dataSource={saved.data} columns={[
          { title: t('Sản phẩm'), render: (_, row) => `#${row.id} · ${row.proposal.product} · ${row.proposal.lot}` },
          { title: t('Vị trí đề xuất'), render: (_, row) => row.proposal.proposed_location },
          { title: t('Trạng thái'), render: (_, row) => row.review
            ? `${t(({ approved: 'Đã duyệt', rejected: 'Đã từ chối', stale: 'Đề xuất đã thay đổi' })[row.review.status] ?? row.review.status)} · ${row.review.reason} · ${row.review.reviewed_by}`
            : t('Chờ duyệt') },
          { title: t('Thao tác'), render: (_, row) => canReview && !row.review && <Space>
            {(['approved', 'rejected'] as const).map(decision => <Button key={decision} loading={busy}
              disabled={!reviewReason.trim()} onClick={() => { setError(''); setReview({ row, decision }); }}>
              {t(decision === 'approved' ? 'Duyệt đề xuất' : 'Từ chối đề xuất')}
            </Button>)}
          </Space> },
        ]} />
      </> },
    ]} />
    <DetailDrawer title={t('Phân tích ABC')} open={!!abcDetail} onClose={() => setAbcDetail(undefined)}>
      {abcDetail && <dl className="operation-detail">
        <dt>{t('Sản phẩm')}</dt><dd>{abcDetail.code} · {abcDetail.name}</dd>
        <dt>{t('Phân loại')}</dt><dd>{t(abcDetail.class === 'no_activity' ? 'Chưa có xuất kho' : abcDetail.class)}</dd>
        <dt>{t('Dòng xuất kho')}</dt><dd>{abcDetail.count}</dd>
        <dt>{t('Tỷ lệ tích lũy (%)')}</dt><dd>{abcDetail.cumulative_percent}%</dd>
      </dl>}
    </DetailDrawer>
    <BusinessDialog open={!!review} title={t(review?.decision === 'approved' ? 'Duyệt đề xuất' : 'Từ chối đề xuất')}
      okText={t('Đồng ý')} okButtonProps={{ danger: review?.decision === 'rejected' }} confirmLoading={busy}
      onCancel={() => { setError(''); setReview(undefined); }}
      onOk={() => {
        if (review) void write(`/warehouse/recommendation-history/${review.row.id}/review`,
          { decision: review.decision, reason: reviewReason }, async () => {
            setReview(undefined);
            await saved.refetch();
          });
      }}>
      {error && <Alert type="error" message={t(error)} />}
      {review && <>
        <p>#{review.row.id} · {review.row.proposal.product} · {review.row.proposal.lot}</p>
        <p>{review.row.proposal.current_location} → {review.row.proposal.proposed_location}</p>
        <p>{t('Lý do duyệt')} · {reviewReason}</p>
        <Alert type="info" message={t('Duyệt đề xuất không chuyển hàng trong kho.')} />
      </>}
    </BusinessDialog>
  </>;
}
import { stockQuantity } from './stock-quantity';
