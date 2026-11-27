import { Alert, Button, Form, Input, Modal, Select, Space, Table } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api, errorMessage } from './api';
import { useLanguage } from './localization';

type Kind = 'schedules' | 'bookings';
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

export function OperationsPage({ tenant, day, kind, canEdit }: {
  tenant: string; day: string; kind: Kind; canEdit: boolean;
}) {
  const { t } = useLanguage();
  const schedule = kind === 'schedules';
  const statuses = (schedule ? Object.keys(states).slice(0, 5) : ['reserved', 'cancelled'])
    .map(value => ({ value, label: t(states[value]) }));
  const [period, setPeriod] = useState('day');
  const [filter, setFilter] = useState<number>();
  const [status, setStatus] = useState<string>();
  const [vehicle, setVehicle] = useState<number>();
  const [owner, setOwner] = useState<string>();
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<RecordEntry | 'new'>();
  const [history, setHistory] = useState<RecordEntry[]>();
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [form] = Form.useForm<Fields>();
  const selectedStatus = Form.useWatch('status', form);
  const timed = !schedule || selectedStatus === 'available' || selectedStatus === 'assigned';
  const [year, month, date] = day.split('-').map(Number);
  const isoDate = (value: number) => new Date(value).toISOString().slice(0, 10);
  const start = period === 'month' ? isoDate(Date.UTC(year, month - 1, 1)) : day;
  const end = period === 'month' ? isoDate(Date.UTC(year, month, 0))
    : period === 'week' ? isoDate(Date.UTC(year, month - 1, date + 6)) : day;
  const endpoint = `/operations/${kind}`;
  const records = useQuery({
    queryKey: [tenant, endpoint, start, end],
    queryFn: () => api<RecordEntry[]>(`${endpoint}?start=${start}&end=${end}`, tenant),
  });
  const mainMasters = useQuery({
    queryKey: [tenant, kind, 'operations-masters'],
    queryFn: () => activeMasters(schedule ? 'driver' : 'store', tenant),
  });
  const vehicles = useQuery({
    queryKey: [tenant, 'operations-vehicles'],
    queryFn: () => activeMasters('vehicle', tenant),
  });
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
  async function save(fields: Fields) {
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
      setEditing(undefined);
      await records.refetch();
    } catch (cause) {
      setNotice(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  const rows = records.data ?? [];
  return <>
    {!editing && (notice || records.error || mainMasters.error || vehicles.error) &&
      <Alert type="error" message={t(notice || errorMessage(records.error || mainMasters.error || vehicles.error))} />}
    <Space wrap>
      <Select aria-label={t('Khoảng thời gian')} value={period} onChange={setPeriod} options={[
        { value: 'day', label: t('Ngày') }, { value: 'week', label: t('7 ngày') }, { value: 'month', label: t('Tháng') },
      ]} />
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
      {canEdit && <Button type="primary" onClick={() => begin()}>{t('Thêm mới')}</Button>}
    </Space>
    <Table rowKey="id" loading={records.isFetching} scroll={{ x: true }}
      dataSource={rows.filter(row => (!filter || filter === (schedule ? row.driver_id : row.destination_id))
        && (!status || status === row.status) && (!vehicle || vehicle === row.vehicle_id)
        && (!owner || owner === row.owner) && (!search || row.reference?.toLowerCase().includes(search.toLowerCase())))}
      columns={[
        { title: t('Ngày'), dataIndex: 'day' },
        { title: t(schedule ? 'Tài xế' : 'Điểm giao'), render: (_, row) => {
          const id = schedule ? row.driver_id : row.destination_id;
          return mainMasters.data?.find(item => item.id === id)?.name ?? id;
        } },
        { title: t('Trạng thái'), render: (_, row) => t(states[row.status]) },
        { title: t('Khung giờ'), render: (_, row) => row.window && `${displayTime(row.window.start)} – ${displayTime(row.window.end)}` },
        { title: t('Xe'), render: (_, row) => vehicles.data?.find(item => item.id === row.vehicle_id)?.name ?? row.vehicle_id },
        { title: t(schedule ? 'Làm việc / nghỉ / ca (phút)' : 'Mã đặt hẹn'), render: (_, row) => row.summary
          ? `${row.summary.work_minutes} / ${row.summary.break_minutes} / ${row.summary.binding_minutes}` : row.reference },
        ...(!schedule ? [{ title: t('Đến dự kiến'), render: (_: unknown, row: RecordEntry) => <>
          {row.estimated_arrival != null && displayTime(row.estimated_arrival)}
          {row.warnings?.map(warning => <div key={warning}>{t(warnings[warning] ?? warning)}</div>)}
        </> }] : []),
        { title: t('Thao tác'), render: (_, row) => <Space>
          {canEdit && <Button size="small" onClick={() => begin(row)}>{t('Sửa')}</Button>}
          <Button size="small" onClick={() => {
            setNotice('');
            void api<RecordEntry[]>(`${endpoint}/${row.id}/history`, tenant).then(setHistory)
              .catch(cause => setNotice(errorMessage(cause)));
          }}>{t('Lịch sử')}</Button>
        </Space> },
      ]} />
    <Modal forceRender title={t(schedule ? 'Lịch tài xế' : 'Đặt hẹn giao hàng')} open={!!editing}
      onCancel={() => setEditing(undefined)} onOk={() => form.submit()} confirmLoading={busy} okText={t('Lưu')} cancelText={t('Hủy')}>
      {notice && <Alert type="error" message={t(notice)} />}
      <Form form={form} layout="vertical" onFinish={save}>
        <Form.Item name="day" label={t('Ngày')} rules={[{ required: true }]}><Input type="date" /></Form.Item>
        <Form.Item name={schedule ? 'driver_id' : 'destination_id'} label={t(schedule ? 'Tài xế' : 'Điểm giao')}
          rules={[{ required: true }]}><Select showSearch optionFilterProp="label" options={options(mainMasters.data)} /></Form.Item>
        <Form.Item name="status" label={t('Trạng thái')} rules={[{ required: true }]}><Select options={statuses} /></Form.Item>
        {timed && <>
          <Space wrap>
            <Form.Item name="start_time" label={t('Bắt đầu')} rules={[{ required: true }]}><Input type="time" /></Form.Item>
            <Form.Item name="end_time" label={t('Kết thúc')} rules={[{ required: true }]}><Input type="time" /></Form.Item>
          </Space>
          {schedule && <>
            <Form.Item name="vehicle_id" label={t('Xe')} rules={[{ required: selectedStatus === 'assigned' }]}>
              <Select allowClear options={options(vehicles.data)} />
            </Form.Item>
            <Form.List name="breaks">{(fields, { add, remove }) => <>
              {fields.map(field => <Space key={field.key} align="baseline">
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
    </Modal>
    <Modal open={!!history} title={t('Lịch sử')} onCancel={() => setHistory(undefined)} footer={null}>
      <ul>{history?.map(row => <li key={row.revision}>v{row.revision} · {row.actor} · {row.day} · {t(states[row.status])} · {row.notes}</li>)}</ul>
    </Modal>
  </>;
}
