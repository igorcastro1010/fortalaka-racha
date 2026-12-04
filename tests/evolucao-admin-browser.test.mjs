import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { readFile, mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const deps=resolve(process.argv[2] ?? 'node_modules');
const port=3063;
const homologacao=process.env.HOMOLOGACAO_APP_URL;
if(homologacao) assert.equal(homologacao,'http://127.0.0.1:3021');
const url=homologacao || `http://127.0.0.1:${port}`;
const fixture=homologacao ? null : spawn(process.execPath,['tests/preview-sorteio.mjs',deps,deps,'--app','--payments','--admin-tools'],{
  env:{...process.env,FORTALAKA_TEST_PORT:String(port)},stdio:['ignore','pipe','inherit'],
});
let browser;
try {
  if(fixture) await new Promise((done,fail)=>{
    fixture.stdout.on('data',chunk=>{if(String(chunk).includes('Validação isolada:'))done();});
    fixture.once('error',fail);fixture.once('exit',code=>fail(Error('Fixture saiu: '+code)));
  });
  browser=await chromium.launch();
  const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  const errors=[], calls=[];
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Runtime.enable');
  await cdp.send('Performance.enable');
  cdp.on('Runtime.exceptionThrown', event=>errors.push(event.exceptionDetails.text));
  page.on('request',request=>{if(request.url().endsWith('/api'))calls.push(request.postDataJSON()?.name);});
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'share',{value:async payload=>{window.sharedSports=payload;}});
  });
  async function login(target,role) {
    await target.goto(url+'/login');
    await target.getByLabel('E-mail',{exact:true}).fill(`homologacao-${role}@example.com`);
    await target.getByLabel('Senha',{exact:true}).fill('Fortalaka-fixture-2026!');
    await target.getByRole('button',{name:'Entrar',exact:true}).click();
    await target.getByRole('navigation',{name:'Navegação principal'}).waitFor();
  }
  if(homologacao) await login(page,'organizador');
  else await page.goto(url);
  const management=async()=>{
    await page.getByRole('navigation',{name:'Navegação principal'}).getByRole('button',{name:'Racha',exact:true}).click();
    await page.getByRole('tab',{name:'Gestão',exact:true}).click();
    await page.getByText('Mais opções',{exact:true}).click();
  };
  await management();
  assert.equal(calls.filter(name=>['ler_caixa','ler_materiais','ler_relatorio_mensal'].includes(name)).length,0);
  await page.getByRole('button',{name:'Caixa',exact:true}).click();
  const cash=page.getByRole('region',{name:'Caixa geral'});
  await cash.getByLabel('Saldo inicial (R$)').fill('100,00');
  await cash.getByRole('button',{name:'Abrir caixa'}).click();
  await page.getByRole('dialog').getByRole('button',{name:'Confirmar',exact:true}).click();
  await cash.getByText('Saldo disponível',{exact:true}).waitFor();
  await cash.getByText('Novo lançamento',{exact:true}).click();
  await cash.getByLabel('Categoria',{exact:true}).selectOption('bolas');
  await cash.getByLabel('Valor (R$)',{exact:true}).fill('12,00');
  await cash.getByLabel('Descrição',{exact:true}).fill('Compra de bolas');
  await cash.getByRole('button',{name:'Registrar lançamento'}).click();
  await cash.getByText('Compra de bolas',{exact:true}).waitFor();
  const downloadEvent=page.waitForEvent('download');
  await cash.getByRole('button',{name:'Exportar CSV'}).click();
  const download=await downloadEvent;
  assert.match(await readFile(await download.path(),'utf8'),/Compra de bolas/);
  await page.getByRole('button',{name:'Materiais',exact:true}).click();
  const materials=page.getByRole('region',{name:'Controle de materiais'});
  await materials.getByText('Cadastrar equipamento').click();
  await materials.getByLabel('Nome',{exact:true}).fill('Bola de treino');
  await materials.getByLabel('Quantidade inicial').fill('0');
  await materials.getByLabel('Estoque mínimo').fill('1');
  await materials.getByLabel('Responsável',{exact:true}).fill('Organizador da fixture');
  await materials.getByRole('button',{name:'Salvar equipamento'}).click();
  await materials.getByText('Reposição necessária',{exact:false}).waitFor();
  await materials.getByText('Registrar movimentação').click();
  await materials.getByLabel('Equipamento',{exact:true}).selectOption({label:'Bola de treino'});
  await materials.getByLabel('Movimento',{exact:true}).selectOption('compra');
  await materials.getByLabel('Quantidade',{exact:true}).fill('2');
  await materials.getByLabel('Descrição',{exact:true}).fill('Entrada de duas bolas');
  await materials.getByLabel('Despesa do Caixa').selectOption('existing');
  const expense=await materials.getByLabel('Despesa',{exact:true}).locator('option').last().getAttribute('value');
  await materials.getByLabel('Despesa',{exact:true}).selectOption(expense);
  await materials.getByRole('button',{name:'Salvar movimentação'}).click();
  await materials.getByText('Movimentação registrada.',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Relatórios',exact:true}).click();
  const report=page.getByRole('region',{name:'Relatório mensal'});
  await report.getByText('Financeiro',{exact:true}).click();
  await report.getByText('R$ 88,00',{exact:true}).waitFor();
  await report.getByRole('button',{name:'Compartilhar resumo esportivo'}).click();
  const shared=await page.evaluate(()=>window.sharedSports.text);
  assert.match(shared,/Partidas disputadas/);
  assert.doesNotMatch(shared,/Caixa|saldo|R\$|penalidade|ausência/i);
  await page.evaluate(()=>{
    const nativeOpen=window.open;
    window.open=(...args)=>{
      const result=nativeOpen.apply(window,args);
      if(result) result.print=()=>{};
      return result;
    };
  });
  const popupEvent=page.waitForEvent('popup');
  await report.getByRole('button',{name:'Salvar em PDF'}).click();
  const printable=await popupEvent;
  await printable.getByRole('heading',{name:'Financeiro'}).waitFor();
  const printCDP=await printable.context().newCDPSession(printable);
  const pdf=await printCDP.send('Page.printToPDF');
  assert(Buffer.from(pdf.data,'base64').subarray(0,5).equals(Buffer.from('%PDF-')));
  await printable.close();
  await mkdir('test-results',{recursive:true});
  for (const width of [360,390,430,1024]){
    await page.setViewportSize({width,height:844});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(width===390) await page.screenshot({path:'test-results/admin-relatorio-mobile.png',fullPage:true});
  }
  const metrics=(await cdp.send('Performance.getMetrics')).metrics;
  assert(metrics.some(m=>m.name==='Nodes'&&m.value>0));
  await page.screenshot({path:'test-results/admin-relatorio.png',fullPage:true});
  assert.deepEqual(errors,[]);
  const nav=page.getByRole('navigation',{name:'Navegação principal'});
  await nav.getByRole('button',{name:'Times',exact:true}).click();
  await page.getByRole('tab',{name:'Ajustes',exact:true}).click();
  const draw=page.getByRole('button',{name:'Sortear times',exact:true});
  await draw.waitFor();
  assert(await draw.isDisabled(),'lista aberta não libera sorteio');
  await nav.getByRole('button',{name:'Racha',exact:true}).click();
  await page.getByRole('button',{name:'Fechar lista',exact:true}).click();
  await page.getByRole('dialog').getByRole('button',{name:'Confirmar',exact:true}).click();
  await nav.getByRole('button',{name:'Times',exact:true}).click();
  await page.locator('select').filter({has:page.locator('option[value="balanced"]')}).selectOption('balanced');
  await draw.click();
  await page.getByText('Sem avaliações válidas entre os participantes.',{exact:false}).waitFor();
  const viewer=homologacao ? await browser.newPage() : page;
  if(homologacao) {
    await login(viewer,'jogador');
    await viewer.getByRole('navigation',{name:'Navegação principal'}).getByRole('button',{name:'Resultados',exact:true}).click();
    await viewer.getByRole('tab',{name:'Ranking',exact:true}).click();
    await viewer.getByLabel('Período',{exact:true}).selectOption('month');
    await viewer.getByRole('button',{name:'Gols',exact:true}).click();
    await viewer.locator('article').first().getByText('Jogador Homologação',{exact:true}).waitFor();
  } else await viewer.goto(url+'/?role=jogador');
  await viewer.getByRole('navigation',{name:'Navegação principal'}).getByRole('button',{name:'Racha',exact:true}).click();
  assert.equal(await viewer.getByRole('tab',{name:'Gestão',exact:true}).count(),0);
  console.log('OK: caixa, compra sem duplicação, relatório, CSV, compartilhamento esportivo, acesso de jogador e Chrome DevTools.');
} finally {
  await browser?.close();
  fixture?.kill();
}
