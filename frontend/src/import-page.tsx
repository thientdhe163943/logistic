import { BusinessDialog } from './design-system';
import { useLanguage } from './localization';
import { CloudUploadOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Input, Select, Table, Tabs, Tag, Upload } from 'antd';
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
  const [search, setSearch] = useState('');
  const [onlyWarnings, setOnlyWarnings] = useState(false);
  const history = useQuery({ queryKey: ['imports', tenant], queryFn: () => api<Batch[]>('/imports', tenant) });
  const currentPreview = day === previewDay ? preview : undefined;
  async function submit(action: 'preview' | 'commit', append = false) {
    if (!file || !day || busy || (action === 'commit' && !currentPreview)) return;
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
        setSearch('');
        setOnlyWarnings(false);
        const result = await api<Preview>('/imports/preview', tenant, { method: 'POST', body });
        setPreviewDay(day);
        setPreview(result);
      } else {
        const result = await api<Batch>('/imports', tenant, { method: 'POST', body });
        setConfirmAppend(false);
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
    {error && !confirmAppend && <Alert type="error" showIcon message={t(error)} />}
    {saved !== undefined && <Alert type="success" showIcon message={t('Đã nhập {count} dòng.', { count: saved })} />}
    {canImport ? <>
      <div className="toolbar">
        <label>{t("Chủ hàng")} <Select aria-label={t("Chủ hàng")} value={owner} options={ownerOptions} disabled={busy}
          onChange={value => { setOwner(value); setPreview(undefined); }} /></label>
        <Button type="primary" disabled={!file || !day} loading={busy} onClick={() => submit('preview')}>{t("Xem trước")}</Button>
      </div>
      <Upload.Dragger className="shipment-upload" accept=".csv,.tsv,.xlsx,.xls" showUploadList={false} disabled={busy}
        beforeUpload={value => { setFile(value); setPreview(undefined); setSaved(undefined); return false; }}>
        <div className="upload-icon" aria-hidden="true"><CloudUploadOutlined /></div>
        <strong>{file?.name ?? t('Chọn hoặc kéo thả tệp')}</strong><p>CSV · TSV · XLSX · XLS</p>
      </Upload.Dragger>
      {currentPreview && <section className="import-review">
        <div className="toolbar">
          <h2>{t("Xem trước")}</h2><Tag>{currentPreview.owner}</Tag><Tag>{currentPreview.encoding}</Tag>
          <span>{currentPreview.filename} · {day}</span>
          <Button type="primary" loading={busy} disabled={!currentPreview.rows.length || currentPreview.errors.length > 0}
            onClick={() => submit('commit')}>{t("Nhập dữ liệu")}</Button>
        </div>
        <div className="loading-summary">
          <span>{t('Dòng hợp lệ')} <strong>{currentPreview.rows.length}</strong></span>
          <span>{t('Dòng có cảnh báo')} <strong>{currentPreview.rows.filter(row => row.warnings.length).length}</strong></span>
          <span>{t('Dòng lỗi')} <strong>{new Set(currentPreview.errors.map(error => error.row)).size}</strong></span>
        </div>
        {!!currentPreview.errors.length && <Alert type="error" showIcon message={t('{count} lỗi nhập liệu', { count: currentPreview.errors.length })}
          description={t('Sửa các dòng lỗi trong tệp nguồn rồi chọn tệp và xem trước lại.')} />}
        <Tabs defaultActiveKey={currentPreview.errors.length ? 'errors' : 'rows'} items={[
          { key: 'rows', label: t('Dòng hợp lệ'), children: <>
        <div className="toolbar dispatch-filters">
          <Input allowClear aria-label={t('Tìm kiếm')} placeholder={t('Điểm giao hoặc mã sản phẩm')}
            value={search} onChange={event => setSearch(event.target.value)} />
          <Select aria-label={t('Cảnh báo')} value={onlyWarnings} onChange={setOnlyWarnings}
            options={[{ value: false, label: t('Tất cả') }, { value: true, label: t('Chỉ hiện cảnh báo') }]} />
        </div>
        <Table size="small" rowKey="row" scroll={{ x: 680 }} dataSource={currentPreview.rows.filter(row =>
          (!onlyWarnings || row.warnings.length > 0) && [row.store_name, row.store_code, row.product_code, String(row.row)]
            .some(value => value.toLowerCase().includes(search.trim().toLowerCase())))} pagination={{ pageSize: 20 }}
          columns={[
            { title: t('Dòng'), dataIndex: 'row' }, { title: t('Ngày giao'), dataIndex: 'date' },
            { title: t('Mã điểm giao'), dataIndex: 'store_code' }, { title: t('Điểm giao'), dataIndex: 'store_name' },
            { title: t('Mã sản phẩm'), dataIndex: 'product_code' }, { title: t('Số lượng'), dataIndex: 'quantity', align: 'right' },
            { title: t('Saisu'), dataIndex: 'saisu', align: 'right', render: (value: string | null) => value ?? '—' },
            { title: t('Khối lượng (kg)'), dataIndex: 'computed_weight', align: 'right', render: (value: string | null) => value ?? '—' },
            { title: t('Cảnh báo'), dataIndex: 'warnings', render: (warnings: string[]) => warnings.map(w => <Tag color="orange" key={w}>{t(labels[w] ?? w)}</Tag>) },
          ]} />
          </> },
          { key: 'errors', label: t('Dòng lỗi'), children: <Table size="small" scroll={{ x: 420 }}
            rowKey="identity" dataSource={currentPreview.errors.map((error, index) => ({ ...error, identity: index }))}
            pagination={{ pageSize: 15 }} columns={[
              { title: t('Dòng'), dataIndex: 'row', width: 100 },
              { title: t('Lỗi nhập liệu'), render: (_, error) => t(labels[error.code] ?? error.code) },
            ]} /> },
        ]} />
      </section>}
    </> : <Alert type="info" showIcon message={t("Đơn vị này chưa thể nhập dữ liệu.")} />}
    <h2>{t("Lịch sử nhập dữ liệu")}</h2>
    {history.error && <Alert type="error" showIcon message={t(errorMessage(history.error))} />}
    <Table size="small" rowKey="id" loading={history.isFetching} dataSource={history.data} pagination={{ pageSize: 15 }}
      columns={[{ title: t('Chủ hàng'), dataIndex: 'owner', render: (value: string) => ownerOptions.find(o => o.value === value)?.label ?? value },
        { title: t('Tên tệp'), dataIndex: 'filename' }, { title: t('Số dòng'), dataIndex: 'count' }]} />
    <BusinessDialog title={t("Xác nhận nhập bổ sung")} open={confirmAppend} okText={t("Nhập bổ sung")} onCancel={() => setConfirmAppend(false)}
      confirmLoading={busy} onOk={() => void submit('commit', true)}>
      {error && <Alert type="error" showIcon message={t(error)} />}
      <p>{file?.name} · {day}</p>
      {t("Đã có dữ liệu cùng ngày giao và chủ hàng. Bạn có muốn thêm các dòng chưa trùng không?")}
    </BusinessDialog>
  </>;
}
