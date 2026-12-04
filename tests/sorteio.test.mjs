import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawTeams, getTeamCount, hasCompleteTeams, summarizeBalance, swapPlayers } from '../src/lib/teams/draw.ts';

for (const [count, sizes] of [[5,[5]],[6,[3,3]],[15,[5,5,5]],[18,[5,5,4,4]],[4,[4]],[8,[4,4]],[10,[5,5]],[13,[5,4,4]],[20,[5,5,5,5]],[23,[5,5,5,4,4]]]) {
  test(`${count} jogadores: equilíbrio, máximo 5, IDs únicos e fotos preservadas`, () => {
    const players=Array.from({length:count},(_,i)=>({id:`p${i}`,name:`Jogador ${i}`,avatarUrl:i===0?'https://example.invalid/foto.png':null}));
    const before=structuredClone(players); const draw=drawTeams(players);
    assert.equal(draw.teams.length,getTeamCount(count));
    assert.deepEqual(draw.teams.map(t=>t.players.length),sizes);
    assert.equal(hasCompleteTeams(draw),true);
    assert.deepEqual(new Set(draw.teams.flatMap(t=>t.players.map(p=>p.id))),new Set(players.map(p=>p.id)));
    assert.deepEqual(players,before);
    assert.equal(draw.teams.flatMap(t=>t.players).find(p=>p.id==='p0').avatarUrl,players[0].avatarUrl);
  });
}
test('troca 1 por 1 preserva foto, IDs e entrada',()=>{
  const draw=drawTeams(Array.from({length:8},(_,i)=>({id:`p${i}`,name:`Jogador ${i}`,avatarUrl:`https://example.invalid/${i}.png`})));const before=structuredClone(draw);
  const a=draw.teams[0].players[0],b=draw.teams[1].players[0];const swapped=swapPlayers(draw,a.id,b.id);
  assert.deepEqual(draw,before);assert.deepEqual(swapped.teams[0].players[0],b);assert.deepEqual(swapped.teams[1].players[0],a);
  assert.equal(hasCompleteTeams(swapped),true);
});
test('rejeita sorteio vazio, duplicatas e composição inválida',()=>{
  assert.throws(()=>drawTeams([]));assert.throws(()=>drawTeams([{id:'a',name:'A'},{id:'a',name:'A'}]));
  assert.equal(hasCompleteTeams({teams:[]}),false);
  assert.equal(hasCompleteTeams({teams:[{id:'t1',number:1,name:'Time',players:Array.from({length:6},(_,i)=>({id:String(i),name:String(i)}))}]}),false);
  const draw=drawTeams(Array.from({length:8},(_,i)=>({id:String(i),name:String(i)})));draw.teams[0].players[0]=draw.teams[1].players[0];
  assert.equal(hasCompleteTeams(draw),false);
});

for (const count of [7, 10, 13, 15, 19, 20]) {
  test(`sorteio por overall preserva elenco e tamanhos com ${count} jogadores`, () => {
    const players = Array.from({ length: count }, (_, i) => ({ id: String(i), name: String(i) }));
    const overalls = new Map(players.slice(0, -1).map((p, i) => [p.id, 20 + i * 4]));
    const draw = drawTeams(players, overalls);
    const summary = summarizeBalance(draw, overalls);
    assert(hasCompleteTeams(draw));
    assert.deepEqual(new Set(draw.teams.flatMap(team => team.players)), new Set(players));
    assert.equal(summary.teams.reduce((n, team) => n + team.unassessed, 0), 1);
    assert(summary.difference <= 5, 'médias próximas em distribuição regular de notas');
    assert.equal(overalls.size, count - 1);
  });
}

test('notas iguais mantêm distribuição aleatória e ausência de notas usa sorteio comum', () => {
  const players = Array.from({ length: 10 }, (_, i) => ({ id: String(i), name: String(i) }));
  const overalls = new Map(players.map(player => [player.id, 80]));
  const arrangements = new Set(Array.from({ length: 12 }, () => {
    const draw = drawTeams(players, overalls);
    assert.equal(summarizeBalance(draw, overalls).difference, 0);
    return draw.teams[0].players.map(player => player.id).sort().join(',');
  }));
  assert(arrangements.size > 1);
  const draw = drawTeams(players, new Map());
  assert(hasCompleteTeams(draw));
  assert.equal(summarizeBalance(draw, new Map()), null);
});
