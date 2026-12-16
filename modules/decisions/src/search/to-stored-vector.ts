// The encoder's model puts most of a vector's meaning in its first numbers, so a stored vector is
// the first 256, normalised again, clipped to ±0.3 and scaled to int8.
const STORED_WIDTH = 256;

export const STORED_RANGE = 0.3;
export const INT8_MAX = 127;

export function toStoredVector(vector: Float32Array): Int8Array {
  const cut = vector.slice(0, STORED_WIDTH);
  const norm = Math.hypot(...cut) || 1;

  return Int8Array.from(cut, (value) =>
    Math.round(Math.max(-1, Math.min(1, value / norm / STORED_RANGE)) * INT8_MAX),
  );
}
