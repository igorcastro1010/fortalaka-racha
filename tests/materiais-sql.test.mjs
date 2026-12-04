import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { adminFixture } from './admin-fixture.mjs';

// PGlite executa os grants, a integração financeira e os bloqueios reais.
const { db,admin,player,today,scalar,install,user } = await adminFixture();
try {
  await install('migrations/20261204181000_caixa','migrations/20261204182000_materiais');
  const inventory=()=>scalar('select public.ler_materiais(0)');
  await user(player);
  await assert.rejects(inventory(),/exclusivo/);
  await assert.rejects(db.query('select * from public.materiais'),/permission denied/);
  await user(admin);
  assert.deepEqual((await inventory()).itens,[]);
  const key=randomUUID();
  const create=()=>scalar("select public.cadastrar_material($1,'Bola','bolas','bom',2,2,'Responsável')",[key]);
  const id=await create();
  assert.equal(await create(),id);
  const move=(request,type,quantity,expense=null,price=null)=>scalar(
    "select public.movimentar_material($1,$2,$3,$4,'bom','Responsável','Teste de movimento',$5,$6)",[request,id,type,quantity,expense,price]);
  await assert.rejects(move(randomUUID(),'perda',3),/estoque/);
  await assert.rejects(move(randomUUID(),'compra',2,null,1200),/período/);
  await db.query('select public.configurar_caixa($1,0)',[today]);
  const purchase=randomUUID();
  assert.equal(await move(purchase,'compra',2,null,1200),await move(purchase,'compra',2,null,1200));
  const expense=await scalar("select public.registrar_caixa($1,'despesa','bolas',2000,$2,'Outra compra','pix')",[randomUUID(),today]);
  await move(randomUUID(),'compra',1,expense);
  await assert.rejects(move(randomUUID(),'compra',1,expense),/indisponível/);
  await move(randomUUID(),'perda',1);
  const data=await inventory();
  assert.equal(data.itens[0].quantidade,4);
  assert.equal(data.historico.length,4);
  const cash=await scalar('select public.ler_caixa($1::date,$1::date+1)',[today]);
  assert.equal(cash.despesas,3200);
} finally { await db.close(); }
