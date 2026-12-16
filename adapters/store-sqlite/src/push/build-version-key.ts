// The key of one version of a decision, for a set of versions.
export function buildVersionKey(decisionID: string, version: number): string {
  return `${decisionID}@${version}`;
}
