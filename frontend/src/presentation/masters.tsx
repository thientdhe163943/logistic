import { BusinessDialog, DetailDrawer } from './design-system';
import { useLanguage } from './localization';
import { CompatibilityPanel } from './compatibility-panel';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Form, Input, Select, Space, Switch, Table, Tag } from 'antd';
import { useState } from 'react';
import { api, errorMessage } from '../infrastructure/api';

const kinds = [
  ['owner', 'Chủ hàng'], ['product', 'Sản phẩm'], ['store', 'Điểm giao'], ['driver', 'Tài xế'], ['vehicle', 'Xe'],
  ['vehicle-type', 'Loại xe'], ['vendor', 'Đơn vị vận chuyển'], ['trunk-rule', 'Quy tắc vận tải tuyến trục'], ['region', 'Khu vực'],
  ['district', 'Mã địa bàn'], ['warehouse', 'Kho'], ['warehouse-group', 'Nhóm vị trí kho'], ['warehouse-location', 'Vị trí kệ'],
  ['tariff', 'Bảng cước'], ['loading-compatibility', 'Điều kiện ghép hàng'], ['map-pin', 'Ghim bản đồ'], ['business-config', 'Cấu hình nghiệp vụ'],
];
type Master = {
  id: number; code: string; name: string; owner_scope: string; attributes: Record<string, unknown>; active: boolean; revision: number;
};
type MasterList = { items: Master[]; has_more: boolean };
type FormData = { code: string; name: string; attributes: string; active: boolean; fleetCategory?: string };
const fleetCategories = [
  ['UNCLASSIFIED', 'Chưa phân loại'], ['REGULAR', 'Xe định kỳ'], ['SPOT', 'Xe thuê theo chuyến'], ['LINKER', 'Xe Linker'],
];
type AuditEvent = { actor: string; operation: string; target: string; at: number };
const auditOperations: Record<string, string> = {
  create: 'Tạo mới', update: 'Cập nhật', import: 'Nhập dữ liệu', draft_move: 'Phân xe nháp',
};

