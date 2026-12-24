import type { ModAPI } from '../types.ts';

// `$.fs` over files held in memory, with a read cut to the range asked for.
export function buildFileAPI(files: Map<string, Uint8Array>): Pick<ModAPI, 'fs'> {
  return {
    fs: {
      read: (path, options) => {
        const bytes = files.get(path);

        if (bytes === undefined) {
          return Promise.reject(new Error('no such file'));
        }

        const range = bytes.subarray(options.offset, options.offset + options.length);

        return Promise.resolve({ base64: range.toBase64() });
      },
      write: (path, data) => {
        files.set(path, new TextEncoder().encode(data));

        return Promise.resolve();
      },
      exists: (path) => Promise.resolve(files.has(path)),
    },
  };
}
