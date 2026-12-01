import { Alert, Button, Form, Input, Space } from 'antd';
import { useState } from 'react';
import { api, errorMessage } from '../infrastructure/api';
import { useLanguage } from './localization';

type Item = { tenant: string; owner: string; category: string; temperature: string; hygiene: string };
type Result = { status: string; reasons: string[]; rule_id?: number; revision?: number };
const fields = [
  ['tenant', 'Đơn vị'], ['owner', 'Chủ hàng'], ['category', 'Nhóm sản phẩm'],
  ['temperature', 'Nhiệt độ'], ['hygiene', 'Vệ sinh'],
] as const;
const messages: Record<string, string> = {
  PENDING_APPROVAL: 'Chờ phê duyệt', INELIGIBLE: 'Không đủ điều kiện', MISSING_DATA: 'Thiếu dữ liệu',
  cross_tenant_policy_pending: 'Chưa phê duyệt ghép hàng giữa các đơn vị',
  vehicle_configuration_missing: 'Thiếu cấu hình xe', temperature_zones: 'Nhiệt độ',
  hygiene_capabilities: 'Vệ sinh', compatibility_rule_conflict: 'Quy tắc tương thích xung đột',
  compatibility_rule_missing: 'Thiếu quy tắc tương thích', compatibility_rule_denies: 'Quy tắc không cho phép',
  customer_approval_required: 'Cần khách hàng phê duyệt',
};

export function CompatibilityPanel({ tenant }: { tenant: string }) {
  const { t } = useLanguage();
  const [result, setResult] = useState<Result>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function run(values: { items: Item[]; vehicle_id: string }) {
    setBusy(true);
    setError('');
    setResult(undefined);
    try {
      setResult(await api<Result>('/loading/compatibility/validate', tenant, {
        method: 'POST', body: JSON.stringify({ ...values, vehicle_id: Number(values.vehicle_id) }),
      }));
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  return <>
    <Form layout="vertical" initialValues={{ items: [{ tenant }, { tenant }] }} onFinish={run}
      onValuesChange={() => setResult(undefined)}>
      <Form.Item label={t('ID xe')} name="vehicle_id" rules={[{ required: true, pattern: /^[1-9][0-9]*$/ }]}>
        <Input inputMode="numeric" />
      </Form.Item>
      {[0, 1].map(index => <Space key={index} wrap>
        {fields.map(([key, label]) => <Form.Item key={key} name={['items', index, key]}
          label={`${t(label)} ${index + 1}`} rules={[{ required: true }]}>
          <Input maxLength={key === 'tenant' ? 40 : 80} />
        </Form.Item>)}
      </Space>)}
      <Button htmlType="submit" loading={busy}>{t('Kiểm tra tương thích')}</Button>
    </Form>
    {error && <Alert type="error" showIcon message={t(error)} />}
    {result && <Alert type="warning" showIcon message={t(messages[result.status] ?? result.status)}
      description={<>
        {result.reasons.map(reason => <div key={reason}>{t(messages[reason] ?? reason)}</div>)}
        {result.rule_id && <div>#{result.rule_id} · v{result.revision}</div>}
      </>} />}
  </>;
}
