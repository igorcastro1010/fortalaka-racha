import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { adminFixture } from './admin-fixture.mjs';

// Verifica as quatro migrations encadeadas com PGlite.
const { db,admin,player,today,scalar,install,user } = await adminFixture();
try {
  await install('migrations/20261204180000_ranking_temporada','migrations/20261204181000_caixa',
    'migrations/20261204182000_materiais','migrations/20261204183000_relatorio_mensal');
  const month=today.slice(0,7)+'-01';
  const read=()=>scalar('select public.ler_relatorio_mensal($1)',[month]);
  await user(player);
  await assert.rejects(read(),/exclusivo/);
  await assert.rejects(db.query('select public.resumir_mes_fortalaka($1::date,$1::date+1)',[month]),/permission denied/);
  await user(admin);
  const empty=await read();
  assert.equal(empty.atual.financeiro,null);
  assert.equal(empty.atual.esporte.artilheiro,null);
  assert.deepEqual(empty.atual.esporte.destaques,[]);
  assert.equal(empty.atual.esporte.participantes,0);
  await db.query('select public.configurar_caixa($1,10000)',[today]);
  const id=await scalar("select public.cadastrar_material($1,'Coletes','coletes','bom',0,2,'Organizador')",[randomUUID()]);
  await db.query("select public.movimentar_material($1,$2,'compra',3,'bom','Organizador','Compra de coletes',null,3000)",[randomUUID(),id]);
  const report=await read();
  assert.equal(report.atual.administracao.equipamentos_adquiridos,3);
  assert.equal(report.atual.administracao.equipamentos_movimentados,3);
  assert.equal(report.atual.financeiro.saldo_inicial,10000);
  assert.equal(report.atual.financeiro.saldo_final,7000);
  assert.equal(report.atual.financeiro.despesas_por_categoria.coletes,3000);
  assert.equal(report.anterior.financeiro,null);
  assert.equal(report.anterior.administracao.equipamentos_adquiridos,0);
  assert.equal('lancamentos' in report.atual.financeiro,false);
} finally { await db.close(); }
