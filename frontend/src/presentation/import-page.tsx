import { BusinessDialog } from './design-system';
import { useLanguage } from './localization';
import { CloudUploadOutlined, ExclamationCircleFilled } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Input, Select, Table, Tabs, Tag, Upload } from 'antd';
import { useState } from 'react';
import { api, ApiError, errorMessage } from '../infrastructure/api';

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
type BatchDetails = Pick<Batch, 'id' | 'filename'> & { rows: Row[]; day: string };

export function ImportPage({ tenant, day, canImport }: { tenant: string; day: string; canImport: boolean }) {
  const { t, language } = useLanguage();
  const queryClient = useQueryClient();
  const removeLabel = language === 'ja' ? '行を除外' : 'Bỏ dòng';
  const ownerOptions = owners.map(option => ({ ...option, label: t(option.label) }));
  const [owner, setOwner] = useState('');
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState<Preview>();
  const [previewDay, setPreviewDay] = useState('');
  const [excluded, setExcluded] = useState<number[]>([]);
  const [error, setError] = useState('');
  const [dismissedHistoryError, setDismissedHistoryError] = useState(0);
  const [saved, setSaved] = useState<number>();
  const [busy, setBusy] = useState(false);
  const [confirmAppend, setConfirmAppend] = useState(false);
  const [search, setSearch] = useState('');
  const [onlyWarnings, setOnlyWarnings] = useState(false);
  const [removal, setRemoval] = useState<BatchDetails>();
  const [rowsToRemove, setRowsToRemove] = useState<number[]>([]);
  const [removalError, setRemovalError] = useState('');
  const history = useQuery({ queryKey: ['imports', tenant, day], enabled: Boolean(day),
    queryFn: () => api<Batch[]>(`/imports?day=${encodeURIComponent(day)}`, tenant) });
  const historyError = history.error && history.errorUpdatedAt !== dismissedHistoryError ? history.error : undefined;
  const popupError = error || (historyError ? errorMessage(historyError) : '');
  const closeError = () => {
    setError('');
    if (historyError) setDismissedHistoryError(history.errorUpdatedAt);
  };
  const excludedSet = new Set(excluded);
  const currentPreview = day === previewDay && preview ? { ...preview,
    rows: preview.rows.filter(row => !excludedSet.has(row.row)),
    errors: preview.errors.filter(row => !excludedSet.has(row.row)),
  } : undefined;
  async function openRemoval(batchId: number) {
    setBusy(true);
    setError('');
    setRemovalError('');
    try {
      const batch = await api<Omit<BatchDetails, 'day'>>(`/imports/${batchId}?day=${encodeURIComponent(day)}`, tenant);
      setRemoval({ ...batch, day });
      setRowsToRemove([]);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  async function removeImported() {
    if (!removal || removal.day !== day || !rowsToRemove.length || busy) return;
    setBusy(true);
    setRemovalError('');
    try {
      await api(`/imports/${removal.id}/remove`, tenant, { method: 'POST', body: JSON.stringify({ rows: rowsToRemove }) });
      setRemoval(undefined);
      await Promise.all([history.refetch(), queryClient.invalidateQueries({ queryKey: ['dispatch', tenant] })]);
    } catch (cause) {
      setRemovalError(cause instanceof ApiError && cause.message === 'import_rows_have_booking'
        ? (language === 'ja' ? '予約に紐づく行です。先に予約を取り消してください。' : 'Dòng này có lịch hẹn giao hàng. Hãy hủy lịch hẹn trước khi xóa.')
        : errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  async function submit(action: 'preview' | 'commit', append = false, source = file) {
    if (!source || !day || busy || (action === 'commit' && (!currentPreview?.rows.length || currentPreview.errors.length))) return;
    const body = new FormData();
    body.set('file', source);
    body.set('owner', action === 'commit' ? currentPreview?.owner ?? owner : owner);
    body.set('selected_date', day);
    body.set('append', String(append));
    if (action === 'commit') body.set('excluded_rows', JSON.stringify(excluded));
    setBusy(true);
    setError('');
    setSaved(undefined);
    try {
      if (action === 'preview') {
        setPreview(undefined);
        setExcluded([]);
        setSearch('');
        setOnlyWarnings(false);
        const result = await api<Preview>('/imports/preview', tenant, { method: 'POST', body });
        setPreviewDay(day);
        setPreview(result);
        if (result.errors.length) setError(
          `${t('{count} lỗi nhập liệu', { count: result.errors.length })} ${language === 'ja'
            ? 'エラー行を除外するか、元のファイルを修正してください。'
            : 'Bỏ các dòng lỗi hoặc sửa tệp nguồn rồi xem trước lại.'}`,
        );
      } else {
        const result = await api<Batch>('/imports', tenant, { method: 'POST', body });
        setConfirmAppend(false);
        setSaved(result.count);
        setPreview(undefined);
        setFile(undefined);
        await Promise.all([history.refetch(), queryClient.invalidateQueries({ queryKey: ['dispatch', tenant] })]);
      }
    } catch (cause) {
      if (cause instanceof ApiError && cause.message === 'append_confirmation_required') setConfirmAppend(true);
      else setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  return <>
    <BusinessDialog width={360} centered title={<>
      <ExclamationCircleFilled aria-hidden="true" style={{ color: '#c52b32', marginInlineEnd: 8 }} />
      {language === 'ja' ? 'エラー' : 'Thông báo lỗi'}
    </>}
      open={Boolean(popupError) && !confirmAppend && !removal}
      footer={<Button size="small" type="primary" onClick={closeError}>{t('Đóng')}</Button>} onCancel={closeError}>
      <p style={{ margin: 0, overflowWrap: 'anywhere' }}>{t(popupError)}</p>
    </BusinessDialog>
    {saved !== undefined && <Alert type="success" showIcon message={t('Đã nhập {count} dòng.', { count: saved })} />}
    {canImport ? <>
      <div className="toolbar">
        <label>{t("Chủ hàng")} <Select aria-label={t("Chủ hàng")} value={owner} options={ownerOptions} disabled={busy}
          onChange={value => { setOwner(value); setPreview(undefined); }} /></label>
        <Button type="primary" disabled={!file || !day} loading={busy} onClick={() => submit('preview')}>{t("Xem trước")}</Button>
      </div>
      <Upload.Dragger className="shipment-upload" accept=".csv,.tsv,.xlsx,.xls" showUploadList={false} disabled={busy}
        beforeUpload={(value, files) => {
          if (value !== files[0]) return false;
          setFile(value); setPreview(undefined); setExcluded([]); setSaved(undefined); setError('');
          setConfirmAppend(false);
          void submit('preview', false, value);
          return false;
        }}>
        <div className="upload-icon" aria-hidden="true"><CloudUploadOutlined /></div>
        <strong>{file?.name ?? t('Chọn hoặc kéo thả tệp')}</strong><p>CSV · TSV · XLSX · XLS</p>
      </Upload.Dragger>
      {currentPreview && <section className="import-review">
        <div className="toolbar">
          <h2>{t("Xem trước")}</h2><Tag>{currentPreview.owner}</Tag><Tag>{currentPreview.encoding}</Tag>
          <span>{currentPreview.filename} · {day}</span>
          {!!excluded.length && <Button disabled={busy} onClick={() => setExcluded([])}>
            {language === 'ja' ? '除外した行を戻す' : 'Khôi phục dòng đã bỏ'} ({excluded.length})
          </Button>}
          <Button type="primary" loading={busy} disabled={!currentPreview.rows.length || currentPreview.errors.length > 0}
            onClick={() => submit('commit')}>{t("Nhập dữ liệu")}</Button>
          <Button disabled={busy} danger style={{ marginInlineStart: 'auto' }}
            aria-label={language === 'ja' ? 'ファイルを外す' : 'Bỏ tệp'}
            title={language === 'ja' ? 'ファイルを外す' : 'Bỏ tệp'} onClick={() => {
              setFile(undefined); setPreview(undefined); setExcluded([]); setError('');
            }}>−</Button>
        </div>
        <div className="loading-summary">
          <span>{t('Dòng hợp lệ')} <strong>{currentPreview.rows.length}</strong></span>
          <span>{t('Dòng có cảnh báo')} <strong>{currentPreview.rows.filter(row => row.warnings.length).length}</strong></span>
          <span>{t('Dòng lỗi')} <strong>{new Set(currentPreview.errors.map(error => error.row)).size}</strong></span>
        </div>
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
            { title: t('Thao tác'), render: (_, row) => <Button size="small" danger disabled={busy}
              onClick={() => setExcluded(previous => [...previous, row.row])}>{removeLabel}</Button> },
          ]} />
          </> },
          { key: 'errors', label: t('Dòng lỗi'), children: <Table size="small" scroll={{ x: 420 }}
            rowKey="identity" dataSource={currentPreview.errors.map((error, index) => ({ ...error, identity: index }))}
            pagination={{ pageSize: 15 }} columns={[
              { title: t('Dòng'), dataIndex: 'row', width: 100 },
              { title: t('Lỗi nhập liệu'), render: (_, error) => t(labels[error.code] ?? error.code) },
              { title: t('Thao tác'), render: (_, row) => <Button size="small" danger disabled={busy}
                onClick={() => setExcluded(previous => [...previous, row.row])}>{removeLabel}</Button> },
            ]} /> },
        ]} />
      </section>}
    </> : <Alert type="info" showIcon message={t("Đơn vị này chưa thể nhập dữ liệu.")} />}
    <h2>{t("Lịch sử nhập dữ liệu")} · {day}</h2>
    <Table size="small" rowKey="id" loading={history.isFetching} dataSource={history.data} pagination={{ pageSize: 15 }}
      columns={[{ title: t('Chủ hàng'), dataIndex: 'owner', render: (value: string) => ownerOptions.find(o => o.value === value)?.label ?? value },
        { title: t('Tên tệp'), dataIndex: 'filename' }, { title: t('Số dòng'), dataIndex: 'count' },
        ...(canImport ? [{ title: t('Thao tác'), render: (_: unknown, batch: Batch) => <Button size="small" danger disabled={busy}
          onClick={() => void openRemoval(batch.id)}>{language === 'ja' ? 'データ削除' : 'Xóa dữ liệu'}</Button> }] : [])]} />
    <BusinessDialog title={language === 'ja' ? '取込済みデータの削除' : 'Xóa dữ liệu đã nhập'} open={removal?.day === day} width={850}
      confirmLoading={busy} okButtonProps={{ danger: true, disabled: !rowsToRemove.length || busy }}
      okText={language === 'ja' ? `${rowsToRemove.length}行を削除` : `Xóa ${rowsToRemove.length} dòng`}
      onOk={() => void removeImported()} onCancel={() => { if (!busy) setRemoval(undefined); }}>
      <p><strong>{removal?.filename}</strong></p>
      <Alert type="warning" showIcon message={language === 'ja' ? '選択した行を削除します。出荷済みの行は削除できません。' :
        'Hệ thống sẽ xóa các dòng đã chọn và gỡ chúng khỏi kế hoạch điều xe. Hàng đã xuất không thể xóa.'} />
      {removalError && <Alert type="error" showIcon message={t(removalError)} />}
      <Button size="small" disabled={busy} onClick={() => setRowsToRemove(removal?.rows.map(row => row.row) ?? [])}>
        {language === 'ja' ? '当日の全行を選択' : 'Chọn tất cả dòng của ngày'}
      </Button>
      <Table<Row> size="small" rowKey="row" dataSource={removal?.rows} pagination={{ pageSize: 10 }} scroll={{ x: 580 }}
        rowSelection={{ selectedRowKeys: rowsToRemove, preserveSelectedRowKeys: true,
          getCheckboxProps: () => ({ disabled: busy }), onChange: keys => setRowsToRemove(keys.map(Number)) }}
        columns={[{ title: t('Dòng'), dataIndex: 'row' }, { title: t('Ngày giao'), dataIndex: 'date' },
          { title: t('Điểm giao'), dataIndex: 'store_name' }, { title: t('Mã sản phẩm'), dataIndex: 'product_code' },
          { title: t('Số lượng'), dataIndex: 'quantity' }]} />
    </BusinessDialog>
    <BusinessDialog title={t("Xác nhận nhập bổ sung")} open={confirmAppend} okText={t("Nhập bổ sung")} onCancel={() => setConfirmAppend(false)}
      confirmLoading={busy} onOk={() => void submit('commit', true)}>
      {error && <Alert type="error" showIcon message={t(error)} />}
      <p>{file?.name} · {day}</p>
      {language === 'ja' ? '同じ納品日・荷主のデータが既にあります。確認すると、重複する行も含めて今回の行を追加します。' :
        'Ngày giao và chủ hàng này đã có dữ liệu. Nếu xác nhận, hệ thống sẽ thêm các dòng của lần nhập này, kể cả dòng trùng.'}
    </BusinessDialog>
  </>;
}
