import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { adminFixture } from './admin-fixture.mjs';

// Executa migrações reais em PGlite.
const { db,admin,player,participant,today,scalar,install,user } = await adminFixture();
try {
  await install('migrations/20261204181000_caixa');
  const read = () => scalar("select public.ler_caixa($1::date,$1::date+1)",[today]);
  const receive = (status,value) => db.query('select public.atualizar_pagamento($1,$2,$3)',[participant,status,value]);
  await user(player);
  await assert.rejects(read(),/exclusivo/);
  await assert.rejects(db.query('select * from public.caixa_lancamentos'),/permission denied/);
  await user(admin);
  assert.deepEqual(await read(),{configurado:false});
  await receive('recebido',15);
  await db.query('select public.configurar_caixa($1,$2)',[today,5000]);
  assert.equal((await read()).receitas,0,'sem importação histórica');
  await receive('pendente',null);
  assert.equal((await read()).pendente,1500);
  await receive('recebido',15);
  await receive('recebido',15);
  let view=await read();
  assert.equal(view.participacoes,1500);
  assert.equal(view.saldo_disponivel,6500);
  const token=randomUUID();
  const expense=(value)=>scalar("select public.registrar_caixa($1,'despesa','bolas',$2,$3,'Compra real','pix')",[token,value,today]);
  const id=await expense(1200);
  assert.equal(await expense(1200),id);
  await assert.rejects(expense(1400),/outro lançamento/);
  await receive('pendente',null);
  view=await read();
  assert.equal(view.participacoes,0);
  assert.equal(view.despesas,1200);
  assert.equal(view.saldo_disponivel,3800);
  const reverse=()=>scalar("select public.reverter_caixa($1,'Despesa cancelada')",[id]);
  assert.equal(await reverse(),await reverse());
  assert.equal((await read()).saldo_disponivel,5000);
  assert.equal((await read()).lancamentos.length,4);
} finally { await db.close(); }
