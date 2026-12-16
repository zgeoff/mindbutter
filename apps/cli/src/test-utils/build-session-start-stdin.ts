// The JSON that a SessionStart hook gets on stdin, for a session in `/tmp`.
export function buildSessionStartStdin(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    session_id: '6c1e0b9a-2f4d-4c8e-9a51-3d7b2e8f1c40',
    cwd: '/tmp',
    source: 'startup',
    hook_event_name: 'SessionStart',
    ...overrides,
  });
}
