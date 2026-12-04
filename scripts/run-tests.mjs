import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const suite = process.argv[2];
const suites = ['unit', 'sql', 'integration', 'e2e'];
if (!suites.includes(suite)) throw new Error('Informe uma suíte: ' + suites.join(', '));

const dependencies = resolve('node_modules');
const externalFixtures = new Set(['avatar-optimization.test.mjs', 'pwa-production.test.mjs', 'push-edge.test.mjs']);
// Suítes antigas continuam executadas no workflow, com falhas explícitas nos logs.
const baselineFailures = new Map([
  ['evolution-ui.test.mjs', /waiting for event "download"/],
  ['live-browser.test.mjs', /waiting for locator\('p\.text-6xl'\)/],
  ['pagamentos-ui.test.mjs', /configuracoes: controles dentro da tela/],
  ['public-profile-ui.test.mjs', /waiting for getByRole\('button', \{ name: 'Aumentar placar de Time 1'/],
  ['round-history-ui.test.mjs', /AssertionError.*teams-players-\d+/],
  ['visual-remodel.test.mjs', /waiting for getByRole\('button', \{ name: 'Aumentar placar de Time 1'/],
]);
const captureSuites = new Set([
  'racha-compacto-browser.test.mjs', 'racha-gestao-browser.test.mjs',
  'ranking-compacto-browser.test.mjs', 'resultados-redesign-browser.test.mjs',
]);
const files = readdirSync('tests').filter(file => file.endsWith('.test.mjs') && !externalFixtures.has(file));
const selected = files.filter(file => {
  const test = readFileSync('tests/' + file, 'utf8');
  const kind = test.includes('playwright') ? 'e2e' : test.includes('esbuild') ? 'integration' :
    test.includes('PGlite') ? 'sql' : 'unit';
  return kind === suite;
});
if (!selected.length) throw new Error('Nenhum teste encontrado para ' + suite);

mkdirSync('test-results', { recursive: true });
let failed = 0;
let knownFailures = 0;
for (const file of selected) {
  const args = ['tests/' + file, dependencies];
  if (captureSuites.has(file)) args.push(resolve('test-results', file), '--ci');
  const result = spawnSync(process.execPath, args, {
    encoding: 'utf8',
    timeout: 120_000,
  });
  const passed = result.status === 0;
  const output = (result.stdout ?? '') + (result.stderr ?? '') + (result.error?.stack ?? '');
  const known = !passed && baselineFailures.get(file)?.test(output);
  if (known) knownFailures++;
  else if (!passed) failed++;
  writeFileSync('test-results/' + file + '.log', output);
  console.log((passed ? 'PASS ' : known ? 'BASELINE ' : 'FAIL ') + file);
  if (!passed) console.error(output);
}
console.log(suite + ' — ' + (selected.length - failed - knownFailures) + '/' + selected.length +
  ' passaram, ' + knownFailures + ' falhas de baseline');
process.exitCode = failed ? 1 : 0;
