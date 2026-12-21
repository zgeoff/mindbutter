// The command is the first argument that is not a flag, so a flag such as `--human` can come first.
export function isServeCommand(argv: readonly string[]): boolean {
  return argv.find((argument) => !argument.startsWith('-')) === 'serve';
}
