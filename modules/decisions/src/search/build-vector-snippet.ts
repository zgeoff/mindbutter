const SNIPPET_CHARS = 160;

// The snippet of a hit that no keyword matched: the start of its text after the title line.
export function buildVectorSnippet(text: string): string {
  const body = text.split('\n').slice(1).join(' ').replaceAll(/\s+/gu, ' ').trim();

  return body.length <= SNIPPET_CHARS ? body : `${body.slice(0, SNIPPET_CHARS).trimEnd()}…`;
}
