"use client";
import Link from 'next/link';
import { ArrowLeft, CalendarDays } from 'lucide-react';
import { AppIcon } from "@/components/ui/AppIcon";
import { useEffect, useState } from 'react';
import { getHistoricalRound, type HistoricalRound } from '@/lib/results/round-history';
import { PostRoundSummary } from '@/components/results/PostRoundSummary';

export function NotificationRound({ roundId }: { roundId: string }) {
  const [data, setData] = useState<HistoricalRound | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    getHistoricalRound(roundId).then(result => { if (active) { setData(result); setError(''); } })
      .catch(() => { if (active) setError('Esta rodada não está disponível no histórico. Volte ao app para consultar a rodada atual.'); });
    return () => { active = false; };
  }, [roundId, attempt]);
  return <section className="space-y-4"><Link href="/notificacoes" className="fk-secondary"><AppIcon icon={ArrowLeft} size={16} />Voltar aos avisos</Link><h1 className="flex items-center gap-3 text-3xl font-black"><span className="fk-heading-icon"><AppIcon icon={CalendarDays} size={24} /></span>Rodada do aviso</h1>{!data && !error && <p role="status">Carregando rodada...</p>}{error && <div role="alert"><p>{error}</p><button className="fk-secondary mt-3" onClick={() => setAttempt(n => n + 1)}>Tentar novamente</button></div>}{data && <PostRoundSummary roundId={roundId} date={data.round.data} matches={data.matches} historical participants={data.participants} />}</section>;
}
