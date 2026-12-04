// node tests/racha-compacto-browser.test.mjs <deps> <evidencias> --before|--after
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

const [, , deps, output, mode] = process.argv;
assert(['--before', '--after', '--ci'].includes(mode));
const before = mode === '--before';
const { chromium } = createRequire(resolve(deps, 'package.json'))('playwright');
const origin = 'http://127.0.0.1:3028';
const fixture = spawn(process.execPath, ['tests/preview-sorteio.mjs', deps, deps, '--app', '--payments'], {
  env: { ...process.env, FORTALAKA_TEST_PORT: new URL(origin).port },
  stdio: ['ignore', 'pipe', 'inherit'],
});
const widths = [360, 390, 430];
const measurements = {};
mkdirSync(output, { recursive: true });
let browser;
let page;
try {
  await new Promise((ready, fail) => {
    fixture.stdout.on('data', chunk => { if (String(chunk).includes('Validação isolada:')) ready(); });
    fixture.once('error', fail);
    fixture.once('exit', code => fail(Error('Fixture saiu: ' + code)));
  });
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  page = await context.newPage();
  page.setDefaultTimeout(12000);
  await page.route('**/api', async route => {
    const query = route.request().postDataJSON();
    if (query?.table !== 'rachas' || query.op !== 'select') return route.continue();
    const response = await route.fetch();
    const body = await response.json();
    const rounds = Array.isArray(body.data) ? body.data : [body.data];
    for (const round of rounds) {
      if (round) Object.assign(round, { horario: '19:30:00', endereco: 'Arena Fortalaka, Av. Beira Mar, Fortaleza' });
    }
    await route.fulfill({ response, json: body });
  });
  const nav = page.getByRole('navigation', { name: 'Navegação principal' });
  const leave = page.getByRole('button', { name: /^sair da lista$/i });
  await page.goto(origin);
  await nav.getByRole('button', { name: 'Racha', exact: true }).click();
  await page.getByRole('button', { name: 'ENTRAR NA LISTA', exact: true }).click();
  await page.getByRole('radio', { name: 'PIX', exact: true }).check();
  await page.getByRole('button', { name: 'CONFIRMAR INSCRIÇÃO', exact: true }).click();
  await page.reload();
  await nav.getByRole('button', { name: 'Racha', exact: true }).click();
  await leave.waitFor();
  const heading = page.getByRole('heading', { name: 'Racha', exact: true });
  const participants = page.getByRole('heading', { name: 'Participantes', exact: true });
  const payment = page.getByRole('button', { name: 'Ver ou alterar pagamento', exact: true });
  const tabs = page.getByRole('tablist', { name: 'Áreas do racha' });
  await page.getByText(/19:30/).filter({ visible: true }).first().waitFor();
  await page.getByText('Arena Fortalaka, Av. Beira Mar, Fortaleza', { exact: true }).filter({ visible: true }).first().waitFor();
  const baseline = mode === '--after' ? JSON.parse(readFileSync(join(output, 'antes.json'), 'utf8')) : null;
  const heights = [];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate(async () => { await document.fonts.ready; window.scrollTo(0, 0); });
    const top = (await heading.boundingBox()).y;
    const bottom = (await participants.boundingBox()).y;
    measurements[width] = Math.round(bottom - top);
    await page.screenshot({ path: join(output, `racha-${before ? 'antes' : 'depois'}-${width}.png`), animations: 'disabled' });
    heights.push({ width, payment: await payment.boundingBox(), leave: await leave.boundingBox() });
    if (!before) {
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${width}px sem rolagem horizontal`);
      const targets = [payment, leave, ...await tabs.getByRole('tab').all()];
      for (const target of targets) {
        const { width: w, height: h } = await target.boundingBox();
        assert(w >= 44 && h >= 44, `${await target.textContent()}: ${w}×${h} em ${width}px`);
      }
    }
  }
  writeFileSync(join(output, before ? 'antes.json' : 'depois.json'), JSON.stringify(measurements, null, 2));
  console.log(JSON.stringify({ measurements, baseline }));
  if (!before) {
    for (const { width, payment: paymentBox, leave: leaveBox } of heights) {
      if (baseline) {
        const previous = baseline[width];
        assert(measurements[width] <= previous * 0.6, `${width}px: ${previous}px → ${measurements[width]}px, redução mínima de 40%`);
      }
      assert.equal(paymentBox.y, leaveBox.y, `Ações na mesma linha em ${width}px`);
    }
    await heading.locator('..').getByText('Lista aberta', { exact: true }).waitFor();
    const counts = page.getByRole('list', { name: 'Contagem da lista' });
    assert.deepEqual(await counts.getByRole('listitem').allTextContents(), ['11Participantes', '1Suplentes', '1Fora']);
    assert.equal(await page.getByText('Sua inscrição', { exact: true }).count(), 0);
    await payment.click();
    await page.getByRole('radio', { name: 'PIX', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Fechar pagamento', exact: true }).click();
    await payment.click();
    await page.getByRole('radio', { name: 'Dinheiro', exact: true }).check();
    await page.getByRole('button', { name: 'SALVAR FORMA DE PAGAMENTO', exact: true }).click();
    await page.getByRole('status').filter({ hasText: 'Forma de pagamento atualizada.' }).waitFor();
    await leave.click();
    const dialog = page.getByRole('dialog', { name: 'Sair da lista?' });
    await dialog.getByRole('button', { name: 'Cancelar', exact: true }).click();
    await leave.waitFor();
    await tabs.getByRole('tab', { name: 'Gestão', exact: true }).click();
    await page.getByRole('button', { name: 'Financeiro', exact: true }).click();
    await page.getByRole('region', { name: 'Financeiro da rodada' }).waitFor();
    const list = tabs.getByRole('tab', { name: 'Lista', exact: true });
    await list.click();
    await list.press('ArrowRight');
    assert.equal(await tabs.getByRole('tab', { name: 'Gestão', exact: true }).getAttribute('aria-selected'), 'true');
    await page.goto(origin + '/?role=jogador');
    await nav.getByRole('button', { name: 'Racha', exact: true }).click();
    await heading.waitFor();
    assert.equal(await tabs.count(), 0);
    await leave.click();
    await dialog.getByRole('button', { name: 'Confirmar', exact: true }).click();
    await page.getByRole('button', { name: 'ENTRAR NA LISTA', exact: true }).waitFor();

    await page.goto(origin);
    await nav.getByRole('button', { name: 'Racha', exact: true }).click();
    await tabs.getByRole('tab', { name: 'Gestão', exact: true }).click();
    await page.getByRole('button', { name: 'Fechar lista', exact: true }).click();
    await page.getByRole('dialog', { name: 'Fechar lista?' }).getByRole('button', { name: 'Confirmar', exact: true }).click();
    await heading.locator('..').getByText('Lista fechada', { exact: true }).waitFor();
    assert.equal(await leave.count(), 0);
  }
} finally {
  await page?.unrouteAll({ behavior: 'wait' });
  await browser?.close();
  fixture.kill();
}
