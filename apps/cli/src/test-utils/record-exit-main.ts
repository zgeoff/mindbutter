// The entry point of the compiled binary that the tests run: the exit recorder, then the binary's
// own entry point.
await import('./record-exit.ts');
await import('../compiled-main.ts');
