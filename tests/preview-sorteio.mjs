// UI real + RPCs reais em PostgreSQL isolado. Nunca acessa Supabase remoto.
// node tests/preview-sorteio.mjs <node_modules com esbuild> <node_modules com PGlite>
// Adicione --app para validar as cinco abas do app principal.
import { createRequire } from 'node:module';
import { basename, resolve, join } from 'node:path';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createServer } from 'node:http';
import { readBuiltCss } from './built-css.mjs';
import { randomUUID } from 'node:crypto';
const { build }=createRequire(resolve(process.argv[2],'package.json'))('esbuild');
const { PGlite }=createRequire(resolve(process.argv[3],'package.json'))('@electric-sql/pglite');
const db=new PGlite();
const port=Number(process.env.FORTALAKA_TEST_PORT || 3011);
const origin=`http://127.0.0.1:${port}`;
await db.exec(`create role anon;create role authenticated;create schema auth;
create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth to authenticated,anon;
create schema storage;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
alter table storage.objects enable row level security;
create function storage.foldername(text) returns text[] language sql immutable as $$select string_to_array($1,'/')$$;
grant usage on schema storage to authenticated,anon;grant select,insert,update,delete on storage.objects to authenticated;`);
for(const path of ['supabase/schema.sql','supabase/sorteio-times.sql','supabase/validacao-sorteio-avatars.sql','supabase/partidas-estatisticas.sql','supabase/avaliacoes.sql','supabase/finalizar-rodada.sql','supabase/entrada-avaliacoes.sql','supabase/fluxo-principal.sql','supabase/fluxo-sem-posicoes.sql','supabase/avaliacoes-elegibilidade.sql','supabase/empates-e-correcoes.sql'])await db.exec(readFileSync(path,'utf8'));
const organizer=randomUUID(),viewer=randomUUID();const ids=Array.from({length:14},()=>randomUUID());
await db.exec(readFileSync('supabase/migrations/20261117231523_player_evolution_v12.sql','utf8'));
for(const [i,id] of [organizer,viewer,...ids].entries())await db.query('insert into auth.users values($1,$2,$3)',[id,'test@example.invalid',JSON.stringify({name:i<2?'Conta teste':`Pessoa ${i-2}`})]);
await db.query("update public.profiles set role='organizador' where id=$1",[organizer]);
// A conta de jogador também participa da rodada para validar o fluxo de avaliação.
ids[0]=viewer;
await db.query('update public.profiles set avatar_url=$2 where id=$1',[ids[0],`${origin}/photo.png`]);
await db.query('update public.profiles set avatar_url=$2 where id=$1',[ids[2],`${origin}/missing.png`]);
await db.query("select set_config('request.jwt.claim.sub',$1,false)",[organizer]);
const round=randomUUID();await db.query("insert into public.rachas(id,nome,data) values($1,'Rodada isolada','2026-10-08')",[round]);
for(let i=0;i<8;i++)await db.query("insert into public.racha_participantes(racha_id,jogador_id,nome,tipo) values($1,$2,$3,'linha')",[round,ids[i],`Pessoa ${i}`]);
for(let i=10;i<14;i++)await db.query('insert into public.racha_participantes(racha_id,jogador_id,nome,tipo,status) values($1,$2,$3,$4,$5)',[round,ids[i],`Pessoa ${i}`,i<12?'goleiro':i===12?'suplente':'linha',i===13?'ausente':'confirmado']);
if(process.argv.includes('--history')) {
 for(let i=0;i<12;i++) {
  const rid=randomUUID(),a=randomUUID(),b=randomUUID(),m=randomUUID();
  await db.query("insert into public.rachas(id,nome,data,horario,endereco) values($1,$2,$3,'19:00','Arena Fortalaka')",[rid,`Rodada histórica ${i+1}`,`2026-09-${String(25-i).padStart(2,'0')}`]);
  for(let j=0;j<4;j++)await db.query("insert into public.racha_participantes(racha_id,jogador_id,nome,tipo) values($1,$2,$3,'linha')",[rid,ids[j],j===0?'Conta teste':`Pessoa ${j}`]);
  await db.query("insert into public.times(id,racha_id,nome,numero,confirmado) values($1,$3,'Time 1',1,true),($2,$3,'Time 2',2,true)",[a,b,rid]);
  for(let j=0;j<4;j++)await db.query('insert into public.time_jogadores(time_id,jogador_id) values($1,$2)',[j<2?a:b,ids[j]]);
  await db.query("update public.rachas set estado='times_confirmados' where id=$1",[rid]);
  await db.query("insert into public.partidas(id,racha_id,time_a_id,time_b_id,placar_a,placar_b,status) values($1,$2,$3,$4,2,1,'finalizada')",[m,rid,a,b]);
  for(let j=0;j<4;j++)await db.query('insert into public.partida_jogadores(partida_id,jogador_id,time_id,participou) values($1,$2,$3,$4)',[m,ids[j],j<2?a:b,j!==3]);
  await db.query("insert into public.eventos_partida(partida_id,jogador_id,tipo,quantidade) values($1,$2,'gol',$3),($1,$2,'assistencia',1)",[m,ids[0],i+1]);
  await db.query("insert into public.partidas(racha_id,time_a_id,time_b_id,placar_a,status) values($1,$2,$3,99,'cancelada')",[rid,a,b]);
  await db.query("update public.rachas set estado='em_andamento' where id=$1",[rid]);
  if(i<10)await db.query('select public.finalizar_rodada($1)',[rid]);
 }
}
if(process.argv.includes('--payments')) {
 await db.exec(readFileSync('supabase/correcao-inscricao-lista.sql','utf8'));
 await db.exec(readFileSync('supabase/pagamentos.sql','utf8'));
 await db.exec(readFileSync('supabase/presenca-rodada.sql','utf8'));
 await db.exec(readFileSync('supabase/penalidades.sql','utf8'));
 await db.exec(readFileSync('supabase/penalidades-datas.sql','utf8'));
 await db.exec(readFileSync('supabase/penalidades-financeiro.sql','utf8'));
}
const output=mkdtempSync(join(tmpdir(),'fortalaka-validation-'));
await db.exec(readFileSync('supabase/notificacoes.sql','utf8'));
if(process.argv.includes('--payments')) {
 await db.exec(readFileSync('supabase/penalidades-administracao.sql','utf8'));
 await db.exec(readFileSync('supabase/penalidades-isencao.sql','utf8'));
}
await db.exec(readFileSync('supabase/migrations/20261203040013_cobertura_jogador.sql','utf8'));
const adminTools=process.argv.includes('--admin-tools');
if(adminTools) for(const file of ['20261204180000_ranking_temporada','20261204181000_caixa','20261204182000_materiais','20261204183000_relatorio_mensal']){
 await db.exec(readFileSync(`supabase/migrations/${file}.sql`,'utf8'));
}
const client=join(output,'client.ts');
writeFileSync(client,`
import {createFixtureClient} from ${JSON.stringify(resolve('tests/fixture-client.mjs'))};
const role=new URLSearchParams(location.search).get('role')==='jogador'?'jogador':'organizador';
export function createClient(){return createFixtureClient(location.origin,role);}
`);
writeFileSync(join(output,'main.tsx'),`
import { useState } from 'react';import { createRoot } from 'react-dom/client';
import { FortalakaApp } from ${JSON.stringify(resolve('src/components/app/FortalakaApp.tsx'))};
import { TeamsScreen } from ${JSON.stringify(resolve('src/components/teams/TeamsScreen.tsx'))};
import { RachaScreen } from ${JSON.stringify(resolve('src/components/rounds/RachaScreen.tsx'))};
import { RankingScreen, PlayerStatisticsCard } from ${JSON.stringify(resolve('src/components/players/StatisticsViews.tsx'))};
import { ProfilePhoto } from ${JSON.stringify(resolve('src/components/players/ProfilePhoto.tsx'))};
import { PlayerComparison } from ${JSON.stringify(resolve('src/components/players/PlayerComparison.tsx'))};
const role=new URLSearchParams(location.search).get('role')==='jogador'?'jogador':'organizador';
const profile={id:role==='jogador'?${JSON.stringify(viewer)}:${JSON.stringify(organizer)},name:'Conta teste',email:null,active:true,role};
function App(){const [tab,setTab]=useState('racha');return <main className="mx-auto min-h-screen max-w-[430px] bg-zinc-100 p-4"><nav className="mb-4 flex gap-4">{['racha','times','ranking','perfil'].map(t=><button key={t} onClick={()=>setTab(t)}>{t}</button>)}</nav>{tab==='racha'?<RachaScreen profile={profile}/>:tab==='times'?<TeamsScreen profile={profile}/>:tab==='ranking'?<RankingScreen/>:<><PlayerStatisticsCard playerId={profile.id}/><ProfilePhoto profile={profile}/></>}</main>}
createRoot(document.getElementById('root')!).render(location.pathname==='/comparar' ? <main className="mx-auto max-w-[640px] p-5"><PlayerComparison viewerId={profile.id} organizer={role==='organizador'} initialA={new URLSearchParams(location.search).get('jogadorA')||''} initialB={new URLSearchParams(location.search).get('jogadorB')||''}/></main> : ${process.argv.includes('--app') ? '<FortalakaApp profile={profile} initialPlayerId={location.pathname.startsWith("/perfil/") ? location.pathname.split("/")[2] : undefined}/>' : '<App/>'});
`);
const navigation=join(output,'navigation.ts');
writeFileSync(navigation,`export function useRouter(){return {replace(){},refresh(){}};}`);
await build({entryPoints:[join(output,'main.tsx')],outfile:join(output,'app.js'),bundle:true,jsx:'automatic',define:{'process.env':'{}'},tsconfig:resolve('tsconfig.json'),nodePaths:[resolve('node_modules')],plugins:[{name:'isolated-client',setup(b){b.onResolve({filter:/^@\/lib\/supabase\/client$/},()=>({path:client}));b.onResolve({filter:/^next\/navigation$/},()=>({path:navigation}));}}]});
writeFileSync(join(output,'app.css'),process.argv.includes('--no-css') ? '' : readBuiltCss());
writeFileSync(join(output,'index.html'),'<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Validação isolada</title><link rel="stylesheet" href="/app.css"></head><body style="--font-geist-sans:Geist,Arial,sans-serif"><div id="root"></div><script src="/app.js"></script></body></html>');
const photo=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');
const uploaded=new Map();let queue=Promise.resolve();
async function api(input){
 await db.exec('begin;set local role authenticated');
 try{
  // Identidades sintéticas do banco local: permite validar duas avaliações recebidas.
  const uid=input.actorId??(input.role==='jogador'?viewer:input.role==='companheiro'?ids[1]:organizer);
  if(![organizer,viewer,...ids].includes(uid))throw Error('Identidade fora da fixture local');
  await db.query("select set_config('request.jwt.claim.sub',$1,true)",[uid]);let data;
  if(input.kind==='user')data={id:uid};
  else if(input.kind==='rpc'){
   const specs={inscricao_rodada:['p_racha','p_tipo','p_entrar'],criar_proxima_partida:['p_racha','p_versao'],medias_jogador:['p_jogador'],ler_avaliacoes_atual:['p_racha'],ler_progresso_avaliacoes:['p_racha'],alterar_avaliacoes_rodada:['p_racha','p_abertas'],salvar_avaliacao:['p_racha','p_avaliado','p_passe','p_chute','p_velocidade','p_defesa','p_fisico'],finalizar_rodada:['p_racha'],ler_estatisticas_jogadores:['p_jogador'],ler_partidas_rodada:['p_racha'],criar_partida:['p_racha','p_time_a','p_time_b'],salvar_partida:['p_partida','p_versao','p_placar_a','p_placar_b','p_status','p_jogadores'],ler_times_rodada:[],avatars_da_rodada:['p_racha'],alterar_estado_rodada:['p_racha','p_estado'],salvar_rascunho_times:['p_racha','p_versao','p_times'],confirmar_rascunho_times:['p_racha','p_versao']};
   Object.assign(specs,{salvar_partida_com_desempate:['p_partida','p_versao','p_placar_a','p_placar_b','p_status','p_jogadores','p_vencedor_penaltis'],ler_pendencias_avaliacoes:['p_racha']});
   specs.ler_evolucao_jogador=['p_jogador','p_secao','p_pagina'];
   Object.assign(specs,{ler_coberturas_rodada:['p_racha'],registrar_cobertura_rodada:['p_racha','p_ausente','p_substituto','p_versao_partida'],encerrar_cobertura_rodada:['p_racha','p_cobertura'],registrar_cobertura_confronto:['p_partida','p_ausente','p_substituto','p_versao']});
   if(process.argv.includes('--payments')) specs.ler_cobrancas_penalidades_rodada=['p_racha'];
   if(process.argv.includes('--payments')) Object.assign(specs,{precisa_reaceitar_penalidades:['p_racha'],ler_painel_penalidades:[],configurar_penalidade_com_motivo:['p_centavos','p_motivo'],isentar_penalidade:['p_id','p_motivo'],ler_historico_penalidade:['p_id'],ler_pendencias_presenca:['p_racha'],ler_presencas_rodada:['p_racha'],registrar_presenca:['p_racha','p_jogador','p_presente','p_avaliacoes_esperadas']});
   if(process.argv.includes('--payments')) Object.assign(specs,{inscricao_rodada:['p_racha','p_tipo','p_entrar','p_forma_pagamento'],alterar_forma_pagamento:['p_participante','p_forma_pagamento'],atualizar_pagamento:['p_participante','p_status','p_valor'],consultar_penalidades_inscricao:['p_racha'],aceitar_penalidades_e_inscrever:['p_racha','p_forma_pagamento','p_aceito','p_total_centavos','p_penalidades']});
   if(adminTools) Object.assign(specs,{
    ler_ranking_periodo:['p_inicio','p_fim'],ler_caixa:['p_inicio','p_fim'],
    configurar_caixa:['p_inicio','p_saldo_centavos'],registrar_caixa:['p_requisicao','p_tipo','p_categoria','p_centavos','p_data','p_descricao','p_forma'],
    reverter_caixa:['p_lancamento','p_motivo'],ler_materiais:['p_pagina'],cadastrar_material:['p_requisicao','p_nome','p_categoria','p_estado','p_quantidade','p_minimo','p_responsavel'],
    movimentar_material:['p_requisicao','p_material','p_tipo','p_quantidade','p_estado','p_responsavel','p_descricao','p_despesa','p_centavos'],
    ler_relatorio_mensal:['p_mes'],
   });
   const keys=specs[input.name];if(!keys)throw Error('RPC inválida');const values=keys.map(k=>['p_times','p_jogadores','p_penalidades'].includes(k)?JSON.stringify(input.args[k]):input.args[k]);
   const rows=(await db.query('select * from public.'+input.name+'('+values.map((_,i)=>'$'+(i+1)).join(',')+')',values)).rows;
   data=['avatars_da_rodada','ler_estatisticas_jogadores','ler_ranking_periodo','medias_jogador'].includes(input.name)?rows:rows[0]?.[input.name];
   // PGlite retorna numeric como texto; PostgREST serializa numeric como número JSON.
   if(input.name==='medias_jogador')data=rows.map(row=>({...row,...Object.fromEntries(['passe','chute','velocidade','defesa','fisico'].map(key=>[key,row[key]===null?null:Number(row[key])]))}));
  }else if(input.kind==='table'){
   const fields={notifications:['id','recipient_id','read_at','created_at'],profiles:['id','name','email','avatar_url','role','active'],rachas:['id','nome','data','estado','horario','endereco','versao','created_at'],racha_participantes:['id','racha_id','jogador_id','nome','tipo','status','created_at'],times:['id','racha_id','nome','numero','confirmado','ativo']};
   if(process.argv.includes('--payments')) {fields.racha_participantes.push('forma_pagamento','status_pagamento','valor_pagamento');fields.configuracoes_pagamento=['id','chave_pix','titular','banco'];}
   if(!fields[input.table])throw Error('Tabela inválida');const params=[];const clauses=(input.filters??[]).filter(([k])=>k!=='partidas.status').map(([k,v])=>{if(!fields[input.table].includes(k))throw Error('Campo inválido');if(v===null)return k+' is null';params.push(v);return k+'=$'+params.length;});const where=clauses.length?' where '+clauses.join(' and '):'';
   let sql='select '+fields[input.table].join(',')+' from public.'+input.table+where;
   if(input.op==='insert'){const keys=Object.keys(input.value);if(keys.some(k=>!fields[input.table].includes(k)))throw Error('Campo inválido');sql='insert into public.'+input.table+'('+keys.join(',')+') values('+keys.map(k=>{params.push(input.value[k]);return '$'+params.length}).join(',')+') returning *';}
   if(input.op==='update'){const keys=Object.keys(input.value);if(keys.some(k=>!fields[input.table].includes(k)))throw Error('Campo inválido');sql='update public.'+input.table+' set '+keys.map(k=>{params.push(input.value[k]);return k+'=$'+params.length}).join(',')+where+' returning *';}
   if(input.op==='delete')sql='delete from public.'+input.table+where+' returning *';
   if(input.op==='select'){
     for(const [index,[field,options]] of (input.orders??[]).entries()){
       if(!fields[input.table].includes(field))throw Error('Campo inválido');
       sql+=(index?',':' order by ')+field+(options?.ascending===false?' desc':' asc')+(options?.nullsFirst===false?' nulls last':'');
     }
     if(input.limit)sql+=' limit '+Math.min(100,Math.max(1,Number(input.limit)||1));
     if(input.range)sql+=' limit '+(input.range[1]-input.range[0]+1)+' offset '+input.range[0];
   }
   const rows=(await db.query(sql,params)).rows;for(const row of rows){
    if(row.data instanceof Date)row.data=row.data.toISOString().slice(0,10);
    if(input.table==='rachas'&&input.columns?.includes('partidas('))row.partidas=(await db.query("select p.id,p.status,p.placar_a,p.placar_b,p.time_a_id,p.time_b_id,coalesce((select jsonb_agg(jsonb_build_object('jogador_id',j.jogador_id,'time_id',j.time_id,'participou',j.participou)) from public.partida_jogadores j where j.partida_id=p.id),'[]'::jsonb) as partida_jogadores from public.partidas p where p.racha_id=$1 and p.status='finalizada'",[row.id])).rows;
    if(input.table==='times'&&input.columns?.includes('time_jogadores('))row.time_jogadores=(await db.query('select jogador_id,ativo from public.time_jogadores where time_id=$1',[row.id])).rows;
   }data=input.count==='exact'?{fixtureCount:rows.length}:input.single?(rows[0]??null):rows;
  }else if(input.kind==='upload'){
   const bytes=Buffer.from(input.base64,'base64');if(bytes.length>2097152||!['image/png','image/jpeg','image/webp'].includes(input.type))throw Error('Imagem inválida');
   await db.query("insert into storage.objects(bucket_id,name) values('avatars',$1)",[input.path]);uploaded.set(input.path,{bytes,type:input.type});data={path:input.path};
  }else if(input.kind==='remove'){for(const path of input.paths){await db.query('delete from storage.objects where name=$1',[path]);uploaded.delete(path);}data=[];}
  await db.exec('commit');return data?.fixtureCount!==undefined?{data:null,count:data.fixtureCount,error:null}:{data,error:null};
 }catch(error){await db.exec('rollback');return {data:null,error:{message:error.message,code:error.code}};}
}
const eventClients = new Set();
createServer(async(req,res)=>{
 if(req.url==='/test/events') { res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store'});res.write(': ready\n\n');eventClients.add(res);req.on('close',()=>eventClients.delete(res));return; }
 if(req.url?.endsWith('.woff2')){res.setHeader('Content-Type','font/woff2');res.end(readFileSync(join('.next/static/media',basename(req.url))));return;}
 if(req.url==='/api'){
  const parts=[];for await(const chunk of req)parts.push(chunk);const input=JSON.parse(Buffer.concat(parts).toString());const job=queue.then(()=>api(input));queue=job.catch(()=>{});
  const result=await job;
   if(!result.error && ((input.kind==='rpc'&&!/^(ler_|avatars_da_rodada$|medias_jogador$|consultar_penalidades_inscricao$|consultar_revisao_financeira$|precisa_reaceitar_penalidades$)/.test(input.name)) || (input.kind==='table'&&input.op!=='select')))for(const client of eventClients)client.write('data: '+JSON.stringify(input.kind==='table'?input.table:['inscricao_rodada','aceitar_penalidades_e_inscrever','aceitar_revisao_financeira','alterar_forma_pagamento','atualizar_pagamento'].includes(input.name)?'racha_participantes':'*')+'\n\n');
  res.setHeader('Content-Type','application/json');res.end(JSON.stringify(result));return;
 }
 const assetUrl=new URL(req.url??'/',origin);
 if(assetUrl.pathname==='/fortalaka-escudo.jpeg'||(assetUrl.pathname==='/_next/image'&&assetUrl.searchParams.get('url')==='/fortalaka-escudo.jpeg')){res.setHeader('Content-Type','image/jpeg');res.end(readFileSync(resolve('public/fortalaka-escudo.jpeg')));return;}
 if(assetUrl.pathname==='/pwa/natal-v2-hat.png'){res.setHeader('Content-Type','image/png');res.end(readFileSync(resolve('public/pwa/natal-v2-hat.png')));return;}
 if(req.url==='/photo.png'){res.setHeader('Content-Type','image/png');res.end(photo);return;}
 if(req.url?.startsWith('/avatar/')){const image=uploaded.get(req.url.slice(8));if(image){res.setHeader('Content-Type',image.type);res.end(image.bytes);return;}}
 if(req.url?.endsWith('.png')){res.statusCode=404;res.end('missing');return;}
 const path=req.url?.split('?')[0];const file=path==='/app.js'?'app.js':path==='/app.css'?'app.css':'index.html';
 res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html');res.end(readFileSync(join(output,file)));
}).listen(port,'127.0.0.1',()=>console.log(`Validação isolada: ${origin}; dados apenas no PostgreSQL local.`));
