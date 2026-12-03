"use client";

import { logError } from "@/lib/logger";
import { useEffect, useMemo, useRef, useState } from "react";
import { createMatch, createNextMatch, getRoundMatches, saveMatch, type Match, type MatchesState } from "@/lib/matches/repository";
import { Activity as ActivityIcon, ChartNoAxesCombined, History, Users } from "lucide-react";
import { DisclosureSummary } from "@/components/ui/AppIcon";
import { LoadingCards } from "@/components/ui/ScreenState";
import { PlayerIdentity } from "@/components/players/PlayerIdentity";
import { PostRoundSummary } from "@/components/results/PostRoundSummary";
import { RoundHistory } from "@/components/results/RoundHistory";
import { ViewTabs } from "@/components/ui/ViewTabs";
import { useConfirmation } from "@/components/ui/useConfirmation";
import { useLiveRefresh } from '@/components/live/useLiveRefresh';
import { readMatchesView } from '@/lib/live/reads';
import { LiveMatchScoring } from './LiveMatchScoring';
import { ResultsEmpty, ResultsNumber, ResultsRefresh, ResultsRoundCard } from "@/components/results/ResultsVisuals";
import type { RoundDetails } from "@/lib/rounds/repository";

const button = "fk-secondary min-h-11 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-bold disabled:opacity-50";

