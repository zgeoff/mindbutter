// A transcript can pass 100 MB and parsing counts towards the hook's budget, so only a row that
// could be a message of the user's, or one of the agent's with text, is kept to be parsed.
export function isCandidateLine(line: string): boolean {
  if (line.includes('"isSidechain":true')) {
    return false;
  }

  return (
    line.includes('"promptSource"') ||
    (line.includes('"type":"assistant"') && line.includes('"type":"text"'))
  );
}
