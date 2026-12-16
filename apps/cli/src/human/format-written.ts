export interface WrittenOutput {
  readonly kind: 'recorded' | 'corrected' | 'retracted';
  readonly decisionID: string;
  readonly version: number;
}

// "Recorded dec_7Hq2, version 1."
export function formatWritten(output: WrittenOutput): string {
  const verb = output.kind.charAt(0).toUpperCase() + output.kind.slice(1);

  return `${verb} ${output.decisionID}, version ${output.version}.`;
}
