import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Form, Input, Select, Space, Table } from 'antd';
import { useState } from 'react';
import { api, errorMessage } from '../infrastructure/api';
import { useLanguage } from './localization';
import { BusinessDialog, DetailDrawer } from './design-system';

type Change = { id: number; key: string; owner: string; action: string; original: Record<string, string>;
  updated: Record<string, string>; impacts: string[]; reason: string; slip: string; line: string;
  review?: { decision: string; reason: string; actor: string } };
const route = '/shipments/changes';

export function ShipmentChanges({ tenant, day, canEdit }: { tenant: string; day: string; canEdit: boolean }) {
  const { t } = useLanguage();
  const [form] = Form.useForm();
  const action = Form.useWatch('action', form);
  const [preview, setPreview] = useState<Change>();
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [reviewFilter, setReviewFilter] = useState<string>();
  const [detail, setDetail] = useState<Change>();
  const [review, setReview] = useState<{ row: Change; decision: 'accepted' | 'rejected' }>();
  const history = useQuery({ queryKey: [tenant, route], queryFn: () => api<Change[]>(route, tenant) });
  const reviewTitle = t(review?.decision === 'accepted' ? 'Duyệt đề xuất' : 'Từ chối');
  async function send(path: string, data: object, onSuccess: (result: Change) => void) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const body = Object.fromEntries(Object.entries(data).filter(([, value]) => value != null && value !== ''));
      onSuccess(await api<Change>(path, tenant, { method: 'POST', body: JSON.stringify(body) }));
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  function details(row: Change) {
    return <>
      <p>{row.slip && `${row.slip} / ${row.line} · `}{row.reason}</p>
      <p>{row.original.day} · {row.original.quantity} → {row.updated.day} · {row.updated.quantity}</p>
      <p>{t('Ảnh hưởng dự kiến')} · {row.impacts.map(value =>
        t(({ dispatch: 'Điều xe', inventory: 'Tồn kho', billing: 'Hóa đơn', import: 'Nhập dữ liệu' })[value] ?? value)).join(' · ')}</p>
    </>;
  }
  return <>
    <Alert type="info" message={t('C13 thử nghiệm · quyết định duyệt được lưu riêng')} />
    {(!review && error || history.error) && <Alert type="error" message={t(error || errorMessage(history.error))} />}
    {canEdit && <Form form={form} layout="vertical" initialValues={{ day, action: 'correction' }}
      onValuesChange={() => setPreview(undefined)}
      onFinish={values => void send(route + '/preview', values, setPreview)}>
      <Space wrap align="start">
        <Form.Item name="day" label={t('Ngày giao')} rules={[{ required: true }]}><Input type="date" /></Form.Item>
        <Form.Item name="key" label={t('Mã dòng xuất hàng')} rules={[{ required: true }]}><Input placeholder="123:4" /></Form.Item>
        <Form.Item name="slip" label={t('Số phiếu nguồn')}><Input maxLength={80} /></Form.Item>
        <Form.Item name="line" label={t('Dòng')}><Input maxLength={80} /></Form.Item>
        <Form.Item name="action" label={t('Thao tác')}>
          <Select options={[{ value: 'correction', label: t('Hiệu chỉnh') }, { value: 'cancellation', label: t('Đề nghị hủy phiếu') }]} />
        </Form.Item>
      </Space>
      {action !== 'cancellation' && <Space wrap>
        <Form.Item name="quantity" label={t('Số lượng mới')} preserve={false}><Input inputMode="decimal" /></Form.Item>
        <Form.Item name="delivery_day" label={t('Ngày giao mới')} preserve={false}><Input type="date" /></Form.Item>
      </Space>}
      <Form.Item name="reason" label={t('Lý do đề nghị')} rules={[{ required: true }]}><Input maxLength={500} /></Form.Item>
      <Space>
        <Button htmlType="submit" loading={busy}>{t('Xem trước')}</Button>
        <Button disabled={!preview} loading={busy} onClick={() => void send(route, form.getFieldsValue(), () => {
          setPreview(undefined);
          void history.refetch();
        })}>{t('Lưu đề xuất')}</Button>
      </Space>
      {preview && details(preview)}
    </Form>}
    {canEdit && <Input aria-label={t('Lý do duyệt')} placeholder={t('Lý do duyệt')} value={reason}
      maxLength={500} onChange={event => setReason(event.target.value)} />}
    <div className="toolbar">
      <Select allowClear value={reviewFilter} onChange={setReviewFilter} aria-label={t('Trạng thái')}
        placeholder={t('Trạng thái')} options={[{ value: 'pending', label: t('Chờ duyệt') },
          { value: 'accepted', label: t('Đã duyệt') }, { value: 'rejected', label: t('Đã từ chối') }]} />
    </div>
    <Table size="small" rowKey="id" scroll={{ x: 680 }} loading={history.isFetching}
      dataSource={history.data?.filter(row => !reviewFilter || (row.review?.decision ?? 'pending') === reviewFilter)}
      columns={[
        { title: t('Mã dòng xuất hàng'), render: (_, row) => <Button type="link" onClick={() => setDetail(row)}>{row.key}</Button> },
        { title: t('Chủ hàng'), dataIndex: 'owner' },
        { title: t('Thao tác'), render: (_, row) => t(row.action === 'correction' ? 'Hiệu chỉnh' : 'Đề nghị hủy phiếu') },
        { title: t('Trạng thái'), render: (_, row) => row.review
          ? `${t(row.review.decision === 'accepted' ? 'Đã duyệt' : 'Đã từ chối')} · ${row.review.actor} · ${row.review.reason}`
          : t('Chờ duyệt') },
        { title: t('Lý do duyệt'), render: (_, row) => canEdit && !row.review && <Space>
          {(['accepted', 'rejected'] as const).map(decision => <Button key={decision} loading={busy}
            disabled={!reason.trim()} onClick={() => { setError(''); setReview({ row, decision }); }}>
            {t(decision === 'accepted' ? 'Duyệt đề xuất' : 'Từ chối')}
          </Button>)}
        </Space> },
      ]} />
    <DetailDrawer title={t(detail?.action === 'cancellation' ? 'Đề nghị hủy phiếu' : 'Hiệu chỉnh')}
      open={!!detail} onClose={() => setDetail(undefined)}>
      {detail && <><p>{detail.key} · {detail.owner}</p>{details(detail)}</>}
    </DetailDrawer>
    <BusinessDialog title={reviewTitle} open={!!review} confirmLoading={busy}
      okText={reviewTitle} okButtonProps={{ danger: review?.decision === 'rejected' }}
      onCancel={() => { setError(''); setReview(undefined); }}
      onOk={() => {
        if (review) void send(`${route}/${review.row.id}/review`, { decision: review.decision, reason }, () => {
          setReview(undefined);
          void history.refetch();
        });
      }}>
      {error && <Alert type="error" message={t(error)} />}
      {review && <>
        <p>{review.row.key} · {review.row.owner} · {t(review.row.action === 'cancellation' ? 'Đề nghị hủy phiếu' : 'Hiệu chỉnh')}</p>
        {details(review.row)}
        <p>{t('Lý do duyệt')} · {reason}</p>
        <Alert type="info" message={t('Quyết định duyệt được lưu riêng.')} />
      </>}
    </BusinessDialog>
  </>;
}
