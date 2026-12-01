import { Alert, Button, Form, Input, Segmented, Select, Space, Table, Tag } from 'antd';
import { LeftOutlined, PlusOutlined, ReloadOutlined, RightOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api, ApiError, errorMessage } from '../infrastructure/api';
import { useLanguage } from './localization';
import type { SharedResource } from './shared-resources-page';
import { BusinessDialog, DetailDrawer, FormSelect } from './design-system';
import { DriverOperationTimeline } from './driver-operation-timeline';
import { demoDrivers } from '../domain/demo-driver';

type Kind = 'schedules' | 'bookings';
const bookingColumns = [
  ['destination_id', 'ID điểm giao', '納品先ID'], ['day', 'Ngày giao', '納品日'],
  ['reference', 'Mã đặt hẹn', '予約番号'], ['start', 'Giờ bắt đầu', '開始時刻'],
  ['end', 'Giờ kết thúc', '終了時刻'], ['shipment_key', 'Mã dòng xuất hàng', '出荷行ID'],
] as const;
type BookingCsvFields = { delimiter: string; columns: Partial<Record<typeof bookingColumns[number][0], string>> };
type TimeWindow = { start: number; end: number };
type RecordEntry = {
  id: number; day: string; revision: number; status: string; window?: TimeWindow; notes: string;
  driver_id?: number; vehicle_id?: number; destination_id?: number; reference?: string;
  shipment_key?: string; breaks?: TimeWindow[]; owner?: string; estimated_arrival?: number; warnings?: string[];
  summary?: { work_minutes: number; break_minutes: number; binding_minutes: number };
  updated_at: number; actor: string;
};
type Fields = Omit<RecordEntry, 'breaks'> & {
  start_time: string; end_time: string; breaks?: { start_time: string; end_time: string }[];
};
type Master = { id: number; name: string; code: string };
async function activeMasters(kind: string, tenant: string) {
  const items: Master[] = [];
  for (;;) {
    const page = await api<{ items: Master[]; has_more: boolean }>(
      `/masters/${kind}?active=true&offset=${items.length}`, tenant,
    );
    items.push(...page.items);
    if (!page.has_more || !page.items.length) return items;
  }
}
const states: Record<string, string> = {
  available: 'Sẵn sàng', unavailable: 'Không sẵn sàng', assigned: 'Đã phân công',
  day_off: 'Ngày nghỉ', leave: 'Nghỉ phép', reserved: 'Đã đặt hẹn', cancelled: 'Đã hủy',
};
const warnings: Record<string, string> = {
  operations_booking_overlap: 'Khung giờ đặt hẹn trùng tại điểm giao.',
  operations_booking_late: 'Giờ đến dự kiến muộn hơn giờ hẹn.',
  operations_booking_window: 'Giờ hẹn nằm ngoài khung nhận hàng của điểm giao.',
};
const displayTime = (minutes: number) => [Math.floor(minutes / 60), Math.floor(minutes % 60)]
  .map(value => String(value).padStart(2, '0')).join(':');
const minutes = (value: string) => {
  const [hour, minute] = value.split(':').map(Number);
  return hour * 60 + minute;
};

