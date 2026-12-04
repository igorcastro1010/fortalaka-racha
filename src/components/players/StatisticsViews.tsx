"use client";

import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { getPlayerStatistics, getSeasonRanking, type PlayerStatistics } from "@/lib/matches/repository";
import { PlayerIdentity } from "@/components/players/PlayerIdentity";
import { GitCompareArrows, Trophy } from "lucide-react";
import { DisclosureSummary, AppIcon } from "@/components/ui/AppIcon";
import { EmptyState, LoadingCards } from "@/components/ui/ScreenState";
import { rankingMetric, rankingOptions, sortRanking, type RankingSort } from "@/lib/players/ranking";
import { PlayerJourney } from "./PlayerJourney";
import { VisualShareCard } from "@/components/results/VisualShareCard";
import { rankingVisualCard } from "@/lib/results/visual-card";
import { useViewData } from '@/components/live/useViewData';
import { rankingPeriods, rankingRange, type RankingPeriod } from "@/lib/players/ranking-period";

function useStatistics(playerId?: string) {
  const state = useViewData(`statistics:${playerId ?? 'all'}`, ['statistics', 'ratings', 'profile'], signal => getPlayerStatistics(playerId, signal));
  return { ...state, data: state.data ?? [] };
}

function Metrics({ player }: { player: PlayerStatistics }) {
  return <dl className="grid grid-cols-4 divide-x divide-zinc-100 text-center">{[
    ["Jogos", player.jogos], ["Gols", player.gols], ["Ast", player.assistencias], ["Vit", player.vitorias],
  ].map(([label, value]) => <div key={label} className="px-1"><dd className="text-base font-bold tabular-nums text-zinc-800">{value}</dd><dt className="mt-1 text-xs font-semibold text-zinc-600">{label}</dt></div>)}</dl>;
}

