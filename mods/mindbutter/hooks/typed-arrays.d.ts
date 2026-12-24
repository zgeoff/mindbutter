// The host's runtime has these, and the typecheck `claude plugin validate` runs doesn't know them.
// augments the built-in, so it declares the name again
// oxlint-disable-next-line eslint/no-redeclare
interface Uint8Array {
  toBase64: () => string;
}

interface Uint8ArrayConstructor {
  fromBase64: (base64: string) => Uint8Array<ArrayBuffer>;
}
