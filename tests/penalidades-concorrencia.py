"""Ensaios em PostgreSQL isolado: python tests/penalidades-concorrencia.py <container>."""
import concurrent.futures
import json
import subprocess
import sys
import uuid

container = sys.argv[1]
admin, player, old, current = [str(uuid.uuid4()) for _ in range(4)]


def sql(statement, user=None, check=True):
    prefix = f"select set_config('request.jwt.claim.sub','{user}',false); set role authenticated;" if user else ''
    return subprocess.run(
        ['docker', 'exec', '-i', container, 'psql', '-X', '-qAt', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1'],
        input=prefix + statement, text=True, capture_output=True, check=check,
    )


def scalar(statement):
    return sql(statement).stdout.strip().splitlines()[-1]


def parallel(statement, user):
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        return list(pool.map(lambda _: sql(statement, user, False), range(2)))


sql(f"""
insert into auth.users values ('{admin}','admin@example.invalid','{{"name":"Admin"}}'),
 ('{player}','player@example.invalid','{{"name":"Jogador"}}');
update public.profiles set role='organizador' where id='{admin}';
select set_config('request.jwt.claim.sub','{admin}',false);
insert into public.rachas(id,nome,data) values ('{old}','Anterior','2026-01-01'),('{current}','Atual','2026-02-01');
insert into public.racha_participantes(racha_id,jogador_id,nome,tipo,status,forma_pagamento)
 values('{old}','{player}','Jogador','linha','confirmado','pix');
select public.registrar_presenca('{old}','{player}',false,0);
""")

proposal = json.loads(sql(f"select public.consultar_penalidades_inscricao('{current}');", player).stdout.strip().splitlines()[-1])
items = json.dumps(proposal['penalidades'])
call = f"select public.aceitar_penalidades_e_inscrever('{current}','pix',true,{proposal['total_centavos']},'{items}'::jsonb);"
results = parallel(call, player)
assert any(x.returncode == 0 for x in results), [x.stderr for x in results]
assert scalar(f"select count(*) from public.racha_participantes where racha_id='{current}' and jogador_id='{player}' and status='confirmado'") == '1'
count = int(scalar(f"select count(*) from public.aceites_penalidade where racha_id='{current}' and jogador_id='{player}'"))
assert count == 1, f'aceites simultâneos geraram {count} registros'
print('PASS inscrição e aceite simultâneos')
assert scalar(f"select count(*) from public.notifications where recipient_id='{admin}' and round_id='{current}' and event_key like '%:penalidade_tentativa:{player}'") == '1'
assert scalar(f"select count(*) from public.notifications where recipient_id='{admin}' and round_id='{current}' and event_key like '%:penalidade_aceite:{player}'") == '1'
participant = scalar(f"select id from public.racha_participantes where racha_id='{current}' and jogador_id='{player}'")
results = parallel(f"select public.atualizar_pagamento('{participant}','recebido',18);", admin)
assert any(x.returncode == 0 for x in results), [x.stderr for x in results]
assert scalar(f"select count(*) from public.quitacoes_penalidade where participante_id='{participant}' and ativo") == '1'
assert scalar(f"select count(*) from public.penalidades_ausencia where jogador_id='{player}' and status='quitada'") == '1'
sql(f"select public.atualizar_pagamento('{participant}','pendente',18);", admin)
assert scalar(f"select count(*) from public.penalidades_ausencia where jogador_id='{player}' and status='pendente'") == '1'
print('PASS notificações únicas, confirmações simultâneas e reversão')
other = str(uuid.uuid4())
sql(f"insert into public.rachas(id,nome,data) values('{other}','Outra','2026-03-01');")
sql(f"select public.aceitar_penalidades_e_inscrever('{other}','dinheiro',true,{proposal['total_centavos']},'{items}'::jsonb);", player)
other_participant = scalar(f"select id from public.racha_participantes where racha_id='{other}' and jogador_id='{player}'")
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
    attempts = list(pool.map(lambda p: sql(f"select public.atualizar_pagamento('{p}','recebido',18);", admin, False), [participant, other_participant]))
assert sum(x.returncode == 0 for x in attempts) == 1, [x.stderr for x in attempts]
assert scalar(f"select count(*) from public.quitacoes_penalidade q join public.racha_participantes rp on rp.id=q.participante_id where rp.jogador_id='{player}' and q.ativo") == '1'
winner = participant if attempts[0].returncode == 0 else other_participant
sql(f"select public.atualizar_pagamento('{winner}','pendente',18);", admin)
penalty = proposal['penalidades'][0]
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
    attempts = list(pool.map(lambda s: sql(s, admin, False), [
        f"select public.isentar_penalidade('{penalty}','Teste concorrente');",
        f"select public.atualizar_pagamento('{participant}','recebido',18);",
    ]))
assert sum(x.returncode == 0 for x in attempts) == 1, [x.stderr for x in attempts]
status = scalar(f"select status from public.penalidades_ausencia where id='{penalty}'")
assert status in ('isenta', 'quitada'), status
print('PASS cobrança em rodadas distintas e isenção concorrente com pagamento')

# Revisão simultânea de participante existente não reabre a lista nem duplica aceite.
player2, absent2, round2 = [str(uuid.uuid4()) for _ in range(3)]
sql(f"""
insert into auth.users values ('{player2}','outro@example.invalid','{{"name":"Outro"}}');
select set_config('request.jwt.claim.sub','{admin}',false);
insert into public.rachas(id,nome,data) values ('{absent2}','Falta','2026-01-01'),('{round2}','Fechada','2026-02-01');
insert into public.racha_participantes(racha_id,jogador_id,nome,tipo,status,forma_pagamento)
 values('{absent2}','{player2}','Outro','linha','confirmado','pix');
select public.registrar_presenca('{absent2}','{player2}',false,0);
""")
proposal2 = json.loads(sql(f"select public.consultar_penalidades_inscricao('{round2}');", player2).stdout.strip().splitlines()[-1])
ids2 = json.dumps(proposal2['penalidades'])
sql(f"select public.aceitar_penalidades_e_inscrever('{round2}','pix',true,1800,'{ids2}'::jsonb);", player2)
sql(f"select public.isentar_penalidade('{proposal2['penalidades'][0]}','Teste isolado');", admin)
sql(f"select set_config('request.jwt.claim.sub','{admin}',false); update public.rachas set estado='lista_fechada' where id='{round2}';")
before = int(scalar(f"select count(*) from public.aceites_penalidade where racha_id='{round2}' and jogador_id='{player2}'"))
results = parallel(f"select public.aceitar_revisao_financeira('{round2}',true,1500,'[]'::jsonb);", player2)
assert all(x.returncode == 0 for x in results), [x.stderr for x in results]
assert int(scalar(f"select count(*) from public.aceites_penalidade where racha_id='{round2}' and jogador_id='{player2}'")) == before + 1
assert scalar(f"select estado from public.rachas where id='{round2}'") == 'lista_fechada'
print('PASS revisão simultânea com lista fechada e isenção total')
