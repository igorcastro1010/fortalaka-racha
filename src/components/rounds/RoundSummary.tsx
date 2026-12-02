import type { RoundDetails } from "@/lib/rounds/repository";
import type { ReactNode } from "react";
import { LoadingCards, EmptyState } from "@/components/ui/ScreenState";

const labels = {
  aberto: "Rodada aberta",
  lista_fechada: "Lista fechada",
  times_confirmados: "Times confirmados",
  em_andamento: "Racha em andamento",
  finalizado: "RODADA FINALIZADA",
};

export function RoundSummary({ round, compact = false, children }: { round: RoundDetails; compact?: boolean; children?: ReactNode }) {
  const date = round.date ? new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" }).format(new Date(`${round.date}T12:00:00Z`)) : "Data não informada";
  const time = round.time?.slice(0, 5) ?? "Horário não informado";

  if (compact) return <div className="rounded-lg border border-zinc-200 border-l-2 border-l-red-700 bg-white px-3 py-2">
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
      <h3 className="min-w-0 text-base leading-5 font-black break-words">{round.roundName}</h3>
      <p className="text-xs leading-5 font-semibold text-zinc-700">{date} · {time}</p>
    </div>
    {round.address && <p className="text-sm leading-5 break-words text-zinc-600">{round.address}</p>}
    {children}
  </div>;

  return <div className="border-l-2 border-red-700 py-1 pl-3">
    <p className="text-xs font-bold uppercase text-red-700">Rodada atual</p>
    <h3 className="mt-1 break-words text-lg font-black">{round.roundName}</h3>
    <p className="mt-1 text-xs font-bold text-zinc-700">{labels[round.status]}</p>
    <p className="mt-2 text-sm text-zinc-600">{date} · {time}</p>
    {round.address && <p className="mt-1 break-words text-sm text-zinc-600">{round.address}</p>}
  </div>;
}

export function RoundLoadStatus({ loading, error, empty, retry }: { loading: boolean; error: string; empty: boolean; retry: () => void }) {
  if (loading) return <LoadingCards label="Carregando rodada..." />;
  if (error) return <div role="alert" className="rounded-lg bg-red-50 p-4 text-sm font-bold text-red-700"><p>{error}</p><button onClick={retry} className="mt-2 min-h-11 underline">Tentar novamente</button></div>;
  if (empty) return <EmptyState title="O próximo racha vem aí" description="Quando a rodada estiver disponível, os detalhes aparecem aqui. Confira a aba Racha." />;
  return null;
}
