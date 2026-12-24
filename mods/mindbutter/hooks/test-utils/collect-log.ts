// The text of every log record written, in the order of writing.
export function collectLog(files: ReadonlyMap<string, string>): string {
  return [...files]
    .filter(([path]) => path.includes('/log/'))
    .map(([, content]) => content)
    .join('');
}
