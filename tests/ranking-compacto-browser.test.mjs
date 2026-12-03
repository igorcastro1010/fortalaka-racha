// node tests/ranking-compacto-browser.test.mjs <deps> <capturas>
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { sortRanking } from '../src/lib/players/ranking.ts';

const [, , deps, output] = process.argv;
const { chromium } = createRequire(resolve(deps, 'package.json'))('playwright');
const port = '3055';
const fixture = spawn(process.execPath, ['tests/preview-sorteio.mjs', deps, deps, '--app', '--payments'], {
  env: { ...process.env, FORTALAKA_TEST_PORT: port }, stdio: ['ignore', 'pipe', 'inherit'],
});
const players = Array.from({ length: 24 }, (_, index) => ({
  jogador_id: 'fixture-' + index,
  nome: index === 0 ? 'Jogador de nome longo para validar em telas pequenas' : 'Jogador ' + String(index).padStart(2, '0'),
  avatar_url: null, quantidade_avaliacoes: 2, nota_geral_100: 70 + index % 5,
  gols: index % 4, assistencias: index % 3, vitorias: index % 2, jogos: index % 6,
}));
mkdirSync(output, { recursive: true });
let browser, page;
try {
  await new Promise((ready, reject) => {
    fixture.stdout.on('data', chunk => { if (String(chunk).includes('Validação isolada:')) ready(); });
    fixture.once('error', reject);
    fixture.once('exit', code => reject(Error('Fixture saiu: ' + code)));
  });
  browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  page = await context.newPage();
  page.setDefaultTimeout(7000);
  let reads = 0;
  let data = players;
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/api', route => {
    if (route.request().postDataJSON()?.name !== 'ler_estatisticas_jogadores') return route.continue();
    reads++;
    return route.fulfill({ json: { data, error: null } });
  });
  const ranking = page.getByRole('region', { name: 'Ranking dos jogadores' });
  const more = ranking.getByRole('button', { name: 'Ver mais', exact: true });
  const less = ranking.getByRole('button', { name: 'Ver menos', exact: true });
  const rows = ranking.locator('article');
  const activate = name => ranking.getByRole('button', { name, exact: true }).click();
  const count = async expected => {
    await ranking.getByText(`Exibindo ${expected} de 24 jogadores`, { exact: true }).waitFor();
    assert.equal(await rows.count(), expected);
  };
  async function openRanking() {
    await page.goto('http://127.0.0.1:' + port + '/');
    await page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('button', { name: 'Resultados', exact: true }).click();
    await page.getByRole('tab', { name: 'Ranking', exact: true }).click();
  }
  await openRanking();
  await rows.first().waitFor();
  assert.equal(await rows.count(), 10, 'A lista inicial tem somente dez jogadores');
  await count(10);
  const initialReads = reads;
  for (const width of [360, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    assert((await more.boundingBox()).height >= 44);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: join(output, 'ranking-topo-390.png'), animations: 'disabled' });
  await more.click();
  await count(20);
  assert.equal(await rows.nth(10).evaluate(row => row === document.activeElement), true);
  assert.notEqual(await rows.nth(10).evaluate(row => getComputedStyle(row).animationName), 'none');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await rows.nth(10).evaluate(row => getComputedStyle(row).animationName), 'none');
  await more.click();
  await count(24);
  assert.equal(await more.count(), 0);
  await less.click();
  await count(10);
  assert.equal(await less.count(), 0);
  const categories = [
    ['Nota', 'nota'], ['Gols', 'gols'], ['Assistências', 'assistencias'],
    ['Vitórias', 'vitorias'], ['Jogos', 'jogos'], ['Geral', 'geral'],
  ];
  for (const [label, key] of categories) {
    await more.click();
    await count(20);
    await activate(label);
    await count(10);
    assert.deepEqual(await rows.getByRole('heading').allTextContents(), sortRanking(players, key).slice(0, 10).map(player => player.nome));
    await more.click();
    await count(20);
    await less.click();
    await count(10);
  }
  assert.equal(reads, initialReads, 'Paginação e filtros não fazem novas leituras de estatísticas');
  assert.deepEqual(errors, []);
  await page.locator('article').nth(9).scrollIntoViewIfNeeded();
  await page.screenshot({ path: join(output, 'ranking-compacto-390.png'), animations: 'disabled' });
  data = players.slice(0, 10);
  await openRanking();
  await ranking.getByText('Exibindo 10 de 10 jogadores', { exact: true }).waitFor();
  assert.equal(await more.count(), 0);
  assert.equal(await less.count(), 0);
  console.log('PASS: 10 → 20 → 24 → 10, seis categorias, foco, movimento reduzido, responsividade e nenhuma nova leitura.');
} finally {
  await page?.unrouteAll({ behavior: 'ignoreErrors' });
  await browser?.close();
  fixture.kill();
}