export function MatchesPanel({ round, roundId, organizer, roundStatus, roundDate = null, onOpenTeams, onFinalizedCountChange, onRoundStarted, onHistoryViewChange, onEditingChange, showRoundHistory = true, initialView = "auto" }: {
  round?: RoundDetails;
  onOpenTeams?: () => void;
  roundId: string;
  organizer: boolean;
  roundStatus: string;
  roundDate?: string | null;
  onRoundStarted?: (roundId: string) => void;
  onFinalizedCountChange?: (roundId: string, count: number | null) => void;
  onHistoryViewChange?: (history: boolean) => void;
  onEditingChange?: (editing: boolean) => void;
  showRoundHistory?: boolean;
  initialView?: "auto" | "live" | "history" | "summary";
}) {
  const [state, setState] = useState<MatchesState>({ times: [], partidas: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const saving = useRef(false);
  const readSequence = useRef(0);
  const { confirm, confirmationDialog } = useConfirmation();
  const [teamA, setTeamA] = useState("");
  const [teamB, setTeamB] = useState("");
  const [draft, setDraft] = useState<Match | null>(null);
  const [penaltyWinner, setPenaltyWinner] = useState("");
  const [coveragePending, setCoveragePending] = useState(false);
  useEffect(() => { onEditingChange?.(Boolean(draft) || busy); }, [draft, busy, onEditingChange]);
  useLiveRefresh(async (isCurrent, signal) => {
    const request = ++readSequence.current;
    const data = await readMatchesView(roundId, signal);
    if (isCurrent() && request === readSequence.current) { setState(data); setError(''); }
  }, !loading && !busy && !draft, `${roundId}:${roundStatus}`, ['matches'], () => setError('Não foi possível atualizar as partidas. Tente novamente.'));
  const [goalLimitTeam, setGoalLimitTeam] = useState<string | null>(null);
  const [view, setView] = useState<"auto" | "live" | "history" | "summary">(initialView);
  const [historyDetailOpen, setHistoryDetailOpen] = useState(false);
  const [historyMatchesExpanded, setHistoryMatchesExpanded] = useState(initialView === "history");
  const [historicalEdit, setHistoricalEdit] = useState<{ id: string; date: string | null } | null>(null);
  const goalDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (goalLimitTeam) goalDialog.current?.showModal();
    else goalDialog.current?.close();
  }, [goalLimitTeam]);
  const currentStatus = state.roundStatus ?? roundStatus;
  const activeView = view === "auto" ? currentStatus === "finalizado" ? "summary" : "live" : view;
  const canCreate = organizer && ["times_confirmados", "em_andamento"].includes(currentStatus);
  const currentMatch = state.partidas.find(match => match.id === state.fila?.currentMatchId) ?? state.partidas.find(match => match.status === "aberta");
  const teamName = (id: string) => state.times.find(team => team.id === id)?.nome ?? "Time";
  const waiting = state.fila?.order.filter(id => !currentMatch || (id !== currentMatch.timeAId && id !== currentMatch.timeBId)) ?? [];
  const decidingTie = Boolean(draft && draft.status === "aberta" && draft.placarA === draft.placarB);
  const needsPenalties = decidingTie && waiting.length === 1;

  useEffect(() => {
    let active = true;
    const request = ++readSequence.current;
    const controller = new AbortController();
    readMatchesView(roundId, controller.signal).then(data => {
      if (active && request === readSequence.current) { setState(data); setError(""); }
    }).catch(e => {
      if (!active || controller.signal.aborted) return;
      logError("Falha ao carregar partidas", e);
      if (active && request === readSequence.current) setError("Não foi possível carregar as partidas. Tente novamente.");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; controller.abort(); };
  }, [roundId, roundStatus]);

  useEffect(() => {
    onFinalizedCountChange?.(roundId, loading || busy || error ? null : state.partidas.filter(match => match.status === "finalizada").length);
  }, [roundId, state.partidas, loading, busy, error, onFinalizedCountChange]);

  const selectedTeamNames = useMemo(() => ({
    a: state.times.find(team => team.id === teamA)?.nome ?? "Time A",
    b: state.times.find(team => team.id === teamB)?.nome ?? "Time B",
  }), [state.times, teamA, teamB]);

  async function refreshMatches() {
    if (busy || draft) return;
    ++readSequence.current;
    setBusy(true); setRefreshing(true); setError("");
    try { setState(await getRoundMatches(roundId)); }
    catch (e) { logError("Falha ao atualizar partidas", e); setError("Não foi possível atualizar as partidas. Tente novamente."); }
    finally { setRefreshing(false); setBusy(false); }
  }

  async function create(next = false) {
    if (!canCreate || busy) return;
    ++readSequence.current;
    if (!next && teamA === teamB) {
      setError("Escolha dois times diferentes.");
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const id = next && state.fila ? await createNextMatch(roundId, state.fila.version) : await createMatch(roundId, teamA, teamB);
      const data = await getRoundMatches(roundId);
      setState(data);
      if (data.roundStatus === "em_andamento") onRoundStarted?.(roundId);
      setDraft(data.partidas.find(match => match.id === id) ?? null);
      setPenaltyWinner("");
      setView("live");
      setTeamA("");
      setTeamB("");
      setMessage("Partida criada com os jogadores dos times confirmados.");
    } catch (e) {
      logError("Falha ao criar partida", e);
      setError("Não foi possível criar a partida. Atualize e tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  async function save(status: Match["status"], confirmed = false) {
    if (!draft || !organizer || busy || saving.current) return;
    if (status === "finalizada" && coveragePending) {
      setGoalLimitTeam(null);
      setError("Escolha o substituto para este confronto antes de finalizar.");
      return;
    }
    if (![draft.placarA, draft.placarB].every(n => Number.isSafeInteger(n) && n >= 0)) {
      setError("Informe placares inteiros maiores ou iguais a zero.");
      return;
    }

    if (status === "finalizada" && needsPenalties && !penaltyWinner) {
      setGoalLimitTeam(null);
      setError("Disputem os pênaltis alternados e selecione o time vencedor para finalizar.");
      return;
    }
    const tieDescription = waiting.length >= 2 ? "Empate: saem os dois times e entram os próximos dois da fila. Confirmar?"
      : waiting.length === 1 ? "O vencedor dos pênaltis permanece; o próximo time da fila entra. O placar continua empatado."
      : "Empate sem times aguardando: os dois permanecem, sem pênaltis.";
    const resultSummary = `${draft.timeA} ${draft.placarA} × ${draft.placarB} ${draft.timeB}. Gols individuais: ${sumGoals(draft, draft.timeAId)} e ${sumGoals(draft, draft.timeBId)}. `;
    if ((!confirmed || decidingTie) && status === "finalizada" && draft.status !== "finalizada" && !await confirm({ title: "Finalizar partida?", description: resultSummary + (decidingTie ? tieDescription : "Depois de finalizada, as estatísticas entrarão no ranking.") })) {
      return;
    }
    if (status === "cancelada" && !await confirm({ title: "Cancelar partida?", description: "Esta partida deixará de contar nas estatísticas." })) return;

    saving.current = true;
    ++readSequence.current;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await saveMatch(draft, status, status === "finalizada" && needsPenalties ? penaltyWinner : null);
      setState(await getRoundMatches(roundId));
      setDraft(null);
      setGoalLimitTeam(null);
      if (status !== "aberta" && !(status === "finalizada" && draft.status === "aberta")) { setView("history"); setHistoryMatchesExpanded(true); onHistoryViewChange?.(true); }
      setMessage(result.aviso ? `Partida salva. ${result.aviso}` : status === "finalizada" ? "Partida finalizada. Estatisticas atualizadas." : "Partida salva.");
    } catch (e) {
      logError("Falha ao salvar partida", e);
      setError("Não foi possível salvar a partida. Seus lançamentos foram mantidos para tentar novamente.");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  async function editMatch(match: Match) {
    if (match.status === "finalizada" && !await confirm({ title: "Editar resultado?", description: "Alterar uma partida finalizada pode modificar o ranking." })) {
      return;
    }
    ++readSequence.current;
    setDraft(structuredClone(match));
    setPenaltyWinner("");
    setView("live");
    setError("");
    setMessage("");
  }

  const emptyLive = activeView === "live" && !loading && !error && !state.partidas.length;
  const refresh = <ResultsRefresh loading={refreshing} disabled={busy || loading} onClick={() => void refreshMatches()} />;
  const teamsReady = currentStatus === "times_confirmados" || currentStatus === "em_andamento";
  return <>
    {confirmationDialog}
    {round && !historicalEdit && activeView !== "history" && <ResultsRoundCard round={round}
      status={state.roundStatus ?? round.status} matches={state.partidas} queue={waiting.length} ready={!loading && !error} />}
    {!historicalEdit && <ViewTabs className="fk-results-tabs" label="Visão das partidas" value={activeView} onChange={next => { setView(next); onHistoryViewChange?.(next === "history"); }} items={[{ id: "live", label: "Ao vivo", icon: ActivityIcon }, { id: "history", label: "Histórico", icon: History }, { id: "summary", label: "Resumo", icon: ChartNoAxesCombined }]} />}
    {historicalEdit ? <>
      <button className={button} onClick={() => { setHistoricalEdit(null); setHistoryDetailOpen(false); }}>Voltar às rodadas</button>
      <MatchesPanel key={historicalEdit.id} roundId={historicalEdit.id} roundDate={historicalEdit.date} organizer={organizer} roundStatus="finalizado" showRoundHistory={false} initialView="history" />
    </> : showRoundHistory && <div hidden={activeView !== "history"} className="fk-results-pane"><RoundHistory active={activeView === "history"} onDetailChange={setHistoryDetailOpen} onEditRound={organizer ? (id, date) => setHistoricalEdit({ id, date }) : undefined} /></div>}
    <section hidden={Boolean(historicalEdit) || (activeView === "history" && historyDetailOpen)} className="flex flex-col gap-2.5" aria-label="Partidas da rodada">

    {loading && <LoadingCards label="Carregando partidas..." />}
    {error && <div role="alert" className="space-y-2 rounded-lg bg-red-50 p-3 text-sm text-red-700"><p>{error}</p>{!draft && refresh}</div>}
    {message && <p role="status" className="border-l-2 border-red-600 py-2 pl-3 text-sm text-zinc-800">{message}</p>}
    {activeView === "live" && !draft && (state.fila || currentMatch) && (["times_confirmados", "em_andamento", "finalizado"].includes(currentStatus)) && !loading && !error && <div className="fk-results-pane space-y-2.5 rounded-2xl bg-neutral-950 p-3.5 text-white">
      <p className="text-xs font-black uppercase text-red-400">{currentMatch ? "EM CAMPO" : currentStatus === "finalizado" ? "FILA PRESERVADA" : "PRÓXIMA PARTIDA"}</p>
      {currentMatch ? <>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center">
          <div className="min-w-0"><p className="break-words text-xs font-bold text-zinc-300">{currentMatch.timeA}</p><p className="text-5xl font-black tabular-nums" aria-live="polite"><ResultsNumber value={currentMatch.placarA} /></p></div>
          <span className="text-lg font-bold text-zinc-500">×</span>
          <div className="min-w-0"><p className="break-words text-xs font-bold text-zinc-300">{currentMatch.timeB}</p><p className="text-5xl font-black tabular-nums" aria-live="polite"><ResultsNumber value={currentMatch.placarB} /></p></div>
        </div>
        {organizer && <button disabled={busy} onClick={() => editMatch(currentMatch)} className="min-h-12 w-full rounded-lg bg-red-600 px-3 text-xs font-black disabled:opacity-50">LANÇAR PLACAR E EVENTOS</button>}
      </> : <p className="break-words text-center text-lg font-black">{state.fila?.order.slice(0, 2).map(teamName).join(" x ") || "Confirme os times"}</p>}
      {(currentMatch ? waiting : waiting.slice(2)).length > 0 && <div className="border-t border-white/15 pt-3">
        <p className="text-xs font-black uppercase text-zinc-300">Próximos</p>
        <ol className="mt-2 divide-y divide-white/15">{(currentMatch ? waiting : waiting.slice(2)).map((id, index) => <li key={id} className="flex items-center gap-3 py-3">
          <span className="w-5 shrink-0 text-xs font-black text-zinc-300">{index + 1}</span><span className="min-w-0 flex-1 break-words text-sm font-bold">{teamName(id)}</span><span className="text-xs font-semibold text-zinc-300">{index === 0 ? "Próximo" : "Na fila"}</span>
        </li>)}</ol>
      </div>}
      {!currentMatch && canCreate && state.fila && <button disabled={busy || state.fila.order.length < 2} onClick={() => create(true)} className="min-h-12 w-full rounded-lg bg-red-600 px-3 text-xs font-black disabled:opacity-50">{state.partidas.length ? "INICIAR PRÓXIMA PARTIDA" : "INICIAR PRIMEIRA PARTIDA"}</button>}
    </div>}
    <dialog ref={goalDialog} aria-labelledby="goal-limit-title" onCancel={event => { event.preventDefault(); if (!busy) setGoalLimitTeam(null); }} className="fk-sheet fixed inset-x-0 bottom-0 top-auto m-auto w-full max-w-[430px] rounded-t-lg bg-white p-5 shadow-2xl backdrop:bg-black/50 sm:inset-0 sm:w-[calc(100%-32px)] sm:max-w-sm sm:rounded-lg">
      <h3 id="goal-limit-title" className="text-xl font-black">{goalLimitTeam} atingiu 2 gols.</h3><p className="mt-3 text-sm text-zinc-600">Finalizar partida?</p>
      <div className="mt-4 grid grid-cols-2 gap-2"><button disabled={busy} onClick={() => setGoalLimitTeam(null)} className={button}>CONTINUAR</button><button disabled={busy || coveragePending} onClick={() => save("finalizada", true)} className="min-h-12 rounded-lg bg-red-600 text-xs font-black text-white disabled:opacity-50">FINALIZAR</button></div>
      {coveragePending && <p className="mt-3 text-sm font-bold text-red-700">Escolha o substituto para este confronto antes de finalizar.</p>}
      {error && <p role="alert" className="mt-3 text-sm font-bold text-red-700">{error}</p>}
    </dialog>

    {!draft && !error && !emptyLive && activeView !== "history" && <div className="order-4 grid">{refresh}</div>}

    {activeView === "live" && canCreate && !currentMatch && !draft && !loading && state.times.length >= 2 && <details className="order-3 border-y border-zinc-200 py-2">
      <DisclosureSummary className="min-h-11 cursor-pointer content-center text-center text-xs font-black">ESCOLHER CONFRONTO MANUALMENTE</DisclosureSummary>
      <div className="mt-3 grid gap-2">
        {[{ label: "Time A", value: teamA, change: setTeamA }, { label: "Time B", value: teamB, change: setTeamB }].map(item => <label key={item.label} className="text-xs font-bold">{item.label}
          <select value={item.value} onChange={event => item.change(event.target.value)} disabled={busy} className="fk-field mt-1 h-11 w-full rounded-lg border border-zinc-200 bg-white px-2">
            <option value="">Selecionar time</option>
            {state.times.map(team => <option key={team.id} value={team.id}>{team.nome}</option>)}
          </select>
        </label>)}
        <p className="text-center text-xs font-bold text-zinc-600">{selectedTeamNames.a} x {selectedTeamNames.b}</p>
        <button className="fk-primary min-h-11 rounded-lg bg-red-600 px-3 text-xs font-bold text-white disabled:opacity-50" disabled={busy || !teamA || !teamB || teamA === teamB} onClick={() => create()}>Criar partida</button>
      </div>
    </details>}

    {emptyLive && <ResultsEmpty title={currentStatus === "finalizado" ? "Nenhuma partida registrada" : undefined} actions={<>
      {onOpenTeams && <button type="button" className="fk-primary min-w-0 px-2 text-sm" onClick={onOpenTeams}><Users size={16} className="shrink-0" aria-hidden="true" />Ver times</button>}
      {refresh}
    </>}>{currentStatus === "finalizado" ? "A rodada foi encerrada sem partidas." : <>
      {organizer && !teamsReady && <span className="block">Confirme os times para iniciar o racha.</span>}
      Assim que a primeira partida começar, os resultados aparecerão aqui.
    </>}</ResultsEmpty>}
    {activeView === "summary" && currentStatus !== "finalizado" && !loading && !error && <ResultsEmpty title="Resumo após o apito final">O resumo estará disponível quando o racha for finalizado.</ResultsEmpty>}
    {currentStatus === "finalizado" && !loading && !error && !busy && !draft && <div hidden={activeView !== "summary"} className="fk-results-pane"><PostRoundSummary roundId={roundId} date={roundDate} matches={state.partidas} showHeader={!round} /></div>}
    {organizer && currentStatus === "finalizado" && activeView === "summary" && <button className={button} onClick={() => { setView("history"); setHistoryMatchesExpanded(true); onHistoryViewChange?.(true); }}>Editar resultados da rodada</button>}

    {activeView === "history" && state.partidas.some(match => match.status !== "aberta") && <details open={historyMatchesExpanded} onToggle={event => setHistoryMatchesExpanded(event.currentTarget.open)} className="order-2 border-t border-zinc-200"><DisclosureSummary className="min-h-12 cursor-pointer content-center text-sm font-bold">Partidas da rodada atual</DisclosureSummary>{state.partidas.map((match, index) => match.status !== "aberta" && <article key={match.id} className="border-b border-zinc-200 py-4">
      <p className="text-xs font-black uppercase text-zinc-600">Partida {index + 1}</p>
      <div className="mt-1 flex items-center justify-between gap-2 text-center">
        <p className="min-w-0 flex-1 break-words text-sm font-black">{match.timeA}</p>
        <p className="shrink-0 text-xl font-black tabular-nums">{match.placarA} x {match.placarB}</p>
        <p className="min-w-0 flex-1 break-words text-sm font-black">{match.timeB}</p>
      </div>
      <p className="mt-2 text-center text-xs font-bold uppercase text-zinc-600">{statusLabel(match.status)}</p>
      {match.status === "finalizada" && <p className="mt-1 text-center text-xs font-semibold">{match.placarA === match.placarB ? "Empate" : `Vencedor: ${match.placarA > match.placarB ? match.timeA : match.timeB}`}</p>}
      {match.finalizadaAt && <p className="mt-1 text-center text-xs font-semibold text-zinc-600">Finalizada em {formatDateTime(match.finalizadaAt)}</p>}
      <details className="mt-2 text-xs">
        <DisclosureSummary className="min-h-11 cursor-pointer py-2 font-semibold">Participantes e eventos</DisclosureSummary>
        {match.jogadores.map(player => <div key={player.jogador_id} className="border-t border-zinc-100 py-2"><PlayerIdentity playerId={player.jogador_id} name={player.nome} avatarUrl={player.avatar_url} size="sm" className="font-semibold" /><p className="mt-1">{player.participou ? `${player.gols} gols / ${player.assistencias} assistencias` : "Nao participou"}</p></div>)}
      </details>
      {organizer && <button disabled={busy} onClick={() => editMatch(match)} className={`${button} mt-2 w-full`}>{match.status === "finalizada" ? "Editar resultado" : "Editar partida"}</button>}
    </article>)}</details>}

    {activeView === "live" && organizer && draft && <LiveMatchScoring key={draft.id} match={draft} roundId={roundId} disabled={busy} roundClosed={currentStatus === "finalizado"} penaltyRequired={needsPenalties} penaltyWinner={penaltyWinner} coveragePending={coveragePending} onCoveragePending={setCoveragePending} onPenaltyWinner={setPenaltyWinner} onSaved={data => { setState(data); setDraft(data.partidas.find(item => item.id === draft.id && item.status === draft.status) ?? null); setError(""); }} onFinish={() => void save("finalizada")} onClose={() => { setDraft(null); setCoveragePending(false); if (draft.status !== "aberta") { setView("history"); setHistoryMatchesExpanded(true); } }} onCancel={() => void save("cancelada")} onGoalLimit={setGoalLimitTeam} />}
  </section></>;
}

function sumGoals(match: Match, teamId: string) {
  return match.jogadores.filter(player => player.time_id === teamId && player.participou).reduce((total, player) => total + player.gols, 0);
}

function statusLabel(status: Match["status"]) {
  return {
    aberta: "Em andamento",
    finalizada: "Finalizada",
    cancelada: "Cancelada",
  }[status];
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(value));
}
