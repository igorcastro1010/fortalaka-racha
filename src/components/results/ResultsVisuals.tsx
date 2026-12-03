import { CalendarDays, Clock3, Goal, MapPin, RefreshCw, Users } from "lucide-react";
import type { ReactNode } from "react";
import type { RoundDetails } from "@/lib/rounds/repository";
import type { Match } from "@/lib/matches/repository";

export function ResultsNumber({ value }: { value: number | string }) {
  return <span key={value} className="fk-result-value inline-block tabular-nums">{value}</span>;
}

const statusLabels: Partial<Record<string, string>> = {
  aberto: "Aguardando início",
  lista_fechada: "Lista fechada",
  times_confirmados: "Times confirmados",
  em_andamento: "Em andamento",
  finalizado: "Finalizado",
};

export function ResultsRoundCard({ round, status, matches, queue, ready }: {
  round: RoundDetails; status: string; matches: Match[]; queue: number; ready: boolean;
}) {
  const played = matches.filter(match => match.status !== "cancelada");
  const goals = played.reduce((total, match) => total + match.placarA + match.placarB, 0);
  const date = round.date ? new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" }).format(new Date(`${round.date}T12:00:00Z`)) : "Data não informada";
  return <section aria-label="Panorama da rodada" className="fk-results-hero relative isolate overflow-hidden rounded-2xl px-4 py-3 text-white">
    <span className="fk-results-ball" aria-hidden="true"><i /><i /><i /><i /><i /></span>
    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
      <h3 className="min-w-0 break-words text-xl leading-tight font-black">{round.roundName}</h3>
      <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] leading-none font-black ${status === "em_andamento" ? "bg-red-700 text-white" : status === "finalizado" ? "bg-zinc-200 text-zinc-950" : "bg-amber-400 text-zinc-950"}`}>
        <Clock3 size={13} aria-hidden="true" />{statusLabels[status] ?? statusLabels[round.status]}
      </span>
    </div>
    <div className="mt-2 space-y-0.5 text-sm text-zinc-100">
      <p className="flex items-center gap-2"><CalendarDays size={15} className="shrink-0 text-red-500" aria-hidden="true" />{date} · {round.time?.slice(0, 5) ?? "Horário não informado"}</p>
      {round.address && <p className="flex items-start gap-2"><MapPin size={15} className="mt-0.5 shrink-0 text-red-500" aria-hidden="true" /><span className="min-w-0 break-words">{round.address}</span></p>}
    </div>
    <dl className="mt-2.5 grid grid-cols-3 divide-x divide-white/25 border-t border-white/15 pt-2 text-center">
      {[
        { icon: Goal, label: "Partidas", value: played.length },
        { icon: GoalBall, label: "Gols", value: goals },
        { icon: Users, label: status === "finalizado" ? "Fila final" : "Na fila", value: queue },
      ].map(({ icon: Icon, label, value }) => <div key={label} className="flex min-w-0 flex-col items-center leading-tight">
        <Icon size={17} className="mb-0.5 text-red-500" aria-hidden="true" />
        <dt className="order-last text-xs text-zinc-200">{label}</dt>
        <dd className="text-base font-black"><ResultsNumber value={ready ? value : "—"} /></dd>
      </div>)}
    </dl>
  </section>;
}

function GoalBall({ size, className }: { size: number; className: string }) {
  return <span aria-hidden="true" className={`fk-results-goal ${className}`} style={{ width: size, height: size }} />;
}

export function ResultsRefresh({ loading, disabled, onClick }: { loading: boolean; disabled?: boolean; onClick: () => void }) {
  return <button type="button" className="fk-secondary min-w-0 px-2 text-sm" disabled={disabled || loading} aria-busy={loading} onClick={onClick}>
    <RefreshCw size={16} aria-hidden="true" className={loading ? "shrink-0 motion-safe:animate-spin" : "shrink-0"} />
    {loading ? "Atualizando…" : "Atualizar"}
  </button>;
}

export function ResultsEmpty({ children, actions, title = "Nenhuma partida começou ainda" }: {
  children: ReactNode; actions?: ReactNode; title?: string;
}) {
  return <section className="fk-results-pane rounded-2xl border border-zinc-200 bg-white p-3.5 text-center shadow-sm">
    <span className="fk-results-whistle" aria-hidden="true"><i /><i /><i /><b /><b /><b /></span>
    <h3 className="text-lg leading-tight font-black tracking-tight">{title}</h3>
    <p className="mx-auto mt-1.5 max-w-[32ch] text-sm leading-snug text-zinc-700">{children}</p>
    {actions && <div className="fk-results-empty-actions mt-4 grid grid-cols-2 gap-2">{actions}</div>}
  </section>;
}