function ReadStatus({ loading, error, reload }: { loading: boolean; error: string; reload: () => void }) {
  return <>{loading && <LoadingCards label="Carregando estatisticas..." />}{error && <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700"><p>{error}</p><button onClick={reload} className="mt-2 min-h-11 font-bold underline">Tentar novamente</button></div>}</>;
}

export function RankingScreen({ sort, onSortChange }: { sort: RankingSort; onSortChange: (sort: RankingSort) => void }) {
  const [period, setPeriod] = useState<RankingPeriod>("all");
  const [offset, setOffset] = useState(0);
  const range = rankingRange(period, offset);
  const rangeKey = range ? `${range.start}:${range.end}` : "all";
  const state = useViewData(`statistics:${rangeKey}`, ['statistics', 'ratings', 'profile'], signal =>
    range ? getSeasonRanking(range.start, range.end, signal) : getPlayerStatistics(undefined, signal));
  const ranking = useMemo(() => sortRanking(state.data ?? [], sort), [state.data, sort]);
  const activeLabel = rankingOptions.find(option => option.id === sort)!.label;
  return <section aria-label="Ranking dos jogadores" className="min-w-0 space-y-2.5"><div className="fk-results-hero rounded-2xl px-3.5 py-3 text-white"><h3 className="flex items-center gap-2 text-lg font-black"><AppIcon icon={Trophy} size={20} className="text-red-500" />Ranking</h3><p className="mt-0.5 text-sm text-zinc-200">{sort === "geral" ? "Classificação por overall — maior nota primeiro" : `${activeLabel} — maior valor primeiro`}</p></div>
    <div className="flex flex-wrap items-end gap-2">
      <label className="grid gap-1 text-xs font-bold text-zinc-700">Período
        <select aria-label="Período" className="min-h-11 rounded-lg border border-zinc-200 bg-white px-2 text-sm" value={period} onChange={event => {
          const next = rankingPeriods.find(option => option.id === event.target.value);
          if (next) { setPeriod(next.id); setOffset(0); }
        }}>
          {rankingPeriods.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
        </select>
      </label>
      {range && <div className="flex flex-1 items-center justify-between gap-2 rounded-lg border border-zinc-200 text-sm">
        <button className="min-h-11 min-w-11 font-bold" aria-label="Período anterior" onClick={() => setOffset(n => n + 1)}>‹</button>
        <span aria-live="polite" className="text-center font-semibold">{range.label}</span>
        <button className="min-h-11 min-w-11 font-bold disabled:opacity-40" aria-label="Próximo período" disabled={offset === 0} onClick={() => setOffset(n => Math.max(0, n - 1))}>›</button>
      </div>}
    </div>
    <div role="group" aria-label="Ordenação do ranking" className="flex w-full min-w-0 gap-2 overflow-x-auto pb-2">
      {rankingOptions.map(option => <button key={option.id} type="button" aria-pressed={sort === option.id} onClick={() => onSortChange(option.id)} className={`fk-press min-h-11 shrink-0 rounded-lg px-3 text-sm font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 ${sort === option.id ? "bg-red-700 text-white" : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"}`}>{option.label}</button>)}
    </div>
    <ReadStatus {...state} />
    <a href="/comparar" className="fk-secondary"><AppIcon icon={GitCompareArrows} size={16} />Comparar jogadores</a>
    {!state.error && !state.loading && !ranking.length && <EmptyState icon={Trophy} title={range ? "Sem dados neste período" : "O ranking começa em campo"} description={range ? "Selecione outro período para consultar a classificação." : "O desempenho dos jogadores aparece aqui depois das partidas."} />}
    {!state.error && !state.loading && ranking.length > 0 && <details className="rounded-xl border border-zinc-200 bg-white px-3">
      <DisclosureSummary className="min-h-11 text-sm font-bold">Compartilhar imagem</DisclosureSummary>
      <VisualShareCard embedded cards={[{ id: `${sort}:${rangeKey}`, label: `Ranking · ${activeLabel}`, data: rankingVisualCard(ranking, sort, activeLabel, range?.label) }]} />
    </details>}
    {!state.error && ranking.length > 0 && <RankingList key={`${sort}:${rangeKey}`} ranking={ranking} sort={sort} />}
  </section>;
}

const rankingPageSize = 10;

function RankingList({ ranking, sort }: { ranking: PlayerStatistics[]; sort: RankingSort }) {
  const [limit, setLimit] = useState(rankingPageSize);
  const listId = useId();
  const list = useRef<HTMLDivElement>(null);
  const counter = useRef<HTMLParagraphElement>(null);
  const focusTarget = useRef<number | "counter" | null>(null);
  const visible = Math.min(limit, ranking.length);

  useLayoutEffect(() => {
    const target = focusTarget.current;
    focusTarget.current = null;
    if (target === "counter") counter.current?.focus();
    else if (target !== null) {
      const row = list.current?.children.item(target);
      if (row instanceof HTMLElement) row.focus();
    }
  }, [visible]);

  function showMore() {
    focusTarget.current = visible;
    setLimit(Math.min(visible + rankingPageSize, ranking.length));
  }

  function showLess() {
    focusTarget.current = "counter";
    setLimit(rankingPageSize);
  }

  return <>
    <p ref={counter} role="status" tabIndex={-1} className="scroll-mt-4 rounded-sm text-xs font-semibold text-zinc-600 outline-offset-2">
      Exibindo {visible} de {ranking.length} {ranking.length === 1 ? "jogador" : "jogadores"}
    </p>
    <div ref={list} id={listId} className="space-y-2.5">
    {ranking.slice(0, visible).map((player, index) => {
      const metric = rankingMetric(player, sort);
      return <article key={player.jogador_id} tabIndex={-1} className={`min-w-0 scroll-m-4 rounded-xl border bg-white px-2.5 pt-2.5 ${index === 0 ? "border-red-300" : "border-zinc-200"} ${index >= rankingPageSize ? "fk-results-pane" : ""}`}>
      <div className="flex items-center gap-2.5"><span className={`flex h-9 w-7 shrink-0 items-center justify-center border-l-2 text-sm font-black tabular-nums ${index === 0 ? "border-red-700 text-red-700" : index < 3 ? "border-zinc-400 text-neutral-950" : "border-transparent text-zinc-500"}`} aria-label={`${index + 1}º lugar${index < 3 ? ", Top 3" : ""}`}>{index + 1}º</span><PlayerIdentity playerId={player.jogador_id} name={player.nome} avatarUrl={player.avatar_url} size="sm" nameTag="h3" className="flex-1 text-sm font-bold" /><span aria-label={metric.value == null ? "Nota media ainda nao disponivel" : sort === "geral" || sort === "nota" ? `Nota media ${metric.value}` : `${metric.value} ${metric.label}`} className={`min-w-20 shrink-0 text-right ${metric.value == null ? "text-zinc-500" : "text-neutral-950"}`}><strong className="block text-2xl font-black tabular-nums">{metric.value ?? "--"}</strong><span className="block whitespace-nowrap text-xs font-semibold text-zinc-600">{metric.label}</span></span></div>
      <details className="mt-1"><DisclosureSummary aria-label={`Estatísticas de ${player.nome}`} className="min-h-11 cursor-pointer content-center text-xs font-semibold text-zinc-600 focus-visible:outline-2 focus-visible:outline-red-700">Estatísticas</DisclosureSummary><div className="pb-2"><Metrics player={player} /></div></details>
      {player.quantidade_avaliacoes === 1 && <p className="mt-2 text-center text-[11px] font-semibold text-zinc-500">Nota oculta ate receber 2 avaliacoes.</p>}
    </article>; })}
    </div>
    {(visible < ranking.length || visible > rankingPageSize) && <div className="flex flex-wrap gap-2">
      {visible < ranking.length && <button type="button" aria-controls={listId} className="fk-primary flex-1" onClick={showMore}>Ver mais</button>}
      {visible > rankingPageSize && <button type="button" aria-controls={listId} className="fk-secondary flex-1" onClick={showLess}>Ver menos</button>}
    </div>}
  </>;
}

export function PlayerStatisticsCard({ playerId, compact = false }: { playerId: string; compact?: boolean }) {
  const state = useStatistics(playerId);
  return <section className={`fk-section min-w-0 bg-white py-4 text-neutral-950 ${compact ? "px-3" : "border-t border-zinc-200"}`}><h3 className={`mb-4 font-bold ${compact ? "text-xs text-zinc-600" : "text-lg"}`}>Estatisticas reais</h3><ReadStatus {...state} />{!state.error && state.data[0] && <><Metrics player={state.data[0]} /><p className="mt-3 text-center text-xs text-zinc-600">Jogos = partidas jogadas, nao rodadas.</p><PlayerJourney playerId={playerId} /></>}</section>;
}
