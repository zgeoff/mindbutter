// A record of a Codex transcript that carries a response item, with the given payload.
export function buildCodexRecord(payload: object) {
  return { type: 'response_item', payload };
}
