import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Input, Select, Space, Table, Tag } from 'antd';
import { useState } from 'react';
import { api, errorMessage } from '../infrastructure/api';
import { useLanguage } from './localization';
import { BusinessDialog, DetailDrawer } from './design-system';

type Decision = 'accepted' | 'rejected';
type Recommendation = {
  id: string; owner: string; store_code: string; destination: string; driver: string; observations: number;
  kind?: 'pair' | 'sequence';
  evidence: { event_id: number; day: string }[];
  review: { decision: Decision; actor: string; reason: string } | null;
};
type Learning = {
  confirmation_count: number; history_limit: number; truncated: boolean;
  recommendations: Recommendation[];
  route_statistics: { eligible_routes: number; skipped_routes: number; truncated: boolean; patterns: {
    kind: 'pair' | 'sequence' | 'region' | 'last_stop'; a: string[]; b: string[];
    label_a: string; label_b: string; observations: number; routes_with_a: number | null;
    reverse_observations: number; evidence: { event_id: number; day: string; vehicle_id: number }[];
  }[] };
  manual_changes: { id: number; target: string; actor: string; at: number; before: { vehicle_id: number | null };
    after: { vehicle_id: number | null } }[];
};

export function LearningPanel({ tenant }: { tenant: string }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [selection, setSelection] = useState<{ id: string; decision: Decision }>();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reviewFilter, setReviewFilter] = useState<'pending' | Decision>();
  const [evidenceId, setEvidenceId] = useState<string>();
  const learning = useQuery({ queryKey: ['learning', tenant], enabled: open, queryFn: () => api<Learning>('/learning', tenant) });
  const labels = { accepted: 'Chấp nhận', rejected: 'Từ chối' };
  const recommendations = learning.data?.recommendations ?? [];
  const evidence = recommendations.find(row => row.id === evidenceId);
  const reviewing = recommendations.find(row => row.id === selection?.id);
  const patternLabels = { pair: 'Cùng tuyến', sequence: 'Thứ tự liền kề', region: 'Tài xế theo vùng', last_stop: 'Điểm cuối tuyến' };
  async function submit() {
    if (!selection || busy) return;
    setBusy(true);
    setError('');
    try {
      await api(`/learning/recommendations/${selection.id}/review`, tenant, {
        method: 'POST', body: JSON.stringify({ decision: selection.decision, reason }),
      });
      setSelection(undefined);
      await learning.refetch();
    } catch (cause) {
      setError(errorMessage(cause));
      await learning.refetch();
    } finally {
      setBusy(false);
    }
  }
  return <>
    <Button onClick={() => setOpen(true)}>{t('Học điều xe')}</Button>
    <BusinessDialog open={open} title={t('Học điều xe')} width={900} footer={null} onCancel={() => setOpen(false)}>
      <Alert type="info" message={t('Đề xuất development chỉ để duyệt, chưa áp dụng vào bộ giải.')} />
      {learning.error && <Alert type="error" message={t(errorMessage(learning.error))} />}
      {learning.data && <div className="loading-summary">
        <span>{t('Lần xác nhận còn hiệu lực đã xét')} <strong>{learning.data.confirmation_count}
          {learning.data.truncated && ` / ${learning.data.history_limit}`}</strong></span>
        <span>{t('Chờ duyệt')} <strong>{recommendations.filter(row => !row.review).length}</strong></span>
        <span>{t('Tuyến đủ dữ liệu')} <strong>{learning.data.route_statistics.eligible_routes}</strong></span>
      </div>}
      <div className="toolbar"><Select allowClear aria-label={t('Trạng thái')} placeholder={t('Trạng thái')}
        value={reviewFilter} onChange={setReviewFilter} options={[
          { value: 'pending', label: t('Chờ duyệt') }, { value: 'accepted', label: t('Chấp nhận') },
          { value: 'rejected', label: t('Từ chối') },
        ]} /></div>
      <Table size="small" rowKey="id" loading={learning.isFetching}
        dataSource={recommendations.filter(row => !reviewFilter || (row.review?.decision ?? 'pending') === reviewFilter)}
        scroll={{ x: 720 }} columns={[
          { title: t('Chủ hàng'), dataIndex: 'owner' }, { title: t('Điểm giao'), dataIndex: 'destination' },
          { title: t('Loại đề xuất'), render: (_: unknown, row: Recommendation) => t(row.kind ? patternLabels[row.kind] : 'Tài xế') },
          { title: t('Tài xế'), dataIndex: 'driver' }, { title: t('Lần quan sát'), dataIndex: 'observations' },
          { title: t('Bằng chứng'), render: (_, row) => <Button size="small" onClick={() => setEvidenceId(row.id)}>{t('Bằng chứng')}</Button> },
          { title: t('Trạng thái'), render: (_: unknown, row: Recommendation) => row.review
            ? <Tag>{t(labels[row.review.decision])}</Tag>
            : <Space>{(['accepted', 'rejected'] as const).map(decision => <Button key={decision}
              onClick={() => { setReason(''); setError(''); setSelection({ id: row.id, decision }); }}>
              {t(labels[decision])}
            </Button>)}</Space> },
        ]} />
      <h3>{t('Mẫu tuyến đã xác nhận')}</h3>
      {learning.data?.route_statistics.truncated && <Alert type="warning" message={t('Đã giới hạn thống kê tuyến. Đề xuất tuyến tạm ẩn.')} />}
      {learning.data && <p>{t('Tuyến đủ dữ liệu')}: {learning.data.route_statistics.eligible_routes} ·
        {' '}{t('Tuyến thiếu dữ liệu')}: {learning.data.route_statistics.skipped_routes}</p>}
      <Table size="small" scroll={{ x: 650 }}
        rowKey={row => JSON.stringify([row.kind, row.a, row.b])}
        dataSource={learning.data?.route_statistics.patterns}
        expandable={{ expandedRowRender: row => <ul>{row.evidence.map(event =>
          <li key={`${event.event_id}:${event.vehicle_id}`}>{event.day} · #{event.event_id} · {t('Xe')} {event.vehicle_id}</li>)}</ul> }}
        columns={[
          { title: t('Loại đề xuất'), render: (_: unknown, row: Learning['route_statistics']['patterns'][number]) => t(patternLabels[row.kind]) },
          { title: 'A', dataIndex: 'label_a' }, { title: 'B', dataIndex: 'label_b' },
          { title: t('Lần quan sát'), dataIndex: 'observations' },
          { title: t('Số tuyến có A'), dataIndex: 'routes_with_a' },
          { title: t('Số lần theo chiều ngược'), dataIndex: 'reverse_observations' },
        ]} />
      <h3>{t('Lịch sử điều xe thủ công')}</h3>
      <Table size="small" pagination={false} rowKey="id" scroll={{ x: 450 }}
        dataSource={learning.data?.manual_changes} columns={[
          { title: t('Đối tượng'), dataIndex: 'target' }, { title: t('Người thực hiện'), dataIndex: 'actor' },
          { title: t('Xe'), render: (_: unknown, row: Learning['manual_changes'][number]) =>
            `${row.before?.vehicle_id ?? '—'} → ${row.after?.vehicle_id ?? '—'}` },
        ]} />
    </BusinessDialog>
    <DetailDrawer title={t('Bằng chứng')} open={open && !!evidence} onClose={() => setEvidenceId(undefined)}>
      {evidence && <>
        <p><strong>{evidence.destination}</strong> · {evidence.owner}</p>
        <ul>{evidence.evidence.map((event, index) => <li key={`${event.event_id}:${index}`}>{event.day} · #{event.event_id}</li>)}</ul>
        {evidence.review && <p>{evidence.review.actor} · {evidence.review.reason}</p>}
      </>}
    </DetailDrawer>
    <BusinessDialog open={Boolean(selection)} title={selection ? t(labels[selection.decision]) : undefined} confirmLoading={busy}
      okButtonProps={{ danger: selection?.decision === 'rejected' }}
      onOk={() => void submit()} onCancel={() => { if (!busy) setSelection(undefined); }}>
      {reviewing && <p>{reviewing.destination} · {reviewing.owner} · {reviewing.driver}</p>}
      <Alert type="info" message={t('Đề xuất development chỉ để duyệt, chưa áp dụng vào bộ giải.')} />
      <Input.TextArea aria-label={t('Lý do duyệt')} placeholder={t('Lý do duyệt')} value={reason} maxLength={500} disabled={busy}
        onChange={event => setReason(event.target.value)} />
      {error && <Alert type="error" message={t(error)} />}
    </BusinessDialog>
  </>;
}
