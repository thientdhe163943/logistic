/// <reference types="vite/client" />
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { Alert, Button, ConfigProvider, Drawer, Form, Input, Select, Spin } from 'antd';
import {
  AppstoreOutlined, AuditOutlined, BankOutlined, CalendarOutlined, CarOutlined, CloseOutlined, CloudUploadOutlined,
  DatabaseOutlined, DownOutlined, FileDoneOutlined, InboxOutlined, MenuFoldOutlined, MenuOutlined, MenuUnfoldOutlined,
  SettingOutlined, TeamOutlined,
} from '@ant-design/icons';
import viVN from 'antd/locale/vi_VN';
import jaJP from 'antd/locale/ja_JP';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { api, ApiError, errorMessage } from './api';
import { DispatchPage, LoadingPage } from './dispatch-page';
import { ActualsPage, BillingPage } from './actuals-page';
import { ImportPage } from './import-page';
import { IncidentsPage } from './incidents-page';
import { Masters } from './masters';
import { OperationsPage } from './operations-page';
import { SharedResourcesPage } from './shared-resources-page';
import { DailyInventoryPage, WarehousePage } from './warehouse-page';
import { setLanguage, useLanguage } from './localization';
import { Brand, PageHeading } from './design-system';
import { Dashboard } from './dashboard';
import '../../assets/tokens.css';
import './styles.css';

const groups = [
  { label: 'Không gian làm việc', entries: [['overview', 'Tổng quan', AppstoreOutlined]] },
  { label: 'Vận tải', entries: [
    ['import', 'Nhập dữ liệu', CloudUploadOutlined], ['dispatch', 'Điều xe', CarOutlined],
    ['loading', 'Chi tiết chất hàng', InboxOutlined], ['actuals', 'Thực tế xuất hàng', FileDoneOutlined],
    ['schedules', 'Lịch tài xế', TeamOutlined], ['bookings', 'Đặt hẹn giao hàng', CalendarOutlined],
  ] },
  { label: 'Kho vận', entries: [['locations', 'Tồn kho theo vị trí', InboxOutlined], ['inventory', 'Tồn kho', DatabaseOutlined]] },
  { label: 'Tài chính', entries: [['billing', 'Hóa đơn', BankOutlined], ['incidents', 'Hư hỏng và bảo hiểm', AuditOutlined]] },
  { label: 'Quản trị', entries: [['resources', 'Tài nguyên dùng chung', TeamOutlined], ['masters', 'Danh mục và cài đặt', SettingOutlined]] },
] as const;
const routeEntries = groups.flatMap<(typeof groups)[number]['entries'][number]>(group => group.entries);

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

function Navigation({ onNavigate, compact = false }: { onNavigate?: () => void; compact?: boolean }) {
  const { t } = useLanguage();
  const [closed, setClosed] = useState<string[]>([]);
  return <nav className="side-nav" aria-label={t('Menu nghiệp vụ')}>{groups.map((group, index) => <div className="nav-group" key={group.label}>
    {!compact && <button type="button" className="nav-group-toggle" aria-expanded={!closed.includes(group.label)}
      aria-controls={`${onNavigate ? 'drawer' : 'rail'}-group-${index}`}
      onClick={() => setClosed(previous => previous.includes(group.label) ? previous.filter(label => label !== group.label) : [...previous, group.label])}>
      {t(group.label)} <DownOutlined aria-hidden="true" />
    </button>}
    <div id={`${onNavigate ? 'drawer' : 'rail'}-group-${index}`} hidden={!compact && closed.includes(group.label)}>
    {group.entries.map(([path, label, Icon]) => <NavLink key={path} to={`/${path}`} onClick={onNavigate} title={compact ? t(label) : undefined}>
      <Icon aria-hidden="true" /><span>{t(label)}</span>
    </NavLink>)}
    </div>
  </div>)}</nav>;
}

