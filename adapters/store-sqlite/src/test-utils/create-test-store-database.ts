import { copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createTempDir, readTemplate } from '@zgeoff/testing/fs';
import { openStoreDatabase } from '../open-store-database.ts';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));

// The path of a copy of a migrated template store in the test's own temp folder. The template is
// migrated once for each change to the migrations, and closed before any copy.
export async function createTestStoreDatabase(): Promise<string> {
  const template = await readTemplate({
    name: 'mindbutter-store',
    root: packageRoot,
    inputs: ['src/migrations/**', 'src/search/**', 'src/open-store-database.ts'],
    write: async (directory) => {
      const sqlite = await openStoreDatabase(join(directory, 'store.db'));

      sqlite.close();
    },
  });

  const folder = createTempDir('mindbutter-test-store');
  const path = join(folder.path, 'store.db');

  copyFileSync(join(template, 'store.db'), path);

  return path;
}
