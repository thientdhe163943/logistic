import { BusinessDialog, DetailDrawer } from './design-system';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Input, Select, Space, Table, Tag } from 'antd';
import { useState } from 'react';
import { api, errorMessage } from '../infrastructure/api';
import { useLanguage } from './localization';

export type SharedResource = {
  id: number; name: string; code: string; kind: 'vehicle' | 'driver'; owned: boolean; active: boolean;
  available: boolean; permission: 'owner' | 'view' | 'use'; category?: string;
};
type Grant = { tenant: string; permission: string; existing_schedules?: string };
type Permissions = { items: Grant[]; history: (Grant & { actor: string; at: number })[] };
const labels: Record<string, string> = { owner: 'Sở hữu', view: 'Chỉ xem', use: 'Được sử dụng', revoked: 'Đã thu hồi' };

export function SharedResourcesPage({ tenant, day, canEdit, tenants }: {
  tenant: string; day: string; canEdit: boolean; tenants: { code: string; name: string }[];
}) {
  const { t, language } = useLanguage();
  const [kind, setKind] = useState<'vehicle' | 'driver'>('vehicle');
  const [selected, setSelected] = useState<SharedResource>();
  const [target, setTarget] = useState<string>();
  const [permission, setPermission] = useState('view');
  const [confirming, setConfirming] = useState(false);
  const [search, setSearch] = useState('');
  const [permissionFilter, setPermissionFilter] = useState<string>();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const records = useQuery({
    queryKey: [tenant, 'shared-resources', day, kind],
    queryFn: () => api<SharedResource[]>(`/shared-resources?day=${day}&kind=${kind}`, tenant),
  });
  const path = `/shared-resources/${selected?.id}/permissions`;
  const grants = useQuery({
    queryKey: [tenant, path], enabled: !!selected?.owned && canEdit,
    queryFn: () => api<Permissions>(path, tenant),
  });
  async function save() {
    if (!target || busy || !selected?.owned || !canEdit) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await api<Grant>(`${path}/${encodeURIComponent(target)}`, tenant,
        { method: 'PUT', body: JSON.stringify({ permission }) });
      setMessage(result.existing_schedules ? 'Lịch hiện có cần được xem xét' : 'Đã lưu quyền tài nguyên');
      setConfirming(false);
      await grants.refetch();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  return <>
    <Space wrap>
      <Select aria-label={t('Loại tài nguyên')} value={kind} onChange={setKind}
        options={[{ value: 'vehicle', label: t('Xe') }, { value: 'driver', label: t('Tài xế') }]} />
      <Input aria-label={t('Tìm kiếm')} placeholder={t('Tìm kiếm')} value={search} onChange={event => setSearch(event.target.value)} />
      <Select aria-label={t('Quyền tài nguyên')} placeholder={t('Quyền tài nguyên')} allowClear
        value={permissionFilter} onChange={setPermissionFilter} options={['owner', 'view', 'use']
          .map(value => ({ value, label: t(labels[value]) }))} />
    </Space>
    {records.error && <Alert type="error" message={t(errorMessage(records.error))} />}
    <Table size="small" rowKey="id" scroll={{ x: 660 }} loading={records.isFetching}
      dataSource={records.data?.filter(row => (!permissionFilter || row.permission === permissionFilter) &&
        `${row.code} ${row.name}`.toLowerCase().includes(search.trim().toLowerCase()))}
      columns={[
        { title: t('Mã'), dataIndex: 'code' }, { title: t('Tên'), dataIndex: 'name' },
        { title: t('Quyền tài nguyên'), render: (_, row) => <Tag color={row.permission === 'view' ? undefined : 'blue'}>{t(labels[row.permission])}</Tag> },
        { title: t('Trạng thái'), render: (_, row) => t(row.available ? 'Sẵn sàng' : 'Không sẵn sàng') },
        { title: t('Thao tác'), render: (_, row) => row.owned && canEdit && <Button size="small" onClick={() => {
          setSelected(row);
          setError('');
          setMessage('');
          setTarget(undefined);
          setPermission('view');
        }}>{t('Quản lý quyền dùng chung')}</Button> },
      ]} />
    <DetailDrawer open={!!selected} title={t('Quản lý quyền dùng chung')} width={560} keyboard={!confirming}
      onClose={() => { if (!confirming) setSelected(undefined); }}>
      <p>{selected?.code} · {selected?.name}</p>
      {(error || grants.error) && <Alert type="error" message={t(error || errorMessage(grants.error))} />}
      {message && <Alert type="info" message={t(message)} />}
      <Space wrap>
        <Select aria-label={t('Đơn vị nhận quyền')} placeholder={t('Đơn vị nhận quyền')} value={target} onChange={setTarget}
          options={tenants.filter(item => item.code !== tenant).map(item => ({ value: item.code, label: item.code }))} />
        <Select aria-label={t('Quyền tài nguyên')} value={permission} onChange={setPermission}
          options={['view', 'use', 'revoked'].map(value => ({ value, label: t(labels[value]) }))} />
        <Button type="primary" onClick={() => { setError(''); setConfirming(true); }}
          disabled={!target} loading={busy}>{t('Lưu')}</Button>
      </Space>
      <Table size="small" rowKey="tenant" pagination={false} loading={grants.isFetching} dataSource={grants.data?.items}
        columns={[{ title: t('Đơn vị'), dataIndex: 'tenant' },
          { title: t('Quyền tài nguyên'), render: (_, row) => t(labels[row.permission]) }]} />
      <h3>{t('Lịch sử')}</h3>
      <ul>{grants.data?.history.map((row, index) => <li key={index}>
        {new Intl.DateTimeFormat(language, { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Tokyo' })
          .format(new Date(row.at * 1000))} · {row.tenant} · {t(labels[row.permission])} · {row.actor}
      </li>)}</ul>
    </DetailDrawer>
    <BusinessDialog open={!!selected && confirming} title={t('Xác nhận đổi quyền tài nguyên')} zIndex={1100}
      onOk={() => void save()} onCancel={() => setConfirming(false)} confirmLoading={busy}
      okText={t('Đồng ý')} okButtonProps={{ danger: permission === 'revoked' }}>
      {error && <Alert type="error" message={t(error)} />}
      <p>{selected?.code} · {selected?.name} · {target} · {t(labels[permission])}</p>
      <Alert type="warning" message={t(permission === 'revoked' ? 'Lịch hiện có cần được xem xét khi thu hồi quyền.'
        : 'Quyền mới áp dụng cho đơn vị nhận quyền đã chọn.')} />
    </BusinessDialog>
  </>;
}
