"use client";

import { useEffect, useRef, useState } from 'react';
import { Check, X } from 'lucide-react';
import { PlayerIdentity } from '@/components/players/PlayerIdentity';
import { useConfirmation } from '@/components/ui/useConfirmation';
import { getAttendance, setAttendance, type Attendance } from '@/lib/rounds/attendance';
import { getRoundPenaltyCharges, type PenaltyCharge } from '@/lib/payments/repository';
import { money, paymentMethodLabel } from '@/lib/payments/summary';
import type { RoundParticipant } from '@/lib/teams/repository';
import { penaltyRpc } from '@/lib/rounds/penalties';

export function RoundAttendance({ roundId, participants }: { roundId: string; participants?: RoundParticipant[] }) {
  const [players, setPlayers] = useState<Attendance[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [charges, setCharges] = useState<Record<string, PenaltyCharge>>({});
  const [pendingPenalties, setPendingPenalties] = useState<Record<string, number>>({});
  const { confirm, confirmationDialog } = useConfirmation();
  useEffect(() => {
    let active = true;
    getAttendance(roundId).then(data => { if (active) setPlayers(data); })
      .catch(() => { if (active) setError('Não foi possível carregar as presenças.'); })
      .finally(() => { if (active) setLoading(false); });
    getRoundPenaltyCharges(roundId).then(data => { if (active) setCharges(data); }).catch(() => { if (active) setError('Não foi possível carregar as cobranças de penalidades.'); });
    void Promise.resolve(penaltyRpc('ler_pendencias_presenca', { p_racha: roundId })).then(({ data, error }) => { if (active) { if (error || !data) setError('Não foi possível carregar as penalidades pendentes.'); else setPendingPenalties(data as Record<string, number>); } }).catch(() => { if (active) setError('Não foi possível carregar as penalidades pendentes.'); });
    return () => { active = false; };
  }, [roundId, retry]);

  function refresh() {
    setLoading(true);
    setError('');
    setMessage('');
    setRetry(value => value + 1);
  }

  async function change(player: Attendance, present: boolean) {
    if (saving.current || player.presente === present) return;
    saving.current = true;
    setBusy(true); setMessage(''); setError('');
    try {
      if (!present && !await confirm({ title: `Registrar falta de ${player.nome}?`, description: `${player.avaliacoes} avaliações enviadas ou recebidas serão invalidadas e arquivadas. A falta não gera nota zero. Pagamentos e placares serão preservados.` })) return;
      await setAttendance(roundId, player, present);
      setPlayers(await getAttendance(roundId));
      setMessage(present ? 'Presença registrada.' : 'Falta registrada.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Não foi possível registrar a presença.'); }
    finally { saving.current = false; setBusy(false); }
  }

  return <section className="mt-2 border-t border-zinc-200 pt-2" aria-label="Presença dos jogadores">
    <div className="flex flex-wrap items-center justify-between gap-x-2">
      <h3 className="text-base font-black">Presença dos jogadores</h3>
      <button type="button" className="fk-press min-h-11 rounded-md px-2 text-sm font-bold underline disabled:opacity-60" disabled={busy || loading} onClick={refresh}>Atualizar presenças</button>
    </div>
    <div aria-busy={loading || busy}>
        {loading ? <p role="status" className="py-3 text-sm">Carregando presenças...</p> : players.map(player => { const participant = participants?.find(item => item.jogadorId === player.id); const charge = participant ? charges[participant.id] : undefined; return <div key={player.id} className="border-b border-zinc-200 py-3">
          <PlayerIdentity playerId={player.id} name={player.nome} avatarUrl={player.avatar_url} size="md" />
          <p className="mt-2 text-sm text-zinc-600">{player.presente === null ? 'Não conferida' : player.presente ? 'Presente' : 'Faltou'}</p>
          {charge && participant && <p className="mt-1 text-xs font-bold text-red-700">{paymentMethodLabel(participant.paymentMethod)} · Participação {money(charge.valor_racha_centavos)} · Penalidades {money(charge.penalidade_centavos)} · Total {money(charge.total_centavos)} · {charge.conflito ? 'revisão necessária' : participant.paymentStatus === 'recebido' ? 'recebido' : 'aceito, pagamento pendente'}</p>}
          {!charge && pendingPenalties[player.id] !== undefined && <p className="mt-1 text-xs font-bold text-red-700">Penalidades pendentes: {money(pendingPenalties[player.id])} · sem aceite nesta rodada</p>}
          <div role="group" aria-label={`Presença de ${player.nome}`} className="mt-2 grid grid-cols-2 gap-2">
            {[true, false].map(present => {
              const label = present ? 'Presente' : 'Faltou';
              const Icon = present ? Check : X;
              return <button key={label} type="button" aria-label={`${label}: ${player.nome}`} aria-pressed={player.presente === present} aria-disabled={busy} onClick={() => void change(player, present)} className={`flex min-h-12 items-center justify-center gap-2 rounded-lg border px-3 text-sm font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 aria-disabled:opacity-60 ${player.presente === present ? 'border-red-700 bg-red-50 text-red-700' : 'border-zinc-300 bg-white text-zinc-700'}`}><Icon size={18} aria-hidden="true" />{label}</button>;
            })}
          </div>
        </div>; })}
        {!loading && !error && players.length === 0 && <p className="py-3 text-sm">Nenhum jogador nesta rodada.</p>}
        {error && <p role="alert" className="py-3 text-sm text-red-700">{error}</p>}
        <p role="status" className={message ? "py-2 text-sm font-semibold text-emerald-800" : "sr-only"}>{message}</p>
    </div>
    {confirmationDialog}
  </section>;
}
