export function capacityBand(percent?: number) {
  if (percent !== undefined && percent > 100) return 'overload';
  if (percent !== undefined && percent >= 99.5) return 'full';
  if (percent !== undefined && percent >= 80) return 'warning';
  return 'normal';
}
