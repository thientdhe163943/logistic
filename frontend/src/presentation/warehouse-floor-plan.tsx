type Cell = { id: number; code: string; x?: unknown; y?: unknown; state: string; label: string; temporary: boolean;
  zoneId?: number; zoneName?: string; rackId?: number };

export function WarehouseFloorPlan({ cells, selected, onSelect, zoom, title, geometry, ja, reference = false }: {
  cells: Cell[]; selected?: number; onSelect: (id: number) => void; zoom: number; title: string; geometry?: unknown; ja: boolean; reference?: boolean;
}) {
  const ordered = [...cells].sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
  const coordinates = ordered.filter(cell => typeof cell.x === 'number' && Number.isFinite(cell.x) &&
    typeof cell.y === 'number' && Number.isFinite(cell.y));
  const minX = Math.min(...coordinates.map(cell => Number(cell.x)));
  const minY = Math.min(...coordinates.map(cell => Number(cell.y)));
  const maxX = Math.max(...coordinates.map(cell => Number(cell.x)));
  const maxY = Math.max(...coordinates.map(cell => Number(cell.y)));
  const hasCoordinates = !!coordinates.length;
  const projectX = (x: number) => 25 + (x - minX) / (maxX - minX || 1) * 670;
  const projectY = (y: number) => 24 + (y - minY) / (maxY - minY || 1) * 330;
  const configuredIds = new Set(coordinates.map(cell => cell.id));
  const points = coordinates.map(cell => ({ cell, x: projectX(Number(cell.x)), y: projectY(Number(cell.y)) }));
  const stacks = new Map<string, number>();
  for (const point of points) {
    const key = `${point.x}:${point.y}`;
    const slot = stacks.get(key) ?? 0;
    stacks.set(key, slot + 1);
    point.y += slot * 28;
  }
  const fallback = ordered.filter(cell => !configuredIds.has(cell.id));
  const fallbackY = hasCoordinates ? Math.max(...points.map(point => point.y)) + 66 : 24;
  const schematic = reference && !hasCoordinates;
  const zoneGroups = new Map<number | undefined, Cell[]>();
  const zoneLabels: { name: string; x: number; y: number }[] = [];
  if (schematic) {
    for (const cell of fallback) {
      const group = zoneGroups.get(cell.zoneId) ?? [];
      group.push(cell);
      zoneGroups.set(cell.zoneId, group);
    }
    let y = 245;
    const groups = [...zoneGroups.values()].sort((a, b) =>
      (a[0].zoneName ?? '').localeCompare(b[0].zoneName ?? '', undefined, { numeric: true }));
    groups.forEach((group, index) => {
      const col = index % 4;
      if (col === 0 && index > 0) y = Math.max(...points.map(point => point.y)) + 60;
      const x = 112 + col * 161;
      zoneLabels.push({ name: group[0].zoneName ?? (ja ? 'エリア未設定' : 'Chưa gắn khu'), x: x + 68, y: y - 9 });
      const racks = new Map<number | undefined, Cell[]>();
      for (const cell of group) {
        const rack = racks.get(cell.rackId) ?? [];
        rack.push(cell);
        racks.set(cell.rackId, rack);
      }
      let rackY = y;
      for (const rack of racks.values()) {
        rack.forEach((cell, i) => points.push({ cell, x: x + (i % 4) * 35, y: rackY + Math.floor(i / 4) * 24 }));
        rackY += Math.ceil(rack.length / 4) * 24 + 10;
      }
    });
  }
  fallback.forEach((cell, index) => {
    if (!schematic)
      points.push({ cell, x: 25 + (index % 8) * 95, y: fallbackY + Math.floor(index / 8) * 39 });
  });
  const height = Math.max(schematic ? 415 : 100, ...points.map(point => point.y + 46));
  const shapes = Array.isArray(geometry) && hasCoordinates ? geometry.filter(shape => shape &&
    ['temporary', 'floor', 'conveyor', 'berth', 'aisle'].includes(shape.type) &&
    [shape.x, shape.y, shape.width, shape.height].every(Number.isFinite) && shape.width > 0 && shape.height > 0) : [];
  return <svg className="warehouse-plan-svg" width={800 * zoom} height={height * zoom} viewBox={`0 0 800 ${height}`}
    role="group" aria-label={title}>
    <rect className={`warehouse-plan-outline${schematic ? ' is-reference' : ''}`} x={schematic ? 56 : 8} y={schematic ? 49 : 8}
      width={schematic ? 716 : 784} height={height - (schematic ? 67 : 16)} rx="5" />
    {schematic && <g aria-hidden="true" className="warehouse-reference-features">
      {[2, 3, 4, 5].map((axis, index) => <g key={axis}>
        <rect x={153 + index * 161} y="9" width="55" height="27" rx="5" />
        <text x={180 + index * 161} y="27" textAnchor="middle">X{axis}</text>
      </g>)}
      {[4, 5, 6, 7].map((axis, index) => <g key={axis}>
        <rect x="11" y={87 + index * 80} width="32" height="27" rx="5" />
        <text x="27" y={105 + index * 80} textAnchor="middle">Y{axis}</text>
      </g>)}
      <rect className="warehouse-reference-conveyor" x="74" y="65" width="18" height={height - 101} rx="3" />
      {Array.from({ length: Math.floor((height - 105) / 8) }, (_, index) =>
        <path key={index} d={`M76 ${70 + index * 8}h14`} />)}
      {[0, 1].map(index => <rect className="warehouse-reference-staging" key={index} x={112 + index * 235} y="81" width="225" height="130" rx="5" />)}
      <text x="342" y="135" textAnchor="middle">{ja ? '仮置き区画（参考）' : 'Khu để tạm (minh họa)'}</text>
      <text x="342" y="156" textAnchor="middle">X2–X4 / Y4–Y5</text>
      <text x="105" y="70">{ja ? '搬送機' : 'Băng tải'}</text>
    </g>}
    {shapes.map((shape, index) => <g key={index} className={`warehouse-plan-shape is-${shape.type}`}>
      <rect x={projectX(shape.x)} y={projectY(shape.y)} width={shape.width * 670 / (maxX - minX || 1)}
        height={shape.height * 330 / (maxY - minY || 1)} />
      <text x={projectX(shape.x) + 4} y={projectY(shape.y) + 13}>
        {typeof shape.label === 'string' ? shape.label : shape.type === 'temporary' ? (ja ? '仮置き' : 'Khu để tạm') : ''}
      </text>
    </g>)}
    {hasCoordinates && fallback.length > 0 && <text x="25" y={fallbackY - 9}>{ja ? '座標未設定' : 'Vị trí chưa có tọa độ'}</text>}
    {zoneLabels.map(({ name, x, y }) => <text key={`${x}:${y}`} x={x} y={y} textAnchor="middle" fontWeight="700">{name}</text>)}
    {points.map(({ cell, x, y }) => <g key={cell.id} transform={`translate(${x} ${y})`}
      role="button" tabIndex={cell.state.includes('is-dimmed') ? -1 : 0} aria-disabled={cell.state.includes('is-dimmed')}
      aria-label={cell.label} aria-pressed={selected === cell.id}
      className={`warehouse-plan-cell warehouse-cell-${cell.state}${cell.temporary ? ' is-temporary' : ''}`}
      onClick={() => onSelect(cell.id)} onKeyDown={event => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(cell.id); }
      }}>
      <title>{cell.label}</title>
      <rect width={schematic ? 34 : 80} height={schematic ? 23 : 25} rx={schematic ? 1 : 3} />
      <text x={schematic ? 17 : 40} y="16" textAnchor="middle">{schematic ? cell.code.split('-').at(-1) :
        cell.code.length > 13 ? `${cell.code.slice(0, 12)}…` : cell.code}</text>
    </g>)}
  </svg>;
}
