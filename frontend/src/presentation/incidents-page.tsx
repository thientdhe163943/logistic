import { BusinessDialog, DetailDrawer, FormSelect } from './design-system';
import { Alert, Button, Form, Input, Select, Space, Table, Tabs, Tag } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api, errorMessage } from '../infrastructure/api';
import { useLanguage } from './localization';

type Entry = { id: number; revision: number; day: string; owner: string; product?: string; lot?: string;
  quantity?: string; origin?: string; reference?: string; insurer?: string; valuation_amount?: string;
  status?: string; actor: string; notes: string; evidence_reference?: string; damage_id?: number };
const choices: Record<string, string> = {
  warehouse: 'Tại kho', transport: 'Vận chuyển', damage: 'Hư hỏng', soiled: 'Bẩn',
  quantity_error: 'Sai số lượng', expired: 'Hết hạn', handling: 'Bốc xếp', receiving: 'Khi nhập kho',
  unknown: 'Chưa xác định', company: 'Công ty', carrier: 'Đơn vị vận chuyển', owner: 'Chủ hàng',
  draft: 'Bản nháp', under_review: 'Đang xem xét', approved: 'Đã duyệt', rejected: 'Đã từ chối',
};

export function IncidentsPage({ tenant, day, canEdit }: { tenant: string; day: string; canEdit: boolean }) {
  const { t } = useLanguage();
  const [kind, setKind] = useState('damage');
  const damage = kind === 'damage';
  const [start, setStart] = useState(day);
  const [end, setEnd] = useState(day);
  const [filter, setFilter] = useState('');
  const [classification, setClassification] = useState<string>();
  const [editing, setEditing] = useState<Entry | 'new'>();
  const [history, setHistory] = useState<Entry[]>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [detail, setDetail] = useState<Entry>();
  const [form] = Form.useForm();
  const source = Form.useWatch('origin', form);
  const endpoint = `/incidents/${kind}`;
  const records = useQuery({
    queryKey: [tenant, endpoint, start, end], enabled: !!start && !!end,
    queryFn: () => api<Entry[]>(`${endpoint}?start=${start}&end=${end}`, tenant),
  });
  function open(entry?: Entry) {
    form.resetFields();
    form.setFieldsValue(entry ?? {
      day, origin: 'warehouse', category: 'damage', cause: 'unknown', responsibility: 'unknown', status: 'draft',
    });
    setError('');
    setEditing(entry ?? 'new');
  }
  async function save(values: Record<string, unknown>) {
    if (busy || !editing) return;
    setBusy(true);
    setError('');
    const body = Object.fromEntries(Object.entries(values).filter(([, value]) => value !== '' && value != null));
    if (damage && source === 'warehouse') {
      delete body.shipment_key;
      delete body.shipment_event_id;
    } else if (damage) {
      delete body.receipt_id;
    }
    try {
      const existing = editing && editing !== 'new' ? editing : undefined;
      await api(existing ? `${endpoint}/${existing.id}` : endpoint, tenant, {
        method: existing ? 'PUT' : 'POST', body: JSON.stringify({ ...body, revision: existing?.revision }),
      });
      await records.refetch();
      setEditing(undefined);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  function field(name: string, label: string, required = false, inputMode?: 'numeric' | 'decimal') {
    return <Form.Item name={name} label={t(label)} rules={[{ required }]}><Input inputMode={inputMode} /></Form.Item>;
  }
  function selectField(name: string, label: string, values: string[]) {
    return <Form.Item name={name} label={t(label)} rules={[{ required: true }]}>
      <FormSelect options={values.map(value => ({ value, label: t(choices[value] ?? value) }))} />
    </Form.Item>;
  }
  return <>
    <Tabs activeKey={kind} onChange={value => { setKind(value); setError(''); setClassification(undefined); }} items={[
      { key: 'damage', label: t('Hư hỏng') }, { key: 'insurance', label: t('Bảo hiểm') },
    ]} />
    {(!editing && error || records.error) && <Alert type="error" message={t(error || errorMessage(records.error))} />}
    <Space wrap>
      <label>{t('Bắt đầu')} <input type="date" value={start} onChange={event => setStart(event.target.value)} /></label>
      <label>{t('Kết thúc')} <input type="date" value={end} onChange={event => setEnd(event.target.value)} /></label>
      <Input aria-label={t('Tìm kiếm')} placeholder={t('Tìm kiếm')} value={filter} onChange={event => setFilter(event.target.value)} />
      <Select allowClear aria-label={t(damage ? 'Nguồn' : 'Trạng thái')} placeholder={t(damage ? 'Nguồn' : 'Trạng thái')}
        value={classification} onChange={setClassification} options={(damage ? ['warehouse', 'transport']
          : ['draft', 'under_review', 'approved', 'rejected']).map(value => ({ value, label: t(choices[value]) }))} />
      {canEdit && <Button type="primary" onClick={() => open()}>{t('Thêm mới')}</Button>}
    </Space>
    <Table size="small" rowKey="id" scroll={{ x: 840 }} loading={records.isFetching} dataSource={records.data?.filter(row =>
      (!classification || classification === (damage ? row.origin : row.status)) &&
      [row.id, row.owner, row.product, row.reference, row.lot, row.insurer].join(' ').toLowerCase().includes(filter.toLowerCase()))}
      columns={[
        { title: 'ID', render: (_, row) => <Button type="link" onClick={() => setDetail(row)}>{row.id}</Button> },
        { title: t('Ngày'), dataIndex: 'day' }, { title: t('Chủ hàng'), dataIndex: 'owner' },
        ...(damage ? [
          { title: t('Sản phẩm'), dataIndex: 'product' }, { title: t('Mã lô'), dataIndex: 'lot' },
          { title: t('Số lượng'), dataIndex: 'quantity', align: 'right' as const }, { title: t('Nguồn'), render: (_: unknown, row: Entry) => t(choices[row.origin ?? ''] ?? '') },
          { title: t('Giá trị hư hỏng'), align: 'right' as const, render: (_: unknown, row: Entry) => row.valuation_amount == null
            ? t('Thiếu đơn giá') : `${row.valuation_amount} JPY` },
        ] : [{ title: t('Mã hồ sơ'), dataIndex: 'reference' }, { title: t('ID hư hỏng'), dataIndex: 'damage_id' },
          { title: t('Đơn vị bảo hiểm'), dataIndex: 'insurer' },
          { title: t('Trạng thái'), render: (_: unknown, row: Entry) => row.status &&
            <Tag color={row.status === 'approved' ? 'green' : row.status === 'rejected' ? 'red' : 'default'}>{t(choices[row.status] ?? row.status)}</Tag> }]),
        { title: t('Thao tác'), render: (_, row) => <Space>
          {canEdit && <Button size="small" onClick={() => open(row)}>{t('Sửa')}</Button>}
          <Button size="small" onClick={() => {
            void api<Entry[]>(`${endpoint}/${row.id}/history`, tenant).then(setHistory).catch(cause => setError(errorMessage(cause)));
          }}>{t('Lịch sử')}</Button>
        </Space> },
      ]} />
    <BusinessDialog forceRender open={!!editing} title={t(damage ? 'Hư hỏng' : 'Bảo hiểm')} onCancel={() => setEditing(undefined)}
      okText={t('Lưu')} cancelText={t('Hủy')} onOk={() => form.submit()} confirmLoading={busy}>
      {error && <Alert type="error" message={t(error)} />}
      <Form form={form} layout="vertical" disabled={busy} scrollToFirstError={{ focus: true }} onFinish={save}>
        <Form.Item name="day" label={t('Ngày')} rules={[{ required: true }]}><Input type="date" /></Form.Item>
        {damage ? <>
          {field('product_id', 'ID sản phẩm', true, 'numeric')}{field('lot', 'Mã lô', true)}
          {field('quantity', 'Số lượng', true, 'decimal')}
          {selectField('origin', 'Nguồn', ['warehouse', 'transport'])}
          {source === 'transport' ? <>{field('shipment_event_id', 'ID xác nhận xuất', true, 'numeric')}
            {field('shipment_key', 'Mã dòng xuất hàng', true)}</> : field('receipt_id', 'ID phiếu nhập', true, 'numeric')}
          {selectField('category', 'Phân loại', ['damage', 'soiled', 'quantity_error', 'expired'])}
          {selectField('cause', 'Nguyên nhân', ['handling', 'transport', 'receiving', 'unknown'])}
          {selectField('responsibility', 'Trách nhiệm', ['company', 'carrier', 'owner', 'unknown'])}
          <Form.Item name="insurance_required" label={t('Yêu cầu bảo hiểm')}>
            <Select options={[{ value: false, label: t('Không') }, { value: true, label: t('Có') }]} />
          </Form.Item>
        </> : <>
          {field('damage_id', 'ID hư hỏng', true, 'numeric')}{field('reference', 'Mã hồ sơ', true)}
          {field('insurer', 'Đơn vị bảo hiểm', true)}
          {field('requested_amount', 'Số tiền yêu cầu', false, 'decimal')}
          {field('approved_amount', 'Số tiền được duyệt', false, 'decimal')}
          {selectField('status', 'Trạng thái', ['draft', 'under_review', 'approved', 'rejected'])}
        </>}
        {field('evidence_reference', 'Tham chiếu bằng chứng')}
        <Form.Item name="notes" label={t('Ghi chú')}><Input.TextArea maxLength={500} /></Form.Item>
      </Form>
    </BusinessDialog>
    <DetailDrawer open={!!history} title={t('Lịch sử')} onClose={() => setHistory(undefined)}>
      <ul>{history?.map(row => <li key={row.revision}>
        v{row.revision} · {row.day} · {row.actor} · {row.status ? t(choices[row.status]) : row.quantity} · {row.notes}
        {row.evidence_reference && ` · ${row.evidence_reference}`}
      </li>)}</ul>
    </DetailDrawer>
    <DetailDrawer open={!!detail} title={t(damage ? 'Hư hỏng' : 'Bảo hiểm')} onClose={() => setDetail(undefined)}>
      {detail && <dl className="operation-detail">
        <dt>ID</dt><dd>#{detail.id}</dd>
        <dt>{t('Ngày')}</dt><dd>{detail.day}</dd>
        <dt>{t('Chủ hàng')}</dt><dd>{detail.owner}</dd>
        {damage ? <>
          <dt>{t('Sản phẩm')}</dt><dd>{detail.product} · {detail.lot}</dd>
          <dt>{t('Số lượng')}</dt><dd>{detail.quantity}</dd>
          <dt>{t('Giá trị hư hỏng')}</dt><dd>{detail.valuation_amount == null ? t('Thiếu đơn giá') : `${detail.valuation_amount} JPY`}</dd>
        </> : <>
          <dt>{t('Mã hồ sơ')}</dt><dd>{detail.reference}</dd>
          <dt>{t('Đơn vị bảo hiểm')}</dt><dd>{detail.insurer}</dd>
          <dt>{t('Trạng thái')}</dt><dd>{t(choices[detail.status ?? ''] ?? '—')}</dd>
        </>}
        <dt>{t('Tham chiếu bằng chứng')}</dt><dd>{detail.evidence_reference || '—'}</dd>
        <dt>{t('Ghi chú')}</dt><dd>{detail.notes || '—'}</dd>
      </dl>}
    </DetailDrawer>
  </>;
}
