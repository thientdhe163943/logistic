import { Drawer, Modal, Select, type DrawerProps, type ModalProps, type SelectProps } from 'antd';
import { useId, type ReactNode } from 'react';
import { useLanguage } from './localization';

export function FormSelect<Value>(props: SelectProps<Value>) {
  return <Select {...props} ref={instance => {
    // rc-select duplicates Form.Item's ARIA state on its generic wrapper.
    const root = instance?.nativeElement;
    root?.removeAttribute('aria-required');
    root?.removeAttribute('aria-invalid');
  }} />;
}

export function BusinessDialog({ width = 560, confirmLoading, onOk, onCancel, okText, okButtonProps, cancelButtonProps,
  busy = confirmLoading, keyboard = true, ...props }: ModalProps & { busy?: boolean }) {
  const { t } = useLanguage();
  return <Modal {...props} width={width} confirmLoading={confirmLoading} okText={okText}
    wrapClassName={`business-dialog ${props.wrapClassName ?? ''}`}
    maskClosable={false} keyboard={!busy && keyboard} closable={{ disabled: busy, 'aria-label': t('Đóng') }}
    okButtonProps={{ 'aria-label': typeof okText === 'string' ? okText : undefined, 'aria-busy': busy,
      ...okButtonProps, disabled: busy || okButtonProps?.disabled }}
    cancelButtonProps={{ ...cancelButtonProps, disabled: busy || cancelButtonProps?.disabled }}
    onCancel={event => { if (!busy) onCancel?.(event); }}
    onOk={event => { if (!busy) onOk?.(event); }} />;
}

export function DetailDrawer({ title, children, width = 460, ...props }: Omit<DrawerProps, 'title' | 'width'> & {
  title: string; width?: number;
}) {
  const { t } = useLanguage();
  const headingId = useId();
  return <Drawer {...props} title={<span id={headingId}>{title}</span>} aria-labelledby={headingId}
    closable={{ 'aria-label': t('Đóng') }} width={`min(100vw, ${width}px)`}>{children}</Drawer>;
}

export function Brand({ compact = false }: { compact?: boolean }) {
  return <div className="brand" aria-label="LAC Logistics">
    <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
    {!compact && <span className="brand-wordmark">LAC<span>LOGISTICS</span></span>}
  </div>;
}

export function PageHeading({ title, section, children }: { title: string; section: string; children?: ReactNode }) {
  return <div className="page-heading">
    <div><div className="page-context">{section}</div><h1>{title}</h1></div>
    {children}
  </div>;
}

export function Surface({ title, action, children, className = '' }: {
  title?: string; action?: ReactNode; children: ReactNode; className?: string;
}) {
  return <section className={`ds-surface ${className}`}>
    {(title || action) && <div className="surface-heading"><h2>{title}</h2>{action}</div>}
    {children}
  </section>;
}

export function Metric({ label, value, icon, tone = 'blue' }: {
  label: string; value: number | string; icon: ReactNode; tone?: 'blue' | 'teal' | 'amber' | 'violet';
}) {
  return <div className="metric">
    <span className={`metric-icon metric-icon-${tone}`} aria-hidden="true">{icon}</span>
    <span className="metric-label">{label}</span>
    <strong>{value}</strong>
  </div>;
}