function Login({ reload }: { reload?: () => Promise<unknown> }) {
  const { t } = useLanguage();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function login(values: { username: string; password: string }) {
    if (!reload) return;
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
  return <main className="login-layout">
    <aside className="login-identity">
      <Brand />
      <div className="login-hero">
        <h1>{t('Quản lý kho, điều xe và hóa đơn')}</h1>
        <div className="login-network" aria-hidden="true"><i /><i /><i /><i /><i /></div>
      </div>
    </aside>
    <div className="login-content">
      <div className="language-control"><LanguageSelect /></div>
      <div className="login">
    <h2>{t("Đăng nhập")}</h2>
    {error && <Alert type="error" showIcon message={t(error)} />}
    {!reload && <Alert type="info" showIcon message={t('Bản xem trước giao diện. Đăng nhập sẽ khả dụng khi kết nối máy chủ API.')} />}
    <Form layout="vertical" onFinish={login} requiredMark={false} disabled={!reload}>
      <Form.Item name="username" label={t("Tên đăng nhập")} rules={[{ required: true }]}><Input autoComplete="username" maxLength={80} /></Form.Item>
      <Form.Item name="password" label={t("Mật khẩu")} rules={[{ required: true }]}><Input.Password autoComplete="current-password" maxLength={128} /></Form.Item>
      <Button type="primary" htmlType="submit" loading={busy} block>{t("Đăng nhập")}</Button>
    </Form>
      </div>
    </div>
  </main>;
}

function App() {
  const { language, t } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();
  const identity = useQuery({ queryKey: ['identity'], queryFn: () => api<Identity>('/me') });
  const [tenantCode, setTenantCode] = useState('');
  const [day, setDay] = useState(() => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tokyo' }).format(new Date()));
  const [notice, setNotice] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [compact, setCompact] = useState(false);
  const activePath = location.pathname.split('/').filter(Boolean)[0] ?? 'overview';
  const [visitedScreens, setVisitedScreens] = useState<string[]>(() => {
    const initialPath = window.location.pathname.split('/').filter(Boolean)[0] ?? 'overview';
    return routeEntries.some(([path]) => path === initialPath) ? [initialPath] : ['overview'];
  });
  useEffect(() => {
    if (location.pathname === '/' || !routeEntries.some(([path]) => path === activePath)) {
      navigate('/overview', { replace: true });
      return;
    }
    setVisitedScreens(previous => previous.includes(activePath) ? previous : [...previous, activePath]);
  }, [activePath, location.pathname, navigate]);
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
  return <div className={`app-shell${compact ? ' app-shell-compact' : ''}`}>
    <a className="skip-link" href="#workspace">{t('Chuyển đến nội dung chính')}</a>
    <aside className="app-sidebar"><Brand compact={compact} /><Navigation compact={compact} /></aside>
    <Drawer placement="left" width={270} open={menuOpen} onClose={() => setMenuOpen(false)}
      aria-label={t('Menu nghiệp vụ')} title={<Brand />}
      closable={{ 'aria-label': t('Đóng'), closeIcon: <CloseOutlined className="mobile-navigation-close" /> }}
      rootClassName="mobile-navigation">
      <Navigation onNavigate={() => setMenuOpen(false)} />
    </Drawer>
    <div className="app-content">
    <header className="app-header">
      <Button className="mobile-menu-trigger" aria-label={t('Menu nghiệp vụ')} icon={<MenuOutlined />} onClick={() => setMenuOpen(true)} />
      <Button className="desktop-menu-trigger" aria-label={t(compact ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng')}
        aria-pressed={compact} icon={compact ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />} onClick={() => setCompact(!compact)} />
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
    <main className="workspace" id="workspace" tabIndex={-1}>
      {notice && <Alert type="error" message={t(notice)} showIcon />}
      {!tenant ? <Alert type="warning" message={t("Bạn chưa được cấp quyền vào đơn vị nào.")} /> : visitedScreens.map(visitedPath => {
        const entry = routeEntries.find(([path]) => path === visitedPath);
        if (!entry) return null;
        const [path, label] = entry;
        const group = groups.find(candidate => candidate.entries.some(([candidatePath]) => candidatePath === path));
        if (!group) return null;
        return <section key={`${tenant.code}:${path}`} className="screen" style={{ display: path === activePath ? undefined : 'none' }}>
          <PageHeading title={t(label)} section={t(group.label)} />
          <div className={path === 'overview' ? undefined : 'screen-content'}>
          {path === 'overview' ? <Dashboard tenant={tenant.code} day={day} />
            : path === 'masters' ? <Masters tenant={tenant.code} canEdit={tenant.role === 'admin'} />
            : path === 'import' ? <ImportPage tenant={tenant.code} day={day} canImport={tenant.code === 'dev-food' && tenant.role === 'admin'} />
            : path === 'dispatch' ? <DispatchPage tenant={tenant.code} day={day} onDayChange={setDay} />
            : path === 'loading' ? <LoadingPage key={day} tenant={tenant.code} day={day} />
            : path === 'locations' ? <WarehousePage tenant={tenant.code} day={day} />
            : path === 'inventory' ? <DailyInventoryPage tenant={tenant.code} day={day} />
            : path === 'actuals' ? <ActualsPage tenant={tenant.code} day={day} canEdit={tenant.role === 'admin'} />
            : path === 'incidents' ? <IncidentsPage tenant={tenant.code} day={day} canEdit={tenant.role === 'admin'} />
            : path === 'resources' ? <SharedResourcesPage tenant={tenant.code} day={day}
              canEdit={tenant.role === 'admin'} tenants={user.tenants} />
            : path === 'schedules' || path === 'bookings' ? <OperationsPage key={path} tenant={tenant.code} day={day}
              kind={path} canEdit={tenant.role === 'admin' && ['dev-food', 'dev-pharma'].includes(tenant.code)} />
            : <BillingPage tenant={tenant.code} day={day} />}
          </div>
        </section>;
      })}
    </main>
    </div>
  </div>;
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
    token: { colorPrimary: accent, fontFamily: 'var(--lac-font-ui)', borderRadius: 8, controlHeight: 36,
      colorText: '#17283f', colorTextDescription: '#51657e', colorBorder: '#dbe3ed' },
    components: {
      Table: { headerBg: '#f2f6fb', headerColor: '#344b67', rowHoverBg: '#f5f9fe', cellPaddingBlockSM: 10 },
      Modal: { titleFontSize: 20 },
    },
  }}>
    {import.meta.env.VITE_LOGISTICS_UI_PREVIEW === '1'
      ? <Login />
      : <QueryClientProvider client={client}><BrowserRouter><App /></BrowserRouter></QueryClientProvider>}
  </ConfigProvider>;
}

createRoot(document.getElementById('root')!).render(<LocalizedApp />);
