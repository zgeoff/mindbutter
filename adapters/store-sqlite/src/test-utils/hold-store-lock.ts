import { Database } from 'bun:sqlite';

// Run as a program: locks the database file at the path it gets against every other connection,
// readers too, and prints `locked`. A line on stdin holds the ms after which it lets go. A plain
// write lock isn't enough, because in WAL mode readers pass it.
const path = process.argv.at(2);

if (path === undefined) {
  throw new Error('hold-store-lock needs the path of a database file');
}

const sqlite = new Database(path);

sqlite.run('PRAGMA locking_mode = EXCLUSIVE;');
sqlite.run('BEGIN EXCLUSIVE;');
process.stdout.write('locked\n');

for await (const line of console) {
  await Bun.sleep(Number(line));

  sqlite.close();
  break;
}
