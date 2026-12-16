const ALPHABET = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const SUFFIX_LENGTH = 10;

// Makes IDs of a prefix and ten random letters and digits, such as `dec_7Hq2uVb0Ze`. `randomBytes`
// fills the array it gets with random bytes.
export function buildIDSource(
  prefix: string,
  randomBytes: (bytes: Uint8Array) => void,
): () => string {
  return () => {
    const bytes = new Uint8Array(SUFFIX_LENGTH);

    randomBytes(bytes);

    const suffix = Array.from(bytes, (byte) => ALPHABET.charAt(byte % ALPHABET.length)).join('');

    return `${prefix}${suffix}`;
  };
}
