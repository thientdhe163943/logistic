import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Input, Select, Spin, Tag } from 'antd';
import { useMemo, useState } from 'react';
import { api, errorMessage } from './api';
import { useLanguage } from './localization';

export type LocationNode = { id: number; code: string; name: string; kind: string; level: string | null;
  active: boolean; attributes: Record<string, unknown>; children: LocationNode[] };
type Lot = { id: number; location: string; owner: string; product: string; lot: string;
  available: string; expires_on: string | null; received_on: string };
type Position = { node: LocationNode; floor?: LocationNode; zone?: LocationNode; rack?: LocationNode };

function positions(nodes: LocationNode[], context: Omit<Position, 'node'> = {}): Position[] {
  return nodes.flatMap(node => {
    if (node.kind === 'warehouse-location') return [{ ...context, node }];
    const key = node.level === 'floor' ? 'floor' : node.level === 'area' ? 'zone' : node.level === 'rack' ? 'rack' : undefined;
    return positions(node.children, key ? { ...context, [key]: node } : context);
  });
}

async function warehouseLots(tenant: string, id: number, signal: AbortSignal) {
  const result: Lot[] = [];
  for (let offset = 0; ; offset += 50) {
    const page = await api<{ items: Lot[]; has_more: boolean }>(`/warehouse?node_id=${id}&offset=${offset}`, tenant, { signal });
    result.push(...page.items);
    if (!page.has_more || !page.items.length) return result;
  }
}

const statuses = { empty: 'Trống', occupied: 'Có hàng', near: 'Sắp đầy', full: 'Đầy', inactive: 'Ngừng hoạt động' };

