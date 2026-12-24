// With thousands separators, whatever the machine's language.
export function formatNumber(value: number): string {
  return value.toLocaleString('en-US');
}
