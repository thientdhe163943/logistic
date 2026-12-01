export function stockQuantity(value: string | number) {
  return String(value).replace(/(\.\d*?[1-9])0+$|\.0+$/, '$1');
}
