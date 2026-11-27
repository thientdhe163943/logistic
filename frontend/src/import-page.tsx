import { useLanguage } from './localization';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Modal, Select, Table, Tag, Upload } from 'antd';
import { useState } from 'react';
import { api, ApiError, errorMessage } from './api';

const owners = [
  { value: '', label: 'Tự nhận diện' }, { value: 'sanko', label: 'Sanko' }, { value: 'sanyo', label: 'Sanyo' },
  { value: 'ace', label: 'Ace' }, { value: 'otsuka', label: 'Otsuka' },
];
const labels: Record<string, string> = {
  missing_store_or_product_code: 'Thiếu mã điểm giao hoặc mã sản phẩm.',
  invalid_number: 'Vui lòng kiểm tra định dạng số.',
  invalid_delivery_date: 'Vui lòng kiểm tra ngày giao.',
  nonpositive_quantity: 'Số lượng phải lớn hơn 0.',
  negative_shipment_measure: 'Khối lượng và giá trị quy đổi không được âm.',
  store_master_missing: 'Điểm giao chưa có trong danh mục', product_master_missing: 'Sản phẩm chưa có trong danh mục',
  saisu_precedence_pending: 'Thứ tự ưu tiên khi tính saisu đang chờ xác nhận', saisu_unavailable: 'Chưa có giá trị saisu',
};
type Row = {
  row: number; date: string; store_code: string; store_name: string; product_code: string;
  quantity: string; warnings: string[]; saisu: string | null; computed_weight: string | null;
};
type Preview = { owner: string; filename: string; encoding: string; rows: Row[]; errors: { row: number; code: string }[] };
type Batch = { id: number; owner: string; filename: string; count: number };

export function ImportPage({ tenant, day, canImport }: { tenant: string; day: string; canImport: boolean }) {
  const { t } = useLanguage();
  const ownerOptions = owners.map(option => ({ ...option, label: t(option.label) }));
  const [owner, setOwner] = useState('');
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState<Preview>();
  const [previewDay, setPreviewDay] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState<number>();
  const [busy, setBusy] = useState(false);
  const [confirmAppend, setConfirmAppend] = useState(false);
  const history = useQuery({ queryKey: ['imports', tenant], queryFn: () => api<Batch[]>('/imports', tenant) });
  const currentPreview = day === previewDay ? preview : undefined;
  async function submit(action: 'preview' | 'commit', append = false) {
    if (!file || !day) return;
    const body = new FormData();
    body.set('file', file);
    body.set('owner', action === 'commit' ? currentPreview?.owner ?? owner : owner);
    body.set('selected_date', day);
    body.set('append', String(append));
    setBusy(true);
    setError('');
    setSaved(undefined);
    try {
      if (action === 'preview') {
        setPreview(undefined);
        const result = await api<Preview>('/imports/preview', tenant, { method: 'POST', body });
        setPreviewDay(day);
        setPreview(result);
      } else {
        const result = await api<Batch>('/imports', tenant, { method: 'POST', body });
        setSaved(result.count);
        setPreview(undefined);
        setFile(undefined);
        await history.refetch();
      }
    } catch (cause) {
      if (cause instanceof ApiError && cause.message === 'append_confirmation_required') setConfirmAppend(true);
      else setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  return <>
    {error && <Alert type="error" showIcon message={t(error)} />}
    {saved !== undefined && <Alert type="success" showIcon message={t('Đã nhập {count} dòng.', { count: saved })} />}
    {canImport ? <>
      <div className="toolbar">
        <label>{t("Chủ hàng")} <Select aria-label={t("Chủ hàng")} value={owner} options={ownerOptions} disabled={busy}
          onChange={value => { setOwner(value); setPreview(undefined); }} /></label>
        <Button type="primary" disabled={!file || !day} loading={busy} onClick={() => submit('preview')}>{t("Xem trước")}</Button>
      </div>
      <Upload.Dragger accept=".csv,.tsv,.xlsx,.xls" showUploadList={false} disabled={busy}
        beforeUpload={value => { setFile(value); setPreview(undefined); setSaved(undefined); return false; }}>
        <strong>{file?.name ?? t('Chọn hoặc kéo thả tệp')}</strong><p>CSV・TSV・XLSX・XLS</p>
      </Upload.Dragger>
      {currentPreview && <>
        <div className="toolbar">
          <h2>{t("Xem trước")}</h2><Tag>{currentPreview.encoding}</Tag><span>{t('{count} dòng', { count: currentPreview.rows.length })}</span>
          <Button type="primary" loading={busy} disabled={!currentPreview.rows.length || currentPreview.errors.length > 0}
            onClick={() => submit('commit')}>{t("Nhập dữ liệu")}</Button>
        </div>
        {currentPreview.errors.length > 0 && <Alert type="error" showIcon message={t('{count} lỗi nhập liệu', { count: currentPreview.errors.length })}
          description={<ul>{currentPreview.errors.map(e => <li key={e.row}>{t("Dòng")} {e.row}: {t(labels[e.code] ?? e.code)}</li>)}</ul>} />}
        <Table size="small" rowKey="row" scroll={{ x: 680 }} dataSource={currentPreview.rows} pagination={{ pageSize: 20 }}
          columns={[
            { title: t('Dòng'), dataIndex: 'row' }, { title: t('Ngày giao'), dataIndex: 'date' },
            { title: t('Mã điểm giao'), dataIndex: 'store_code' }, { title: t('Điểm giao'), dataIndex: 'store_name' },
            { title: t('Mã sản phẩm'), dataIndex: 'product_code' }, { title: t('Số lượng'), dataIndex: 'quantity' },
            { title: t('Saisu'), dataIndex: 'saisu', render: (value: string | null) => value ?? '—' },
            { title: t('Khối lượng (kg)'), dataIndex: 'computed_weight', render: (value: string | null) => value ?? '—' },
            { title: t('Cảnh báo'), dataIndex: 'warnings', render: (warnings: string[]) => warnings.map(w => <Tag color="orange" key={w}>{t(labels[w] ?? w)}</Tag>) },
          ]} />
      </>}
    </> : <Alert type="info" showIcon message={t("Đơn vị này chưa thể nhập dữ liệu.")} />}
    <h2>{t("Lịch sử nhập dữ liệu")}</h2>
    {history.error && <Alert type="error" showIcon message={t(errorMessage(history.error))} />}
    <Table size="small" rowKey="id" loading={history.isFetching} dataSource={history.data} pagination={{ pageSize: 15 }}
      columns={[{ title: t('Chủ hàng'), dataIndex: 'owner', render: (value: string) => ownerOptions.find(o => o.value === value)?.label ?? value },
        { title: t('Tên tệp'), dataIndex: 'filename' }, { title: t('Số dòng'), dataIndex: 'count' }]} />
    <Modal title={t("Xác nhận nhập bổ sung")} open={confirmAppend} okText={t("Nhập bổ sung")} onCancel={() => setConfirmAppend(false)}
      onOk={() => { setConfirmAppend(false); void submit('commit', true); }}>
      {t("Đã có dữ liệu cùng ngày giao và chủ hàng. Bạn có muốn thêm các dòng chưa trùng không?")}
    </Modal>
  </>;
}
