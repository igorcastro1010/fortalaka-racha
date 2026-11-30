import { readBuiltCss } from './built-css.mjs';
// node tests/inscricao-ui.test.mjs <node_modules com esbuild e playwright>
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const dependencies=createRequire(resolve(process.argv[2],'package.json'));
const {build}=dependencies('esbuild');const {chromium}=dependencies('playwright');
const output=mkdtempSync(join(tmpdir(),'fortalaka-inscricao-'));
const entry=join(output,'entry.tsx'),bundle=join(output,'app.js');
writeFileSync(entry,`
import {useState,useEffect} from 'react';import {createRoot} from 'react-dom/client';
import {OwnRegistration} from ${JSON.stringify(resolve('src/components/rounds/OwnRegistration.tsx'))};
const actor=new URLSearchParams(location.search).get('actor')||'player';
function App(){const [round,setRound]=useState(null);async function refresh(){setRound(await fetch('/state').then(response=>response.json()));}
useEffect(()=>{void refresh();},[]);return round&&<><p role="status" aria-label="Contador">{round.participants.filter(player=>player.status==='confirmado').length} participantes</p><ul>{round.participants.filter(player=>player.status==='confirmado').map(player=><li key={player.id}>{player.name}</li>)}</ul><OwnRegistration round={round} profile={{id:actor,name:actor==='player'?'Jogador teste':'Outro jogador',active:true,role:'jogador',email:null}} onUpdated={refresh}/></>;}
createRoot(document.getElementById('root')).render(<App/>);
`);
await build({entryPoints:[entry],outfile:bundle,bundle:true,platform:'browser',jsx:'automatic',define:{'process.env':'{}'},tsconfig:resolve('tsconfig.json'),nodePaths:[resolve('node_modules')],plugins:[{name:'isolated-client',setup(builder){
  builder.onResolve({filter:/^@\/lib\/supabase\/client$/},()=>({path:'client',namespace:'test'}));
  builder.onLoad({filter:/.*/,namespace:'test'},()=>({contents:"export function createClient(){return {rpc:(name,args)=>fetch('/registration'+location.search,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,args})}).then(response=>response.json())};}"}));
}}]});
const css = readBuiltCss();
const participants=new Map();let requests=0;let roundStatus='aberto';let penaltyCount=0;let staleOnce=false;let revision=false;
const technical='there is no unique or exclusion constraint matching the ON CONFLICT specification';
const server=createServer(async(request,response)=>{
  const url=new URL(request.url,'http://localhost');
  if(url.pathname==='/state'){response.setHeader('Content-Type','application/json');response.end(JSON.stringify({roundId:'round',status:roundStatus,participants:[...participants.values()]}));return;}
  if(url.pathname==='/registration'){
    const chunks=[];for await(const chunk of request)chunks.push(chunk);
    const {name,args}=JSON.parse(Buffer.concat(chunks).toString());
    if(name==='precisa_reaceitar_penalidades'){response.setHeader('Content-Type','application/json');response.end(JSON.stringify({data:revision,error:null}));return;}
    if(name==='consultar_penalidades_inscricao'||name==='consultar_revisao_financeira'){
      response.setHeader('Content-Type','application/json');
      if(url.searchParams.has('failConsult')){response.end(JSON.stringify({data:null,error:{message:'offline'}}));return;}
      const ids=Array.from({length:penaltyCount},(_,i)=>`penalty-${i}`);
      response.end(JSON.stringify({data:{penalidades:ids,detalhes:ids.map(id=>({id,data:'2026-11-01'})),valor_racha_centavos:1500,penalidade_centavos:300*penaltyCount,total_centavos:1500+300*penaltyCount},error:null}));return;
    }
    requests++;
    if(name==='aceitar_revisao_financeira'){
      assert.equal(args.p_aceito,true); assert.equal(args.p_total_centavos,1500+300*penaltyCount);
      revision=false; response.setHeader('Content-Type','application/json'); response.end(JSON.stringify({error:null})); return;
    }
    if(name==='aceitar_penalidades_e_inscrever'){
      response.setHeader('Content-Type','application/json');
      if(staleOnce){staleOnce=false;penaltyCount=2;response.end(JSON.stringify({error:{message:'alterado'}}));return;}
      assert.equal(args.p_aceito,true);assert.equal(args.p_total_centavos,1500+300*penaltyCount);
      revision=false;participants.set('player',{id:'player',jogadorId:'player',name:'Jogador teste',status:'confirmado',type:'linha',paymentMethod:args.p_forma_pagamento,paymentStatus:'pendente'});
      response.end(JSON.stringify({error:null}));return;
    }
    assert.equal(name,'inscricao_rodada');assert.equal(args.p_tipo,'linha');
    await new Promise(done=>setTimeout(done,200));response.setHeader('Content-Type','application/json');
    if(url.searchParams.has('fail')){response.statusCode=400;response.end(JSON.stringify({error:{code:'42P10',message:technical}}));return;}
    const actor=url.searchParams.get('actor')||'player';
    if(args.p_entrar)assert(['pix','dinheiro'].includes(args.p_forma_pagamento));
    participants.set(actor,{id:actor,jogadorId:actor,name:actor==='player'?'Jogador teste':'Outro jogador',status:args.p_entrar?'confirmado':'removido',type:'linha',paymentMethod:args.p_forma_pagamento??participants.get(actor)?.paymentMethod,paymentStatus:'pendente'});
    response.end(JSON.stringify({error:null}));return;
  }
  response.setHeader('Content-Type',url.pathname==='/app.js'?'text/javascript':url.pathname==='/app.css'?'text/css':'text/html; charset=utf-8');
  response.end(url.pathname==='/app.js'?readFileSync(bundle):url.pathname==='/app.css'?css:'<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"></head><body style="margin:16px"><div id="root"></div><script src="/app.js"></script></body></html>');
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));let browser;
try {
  browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:390,height:844}});
  const consoleErrors=[];page.on('console',message=>{if(message.type()==='error')consoleErrors.push(message.text());});
  page.setDefaultTimeout(5000);
  await page.addInitScript(() => { window.confirm = () => false; });
  const base=`http://127.0.0.1:${server.address().port}`;
  await page.goto(base+'/?failConsult=1');await page.getByRole('button',{name:'ENTRAR NA LISTA',exact:true}).click();
  await page.getByText('Não foi possível consultar as penalidades. Tente novamente.').waitFor();assert.equal(participants.size,0);
  penaltyCount=1;await page.goto(base);await page.getByRole('button',{name:'ENTRAR NA LISTA',exact:true}).click();
  const penalty=page.getByRole('dialog',{name:'Aviso de penalidade'});await penalty.waitFor();
  for(const width of [360,390,430]) { await page.setViewportSize({width,height:844}); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),false); }
  await page.screenshot({path:join(output,'penalidades.png'),fullPage:true});
  assert((await penalty.textContent()).includes('01/11/2026'));assert((await penalty.textContent()).includes('18,00'));
  assert(await penalty.getByRole('button',{name:'Aceitar e continuar'}).isDisabled());
  await page.keyboard.press('Escape');await penalty.waitFor({state:'hidden'});assert.equal(participants.size,0);
  await page.getByRole('button',{name:'ENTRAR NA LISTA',exact:true}).click();
  await penalty.getByRole('button',{name:'Cancelar'}).click();assert.equal(participants.size,0);
  await page.getByRole('button',{name:'ENTRAR NA LISTA',exact:true}).click();await penalty.getByRole('radio',{name:'Dinheiro'}).check();await penalty.getByRole('checkbox').check();
  staleOnce=true;await penalty.getByRole('button',{name:'Aceitar e continuar'}).click();
  await penalty.getByRole('alert').waitFor();assert((await penalty.textContent()).includes('21,00'));assert.equal(await penalty.getByRole('checkbox').isChecked(),false);
  await penalty.getByRole('checkbox').check();await penalty.getByRole('button',{name:'Aceitar e continuar'}).click();await page.getByRole('button',{name:'SAIR DA LISTA',exact:true}).waitFor();
  revision=true;penaltyCount=0;roundStatus='lista_fechada';await page.reload();await page.getByRole('button',{name:'Revisar cobrança'}).click();
  await penalty.getByText('Sua cobrança foi alterada. Confira e aceite o valor atualizado para participar.').waitFor();
  assert((await penalty.textContent()).includes('15,00'));await penalty.getByRole('checkbox').check();await penalty.getByRole('button',{name:'Aceitar e continuar'}).click();
  await penalty.waitFor({state:'hidden'});assert.equal(participants.get('player').status,'confirmado');
  participants.clear();penaltyCount=0;roundStatus='aberto';
  await page.goto(base+'/?fail=1');await page.getByRole('button',{name:'ENTRAR NA LISTA',exact:true}).click();await page.getByRole('radio',{name:'Dinheiro',exact:true}).check();await page.getByRole('button',{name:'CONFIRMAR INSCRIÇÃO',exact:true}).click();
  await page.getByRole('alert').waitFor();assert.equal(await page.getByRole('alert').textContent(),'Não foi possível entrar na lista. Tente novamente.');
  assert(!(await page.locator('body').textContent()).includes(technical));assert.equal(participants.size,0);
  assert(consoleErrors.some(message=>message.includes('Falha ao atualizar')),'Log de erro com codigo sem payload pessoal');
  assert(!consoleErrors.some(message=>message.includes(technical)),'Payload tecnico nao e registrado');
  await page.goto(base);await page.getByRole('button',{name:'ENTRAR NA LISTA',exact:true}).waitFor();
  assert.equal(await page.getByLabel('Contador').textContent(),'0 participantes');const before=requests;
  assert.equal(await page.getByRole('radio').count(),0);
  await page.getByRole('button',{name:'ENTRAR NA LISTA',exact:true}).click();
  assert(await page.getByRole('button',{name:'CONFIRMAR INSCRIÇÃO',exact:true}).isDisabled());
  await page.getByRole('radio',{name:'Dinheiro',exact:true}).check();
  await page.getByRole('button',{name:'CONFIRMAR INSCRIÇÃO',exact:true}).evaluate(button=>{button.click();button.click();});
  const pending=page.getByRole('button',{name:'ENTRANDO...',exact:true});await pending.waitFor();assert(await pending.isDisabled());
  await page.getByRole('button',{name:'SAIR DA LISTA',exact:true}).waitFor();
  assert.equal(requests,before+1);assert.equal(await page.getByLabel('Contador').textContent(),'1 participantes');
  assert.equal(await page.locator('li').allTextContents().then(rows=>rows.join(',')),'Jogador teste');
  const success=page.getByRole('status').filter({hasText:'Você entrou na lista'});
  assert.equal(await success.textContent(),'Você entrou na lista');
  const successIcon=success.locator('svg[aria-hidden="true"]');
  assert.equal(await successIcon.count(),1);
  assert.notEqual(await successIcon.evaluate(e=>getComputedStyle(e).animationName),'none');
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await successIcon.evaluate(e=>getComputedStyle(e).animationName),'none');
  await page.emulateMedia({reducedMotion:'no-preference'});
  assert.equal(await page.getByRole('dialog').count(),0);
  await page.reload();await page.getByRole('button',{name:'SAIR DA LISTA',exact:true}).waitFor();assert.equal(participants.size,1);
  assert.equal(await page.getByRole('radio').count(),0);
  await page.getByText('Dinheiro · Pendente',{exact:true}).waitFor();
  await page.goto(base+'/?fail=1');
  await page.getByRole('button',{name:'SAIR DA LISTA',exact:true}).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Confirmar', exact: true }).click();
  await page.getByRole('alert').waitFor();
  assert.equal(await page.getByRole('alert').textContent(), 'Não foi possível sair da lista. Tente novamente.');
  assert.equal(participants.get('player').status, 'confirmado');
  assert(!(await page.locator('body').textContent()).includes(technical));
  await page.goto(base);
  for (const width of [360, 375, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    await page.getByRole('button',{name:'SAIR DA LISTA',exact:true}).click();
    const dialog = page.getByRole('dialog', { name: 'Sair da lista?' });
    await dialog.waitFor();
    assert.equal(await dialog.getByRole('button', { name: 'Cancelar', exact: true }).evaluate(e => e === document.activeElement), true);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.screenshot({ path: join(output, `confirmar-saida-${width}.png`), fullPage: true });
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
  }
  const beforeLeave = requests;
  await page.getByRole('button',{name:'SAIR DA LISTA',exact:true}).click();
  const confirmation = page.getByRole('dialog', { name: 'Sair da lista?' });
  await confirmation.waitFor(); assert.equal(requests, beforeLeave);
  await confirmation.getByRole('button', { name: 'Cancelar', exact: true }).click();
  assert.equal(requests, beforeLeave);
  await page.getByRole('button',{name:'SAIR DA LISTA',exact:true}).click();
  await confirmation.getByRole('button', { name: 'Confirmar', exact: true }).evaluate(button => { button.click(); button.click(); });
  await page.getByRole('button',{name:'ENTRAR NA LISTA',exact:true}).waitFor();
  assert.equal(requests, beforeLeave + 1);
  assert.equal(await page.getByLabel('Contador').textContent(),'0 participantes');
  await page.getByRole('button',{name:'ENTRAR NA LISTA',exact:true}).click();await page.getByRole('radio',{name:'Dinheiro',exact:true}).check();await page.getByRole('button',{name:'CONFIRMAR INSCRIÇÃO',exact:true}).click();await page.getByRole('button',{name:'SAIR DA LISTA',exact:true}).waitFor();assert.equal(participants.size,1);
  await page.goto(base+'/?actor=other');await page.getByRole('button',{name:'ENTRAR NA LISTA',exact:true}).click();await page.getByRole('radio',{name:'Dinheiro',exact:true}).check();await page.getByRole('button',{name:'CONFIRMAR INSCRIÇÃO',exact:true}).click();await page.getByRole('button',{name:'SAIR DA LISTA',exact:true}).waitFor();
  assert.equal(await page.getByLabel('Contador').textContent(),'2 participantes');
  roundStatus='lista_fechada';await page.reload();
  await page.getByText('Lista fechada para inscrições e saídas.').waitFor();
  assert.equal(await page.getByRole('button', { name: /SAIR DA LISTA|ENTRAR NA LISTA/ }).count(), 0);
  await page.screenshot({path:join(output,'inscricao.png'),fullPage:true});
  console.log(`PASS UI/repository reais: erro tecnico apenas no console; 0->1; nome; clique duplo; refresh; saida/reentrada; outro jogador. Captura: ${output}`);
} finally {await browser?.close();await new Promise(done=>server.close(done));}
