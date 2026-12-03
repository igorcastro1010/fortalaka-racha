// Navegador e banco fictício isolados; passe um diretório com Playwright, esbuild e PGlite.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const deps = process.argv[2];
const { chromium } = createRequire(resolve(deps, 'package.json'))('playwright');
const port = '3042';
const fixture = spawn(process.execPath, ['tests/preview-sorteio.mjs', deps, deps, '--app', '--payments'], {
  env: { ...process.env, FORTALAKA_TEST_PORT: port }, stdio: ['ignore', 'pipe', 'inherit'],
});
let browser;
try {
  await new Promise((ready, fail) => {
    fixture.stdout.on('data', chunk => { if (String(chunk).includes('Validação isolada:')) ready(); });
    fixture.once('error', fail);
    fixture.once('exit', code => fail(Error('Fixture saiu: ' + code)));
  });
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto('http://127.0.0.1:' + port);
  await page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('button', { name: 'Racha' }).click();
  await page.getByRole('tab', { name: 'Gestão' }).click();
  await page.getByRole('button', { name: 'Participantes', exact: true }).click();
  await page.getByLabel('Editar Pessoa 1', { exact: true }).click();
  await page.getByLabel('Situação da inscrição de Pessoa 1', { exact: true }).selectOption('removido');
  await page.getByRole('dialog', { name: 'Remover participante?' }).getByRole('button', { name: 'Confirmar' }).click();
  await page.getByText('Inscrição atualizada.').waitFor();
  const open = page.getByRole('button', { name: /2 Fora/i });
  await open.click();
  const panel = page.getByRole('region', { name: 'Pessoas fora da lista' });
  assert.match(await panel.innerText(), /Pessoa 1[\s\S]*Removido/);
  assert.match(await panel.innerText(), /Pessoa 13[\s\S]*Ausente/);
  for (const width of [360, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  }
  await open.click();
  assert.equal(await panel.isVisible(), false);
  console.log('PASS: fora mostra ausente e removido, abre e fecha, sem rolagem horizontal');
} finally {
  await browser?.close();
  fixture.kill();
}
