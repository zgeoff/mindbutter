import { expect, test } from 'bun:test';
import { parseServerConfig } from './parse-server-config.ts';

test('it defaults the port to 4917 and the database under the home folder', () => {
  const result = parseServerConfig({ HOME: '/home/ada' });

  expect(result).toStrictEqual({
    kind: 'config',
    config: {
      port: 4917,
      dbPath: '/home/ada/.local/share/mindbutter/mindbutter.db',
      modelDir: '/home/ada/.local/share/mindbutter/models/mdbr-leaf-ir',
    },
  });
});

test('it puts the database under XDG_DATA_HOME when it is set', () => {
  const result = parseServerConfig({ HOME: '/home/ada', XDG_DATA_HOME: '/data' });

  expect(result).toMatchObject({ config: { dbPath: '/data/mindbutter/mindbutter.db' } });
});

test('it treats an empty XDG_DATA_HOME as unset, as the XDG spec says', () => {
  const result = parseServerConfig({ HOME: '/home/ada', XDG_DATA_HOME: '' });

  expect(result).toStrictEqual({
    kind: 'config',
    config: {
      port: 4917,
      dbPath: '/home/ada/.local/share/mindbutter/mindbutter.db',
      modelDir: '/home/ada/.local/share/mindbutter/models/mdbr-leaf-ir',
    },
  });
});

test('it takes the port and the database path from MINDBUTTER_PORT and MINDBUTTER_DB', () => {
  const result = parseServerConfig({ MINDBUTTER_PORT: '5001', MINDBUTTER_DB: '/tmp/m.db' });

  expect(result).toStrictEqual({
    kind: 'config',
    config: { port: 5001, dbPath: '/tmp/m.db', modelDir: null },
  });
});

test.each([['soon'], ['0'], ['70000']])('it refuses the port %s', (port) => {
  const result = parseServerConfig({ HOME: '/home/ada', MINDBUTTER_PORT: port });

  expect(result).toMatchObject({
    kind: 'refused',
    message: expect.stringContaining('MINDBUTTER_PORT'),
  });
});

test.each([[{}], [{ HOME: '', XDG_DATA_HOME: '' }]])(
  'it refuses %p, which leaves no place for the database',
  (env) => {
    const result = parseServerConfig(env);

    expect(result).toMatchObject({
      kind: 'refused',
      message: expect.stringContaining('MINDBUTTER_DB'),
    });
  },
);

test('it refuses an empty MINDBUTTER_DB, rather than fall back to another database', () => {
  const result = parseServerConfig({ HOME: '/home/ada', MINDBUTTER_DB: '' });

  expect(result).toMatchObject({
    kind: 'refused',
    message: expect.stringContaining('MINDBUTTER_DB'),
  });
});

test.each([
  [{ MINDBUTTER_DB: 'decisions.db' }],
  [{ XDG_DATA_HOME: 'data' }],
  [{ HOME: '/home/ada', XDG_DATA_HOME: 'data' }],
  [{ HOME: 'home/ada' }],
])(
  'it refuses the relative path in %p, which the daemon and a hook would read differently',
  (env) => {
    expect(parseServerConfig(env)).toMatchObject({
      kind: 'refused',
      message: expect.stringContaining('absolute'),
    });
  },
);

test('it takes the model folder from MINDBUTTER_MODEL_DIR', () => {
  const result = parseServerConfig({ HOME: '/home/ada', MINDBUTTER_MODEL_DIR: '/models/leaf' });

  expect(result).toMatchObject({ config: { modelDir: '/models/leaf' } });
});
