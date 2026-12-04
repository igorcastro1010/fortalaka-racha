// node tests/racha-gestao-browser.test.mjs <deps> <evidencias> --before|--after
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

const [, , deps, output, mode] = process.argv;
assert(['--before', '--after', '--ci'].includes(mode));
const before = mode === '--before';
const { chromium } = createRequire(resolve(deps, 'package.json'))('playwright');
const port = process.env.FORTALAKA_TEST_PORT || '3039';
const origin = 'http://127.0.0.1:' + port;
const fixture = process.env.FORTALAKA_RUNNING ? null : spawn(process.execPath, [
  'tests/preview-sorteio.mjs', deps, deps, '--app', '--payments',
], { env: { ...process.env, FORTALAKA_TEST_PORT: port }, stdio: ['ignore', 'pipe', 'inherit'] });
mkdirSync(output, { recursive: true });
let browser;
try {
  if (fixture) await new Promise((ready, fail) => {
    fixture.stdout.on('data', chunk => { if (String(chunk).includes('Validação isolada:')) ready(); });
    fixture.once('error', fail);
    fixture.once('exit', code => fail(Error('Fixture saiu: ' + code)));
  });
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const devtools = await context.newCDPSession(page);
  await devtools.send('Performance.enable');
  const errors = [];
  const calls = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (request.url().endsWith('/api')) calls.push(request.postDataJSON());
  });
  await page.goto(origin);
  const nav = page.getByRole('navigation', { name: 'Navegação principal' });
  const racha = nav.getByRole('button', { name: 'Racha', exact: true });
  await racha.click();
  const tab = page.getByRole('tab', { name: 'Gestão', exact: true });
  await tab.click();
  const close = page.getByRole('button', { name: 'Fechar lista', exact: true });
  await close.waitFor();
  const heading = page.getByRole('heading', { name: 'Racha', exact: true });
  const screen = heading.locator('xpath=ancestor::section[1]');
  const measurements = {};
  const comparison = mode === '--after' ? JSON.parse(readFileSync(join(output, 'gestao-antes.json'), 'utf8')) : null;
  for (const width of [360, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate(async () => { await document.fonts.ready; window.scrollTo(0, 0); });
    const area = await screen.boundingBox();
    const layout = await devtools.send('Page.getLayoutMetrics');
    measurements[width] = { section: Math.round(area.height), page: Math.round(layout.cssContentSize.height) };
    await page.screenshot({ path: join(output, `gestao-${before ? 'antes' : 'depois'}-${width}.png`), animations: 'disabled' });
    if (width === 390) await page.screenshot({ path: join(output, `gestao-${before ? 'antes' : 'depois'}-completa.png`), fullPage: true, animations: 'disabled' });
    if (!before) assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  }
  const touchCounts = {};
  await page.setViewportSize({ width: 390, height: 844 });
  let taps = 0;
  async function tap(target) { await target.tap(); taps += 1; }
  // Conta uma escolha de controle. A digitação e os gestos internos do seletor nativo variam por sistema.
  async function choose(target, option) { await target.selectOption(option); taps += 1; }
  async function count(label, run) { taps = 0; await run(); touchCounts[label] = taps; }
  const openTool = name => tap(page.getByRole('button', { name, exact: true }));
  const more = page.getByText('Mais opções', { exact: true });
  const finance = page.getByRole('region', { name: 'Financeiro da rodada' });
  const attendance = page.getByRole('button', { name: /^Presente: / }).first();
  if (!before) {
    const tree = await devtools.send('Accessibility.getFullAXTree');
    assert(tree.nodes.some(node => !node.ignored && node.role?.value === 'region' && node.name?.value === 'Central de gestão da rodada'));
    assert.equal(await finance.count(), 0);
    assert.equal(calls.filter(call => ['ler_cobrancas_penalidades_rodada', 'ler_presencas_rodada', 'ler_pendencias_presenca', 'ler_painel_penalidades'].includes(call.name)).length, 0);
    for (const name of ['Participantes', 'Presença', 'Financeiro']) {
      const { width, height } = await page.getByRole('button', { name, exact: true }).boundingBox();
      assert(width >= 44 && height >= 44);
    }
  }
  await count('presenca', async () => {
    if (before) await tap(page.getByText('Presença dos jogadores', { exact: true }));
    else await openTool('Presença');
    await attendance.waitFor();
    if (!before) {
      const markAbsent = page.getByRole('button', { name: /^Faltou: / }).first();
      const attendanceDialog = page.getByRole('dialog', { name: /^Registrar falta de / });
      const writes = calls.filter(call => call.name === 'registrar_presenca').length;
      await markAbsent.click();
      await attendanceDialog.getByRole('button', { name: 'Cancelar', exact: true }).click();
      assert.equal(calls.filter(call => call.name === 'registrar_presenca').length, writes);
    }
    await tap(attendance);
    await page.getByRole('status').filter({ hasText: 'Presença registrada.' }).waitFor();
  });
  if (before) await tap(page.getByText('Presença dos jogadores', { exact: true }));
  await count('pagamentoIndividual', async () => {
    if (!before) await openTool('Financeiro');
    await tap(finance.locator('summary').first());
    const editor = finance.getByRole('form').first();
    await choose(editor.getByLabel('Status financeiro'), 'recebido');
    const amount = editor.getByLabel('Valor (R$)');
    await tap(amount);
    await amount.fill('12,50');
    await tap(editor.getByRole('button', { name: 'Salvar pagamento', exact: true }));
    await editor.getByText('Pagamento atualizado.', { exact: true }).waitFor();
  });
  if (!before) {
    await tap(nav.getByRole('button', { name: 'Início', exact: true }));
    await tap(racha);
    await finance.getByRole('form').first().waitFor();
    await finance.getByText('Receita de penalidades', { exact: true }).waitFor();
    const financeReads = calls.filter(call => call.name === 'ler_cobrancas_penalidades_rodada').length;
    await openTool('Participantes');
    assert.equal(await finance.isVisible(), false);
    await openTool('Financeiro');
    await finance.getByRole('form').first().waitFor();
    assert.equal(calls.filter(call => call.name === 'ler_cobrancas_penalidades_rodada').length, financeReads);
  }
  await count('adicionarJogador', async () => {
    if (!before) await openTool('Participantes');
    await tap(page.getByText('Adicionar jogador', { exact: true }));
    const player = page.locator('select').filter({ has: page.locator('option', { hasText: 'Selecionar jogador cadastrado' }) });
    await choose(player, { label: 'Conta teste' });
    await tap(page.getByText('Dinheiro', { exact: true }).filter({ visible: true }));
    await tap(page.getByRole('button', { name: 'Adicionar', exact: true }));
    await page.waitForFunction(() => [...document.querySelectorAll('select')].some(element =>
      element.value === '' && element.options[0]?.textContent === 'Selecionar jogador cadastrado'));
    if (!before) await page.getByText('Jogador adicionado à rodada.', { exact: true }).waitFor();
  });
  await count('fecharLista', async () => {
    await tap(close);
    const dialog = page.getByRole('dialog', { name: 'Fechar lista?' });
    await tap(dialog.getByRole('button', { name: 'Confirmar', exact: true }));
    await heading.locator('..').getByText('Lista fechada', { exact: true }).waitFor();
  });
  if (!before) {
    await page.getByRole('button', { name: 'Gerenciar times', exact: true }).click();
    await page.getByRole('tab', { name: 'Ajustes', exact: true }).waitFor();
    await racha.click();
    await page.getByRole('button', { name: 'Gerenciar times', exact: true }).waitFor();
    await tap(more);
    await openTool('Reabrir lista');
    const reopen = page.getByRole('dialog', { name: 'Reabrir lista?' });
    await tap(reopen.getByRole('button', { name: 'Cancelar', exact: true }));
    assert.equal(await close.count(), 0);
    await openTool('Dados da rodada');
    await page.getByRole('textbox', { name: 'Endereço' }).waitFor();
    await openTool('Penalidades');
    await page.getByLabel('Penalidade padrão (R$)').waitFor();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: join(output, 'gestao-depois-mais-opcoes.png'), animations: 'disabled' });
    await openTool('Encerrar rodada');
    assert(await page.getByRole('button', { name: 'FINALIZAR RACHA', exact: true }).isDisabled());
    await page.goto(origin + '/?role=jogador');
    await racha.click();
    assert.equal(await tab.count(), 0);
    assert.equal(await page.getByRole('button', { name: 'Financeiro', exact: true }).count(), 0);
  }
  const result = { measurements, touchCounts, layoutCount: (await devtools.send('Performance.getMetrics')).metrics.find(metric => metric.name === 'LayoutCount')?.value };
  writeFileSync(join(output, before ? 'gestao-antes.json' : 'gestao-depois.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result));
  assert.deepEqual(errors, []);
  if (comparison) for (const [width, { section }] of Object.entries(measurements)) {
    assert(section <= comparison.measurements[width].section * 0.5, `${width}px: redução de pelo menos 50%`);
  }
} finally {
  await browser?.close();
  fixture?.kill();
}
