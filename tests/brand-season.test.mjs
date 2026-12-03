import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isChristmasSeason, nextChristmasChange, seasonalIconPath, seasonalIconRedirect } from '../src/lib/brand-season.mjs';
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

test('o manifest muda de ícones sem mudar a identidade da instalação', context => {
  context.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-01T03:00:00Z') });
  const december = manifest();
  context.mock.timers.setTime(Date.parse('2027-01-01T03:00:00Z'));
  const january = manifest();
  assert.equal(december.id, january.id);
  assert.equal(december.start_url, january.start_url);
  assert.deepEqual(december.icons.map(icon => ({ ...icon, src: icon.src.replace('natal-v2-', '') })), january.icons);
  assert(december.icons.every(icon => icon.src.startsWith('/pwa/natal-v2-')));
  assert(january.icons.every(icon => !icon.src.includes('natal')));
});

test('cada estação aponta para arquivos independentes e a seleção não fica em cache', () => {
  const december = new Date('2026-12-16T00:00:00Z');
  const january = new Date('2027-01-06T00:00:00Z');
  assert.equal(seasonalIconPath('icon-512.png', december), '/pwa/natal-v2-icon-512.png');
  assert.equal(seasonalIconPath('apple-touch-icon.png', january), '/pwa/apple-touch-icon.png');
  const response = seasonalIconRedirect('favicon.ico', december);
  assert.equal(response.status, 307);
  assert.equal(response.headers.get('Location'), '/pwa/natal-v2-favicon.ico');
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
});
