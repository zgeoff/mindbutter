interface ReportArgs {
  readonly isHuman: boolean;
  readonly view:
    | { readonly kind: 'costs' }
    | { readonly kind: 'message'; readonly id: string }
    | { readonly kind: 'session'; readonly id: string };
}

// Returns null for arguments the report doesn't take.
export function parseReportArgs(args: readonly string[]): ReportArgs | null {
  const rest = args.filter((arg) => arg !== '--human');
  const isHuman = rest.length < args.length;
  const [flag, id, ...extra] = rest;

  if (flag === undefined) {
    return { isHuman, view: { kind: 'costs' } };
  }

  if (id === undefined || extra.length > 0 || (flag !== '--session' && flag !== '--message')) {
    return null;
  }

  return { isHuman, view: { kind: flag === '--session' ? 'session' : 'message', id } };
}
