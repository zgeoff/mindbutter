import type { DecisionIDSource } from '@mindbutter/decisions';

const ALPHABET = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const SUFFIX_LENGTH = 10;

// Makes IDs of `dec_` and ten random letters and digits, such as `dec_7Hq2uVb0Ze`. `randomBytes`
// fills the array it gets with random bytes.
export function buildDecisionIDSource(randomBytes: (bytes: Uint8Array) => void): DecisionIDSource {
  return () => {
    const bytes = new Uint8Array(SUFFIX_LENGTH);

    randomBytes(bytes);

    const suffix = Array.from(bytes, (byte) => ALPHABET.charAt(byte % ALPHABET.length)).join('');

    return `dec_${suffix}`;
  };
}
