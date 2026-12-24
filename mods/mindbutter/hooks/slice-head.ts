// The first `count` characters, never ending on half of a surrogate pair.
export function sliceHead(text: string, count: number): string {
  return text.slice(0, count).replace(/[\u{D800}-\u{DBFF}]$/u, '');
}
