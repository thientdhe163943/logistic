export function demoDrivers<T extends { code: string }>(tenant: string, drivers: T[]) {
  if (tenant !== 'dev-food') return drivers;
  const fleet = drivers.filter(driver => /^DRV-KNT-\d{2}$/.test(driver.code));
  return fleet.length ? fleet : drivers;
}