export function OperationsPage({ tenant, day, kind, canEdit, onDayChange }: {
  tenant: string; day: string; kind: Kind; canEdit: boolean; onDayChange: (date: string) => void;
}) {
  const { t, language } = useLanguage();
  const schedule = kind === 'schedules';
  const [operationView, setOperationView] = useState(true);
  const statuses = (schedule ? Object.keys(states).slice(0, 5) : ['reserved', 'cancelled'])
    .map(value => ({ value, label: t(states[value]) }));
  const [period, setPeriod] = useState(schedule ? 'week' : 'day');
  const [filter, setFilter] = useState<number>();
  const [status, setStatus] = useState<string>();
  const [vehicle, setVehicle] = useState<number>();
  const [owner, setOwner] = useState<string>();
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<RecordEntry | 'new'>();
  const [history, setHistory] = useState<RecordEntry[]>();
  const [detailId, setDetailId] = useState<number>();
  const [dateFocus, setDateFocus] = useState<{ range: string; day: string }>();
  const [notice, setNotice] = useState('');
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvFile, setCsvFile] = useState<File>();
  const [csvForm] = Form.useForm<BookingCsvFields>();
  const [busy, setBusy] = useState(false);
  const [cancellation, setCancellation] = useState<Fields>();
  const [form] = Form.useForm<Fields>();
  const selectedStatus = Form.useWatch('status', form);
  const timed = !schedule || selectedStatus === 'available' || selectedStatus === 'assigned';
  const [year, month, date] = day.split('-').map(Number);
  const isoDate = (value: number) => new Date(value).toISOString().slice(0, 10);
  const weekday = (new Date(day).getUTCDay() + 6) % 7;
  const start = schedule ? isoDate(Date.UTC(year, month - 1, date - weekday))
    : period === 'month' ? isoDate(Date.UTC(year, month - 1, 1)) : day;
  const end = schedule ? isoDate(Date.UTC(year, month - 1, date - weekday + 6))
    : period === 'month' ? isoDate(Date.UTC(year, month, 0))
    : period === 'week' ? isoDate(Date.UTC(year, month - 1, date + 6)) : day;
  const endpoint = `/operations/${kind}`;
  const records = useQuery({
    queryKey: [tenant, endpoint, start, end],
    queryFn: () => api<RecordEntry[]>(`${endpoint}?start=${start}&end=${end}`, tenant),
  });
  const mainMasters = useQuery({
    queryKey: [tenant, kind, 'operations-masters', day],
    queryFn: async () => schedule ? demoDrivers(tenant, await scheduleResources('driver')) : activeMasters('store', tenant),
  });
  const vehicles = useQuery({
    queryKey: [tenant, 'operations-vehicles', day, kind],
    queryFn: () => schedule ? scheduleResources('vehicle') : activeMasters('vehicle', tenant),
  });
  async function scheduleResources(kind: 'driver' | 'vehicle') {
    const items = await api<SharedResource[]>(`/shared-resources?day=${day}&kind=${kind}`, tenant);
    return items.filter(item => item.active && item.permission !== 'view');
  }
  const options = (items?: Master[]) => (items ?? []).map(item => ({ value: item.id, label: `${item.code} · ${item.name}` }));
  function begin(row?: RecordEntry) {
    setNotice('');
    form.resetFields();
    form.setFieldsValue({
      ...row, status: row?.status ?? (schedule ? 'available' : 'reserved'), day: row?.day ?? day,
      start_time: row?.window ? displayTime(row.window.start) : '08:00',
      end_time: row?.window ? displayTime(row.window.end) : '17:00',
      breaks: row?.breaks?.map(rest => ({ start_time: displayTime(rest.start), end_time: displayTime(rest.end) })) ?? [],
    });
    setEditing(row ?? 'new');
  }
  const queryClient = useQueryClient();
  async function importBookings(fields: BookingCsvFields) {
    if (!csvFile || busy) return;
    setBusy(true);
    setNotice('');
    try {
      const columns = Object.fromEntries(Object.entries(fields.columns)
        .filter(([, value]) => value?.trim()).map(([field, value]) => [field, value!.trim()]));
      await api('/operations/bookings/import', tenant, {
        method: 'POST',
        body: JSON.stringify({ ...fields, columns, content: await csvFile.text() }),
      });
      await Promise.all([records.refetch(), queryClient.invalidateQueries({ queryKey: ['dispatch', tenant] })]);
      setCsvOpen(false);
    } catch (cause) {
      const line = cause instanceof ApiError ? cause.line : undefined;
      setNotice(line ? `${language === 'ja' ? '行' : 'Dòng'} ${line} · ${t(errorMessage(cause))}` : errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  async function save(fields: Fields) {
    if (busy || !editing) return;
    setBusy(true);
    setNotice('');
    const makeWindow = (value: { start_time: string; end_time: string }) => ({
      start: minutes(value.start_time), end: minutes(value.end_time),
    });
    try {
      const isNew = editing === 'new';
      await api(isNew ? endpoint : `${endpoint}/${editing?.id}`, tenant, {
        method: isNew ? 'POST' : 'PUT',
        body: JSON.stringify({ ...fields, revision: isNew ? undefined : editing?.revision,
          shipment_key: fields.shipment_key || null, vehicle_id: timed ? fields.vehicle_id : null,
          window: timed ? makeWindow(fields) : null, breaks: timed ? fields.breaks?.map(makeWindow) : [] }),
      });
      await Promise.all([records.refetch(), !schedule && queryClient.invalidateQueries({ queryKey: ['dispatch', tenant] })]);
      setEditing(undefined);
      setCancellation(undefined);
      setDetailId(undefined);
    } catch (cause) {
      setNotice(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  const rows = records.data ?? [];
  const range = `${start}/${end}`;
  const selectedDate = dateFocus?.range === range ? dateFocus?.day : undefined;
  const filtered = rows.filter(row => (!filter || filter === (schedule ? row.driver_id : row.destination_id))
    && (!status || status === row.status) && (!vehicle || vehicle === row.vehicle_id)
    && (!owner || owner === row.owner) && (!search || row.reference?.toLowerCase().includes(search.toLowerCase())));
  const calendar = Array.from({ length: (Date.parse(end) - Date.parse(start)) / 86400000 + 1 },
    (_, index) => isoDate(Date.parse(start) + index * 86400000));
  const visible = filtered.filter(row => (!selectedDate || row.day === selectedDate) &&
    (!schedule || !mainMasters.data || mainMasters.data.some(driver => driver.id === row.driver_id)));
  const detail = rows.find(row => row.id === detailId);
  const recordName = (row: RecordEntry) => {
    const id = schedule ? row.driver_id : row.destination_id;
    return mainMasters.data?.find(item => item.id === id)?.name ?? id;
  };
  const vehicleName = (id?: number) => vehicles.data?.find(item => item.id === id)?.name ?? id ?? '—';
  const formatDay = new Intl.DateTimeFormat(language === 'ja' ? 'ja-JP' : 'vi-VN', {
    weekday: 'short', day: 'numeric', month: 'numeric', timeZone: 'UTC',
  });
  const timeline = schedule;
  const driverIds = new Set(visible.map(row => row.driver_id).filter((id): id is number => id !== undefined));
  const drivers = (mainMasters.data ?? []).filter(driver => (!filter || driver.id === filter) &&
    ((!status && !vehicle) || driverIds.has(driver.id)));
  const lanes = [...drivers, ...[...driverIds].filter(id => !drivers.some(driver => driver.id === id))
    .map(id => ({ id, name: String(id), code: '' }))];
  async function showHistory(row: RecordEntry) {
    setNotice('');
    try { setHistory(await api<RecordEntry[]>(`${endpoint}/${row.id}/history`, tenant)); }
    catch (cause) { setNotice(errorMessage(cause)); }
  }
  return <>
    {schedule && <Segmented value={operationView ? 'operation' : 'week'} onChange={value => setOperationView(value === 'operation')}
      options={[{ value: 'operation', label: language === 'ja' ? '日別運行計画' : 'Vận hành trong ngày' },
        { value: 'week', label: language === 'ja' ? '週間勤務予定' : 'Lịch ca theo tuần' }]} />}
    {schedule && operationView ? <DriverOperationTimeline tenant={tenant} day={day} onDayChange={onDayChange} /> : <>
    {!editing && (notice || records.error || mainMasters.error || vehicles.error) &&
      <Alert type="error" message={t(notice || errorMessage(records.error || mainMasters.error || vehicles.error))} />}
    {!schedule && records.data && <div className="loading-summary" aria-live="polite">
      <span>{t(schedule ? 'Lịch tài xế' : 'Đặt hẹn giao hàng')} <strong>{rows.length}</strong></span>
      <span>{t(schedule ? 'Đã phân công' : 'Đã đặt hẹn')} <strong>{rows.filter(row => row.status === (schedule ? 'assigned' : 'reserved')).length}</strong></span>
      <span>{t(schedule ? 'Ngày nghỉ' : 'Cảnh báo')} <strong>{rows.filter(row => schedule
        ? ['day_off', 'leave'].includes(row.status) : !!row.warnings?.length).length}</strong></span>
    </div>}
    <div className={`toolbar operations-toolbar${schedule ? ' driver-schedule-toolbar' : ''}`}>
      {schedule && <Space.Compact>
        <Button aria-label={language === 'ja' ? '前の週' : 'Tuần trước'} icon={<LeftOutlined />}
          onClick={() => onDayChange(isoDate(Date.parse(day) - 7 * 86400000))} />
        <Input type="date" aria-label={t('Ngày')} value={day} onChange={event => { if (event.target.value) onDayChange(event.target.value); }} />
        <Button aria-label={language === 'ja' ? '次の週' : 'Tuần sau'} icon={<RightOutlined />}
          onClick={() => onDayChange(isoDate(Date.parse(day) + 7 * 86400000))} />
      </Space.Compact>}
      {!schedule && <Segmented aria-label={t('Khoảng thời gian')} value={period} onChange={value => { setPeriod(value); setDateFocus(undefined); }} options={[
        { value: 'day', label: t('Ngày') }, { value: 'week', label: t('7 ngày') }, { value: 'month', label: t('Tháng') },
      ]} />}
      <Select allowClear aria-label={t(schedule ? 'Tài xế' : 'Điểm giao')} onChange={setFilter}
        options={options(mainMasters.data)} placeholder={t(schedule ? 'Tài xế' : 'Điểm giao')} />
      <Select allowClear aria-label={t('Trạng thái')} onChange={setStatus} options={statuses} placeholder={t('Trạng thái')} />
      <Select allowClear aria-label={t('Xe')} onChange={setVehicle}
        options={options(vehicles.data)} placeholder={t('Xe')} />
      {!schedule && <>
        <Select allowClear aria-label={t('Chủ hàng')} onChange={setOwner} placeholder={t('Chủ hàng')}
          options={[...new Set(rows.map(row => row.owner).filter(Boolean))].map(value => ({ value, label: value }))} />
        <Input aria-label={t('Mã đặt hẹn')} value={search} onChange={event => setSearch(event.target.value)} placeholder={t('Mã đặt hẹn')} />
      </>}
      {schedule && <Button icon={<ReloadOutlined />} aria-label={t('Làm mới')} loading={records.isFetching}
        onClick={() => void records.refetch()} />}
      {!schedule && canEdit && <Button onClick={() => {
        setNotice('');
        setCsvFile(undefined);
        setCsvOpen(true);
      }}>{language === 'ja' ? '予約CSVを取り込む' : 'Nhập lịch hẹn CSV'}</Button>}
      {canEdit && <Button type="primary" icon={schedule ? <PlusOutlined /> : undefined} onClick={() => begin()}>
        {schedule ? (language === 'ja' ? '勤務予定を追加' : 'Thêm lịch tài xế') : t('Thêm mới')}
      </Button>}
    </div>
    {!timeline && period !== 'day' && <div className="operations-calendar" role="group" aria-label={t('Chọn ngày trong kỳ')}>
      {calendar.map(date => <Button key={date} aria-pressed={selectedDate === date} type={selectedDate === date ? 'primary' : 'default'}
        onClick={() => setDateFocus(selectedDate === date ? undefined : { range, day: date })}>
        {formatDay.format(new Date(date))} <strong>{filtered.filter(row => row.day === date).length}</strong>
      </Button>)}
    </div>}
    {timeline ? <section className="driver-schedule-board" aria-label={t('Lịch tài xế')} aria-busy={records.isFetching}>
      <div className="driver-schedule-legend">{statuses.map(item =>
        <span key={item.value} data-status={item.value}>{item.label}</span>)}</div>
      <div className="driver-schedule-scroll" tabIndex={0} aria-label={t('Chọn ngày trong kỳ')}>
        <div className="driver-schedule-grid" style={{ width: `max(100%, ${210 + calendar.length * 130}px)` }}>
          <div className="driver-schedule-row driver-schedule-header">
            <strong>{t('Tài xế')}</strong>
            <div className="driver-schedule-hours" style={{ gridTemplateColumns: `repeat(${calendar.length}, minmax(0, 1fr))` }}>
              {calendar.map(date => <span key={date}>{formatDay.format(new Date(date))}</span>)}
            </div>
          </div>
          {lanes.map(driver => {
            const entries = visible.filter(row => row.driver_id === driver.id);
            const work = entries.reduce((total, row) => total + (row.summary?.work_minutes ?? 0), 0);
            const binding = entries.reduce((total, row) => total + (row.summary?.binding_minutes ?? 0), 0);
            return <div className="driver-schedule-row" key={driver.id}>
              <div className="driver-schedule-person"><span aria-hidden="true">{Array.from(driver.name).slice(0, 2).join('')}</span>
                <div><strong title={driver.name}>{driver.name}</strong>
                  <small>{displayTime(work)} / {displayTime(binding)}</small>
                  <progress aria-label={t('Làm việc / nghỉ / ca (phút)')} value={work} max={Math.max(1, binding)} /></div>
              </div>
              <div className="driver-schedule-slots" style={{ gridTemplateColumns: `repeat(${calendar.length}, minmax(0, 1fr))`,
                backgroundSize: `${100 / calendar.length}% 100%` }}>
                {entries.map(row => {
                  const column = calendar.indexOf(row.day) + 1;
                  const time = row.window ? `${displayTime(row.window.start)} – ${displayTime(row.window.end)}` : '';
                  const label = [time, t(states[row.status]), row.vehicle_id ? vehicleName(row.vehicle_id) : ''].filter(Boolean).join(' · ');
                  return <button type="button" className="driver-schedule-entry" data-status={row.status} key={row.id}
                    style={{ gridColumn: column }} title={label} aria-label={label} onClick={() => setDetailId(row.id)}>
                    <strong>{time || t(states[row.status])}</strong>
                    {time && <small>{t(states[row.status])}{row.vehicle_id ? ` · ${vehicleName(row.vehicle_id)}` : ''}</small>}
                  </button>;
                })}
              </div>
            </div>;
          })}
          {!lanes.length && !records.isFetching && <p className="driver-schedule-empty">{language === 'ja' ? '対象の運転者がいません。' : 'Không có tài xế phù hợp.'}</p>}
        </div>
      </div>
    </section> : <Table rowKey="id" loading={records.isFetching} scroll={{ x: 900 }}
      dataSource={visible}
      columns={[
        { title: t('Ngày'), dataIndex: 'day' },
        { title: t(schedule ? 'Tài xế' : 'Điểm giao'), render: (_, row) =>
          <Button type="link" onClick={() => setDetailId(row.id)}>{recordName(row)}</Button> },
        { title: t('Trạng thái'), render: (_, row) =>
          <Tag color={['assigned', 'reserved'].includes(row.status) ? 'blue' : row.status === 'available' ? 'green' : 'default'}>
            {t(states[row.status])}
          </Tag> },
        { title: t('Khung giờ'), render: (_, row) => row.window && `${displayTime(row.window.start)} – ${displayTime(row.window.end)}` },
        { title: t('Xe'), render: (_, row) => vehicleName(row.vehicle_id) },
        { title: t(schedule ? 'Làm việc / nghỉ / ca (phút)' : 'Mã đặt hẹn'), render: (_, row) => row.summary
          ? `${row.summary.work_minutes} / ${row.summary.break_minutes} / ${row.summary.binding_minutes}` : row.reference },
        ...(!schedule ? [{ title: t('Đến dự kiến'), render: (_: unknown, row: RecordEntry) => <>
          {row.estimated_arrival != null && displayTime(row.estimated_arrival)}
          {row.warnings?.map(warning => <div key={warning}><Tag color="orange">{t(warnings[warning] ?? warning)}</Tag></div>)}
        </> }] : []),
        { title: t('Thao tác'), render: (_, row) => <Space>
          {canEdit && <Button size="small" onClick={() => begin(row)}>{t('Sửa')}</Button>}
          <Button size="small" onClick={() => void showHistory(row)}>{t('Lịch sử')}</Button>
        </Space> },
      ]} />}
    <DetailDrawer title={t(schedule ? 'Lịch tài xế' : 'Đặt hẹn giao hàng')} open={!!detail} keyboard={!editing}
      onClose={() => { if (!editing) setDetailId(undefined); }}
      extra={detail && <Space>{canEdit && <Button onClick={() => begin(detail)}>{t('Sửa')}</Button>}
        {schedule && <Button onClick={() => void showHistory(detail)}>{t('Lịch sử')}</Button>}</Space>}>
      {detail && <dl className="operation-detail">
        <dt>{t(schedule ? 'Tài xế' : 'Điểm giao')}</dt><dd>{recordName(detail)}</dd>
        <dt>{t('Ngày')}</dt><dd>{detail.day}</dd>
        <dt>{t('Trạng thái')}</dt><dd>{t(states[detail.status])}</dd>
        <dt>{t('Khung giờ')}</dt><dd>{detail.window ? `${displayTime(detail.window.start)} – ${displayTime(detail.window.end)}` : '—'}</dd>
        <dt>{t('Xe')}</dt><dd>{vehicleName(detail.vehicle_id)}</dd>
        {detail.summary && <><dt>{t('Làm việc / nghỉ / ca (phút)')}</dt>
          <dd>{detail.summary.work_minutes} / {detail.summary.break_minutes} / {detail.summary.binding_minutes}</dd></>}
        {!!detail.breaks?.length && <><dt>{t('Thời gian nghỉ')}</dt>
          <dd>{detail.breaks.map(rest => `${displayTime(rest.start)} – ${displayTime(rest.end)}`).join(' · ')}</dd></>}
        {detail.reference && <><dt>{t('Mã đặt hẹn')}</dt><dd>{detail.reference}</dd></>}
        {!schedule && <><dt>{t('Chủ hàng')}</dt><dd>{detail.owner ?? '—'}</dd>
          <dt>{t('Mã dòng xuất hàng')}</dt><dd>{detail.shipment_key ?? '—'}</dd>
          <dt>{t('Đến dự kiến')}</dt><dd>{detail.estimated_arrival == null ? '—' : displayTime(detail.estimated_arrival)}</dd></>}
        {!!detail.warnings?.length && <><dt>{t('Cảnh báo')}</dt><dd>
          {detail.warnings.map(warning => <Alert key={warning} type="warning" showIcon message={t(warnings[warning] ?? warning)} />)}
        </dd></>}
        <dt>{t('Ghi chú')}</dt><dd>{detail.notes || '—'}</dd>
      </dl>}
    </DetailDrawer>
    {csvOpen && <BusinessDialog title={language === 'ja' ? '予約CSVを取り込む' : 'Nhập lịch hẹn CSV'} open busy={busy}
      onCancel={() => setCsvOpen(false)} onOk={() => csvForm.submit()} confirmLoading={busy}
      okButtonProps={{ disabled: !csvFile }} okText={t('Nhập dữ liệu')} cancelText={t('Hủy')}>
      {notice && <Alert type="error" message={t(notice)} />}
      <Form form={csvForm} layout="vertical" disabled={busy} initialValues={{ delimiter: ',' }} onFinish={importBookings}>
        <Form.Item label={language === 'ja' ? 'UTF-8ファイル' : 'Tệp CSV UTF-8'}>
          <Input type="file" accept=".csv,.tsv,text/csv" onChange={event => setCsvFile(event.target.files?.[0])} />
        </Form.Item>
        <Form.Item name="delimiter" label={language === 'ja' ? '区切り文字' : 'Ký tự phân cách'}>
          <Select options={[{ value: ',', label: ',' }, { value: ';', label: ';' }, { value: '\t', label: 'Tab' }]} />
        </Form.Item>
        {bookingColumns.map(([field, vietnamese, japanese]) => <Form.Item key={field} name={['columns', field]}
          label={language === 'ja' ? japanese : vietnamese} rules={[{ required: field !== 'shipment_key', whitespace: true }]}>
          <Input placeholder={language === 'ja' ? 'CSVヘッダー名' : 'Tên cột trong CSV'} />
        </Form.Item>)}
      </Form>
    </BusinessDialog>}
    <BusinessDialog forceRender title={t(schedule ? 'Lịch tài xế' : 'Đặt hẹn giao hàng')} open={!!editing}
      zIndex={detail ? 1100 : undefined} busy={busy || !!cancellation}
      onCancel={() => setEditing(undefined)} onOk={() => form.submit()} confirmLoading={busy} okText={t('Lưu')} cancelText={t('Hủy')}>
      {notice && <Alert type="error" message={t(notice)} />}
      <Form form={form} layout="vertical" disabled={busy} scrollToFirstError={{ focus: true }} onFinish={fields => {
        if (!schedule && fields.status === 'cancelled' && (editing === 'new' || editing?.status !== 'cancelled')) {
          setNotice('');
          setCancellation(fields);
        } else void save(fields);
      }}>
        <Form.Item name="day" label={t('Ngày')} rules={[{ required: true }]}><Input type="date" /></Form.Item>
        <Form.Item name={schedule ? 'driver_id' : 'destination_id'} label={t(schedule ? 'Tài xế' : 'Điểm giao')}
          rules={[{ required: true }]}><FormSelect showSearch optionFilterProp="label" options={options(mainMasters.data)} /></Form.Item>
        <Form.Item name="status" label={t('Trạng thái')} rules={[{ required: true }]}><FormSelect options={statuses} /></Form.Item>
        {timed && <>
          <Space wrap>
            <Form.Item name="start_time" label={t('Bắt đầu')} rules={[{ required: true }]}><Input type="time" /></Form.Item>
            <Form.Item name="end_time" label={t('Kết thúc')} rules={[{ required: true }]}><Input type="time" /></Form.Item>
          </Space>
          {schedule && <>
            <Form.Item name="vehicle_id" label={t('Xe')} rules={[{ required: selectedStatus === 'assigned' }]}>
              <FormSelect allowClear options={options(vehicles.data)} />
            </Form.Item>
            <Form.List name="breaks">{(fields, { add, remove }) => <>
              {fields.map(field => <Space key={field.key} align="baseline" wrap>
                <Form.Item name={[field.name, 'start_time']} label={t('Bắt đầu nghỉ')} rules={[{ required: true }]}><Input type="time" /></Form.Item>
                <Form.Item name={[field.name, 'end_time']} label={t('Kết thúc nghỉ')} rules={[{ required: true }]}><Input type="time" /></Form.Item>
                <Button onClick={() => remove(field.name)}>{t('Xóa')}</Button>
              </Space>)}
              <Button onClick={() => add()}>{t('Thêm thời gian nghỉ')}</Button>
            </>}</Form.List>
          </>}
        </>}
        {!schedule && <>
          <Form.Item name="reference" label={t('Mã đặt hẹn')} rules={[{ required: true }]}><Input maxLength={80} /></Form.Item>
          <Form.Item name="shipment_key" label={t('Mã dòng xuất hàng')}><Input placeholder="123:4" /></Form.Item>
        </>}
        <Form.Item name="notes" label={t('Ghi chú')}><Input.TextArea maxLength={500} /></Form.Item>
      </Form>
    </BusinessDialog>
    <BusinessDialog open={!!cancellation} title={t('Xác nhận hủy đặt hẹn')} zIndex={1200}
      onCancel={() => setCancellation(undefined)} onOk={() => { if (cancellation) void save(cancellation); }}
      confirmLoading={busy} okText={t('Đồng ý')} okButtonProps={{ danger: true }}>
      {notice && <Alert type="error" message={t(notice)} />}
      <p>{cancellation?.reference} · {cancellation?.day}</p>
      <Alert type="warning" message={t('Trạng thái của đặt hẹn này sẽ chuyển thành Đã hủy.')} />
    </BusinessDialog>
    <DetailDrawer open={!!history} title={t('Lịch sử')} onClose={() => setHistory(undefined)}>
      <ul>{history?.map(row => <li key={row.revision}>v{row.revision} · {row.actor} · {row.day} · {t(states[row.status])} · {row.notes}</li>)}</ul>
    </DetailDrawer>
    </>}
  </>;
}
