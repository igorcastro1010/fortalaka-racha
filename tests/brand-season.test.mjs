import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isChristmasSeason, nextChristmasChange } from '../src/lib/brand-season.mjs';
import manifest from '../src/app/manifest.ts';

test('Natal começa e termina à meia-noite em Fortaleza', () => {
  const november = new Date('2026-12-01T02:59:59.999Z');
  const december = new Date('2026-12-01T03:00:00.000Z');
  const lastDecember = new Date('2027-01-01T02:59:59.999Z');
  const january = new Date('2027-01-01T03:00:00.000Z');
  assert.deepEqual([november, december, lastDecember, january].map(isChristmasSeason), [false, true, true, false]);
  assert.equal(nextChristmasChange(november), december.getTime());
  assert.equal(nextChristmasChange(lastDecember), january.getTime());
  assert.equal(nextChristmasChange(january), Date.parse('2027-12-01T03:00:00.000Z'));
});

test('a instalação usa os mesmos ícones oficiais em dezembro e janeiro', context => {
  context.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-01T03:00:00Z') });
  const december = manifest();
  context.mock.timers.setTime(Date.parse('2027-01-01T03:00:00Z'));
  const january = manifest();
  assert.deepEqual(december, january);
  assert.deepEqual(december.icons.map(icon => icon.src), [
    '/pwa/icon-192.png', '/pwa/icon-512.png', '/pwa/maskable-192.png', '/pwa/maskable-512.png',
  ]);
});
