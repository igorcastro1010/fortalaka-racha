import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';

const source = new PGlite();
const object = Buffer.from('Objeto sintético do inventário de recuperação');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
let snapshot;
try {
  await source.exec(`
    create role jogador;
    create table inventario (id int primary key, arquivo text not null, sha256 text not null);
    alter table inventario enable row level security;
    grant select on inventario to jogador;
    create policy visivel on inventario to jogador using (id = 1);
  `);
  await source.query('insert into inventario values (1, $1, $2), (2, $3, $4)',
    ['avatars/fixture.txt', hash(object), 'privado.txt', hash('privado')]);
  snapshot = await source.dumpDataDir();
} finally {
  await source.close();
}
const restored = new PGlite({ loadDataDir: snapshot });
try {
  await restored.exec('set role jogador');
  const { rows } = await restored.query('select arquivo,sha256 from inventario');
  assert.deepEqual(rows, [{ arquivo: 'avatars/fixture.txt', sha256: hash(object) }]);
} finally {
  await restored.close();
}
