import { BusinessDialog } from './design-system';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Input, Select, Space, Table } from 'antd';
import { useState } from 'react';
import { api, errorMessage } from '../infrastructure/api';
import { useLanguage } from './localization';

type Catalog = { key: string; title: string }[];
type Document = {
  title: string; day: string; status: string;
  sections: { group: string; rows: {
    key: string; owner: string; store_name: string; product_code: string; quantity: string;
    vehicle: string; carrier: string; location: string; lot_display: string; picked: string | null;
  }[] }[];
};

export function DocumentPanel({ tenant, day, vehicles, fixedVehicleId, compact = false }: {
  tenant: string; day: string; vehicles: { id: number; name: string }[]; fixedVehicleId?: number; compact?: boolean;
}) {
  const { t, language } = useLanguage();
  const [open, setOpen] = useState(false);
  const [template, setTemplate] = useState('dispatch');
  const [vehicle, setVehicle] = useState<number>();
  const [owner, setOwner] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const query = useQuery({ queryKey: ['document-types', tenant], enabled: open,
    queryFn: () => api<Catalog>('/documents', tenant) });
  const params = new URLSearchParams();
  if (owner) params.set('owner', owner);
  const vehicleId = fixedVehicleId ?? vehicle;
  if (vehicleId !== undefined && template !== 'otsuka-stock') params.set('vehicle_id', String(vehicleId));
  const path = `/documents/${day}/${template}?${params}`;
  const preview = useQuery({ queryKey: ['document-preview', tenant, path], enabled: open && Boolean(day),
    queryFn: () => api<Document>(path, tenant) });

  async function download() {
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`/api${path}&pdf=true`, { headers: { 'X-Tenant': tenant } });
      if (!response.ok || !response.headers.get('content-type')?.startsWith('application/pdf')) throw new Error();
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = `${template}-${day}${vehicleId !== undefined && template !== 'otsuka-stock' ? `-vehicle-${vehicleId}` : ''}.pdf`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setError('Không thể tải tài liệu PDF.');
    } finally {
      setBusy(false);
    }
  }
  const data = preview.data;
  return <>
    <Button size={compact ? 'small' : undefined} disabled={!day} onClick={() => setOpen(true)}>
      {compact ? (language === 'ja' ? '帳票' : 'Chứng từ') : t('Chứng từ tiếng Nhật')}
    </Button>
    <BusinessDialog open={open} title={t('Chứng từ tiếng Nhật')} onCancel={() => setOpen(false)} width={950}
      footer={<Button type="primary" loading={busy} disabled={!data || preview.isFetching}
        onClick={() => void download()}>{t('Tải PDF')}</Button>}>
      <Space wrap>
        <Select aria-label={t('Loại chứng từ')} value={template} onChange={setTemplate}
          loading={query.isFetching} options={query.data?.filter(item => fixedVehicleId === undefined || item.key !== 'otsuka-stock')
            .map(item => ({ value: item.key, label: item.title }))} />
        <Input aria-label={t('Chủ hàng')} placeholder={t('Mã chủ hàng')} maxLength={80}
          onChange={event => setOwner(event.target.value.trim())} />
        {fixedVehicleId !== undefined && <strong>{vehicles.find(item => item.id === fixedVehicleId)?.name}</strong>}
        {fixedVehicleId === undefined && template !== 'otsuka-stock' && <Select aria-label={t('Xe')} placeholder={t('Xe')} allowClear
          value={vehicle} onChange={setVehicle}
          options={vehicles.map(item => ({ value: item.id, label: item.name }))} />}
      </Space>
      {(error || query.error || preview.error) && <Alert type="error" message={t(error || errorMessage(query.error ?? preview.error))} />}
      {data && <p>{data.title} · {data.day} · {data.status} · PROVISIONAL_TEMPLATE</p>}
      <Table size="small" scroll={{ x: 720 }} loading={preview.isFetching}
        rowKey={row => row.identity}
        dataSource={data?.sections.flatMap((group, i) => group.rows.map((row, j) => ({
          ...row, identity: `${i}:${j}`, group: group.group,
        })))}
        columns={template === 'vehicle-summary' ? [
          { title: '車両', dataIndex: 'vehicle' }, { title: '運転者', dataIndex: 'driver' },
          { title: '納品先数', dataIndex: 'stop_count' }, { title: '明細数', dataIndex: 'line_count' },
          { title: 'ケース', dataIndex: 'quantity', align: 'right' }, { title: '重量kg', dataIndex: 'weight', align: 'right' },
        ] : [
          { title: '区分', dataIndex: 'group' }, { title: '荷主', dataIndex: 'owner' },
          { title: '納品先', dataIndex: 'store_name' }, { title: '商品', dataIndex: 'product_code' },
          { title: '数量', dataIndex: 'quantity', align: 'right' }, { title: '番地', dataIndex: 'location' },
          { title: 'ロット', dataIndex: 'lot_display' }, { title: '引当', dataIndex: 'picked', align: 'right' },
        ]} />
    </BusinessDialog>
  </>;
}
