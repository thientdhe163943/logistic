import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { Alert, Button, ConfigProvider, Form, Input, Select, Spin } from 'antd';
import viVN from 'antd/locale/vi_VN';
import jaJP from 'antd/locale/ja_JP';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { api, ApiError, errorMessage } from './api';
import { DispatchPage, LoadingPage } from './dispatch-page';
import { ActualsPage, BillingPage } from './actuals-page';
import { ImportPage } from './import-page';
import { Masters } from './masters';
import { OperationsPage } from './operations-page';
import { DailyInventoryPage, WarehousePage } from './warehouse-page';
import { setLanguage, useLanguage } from './localization';
import '../../assets/tokens.css';
import './styles.css';

const tabs = [
  ['import', 'Nhập dữ liệu'], ['dispatch', 'Điều xe'], ['loading', 'Chi tiết chất hàng'], ['locations', 'Tồn kho theo vị trí'],
  ['actuals', 'Thực tế xuất hàng'], ['inventory', 'Tồn kho'], ['billing', 'Hóa đơn'], ['masters', 'Danh mục và cài đặt'],
  ['schedules', 'Lịch tài xế'], ['bookings', 'Đặt hẹn giao hàng'],
] as const;

const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const accent = getComputedStyle(document.documentElement).getPropertyValue('--jw-color-accent').trim();
const developmentTenantLabels: Record<string, string> = {
  'dev-food': 'Thực phẩm (phát triển)',
  'dev-pharma': 'Dược phẩm (phát triển)',
};
type Identity = { username: string; tenants: { code: string; name: string; role: string }[] };

function LanguageSelect() {
  const { language, t } = useLanguage();
  return <Select aria-label={t('Ngôn ngữ')} value={language} onChange={setLanguage} options={[
    { value: 'vi', label: 'Tiếng Việt' }, { value: 'ja', label: '日本語' },
  ]} />;
}

function Login({ reload }: { reload: () => Promise<unknown> }) {
  const { t } = useLanguage();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function login(values: { username: string; password: string }) {
    setBusy(true);
    setError('');
    try {
      await api('/session', undefined, { method: 'POST', body: JSON.stringify(values) });
      await reload();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  return <main className="login">
    <div className="language-control"><LanguageSelect /></div>
    <h1>{t("Quản lý kho, điều xe và hóa đơn")}</h1>
    <h2>{t("Đăng nhập")}</h2>
    {error && <Alert type="error" showIcon message={t(error)} />}
    <Form layout="vertical" onFinish={login} requiredMark={false}>
      <Form.Item name="username" label={t("Tên đăng nhập")} rules={[{ required: true }]}><Input autoComplete="username" maxLength={80} /></Form.Item>
      <Form.Item name="password" label={t("Mật khẩu")} rules={[{ required: true }]}><Input.Password autoComplete="current-password" maxLength={128} /></Form.Item>
      <Button type="primary" htmlType="submit" loading={busy} block>{t("Đăng nhập")}</Button>
    </Form>
  </main>;
}

function App() {
  const { language, t } = useLanguage();
  const identity = useQuery({ queryKey: ['identity'], queryFn: () => api<Identity>('/me') });
  const [tenantCode, setTenantCode] = useState('');
  const [day, setDay] = useState(() => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tokyo' }).format(new Date()));
  const [notice, setNotice] = useState('');
  if (identity.isPending) return <Spin fullscreen />;
  if (identity.error instanceof ApiError && identity.error.status === 401) return <Login reload={identity.refetch} />;
  if (!identity.data) return <main><Alert type="error" showIcon message={t("Không thể kết nối.")} action={<Button onClick={() => identity.refetch()}>{t("Thử lại")}</Button>} /></main>;
  const user = identity.data;
  const tenant = user.tenants.find(value => value.code === tenantCode) ?? user.tenants[0];
  async function logout() {
    try {
      await api('/session', undefined, { method: 'DELETE' });
      client.removeQueries({ predicate: query => query.queryKey[0] !== 'identity' });
      setTenantCode('');
      setNotice('');
      await identity.refetch();
    } catch (cause) {
      setNotice(errorMessage(cause));
    }
  }
  return <>
    <header className="app-header">
      <strong>{t("Quản lý kho, điều xe và hóa đơn")}</strong>
      {tenant && <Select aria-label={t("Đơn vị")} value={tenant.code} onChange={setTenantCode} options={user.tenants.map(option => ({
        value: option.code, label: developmentTenantLabels[option.code] ? t(developmentTenantLabels[option.code]) : option.name,
      }))} />}
      <label className="delivery-date">{t("Ngày giao")} <input type="date" lang={language} value={day} onChange={event => {
        if (event.target.value) setDay(event.target.value);
      }} /></label>
      <span className="user">{user.username}{tenant && ` · ${tenant.role === 'admin' ? t('Quản trị viên') : t('Chỉ xem')}`}</span>
      <LanguageSelect />
      <Button size="small" onClick={logout}>{t("Đăng xuất")}</Button>
    </header>
    <nav aria-label={t("Menu nghiệp vụ")}>{tabs.map(([path, label]) => <NavLink key={path} to={`/${path}`}>{t(label)}</NavLink>)}</nav>
    <main className="workspace">
      {notice && <Alert type="error" message={t(notice)} showIcon />}
      {!tenant ? <Alert type="warning" message={t("Bạn chưa được cấp quyền vào đơn vị nào.")} /> : <Routes>
        {tabs.map(([path, label]) => <Route key={path} path={path} element={<section key={tenant.code}>
          <h1>{t(label)}</h1>
          {path === 'masters' ? <Masters tenant={tenant.code} canEdit={tenant.role === 'admin'} />
            : path === 'import' ? <ImportPage tenant={tenant.code} day={day} canImport={tenant.code === 'dev-food' && tenant.role === 'admin'} />
            : path === 'dispatch' ? <DispatchPage key={day} tenant={tenant.code} day={day} />
            : path === 'loading' ? <LoadingPage tenant={tenant.code} day={day} />
            : path === 'locations' ? <WarehousePage tenant={tenant.code} day={day} />
            : path === 'inventory' ? <DailyInventoryPage tenant={tenant.code} day={day} />
            : path === 'actuals' ? <ActualsPage tenant={tenant.code} day={day} />
            : path === 'schedules' || path === 'bookings' ? <OperationsPage key={path} tenant={tenant.code} day={day}
              kind={path} canEdit={tenant.role === 'admin' && ['dev-food', 'dev-pharma'].includes(tenant.code)} />
            : <BillingPage tenant={tenant.code} day={day} />}
        </section>} />)}
        <Route path="*" element={<Navigate to="/import" replace />} />
      </Routes>}
    </main>
  </>;
}

function LocalizedApp() {
  const { language, t } = useLanguage();
  const title = t('Quản lý kho, điều xe và hóa đơn');
  useEffect(() => {
    document.documentElement.lang = language;
    document.title = title;
  }, [language, title]);
  return <ConfigProvider locale={language === 'ja' ? jaJP : viVN} componentSize="middle" button={{ autoInsertSpace: false }}
    form={{ validateMessages: { required: t('Vui lòng nhập ${label}.') } }} theme={{
    token: { colorPrimary: accent, fontFamily: 'var(--jw-font-sans)' },
  }}>
    <QueryClientProvider client={client}><BrowserRouter><App /></BrowserRouter></QueryClientProvider>
  </ConfigProvider>;
}

createRoot(document.getElementById('root')!).render(<LocalizedApp />);
