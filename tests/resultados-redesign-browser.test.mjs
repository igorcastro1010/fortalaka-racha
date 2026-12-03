// node tests/resultados-redesign-browser.test.mjs <deps> <evidencias>
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

const [, , deps, output] = process.argv;
const { chromium } = createRequire(resolve(deps, 'package.json'))('playwright');
const port = process.env.FORTALAKA_TEST_PORT || '3052';
const origin = 'http://127.0.0.1:' + port;
const fixture = spawn(process.execPath, ['tests/preview-sorteio.mjs', deps, deps, '--app', '--payments', '--history'], {
  env: { ...process.env, FORTALAKA_TEST_PORT: port },
  stdio: ['ignore', 'pipe', 'inherit'],
});
let browser, page;
mkdirSync(output, { recursive: true });
try {
  await new Promise((ready, fail) => {
    fixture.stdout.on('data', chunk => { if (String(chunk).includes('Validação isolada:')) ready(); });
    fixture.once('error', fail);
    fixture.once('exit', code => fail(Error('Fixture saiu: ' + code)));
  });
  async function api(body) {
    const data = await fetch(origin + '/api', { method: 'POST', body: JSON.stringify({ ...body, role: 'organizador' }) }).then(res => res.json());
    if (data.error) throw Error(data.error.message);
    return data.data;
  }
  const rpc = (name, args = {}) => api({ kind: 'rpc', name, args });
  const initial = await rpc('ler_times_rodada');
  const roundId = initial.roundId;
  await api({ kind: 'table', table: 'rachas', op: 'update', value: { nome: 'Racha Fortalaka', horario: '20:00', endereco: 'Arena Fortalaka, Av. Beira Mar' }, filters: [['id', roundId]] });
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  page = await context.newPage();
  page.setDefaultTimeout(15000);
  const runtimeErrors = [];
  page.on('pageerror', error => runtimeErrors.push(error.message));
  const devtools = await context.newCDPSession(page);
  const nav = name => page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('button', { name, exact: true });
  const tab = name => page.getByRole('tab', { name, exact: true });
  const shot = async path => {
    const layout = await devtools.send('Page.getLayoutMetrics');
    assert(layout.cssContentSize.width <= page.viewportSize().width, `Rolagem horizontal em ${path}`);
    await page.screenshot({ path: join(output, path), animations: 'disabled' });
  };
  const card = page.getByRole('region', { name: 'Panorama da rodada' });
  const refresh = page.getByRole('button', { name: 'Atualizar', exact: true });
  const teams = page.getByRole('button', { name: 'Ver times', exact: true });
  await page.goto(origin);
  await nav('Resultados').click();
  await page.getByRole('heading', { name: 'Nenhuma partida começou ainda', exact: true }).waitFor();
  await card.getByText('Arena Fortalaka, Av. Beira Mar', { exact: true }).waitFor();
  await card.getByText(/08\/10\/2026 · 20:00/).waitFor();
  await card.getByText('Aguardando início', { exact: true }).waitFor();
  assert.deepEqual(await card.locator('dd').allTextContents(), ['0', '0', '0']);
  assert(await nav('Resultados').locator('.lucide-trophy').count());
  const tree = await devtools.send('Accessibility.getFullAXTree');
  assert(tree.nodes.some(node => !node.ignored && node.name?.value === 'Atualizar' && node.role?.value === 'button'));
  for (const width of [360, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate(() => document.fonts.ready);
    const [one, two] = await Promise.all([teams.boundingBox(), refresh.boundingBox()]);
    assert(one.width >= 44 && one.height >= 44 && two.width >= 44 && two.height >= 44);
    assert.equal(one.y, two.y);
    await shot(`resultados-depois-${width}.png`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  let interceptRefresh = false;
  let reads = 0;
  let release;
  const held = new Promise(done => { release = done; });
  await page.route('**/api', async route => {
    if (interceptRefresh && route.request().postDataJSON()?.name === 'ler_partidas_rodada') {
      reads++;
      await held;
    }
    await route.continue();
  });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  interceptRefresh = true;
  await refresh.click();
  const pending = page.getByRole('button', { name: 'Atualizando…', exact: true });
  await pending.waitFor();
  assert.equal(await pending.locator('svg').evaluate(element => getComputedStyle(element).animationName), 'spin');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await pending.locator('svg').evaluate(element => getComputedStyle(element).animationName), 'none');
  release();
  await refresh.waitFor();
  interceptRefresh = false;
  assert.equal(reads, 1);
  await teams.click();
  assert.equal(await nav('Times').getAttribute('aria-current'), 'page');
  await nav('Resultados').click();
  await tab('Histórico').click();
  const history = page.getByRole('region', { name: 'Histórico de Rodadas' });
  const historical = history.locator('ol > li button').first();
  await historical.waitFor();
  await shot('historico-depois.png');
  await historical.click();
  await history.getByRole('region', { name: 'Resultados da rodada' }).waitFor();
  await history.getByRole('button', { name: 'Voltar ao histórico', exact: true }).click();
  await tab('Resumo').click();
  await page.getByRole('heading', { name: 'Resumo após o apito final', exact: true }).waitFor();
  await tab('Ranking').click();
  const ranking = page.getByRole('region', { name: 'Ranking dos jogadores' });
  await ranking.locator('article').first().waitFor();
  await shot('ranking-depois.png');
  await ranking.getByText('Compartilhar imagem', { exact: true }).click();
  await ranking.getByRole('button', { name: 'Gerar preview', exact: true }).waitFor();
  await ranking.getByRole('button', { name: 'Gols', exact: true }).click();
  assert.equal(await ranking.getByRole('button', { name: 'Gols', exact: true }).getAttribute('aria-pressed'), 'true');

  await rpc('alterar_estado_rodada', { p_racha: roundId, p_estado: 'lista_fechada' });
  let state = await rpc('ler_times_rodada');
  const draw = [0, 1].map(index => ({ numero: index + 1, nome: 'Time ' + (index + 1), jogadores: state.fieldPlayers.slice(index * 5, index * 5 + 5).map(player => player.id) }));
  await rpc('salvar_rascunho_times', { p_racha: roundId, p_versao: state.version, p_times: draw });
  state = await rpc('ler_times_rodada');
  await rpc('confirmar_rascunho_times', { p_racha: roundId, p_versao: state.version });
  state = await rpc('ler_times_rodada');
  await rpc('criar_partida', { p_racha: roundId, p_time_a: state.teams[0].id, p_time_b: state.teams[1].id });
  await page.goto(origin + '/?role=jogador');
  await nav('Resultados').click();
  await page.getByText('EM CAMPO', { exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'LANÇAR PLACAR E EVENTOS' }).count(), 0);
  await page.goto(origin);
  await nav('Resultados').click();
  await card.getByText('Em andamento', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'LANÇAR PLACAR E EVENTOS' }).click();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.getByRole('button', { name: 'Gol de Time 1' }).click();
  await page.getByRole('button', { name: 'Só ajustar placar' }).click();
  await page.getByRole('status').filter({ hasText: 'Placar de Time 1 atualizado.' }).waitFor();
  assert.deepEqual(await card.locator('dd').allTextContents(), ['1', '1', '0']);
  const goal = card.locator('dd').nth(1).locator('.fk-result-value');
  assert.equal(await goal.evaluate(element => getComputedStyle(element).animationName), 'fk-result-value-in');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await goal.evaluate(element => getComputedStyle(element).animationName), 'none');
  await shot('ao-vivo-depois.png');
  await page.getByRole('button', { name: 'Finalizar partida', exact: true }).click();
  await page.getByRole('dialog', { name: 'Finalizar partida?' }).getByRole('button', { name: 'Confirmar', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Partida finalizada.' }).waitFor();
  await rpc('finalizar_rodada', { p_racha: roundId });
  await page.reload();
  await nav('Resultados').click();
  await page.getByRole('region', { name: 'Números do racha' }).waitFor();
  assert.equal(await tab('Resumo').getAttribute('aria-selected'), 'true');
  await shot('resumo-depois.png');
  assert.deepEqual(runtimeErrors, []);
  console.log('PASS: estados reais, placar, histórico, resumo, ranking, permissões, atualização única e Chrome DevTools em três larguras.');
} finally {
  await page?.unrouteAll({ behavior: 'ignoreErrors' });
  await browser?.close();
  fixture.kill();
}