export function WarehouseMap({ tenant, roots, onHistory, onInventory }: {
  tenant: string; roots: LocationNode[]; onHistory: (id: number) => void; onInventory: (id: number) => void;
}) {
  const { t } = useLanguage();
  const [warehouseId, setWarehouseId] = useState<number>();
  const [floor, setFloor] = useState<number>();
  const [zone, setZone] = useState<number>();
  const [rack, setRack] = useState<number>();
  const [status, setStatus] = useState<keyof typeof statuses>();
  const [owner, setOwner] = useState<string>();
  const [kind, setKind] = useState<string>();
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<number>();
  const [zoom, setZoom] = useState(1);
  const [expanded, setExpanded] = useState(false);
  const warehouses = roots.filter(node => node.kind === 'warehouse' && node.active);
  const warehouse = warehouses.find(node => node.id === warehouseId)
    ?? warehouses.find(node => positions(node.children).some(position => position.floor?.active))
    ?? warehouses[0];
  const inventory = useQuery({
    queryKey: ['warehouse-map-stock', tenant, warehouse?.id], enabled: Boolean(warehouse),
    queryFn: ({ signal }) => warehouseLots(tenant, warehouse!.id, signal),
  });
  const all = useMemo(() => positions(warehouse?.children ?? []), [warehouse]);
  const stock = useMemo(() => {
    const grouped = new Map<string, Lot[]>();
    for (const lot of inventory.data ?? []) {
      if (Number(lot.available) <= 0) continue;
      if (!grouped.has(lot.location)) grouped.set(lot.location, []);
      grouped.get(lot.location)!.push(lot);
    }
    return grouped;
  }, [inventory.data]);
  const lots = (row: Position) => stock.get(row.node.code) ?? [];
  const amount = (row: Position) => lots(row).reduce((sum, lot) => sum + Number(lot.available), 0);
  const state = (row: Position): keyof typeof statuses => {
    if (!row.node.active) return 'inactive';
    if (!lots(row).length) return 'empty';
    const capacity = Number(row.node.attributes.capacity_units);
    const ratio = capacity > 0 ? amount(row) / capacity : 0;
    return ratio >= 1 ? 'full' : ratio >= .8 ? 'near' : 'occupied';
  };
  const options = (key: 'floor' | 'zone' | 'rack', rows = all) =>
    [...new Map(rows.flatMap(row => row[key] ? [[row[key]!.id, row[key]!.name] as const] : [])).entries()]
      .map(([value, label]) => ({ value, label }));
  const matches = all.filter(row => (floor === undefined || (row.floor?.id ?? 0) === floor)
    && (zone === undefined || row.zone?.id === zone) && (rack === undefined || row.rack?.id === rack)
    && (!kind || row.node.attributes.stock_kind === kind)
    && (!status || (status === 'inactive' || inventory.data) && state(row) === status)
    && (!owner || lots(row).some(lot => lot.owner === owner))
    && (!search.trim() || [row.node.code, row.node.name, ...lots(row).flatMap(lot => [lot.product, lot.lot, lot.owner])]
      .some(value => value.toLowerCase().includes(search.trim().toLowerCase()))));
  const selectedRow = matches.find(row => row.node.id === selected);
  const floors = new Map<number, Position[]>();
  for (const row of matches) {
    const key = row.floor?.id ?? 0;
    if (!floors.has(key)) floors.set(key, []);
    floors.get(key)!.push(row);
  }
  const stats = (rows: Position[]) => {
    const active = rows.filter(row => row.node.active);
    const used = active.filter(row => lots(row).length).length;
    return <><span>{t('Tổng vị trí')} <strong>{rows.length}</strong></span>
      <span>{t('Có hàng')} <strong>{inventory.data ? used : '—'}</strong></span>
      <span>{t('Trống')} <strong>{inventory.data ? active.length - used : '—'}</strong></span>
      <span>{t('Tỷ lệ lấp đầy vị trí')} <strong>{inventory.data && active.length ? `${(100 * used / active.length).toFixed(1)}%` : '—'}</strong></span></>;
  };
  const reset = () => { setFloor(undefined); setZone(undefined); setRack(undefined); setStatus(undefined);
    setKind(undefined); setOwner(undefined); setSearch(''); setSelected(undefined); };
  return <div className={`warehouse-map${expanded ? ' warehouse-map-expanded' : ''}`}
    onKeyDown={event => { if (event.key === 'Escape' && !event.defaultPrevented) setExpanded(false); }}>
    <header className="warehouse-map-header"><h2>{t('Sơ đồ kho theo tầng')}</h2>
      <Button size="small" onClick={() => void inventory.refetch()} disabled={!warehouse}>{t('Làm mới')}</Button>
      <Button size="small" onClick={() => setExpanded(value => !value)} aria-pressed={expanded}>{t('Toàn màn hình')}</Button>
    </header>
    <div className="warehouse-map-toolbar">
      <Select showSearch optionFilterProp="label" aria-label={t('Kho')} placeholder={t('Kho')} value={warehouse?.id} onChange={value => { setWarehouseId(value); reset(); }}
        options={warehouses.map(node => ({ value: node.id, label: `${node.name} (${node.code})` }))} />
      <Select allowClear aria-label={t('Tầng')} placeholder={t('Tầng')} value={floor}
        onChange={value => { setFloor(value); setZone(undefined); setRack(undefined); }} options={options('floor')} />
      <Select allowClear aria-label={t('Khu vực')} placeholder={t('Khu vực')} value={zone}
        onChange={value => { setZone(value); setRack(undefined); }} options={options('zone', all.filter(row => floor === undefined || row.floor?.id === floor))} />
      <Select allowClear aria-label={t('Kệ')} placeholder={t('Kệ')} value={rack} onChange={setRack}
        options={options('rack', all.filter(row => (floor === undefined || row.floor?.id === floor) && (zone === undefined || row.zone?.id === zone)))} />
      <Select allowClear aria-label={t('Loại vị trí')} placeholder={t('Loại vị trí')} value={kind} onChange={setKind}
        options={[...new Set(all.flatMap(row => typeof row.node.attributes.stock_kind === 'string' ? [row.node.attributes.stock_kind] : []))]
          .map(value => ({ value, label: t(value === 'loose' ? 'Hàng lẻ' : value) }))} />
      <Select allowClear aria-label={t('Trạng thái')} placeholder={t('Trạng thái')} value={status} onChange={setStatus}
        options={Object.entries(statuses).map(([value, label]) => ({ value, label: t(label) }))} />
      <Select allowClear aria-label={t('Chủ hàng')} placeholder={t('Chủ hàng')} value={owner} onChange={setOwner}
        options={[...new Set([...stock.values()].flat().map(lot => lot.owner))].map(value => ({ value, label: value }))} />
      <Input allowClear aria-label={t('Tìm kiếm')} placeholder={t('Tìm mã vị trí, sản phẩm, lô, chủ hàng')} value={search}
        onChange={event => setSearch(event.target.value)} />
      <Button size="small" onClick={reset}>{t('Đặt lại bộ lọc')}</Button>
    </div>
    <div className="warehouse-map-legend">
      {Object.entries(statuses).map(([key, label]) => <span key={key}><i className={`warehouse-cell-${key}`} />{t(label)}</span>)}
      <span className="warehouse-map-zoom">
        <Button size="small" aria-label={t('Thu nhỏ')} disabled={zoom <= .75} onClick={() => setZoom(value => value - .25)}>−</Button>
        <Button size="small" aria-label={t('Đặt lại thu phóng')} onClick={() => setZoom(1)}>{zoom * 100}%</Button>
        <Button size="small" aria-label={t('Phóng to')} disabled={zoom >= 1.75} onClick={() => setZoom(value => value + .25)}>+</Button>
      </span>
    </div>
    {inventory.error && <Alert type="error" message={t(errorMessage(inventory.error))} />}
    {inventory.isFetching && <Spin size="small" />}
    <div className="warehouse-map-body">
      <div className="warehouse-floor-stack">
        {!floors.size && <p>{t('Không có vị trí phù hợp.')}</p>}
        {[...floors].map(([id, rows]) => {
          const groups = new Map<string, Position[]>();
          for (const row of rows) {
            const key = JSON.stringify([row.zone?.id, row.rack?.id]);
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key)!.push(row);
          }
          return <details open key={id} className="warehouse-floor">
            <summary>{rows[0].floor?.name ?? t('Chưa gắn tầng')}</summary>
            <div className="warehouse-floor-stats">{stats(rows)}</div>
            <div className="warehouse-racks">{[...groups].map(([key, children]) => <section key={key}>
              <h3>{[children[0].zone?.name, children[0].rack?.name].filter(Boolean).join(' · ') || t('Vị trí kệ')}</h3>
              <div className="warehouse-cells" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${68 * zoom}px, 1fr))` }}>
                {children.map(row => {
                  const cellState = inventory.data || !row.node.active ? state(row) : undefined;
                  const label = `${row.node.code} · ${cellState ? t(statuses[cellState]) : '—'}`;
                  return <button key={row.node.id} type="button" title={label} aria-label={label}
                    aria-pressed={selected === row.node.id} className={cellState ? `warehouse-cell-${cellState}` : undefined}
                    style={{ minHeight: 26 * zoom }} onClick={() => setSelected(row.node.id)}>{row.node.code}</button>;
                })}
              </div>
            </section>)}</div>
          </details>;
        })}
      </div>
      <aside className="warehouse-position-detail">
        <h3>{t('Thông tin vị trí')}</h3>
        {selectedRow ? <>
          <strong>{selectedRow.node.code} · {selectedRow.node.name}</strong>
          <p>{[selectedRow.floor?.name, selectedRow.zone?.name, selectedRow.rack?.name].filter(Boolean).join(' · ')}</p>
          {(inventory.data || !selectedRow.node.active) && <Tag>{t(statuses[state(selectedRow)])}</Tag>}
          <p>{t('Tồn khả dụng')}: {inventory.data ? amount(selectedRow) : '—'}
            {Number(selectedRow.node.attributes.capacity_units) > 0 ? ` / ${selectedRow.node.attributes.capacity_units}` : ''}</p>
          <ul>{lots(selectedRow).map(lot => <li key={lot.id}><strong>{lot.product}</strong>
            <small>{lot.owner} · {lot.lot} · {lot.available}</small>
            <small>{t('Ngày nhập')} {lot.received_on} · {t('Hạn dùng')} {lot.expires_on ?? '—'}</small>
            <Button size="small" onClick={() => { setExpanded(false); onHistory(lot.id); }}>{t('Lịch sử kho')}</Button>
          </li>)}</ul>
          <Button size="small" onClick={() => { setExpanded(false); onInventory(selectedRow.node.id); }}>{t('Xem tồn kho')}</Button>
        </> : <p>{t('Chọn một vị trí trên sơ đồ để xem thông tin tồn kho.')}</p>}
      </aside>
    </div>
    <footer className="warehouse-map-summary"><strong>{t('Tổng quan kho')}</strong>
      <span>{t('Tầng')} <strong>{options('floor').length}</strong></span>{stats(all)}</footer>
    <small className="warehouse-map-caption">{t('Sơ đồ logic từ danh mục vị trí. Tỷ lệ lấp đầy tính theo số vị trí đang hoạt động.')}</small>
  </div>;
}