export function Masters({ tenant, canEdit }: { tenant: string; canEdit: boolean }) {
  const { language, t } = useLanguage();
  const [kind, setKind] = useState('owner');
  const [search, setSearch] = useState('');
  const [active, setActive] = useState('all');
  const [offset, setOffset] = useState(0);
  const [editing, setEditing] = useState<Master | 'new' | null>(null);
  const [showAudit, setShowAudit] = useState(false);
  const [detail, setDetail] = useState<Master>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [form] = Form.useForm<FormData>();
  const params = new URLSearchParams({ q: search, offset: String(offset) });
  if (active !== 'all') params.set('active', active);
  const records = useQuery({
    queryKey: ['masters', tenant, kind, params.toString()],
    queryFn: () => api<MasterList>(`/masters/${kind}?${params}`, tenant),
  });
  const audit = useQuery({
    queryKey: ['audit', tenant], queryFn: () => api<AuditEvent[]>('/audit', tenant), enabled: showAudit,
  });
  function open(record: Master | 'new') {
    form.setFieldsValue(record === 'new' ? { code: '', name: '', attributes: '{}', active: true, fleetCategory: 'UNCLASSIFIED' }
      : { ...record, attributes: JSON.stringify(record.attributes, null, 2),
          fleetCategory: fleetCategories.find(([code]) => code === record.attributes.fleet_category)?.[0] ?? 'UNCLASSIFIED' });
    setError('');
    setEditing(record);
  }
  async function save(values: FormData) {
    if (!editing || busy) return;
    let attributes: unknown;
    try {
      attributes = JSON.parse(values.attributes || '{}');
      if (!attributes || typeof attributes !== 'object' || Array.isArray(attributes)) throw new Error();
    } catch {
      form.setFields([{ name: 'attributes', errors: [t('Vui lòng nhập cấu hình dưới dạng đối tượng JSON.')] }]);
      form.scrollToField('attributes', { focus: true });
      return;
    }
    setBusy(true);
    setError('');
    try {
      const { fleetCategory, ...fields } = values;
      if (kind === 'vehicle' && fleetCategory) Object.assign(attributes as object, { fleet_category: fleetCategory });
      await api(editing === 'new' ? `/masters/${kind}` : `/masters/${kind}/${editing.id}`, tenant, {
        method: editing === 'new' ? 'POST' : 'PUT',
        body: JSON.stringify({ ...fields, attributes, revision: editing === 'new' ? undefined : editing.revision }),
      });
      setEditing(null);
      await records.refetch();
      if (showAudit) await audit.refetch();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  return <>
    <div className="toolbar">
      <Select showSearch optionFilterProp="label" aria-label={t("Loại danh mục")} value={kind}
        options={kinds.map(([value, label]) => ({ value, label: t(label) }))}
        onChange={value => { setKind(value); setOffset(0); }} />
      <Input.Search aria-label={t("Tìm danh mục")} placeholder={t("Tìm theo mã hoặc tên")} maxLength={160} allowClear
        onSearch={value => { setSearch(value); setOffset(0); }} />
      <Select aria-label={t("Trạng thái")} value={active} options={[{ value: 'all', label: t('Tất cả') }, { value: 'true', label: t('Đang dùng') }, { value: 'false', label: t('Ngừng dùng') }]}
        onChange={value => { setActive(value); setOffset(0); }} />
      {canEdit && <Space><Button type="primary" onClick={() => open('new')}>{t("Thêm mới")}</Button><Button onClick={() => setShowAudit(true)}>{t("Lịch sử thay đổi")}</Button></Space>}
    </div>
    {records.error && <Alert type="error" showIcon message={t(errorMessage(records.error))} />}
    {kind === 'loading-compatibility' && <details><summary>{t('Kiểm tra tương thích')}</summary>
      <CompatibilityPanel tenant={tenant} />
    </details>}
    <div data-jw-density="compact"><Table size="small" rowKey="id" scroll={{ x: 440 }} dataSource={records.data?.items ?? []}
      loading={records.isFetching} pagination={false} locale={{ emptyText: t('Không tìm thấy dữ liệu.') }}
      columns={[
        { title: t('Mã'), render: (_, row) => ['vehicle', 'driver', 'loading-compatibility'].includes(kind)
          ? <Button type="link" onClick={() => setDetail(row)}>{row.code}</Button> : row.code },
        { title: t('Tên'), dataIndex: 'name' },
        ...(['product', 'store', 'vendor', 'tariff'].includes(kind) ? [{ title: t('Chủ hàng'), dataIndex: 'owner_scope' }] : []),
        { title: t('Trạng thái'), dataIndex: 'active', render: (value: boolean) => <Tag color={value ? 'green' : 'default'}>{value ? t('Đang dùng') : t('Ngừng dùng')}</Tag> },
        ...(canEdit ? [{ title: t('Thao tác'), render: (_: unknown, record: Master) => <Button size="small" onClick={() => open(record)}>{t("Sửa")}</Button> }] : []),
      ]} /></div>
    <Space className="toolbar">
      <Button disabled={!offset} onClick={() => setOffset(value => value - 50)}>{t("Trang trước")}</Button>
      <span>{t('Trang {count}', { count: offset / 50 + 1 })}</span>
      <Button disabled={!records.data?.has_more} onClick={() => setOffset(value => value + 50)}>{t("Trang sau")}</Button>
    </Space>
    <BusinessDialog open={Boolean(editing)} title={editing === 'new' ? t('Thêm mới') : t('Sửa danh mục')} okText={t("Lưu")}
      onOk={form.submit} confirmLoading={busy} onCancel={() => setEditing(null)} cancelButtonProps={{ disabled: busy }} forceRender>
      {error && <Alert type="error" showIcon message={t(error)} />}
      <Form form={form} layout="vertical" disabled={busy} scrollToFirstError={{ focus: true }} onFinish={save}>
        <Form.Item name="code" label={t("Mã")} rules={[{ required: true }]}><Input maxLength={80} /></Form.Item>
        <Form.Item name="name" label={t("Tên")} rules={[{ required: true }]}><Input maxLength={160} /></Form.Item>
        {kind === 'vehicle' && <Form.Item name="fleetCategory" label={t('Phân loại đội xe')}>
          <Select options={fleetCategories.map(([value, label]) => ({ value, label: t(label) }))} />
        </Form.Item>}
        <Form.Item name="attributes" label={t("Cấu hình (JSON)")}><Input.TextArea rows={5} maxLength={8192} /></Form.Item>
        <Form.Item name="active" label={t("Đang dùng")} valuePropName="checked"><Switch /></Form.Item>
      </Form>
    </BusinessDialog>
    <DetailDrawer open={showAudit} title={t("Lịch sử thay đổi")} onClose={() => setShowAudit(false)} width={700}>
      {audit.error && <Alert type="error" message={t(errorMessage(audit.error))} />}
      <Table size="small" rowKey={(record, index) => `${record.target}-${record.at}-${index}`}
        scroll={{ x: 530 }} loading={audit.isFetching} dataSource={audit.data} pagination={{ pageSize: 10 }}
        columns={[{ title: t('Người thực hiện'), dataIndex: 'actor' }, { title: t('Đối tượng'), dataIndex: 'target' },
          { title: t('Thao tác'), dataIndex: 'operation', render: (value: string) => t(auditOperations[value] ?? value) },
          { title: t('Thời điểm'), dataIndex: 'at', render: (value: number) => new Date(value * 1000).toLocaleString(language === 'ja' ? 'ja-JP' : 'vi-VN', { timeZone: 'Asia/Tokyo' }) }]} />
    </DetailDrawer>
    <DetailDrawer open={!!detail} title={t(kinds.find(([value]) => value === kind)?.[1] ?? 'Danh mục và cài đặt')}
      onClose={() => setDetail(undefined)}
      extra={canEdit && detail && <Button onClick={() => { setDetail(undefined); open(detail); }}>{t('Sửa')}</Button>}>
      {detail && <>
        <dl className="operation-detail">
          <dt>{t('Mã')}</dt><dd>{detail.code}</dd>
          <dt>{t('Tên')}</dt><dd>{detail.name}</dd>
          <dt>{t('Trạng thái')}</dt><dd>{t(detail.active ? 'Đang dùng' : 'Ngừng dùng')}</dd>
        </dl>
        <h3>{t('Cấu hình (JSON)')}</h3>
        <pre className="detail-configuration">{JSON.stringify(detail.attributes, null, 2)}</pre>
      </>}
    </DetailDrawer>
  </>;
}
