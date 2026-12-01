import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Input, Segmented, Select, Spin, Tag } from 'antd';
import { useMemo, useRef, useState } from 'react';
import { api, errorMessage } from '../infrastructure/api';
import { useLanguage } from './localization';
import { WarehouseFloorPlan } from './warehouse-floor-plan';

export type LocationNode = { id: number; code: string; name: string; kind: string; level: string | null;
  active: boolean; attributes: Record<string, unknown>; children: LocationNode[] };
type Lot = { id: number; location: string; owner: string; product: string; lot: string;
  available: string; quantity: string; reference: string; expires_on: string | null; received_on: string };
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
  const { t, language } = useLanguage();
  const ja = language === 'ja';
  const label = (vi: string, jp: string) => ja ? jp : vi;
  const [warehouseId, setWarehouseId] = useState<number>();
  const [floor, setFloor] = useState('1F');
  const [zone, setZone] = useState<number>();
  const [rack, setRack] = useState<number>();
  const [status, setStatus] = useState<keyof typeof statuses>();
  const [owner, setOwner] = useState<string>();
  const [kind, setKind] = useState<string>();
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<number>();
  const [zoom, setZoom] = useState(1);
  const mapViewport = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [info, setInfo] = useState(true);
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
  function floorCode(row: Position) {
    for (const value of [row.node.attributes.floor, row.floor?.code, row.node.code]) {
      const match = String(value ?? '').match(/^(?:([123]))$|(?:^|[^0-9])([123])F(?:$|[^a-z0-9])/i);
      if (match) return match[1] ?? match[2];
    }
    return '';
  }
  const floorRows = all.filter(row => floor === 'other' ? !floorCode(row) : `${floorCode(row)}F` === floor);
  const matches = floorRows.filter(row => (zone === undefined || row.zone?.id === zone) && (rack === undefined || row.rack?.id === rack)
    && (!kind || row.node.attributes.stock_kind === kind)
    && (!status || (status === 'inactive' || inventory.data) && state(row) === status)
    && (!owner || lots(row).some(lot => lot.owner === owner))
    && (!search.trim() || [row.node.code, row.node.name, ...lots(row).flatMap(lot => [lot.product, lot.lot, lot.owner])]
      .some(value => value.toLowerCase().includes(search.trim().toLowerCase()))));
  const selectedRow = matches.find(row => row.node.id === selected);
  const selectedAddress = selectedRow?.node.code.match(/^[123]F-([^-]+)-(\d+)(?:-(\d+))?(?:-(\d+))?$/i);
  const selectedCapacity = Number(selectedRow?.node.attributes.capacity_units);
  const selectedAmount = selectedRow && inventory.data ? amount(selectedRow) : undefined;
  const unconfigured = label('Chưa cấu hình', '未設定');
  const matchesById = new Set(matches.map(row => row.node.id));
  const stats = (rows: Position[]) => {
    const active = rows.filter(row => row.node.active);
    const used = active.filter(row => lots(row).length).length;
    const pallet = active.filter(row => Number(row.node.attributes.capacity_pl) > 0);
    const capacity = pallet.reduce((sum, row) => sum + Number(row.node.attributes.capacity_pl), 0);
    const temporary = rows.filter(row => row.node.attributes.type === 'temporary').length;
    return <><span>{t('Tổng vị trí')} <strong>{rows.length}</strong></span>
      <span>{t('Có hàng')} <strong>{inventory.data ? used : '—'}</strong></span>
      <span>{t('Trống')} <strong>{inventory.data ? active.length - used : '—'}</strong></span>
      <span>{t('Tỷ lệ lấp đầy vị trí')} <strong>{inventory.data && active.length ? `${(100 * used / active.length).toFixed(1)}%` : '—'}</strong></span>
      <span>{label('Sức chứa PL đã khai báo', '登録済みPL容量')} <strong>{pallet.length ? capacity : '—'}</strong></span>
      <span>{label('Vị trí để tạm', '仮置き区画')} <strong>{temporary}</strong></span></>;
  };
  const reset = () => { setZone(undefined); setRack(undefined); setStatus(undefined);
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
      <Segmented aria-label={t('Tầng')} value={floor}
        onChange={value => { setFloor(value); setZone(undefined); setRack(undefined); setSelected(undefined); }}
        options={['1F', '2F', '3F', ...(all.some(row => !floorCode(row)) ? [{ value: 'other', label: t('Chưa gắn tầng') }] : [])]} />
      <Select allowClear aria-label={t('Khu vực')} placeholder={t('Khu vực')} value={zone}
        onChange={value => { setZone(value); setRack(undefined); }} options={options('zone', floorRows)} />
      <Select allowClear aria-label={t('Kệ')} placeholder={t('Kệ')} value={rack} onChange={setRack}
        options={options('rack', floorRows.filter(row => zone === undefined || row.zone?.id === zone))} />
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
        <Button size="small" onClick={() => {
          const viewport = mapViewport.current;
          if (viewport) { setZoom(Math.min(1, viewport.clientWidth / 800)); viewport.scrollTo(0, 0); }
        }}>{label('Vừa khung', '幅に合わせる')}</Button>
      </span>
    </div>
    {inventory.error && <Alert type="error" message={t(errorMessage(inventory.error))} />}
    {inventory.isFetching && <Spin size="small" />}
    <div className={`warehouse-plan-body${info ? ' has-info' : ''}`}>
      <aside className="warehouse-plan-info">
        <Button size="small" aria-expanded={info} onClick={() => setInfo(value => !value)}>{t('Thông tin vị trí')}</Button>
        {info && <><h3>{floor === 'other' ? t('Chưa gắn tầng') : `${t('Tầng')} ${floor[0]} (${floor})`}</h3>
          <p>{warehouse?.name ?? '—'}</p>
          {floor === '2F' && <><strong>{label('Tham chiếu tài liệu: Chiaki – Otsuka Retort', '資料参照：千秋倉庫・大塚レトルト')}</strong>
            <p>X2–X5 / Y4–Y7 · Nestainer · 7 × 4</p>
            <p>{label('3 tầng kệ, 1 PL mỗi ô, khoảng cách cột 2,1 m.', '3段、各区画1PL、列間2.1m。')}</p>
            <p>{label('Hai đảo để tạm tại X2–X4 / Y4–Y5. Băng tải phía X2.', 'X2–X4 / Y4–Y5に仮置き2島。X2側に搬送機。')}</p>
            <div className="warehouse-reference-key"><strong>{label('Chú giải mặt bằng', '平面図の凡例')}</strong>
              <span><i />{label('Cụm ô kệ', '保管区画')}</span>
              <span><i />{label('Khu để tạm', '仮置き')}</span>
              <span><i />{label('Băng tải / kết cấu', '搬送機・構造')}</span>
            </div></>}
        </>}
      </aside>
      <div className="warehouse-plan-scroll" tabIndex={0} ref={mapViewport}>
        {!floorRows.length ? <p>{label('Tầng này chưa có vị trí.', 'この階に登録済みの保管場所はありません。')}</p> : <>
          {!matches.length && <p>{t('Không có vị trí phù hợp.')}</p>}
          <WarehouseFloorPlan title={`${t('Sơ đồ kho theo tầng')} · ${floor}`} zoom={zoom} ja={ja} reference={floor === '2F'}
            geometry={floorRows[0]?.floor?.attributes.layout_shapes} selected={selectedRow?.node.id}
            onSelect={id => { if (matchesById.has(id)) setSelected(id); }}
            cells={floorRows.map(row => {
              const cellState = inventory.data || !row.node.active ? state(row) : 'unknown';
              return { id: row.node.id, code: row.node.code, x: row.node.attributes.x, y: row.node.attributes.y,
                zoneId: row.zone?.id, zoneName: row.zone?.name, rackId: row.rack?.id,
                state: matchesById.has(row.node.id) ? cellState : `${cellState} is-dimmed`,
                temporary: row.node.attributes.type === 'temporary',
                label: [row.node.code, cellState === 'unknown' ? '—' : t(statuses[cellState]),
                  ...(inventory.data ? [String(amount(row))] : []), ...new Set(lots(row).map(lot => lot.owner))].join(' · ') };
            })} />
        </>}
      </div>
    </div>
    {selectedRow && <section className="warehouse-inline-details" aria-labelledby="warehouse-location-detail-title">
          <header><h3 id="warehouse-location-detail-title">{t('Thông tin vị trí')}</h3>
            <Button size="small" onClick={() => setSelected(undefined)}>{label('Đóng chi tiết', '詳細を閉じる')}</Button></header>
          <strong>{selectedRow.node.code}{selectedRow.node.name !== selectedRow.node.code && ` · ${selectedRow.node.name}`}</strong>
          <p>{[selectedRow.floor?.name, selectedRow.zone?.name, selectedRow.rack?.name].filter(Boolean).join(' · ')}</p>
          {(inventory.data || !selectedRow.node.active) && <Tag>{t(statuses[state(selectedRow)])}</Tag>}
          <p>{t('Tồn khả dụng')}: {inventory.data ? amount(selectedRow) : '—'}
            {Number(selectedRow.node.attributes.capacity_units) > 0 ? ` / ${selectedRow.node.attributes.capacity_units}` : ''}</p>
          <dl className="warehouse-plan-fields">{Object.entries({
            [t('Kho')]: warehouse?.name,
            [label('Dãy', '通路')]: selectedRow.node.attributes.aisle ?? selectedAddress?.[1],
            [label('Khoang', 'ベイ')]: selectedRow.node.attributes.bay ?? selectedAddress?.[2],
            [label('Tầng kệ', '棚段')]: selectedRow.node.attributes.level ?? selectedAddress?.[3],
            [label('Ô', 'スロット')]: selectedRow.node.attributes.slot ?? selectedAddress?.[4],
            [t('Loại vị trí')]: selectedRow.node.attributes.type ??
              (selectedRow.node.attributes.stock_kind === 'pallet' ? label('Kệ pallet', 'パレット棚') :
                selectedRow.node.attributes.stock_kind === 'loose' ? t('Hàng lẻ') : selectedRow.node.attributes.stock_kind),
            [label('Dung lượng còn lại', '残容量')]: selectedCapacity > 0 && selectedAmount !== undefined ? Math.max(0, selectedCapacity - selectedAmount) : undefined,
            [label('Tỷ lệ sử dụng', '使用率')]: selectedCapacity > 0 && selectedAmount !== undefined ? `${(100 * selectedAmount / selectedCapacity).toFixed(1)}%` : undefined,
            [t('Chủ hàng')]: inventory.data ? [...new Set(lots(selectedRow).map(lot => lot.owner))].join(', ') || '—' : '—',
            [label('Sức chứa PL', 'PL容量')]: selectedRow.node.attributes.capacity_pl,
            [label('Thứ tự lấy hàng', 'ピッキング順')]: selectedRow.node.attributes.picking_sequence,
            [label('Bến', 'バース')]: selectedRow.node.attributes.berth,
            [label('Ghi chú', '備考')]: selectedRow.node.attributes.notes,
          }).map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{typeof value === 'number' || (typeof value === 'string' && value.trim()) ? value : unconfigured}</dd></div>)}</dl>
          {(() => {
            const code = selectedRow.node.code.match(/^([123]F-.+?-\d+)-\d+(?:-\d+)?$/i);
            const levels = code && floorRows.filter(row => row.node.code.match(/^([123]F-.+?-\d+)-\d+(?:-\d+)?$/i)?.[1] === code[1]);
            return levels && levels.length > 1 ? <p>{label('Các tầng kệ', '棚段')} {levels.map(row =>
              <Button key={row.node.id} size="small" disabled={!matchesById.has(row.node.id)} onClick={() => setSelected(row.node.id)}>
                {row.node.code}{inventory.data ? ` · ${t(statuses[state(row)])}` : ''}
              </Button>)}</p> : null;
          })()}
          <h4>{label('Tồn kho theo lô', 'ロット別在庫')}</h4>
          {inventory.data && !lots(selectedRow).length && <p>{label('Ô này không có lô còn tồn.', 'この区画に在庫のあるロットはありません。')}</p>}
          <ul>{lots(selectedRow).map(lot => <li key={lot.id}><strong>{lot.product}</strong>
            <small>{t('Chủ hàng')} {lot.owner} · {label('Lô', 'ロット')} {lot.lot}</small>
            <small>{label('Phiếu nhập', '入庫伝票')} {lot.reference}</small>
            <small>{t('Tồn khả dụng')} {stockQuantity(lot.available)} · {label('Số lượng nhập', '入庫数量')} {stockQuantity(lot.quantity)}</small>
            <small>{t('Ngày nhập')} {lot.received_on} · {t('Hạn dùng')} {lot.expires_on ?? '—'}</small>
            <Button size="small" onClick={() => { setExpanded(false); onHistory(lot.id); }}>{t('Lịch sử kho')}</Button>
          </li>)}</ul>
          <Button size="small" onClick={() => { setExpanded(false); onInventory(selectedRow.node.id); }}>{t('Xem tồn kho')}</Button>
    </section>}
    <footer className="warehouse-map-summary"><strong>{t('Tổng quan kho')}</strong>
      <span>{t('Tầng')} <strong>{floor === 'other' ? t('Chưa gắn tầng') : floor}</strong></span>{stats(matches)}</footer>
    <small className="warehouse-map-caption">{label('Sơ đồ minh họa — Chưa có bản vẽ mặt bằng chính thức. Thống kê theo bộ lọc hiện tại.', '参考図 — 正式な平面図は未登録です。集計は現在の絞り込みに対応します。')}</small>
  </div>;
}
import { stockQuantity } from './stock-quantity';
