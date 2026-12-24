// The last `count` characters, never starting on half of a surrogate pair.
export function sliceTail(text: string, count: number): string {
  return text.slice(-count).replace(/^[\u{DC00}-\u{DFFF}]/u, '');
}
