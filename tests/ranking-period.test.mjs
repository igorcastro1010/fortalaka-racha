import assert from 'node:assert/strict';
import { rankingRange } from '../src/lib/players/ranking-period.ts';

const before = new Date('2027-01-01T02:59:59Z');
const after = new Date('2027-01-01T03:00:00Z');
assert.equal(rankingRange('all', 0, before), null);
assert.deepEqual(rankingRange('month', 0, before), { start: '2026-12-01', end: '2027-01-01', label: 'dezembro de 2026' });
assert.equal(rankingRange('month', 1, after).start, '2026-12-01');
assert.deepEqual(rankingRange('quarter', 1, after), { start: '2026-10-01', end: '2027-01-01', label: '4º trimestre de 2026' });
assert.deepEqual(rankingRange('year', 0, after), { start: '2027-01-01', end: '2028-01-01', label: '2027' });
assert.equal(rankingRange('month', 1, new Date('2028-03-04T00:00:00Z')).end, '2028-03-01');
