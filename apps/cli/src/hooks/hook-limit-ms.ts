// The calls that follow a hook's output finish this long after the process's start, which leaves
// the hook log its time before the process exits at 900 ms.
export const HOOK_LIMIT_MS = 800;
