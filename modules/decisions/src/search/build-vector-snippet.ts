const SNIPPET_CHARS = 160;

// The snippet of a hit that no keyword matched: the chunk of its text that matched, without the
// title when the chunk starts with it as whole words. A chunk of nothing but the title gives the title.
export function buildVectorSnippet(chunk: string, title: string): string {
  const flat = chunk.replaceAll(/\s+/gu, ' ').trim();

  const body =
    flat === title || flat.startsWith(`${title} `) ? flat.slice(title.length).trim() : flat;

  if (body === '') {
    return title;
  }

  return body.length <= SNIPPET_CHARS ? body : `${body.slice(0, SNIPPET_CHARS).trimEnd()}…`;
}
