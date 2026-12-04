"use client";

import { logError } from "@/lib/logger";
import { SlidersHorizontal, Users } from "lucide-react";
import { AppIcon, ScreenTitle, SuccessFeedback } from "@/components/ui/AppIcon";
import { useEffect, useState } from "react";
import { EmptyState, LoadingCards } from "@/components/ui/ScreenState";
import { ViewTabs } from "@/components/ui/ViewTabs";
import { useConfirmation } from "@/components/ui/useConfirmation";
import { isOrganizer, type Profile } from "@/lib/auth/roles";
import { checkRoundTeamsState, confirmRoundDraw, fetchRoundTeamsState, fetchRoundTeamsView, saveRoundDraw } from "@/lib/teams/browser-operations";
import { useLiveRefresh } from '@/components/live/useLiveRefresh';
import { drawTeams, getTeamCount, hasCompleteTeams, summarizeBalance, swapPlayers, type DrawMode, type OverallByPlayer, type TeamDraw, type TeamPlayer } from "@/lib/teams/draw";
import { getPlayerStatistics } from "@/lib/matches/repository";
import { validOverall } from "@/lib/players/ranking";
import type { RoundTeamsState } from "@/lib/teams/repository";
import { RoundStatusBadge } from "./RoundStatusBadge";
import { TeamDrawControls } from "./TeamDrawControls";
import { TeamCard } from "./TeamCard";

type TeamsScreenProps = {
  profile: Profile;
};

export function TeamsScreen({ profile }: TeamsScreenProps) {
  const organizer = isOrganizer(profile) && profile.active;
  const [view, setView] = useState<"times" | "ajustes">("times");
  const [roundState, setRoundState] = useState<RoundTeamsState | null>(null);
  const [draw, setDraw] = useState<TeamDraw | null>(null);
  const [drawMode, setDrawMode] = useState<DrawMode>("random");
  const [scoreSnapshot, setScoreSnapshot] = useState<{ roundId: string; scores: OverallByPlayer } | null>(null);
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [adjustMode, setAdjustMode] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isDrawing, setIsDrawing] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const { confirm, confirmationDialog } = useConfirmation();
  useLiveRefresh(async (isCurrent, signal) => {
    const state = await fetchRoundTeamsView(signal);
    if (isCurrent()) {
      setRoundState(state);
      setDraw(state?.teams.length ? { teams: state.teams } : null);
      setError('');
    }
  }, !isLoading && !isSaving && !adjustMode && !selectedPlayerId, undefined, ['round', 'teams', 'profile'], () => setError('Não foi possível atualizar os times. Tente novamente.'));

  useEffect(() => {
    let isMounted = true;
    const controller = new AbortController();

    async function loadTeams() {
      setIsLoading(true);
      setError("");

      try {
        const state = await fetchRoundTeamsView(controller.signal);

        if (!isMounted) {
          return;
        }

        setRoundState(state);
        setDraw(state?.teams.length ? { teams: state.teams } : null);
      } catch {
        if (isMounted) {
          setError("Não foi possível carregar os times desta rodada.");
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    void loadTeams();

    return () => {
      isMounted = false;
      controller.abort();
    };
  }, []);

  const fieldPlayersToUse = roundState?.fieldPlayers ?? [];
  const roundStatus = roundState?.status ?? "aberto";
  const confirmed = ["times_confirmados", "em_andamento", "finalizado"].includes(roundStatus) || Boolean(roundState?.confirmed);
  const listClosed = roundStatus === "lista_fechada";
  const finalized = roundStatus === "finalizado" || roundStatus === "em_andamento";
  const canShowTeams = organizer || confirmed;

  const confirmedPlayersCount = fieldPlayersToUse.length;
  const teamsToFormCount = getTeamCount(confirmedPlayersCount);
  const hasPlayersToDraw = confirmedPlayersCount > 0;
  const balance = organizer && draw && scoreSnapshot && scoreSnapshot.roundId === roundState?.roundId
    ? summarizeBalance(draw, scoreSnapshot.scores) : null;

  async function reloadPersistedTeams() {
    const updatedState = await fetchRoundTeamsState();
    setRoundState(updatedState);
    setDraw(updatedState?.teams.length ? { teams: updatedState.teams } : null);
    return updatedState;
  }

  async function handleDrawTeams() {
    if (!organizer || isSaving || isLoading || finalized) return;
    setError("");
    setMessage("");

    if (roundStatus === "aberto" || (!listClosed && !confirmed)) {
      setError("Feche a lista da rodada antes de sortear os times.");
      return;
    }

    if (!roundState?.roundId) {
      setError("Cadastre a rodada no Supabase antes de sortear os times.");
      return;
    }

    if (!hasPlayersToDraw) {
      setError("Nenhum participante disponível para sorteio.");
      return;
    }

    if (draw?.teams.length && !await confirm({ title: "Sortear novamente?", description: "O novo sorteio substituirá a composição atual dos times." })) {
      return;
    }

    setIsSaving(true);
    setIsDrawing(true);

    try {
      const fresh = await checkRoundTeamsState(roundState, 'A rodada mudou. Atualize antes de sortear.');
      const scores = drawMode === "balanced" ? new Map((await getPlayerStatistics()).flatMap(player => {
        const overall = validOverall(player);
        return overall === null ? [] : [[player.jogador_id, overall] as const];
      })) : undefined;
      const nextDraw = drawTeams(fresh.fieldPlayers, scores);
      await saveRoundDraw(fresh.roundId, nextDraw.teams, fresh.version);
      await reloadPersistedTeams();
      setScoreSnapshot(scores ? { roundId: fresh.roundId, scores } : null);
      setAdjustMode(false);
      setSelectedPlayerId(null);
      setMessage(scores && !summarizeBalance(nextDraw, scores)
        ? "Sem avaliações válidas entre os participantes. Sorteio aleatório salvo como rascunho."
        : "Times sorteados e salvos como rascunho.");
    } catch (drawError) {
      logError("Sorteio de times", drawError);
      setError("Não foi possível salvar o sorteio. Tente novamente.");
    } finally {
      setIsSaving(false);
      setIsDrawing(false);
    }
  }

  async function handlePlayerClick(player: TeamPlayer) {
    if (!organizer || isSaving || !adjustMode || !draw || !listClosed) {
      return;
    }

    if (!selectedPlayerId) {
      setSelectedPlayerId(player.id);
      return;
    }

    if (!roundState?.roundId) {
      setError("Cadastre a rodada no Supabase antes de ajustar os times.");
      return;
    }

    const nextDraw = swapPlayers(draw, selectedPlayerId, player.id);
    setSelectedPlayerId(null);

    if (nextDraw === draw) {
      return;
    }

    setIsSaving(true);
    setError("");
    setMessage("");

    try {
      await checkRoundTeamsState(roundState, 'A rodada mudou. Atualize os times.');
      await saveRoundDraw(roundState.roundId, nextDraw.teams, roundState.version);
      await reloadPersistedTeams();
      setMessage("Ajuste salvo.");
    } catch {
      setError("Não foi possível salvar o ajuste dos times. Tente novamente.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleConfirmTeams() {
    if (!organizer || isSaving || isLoading || finalized) return;
    setError("");
    setMessage("");

    if (!draw || !hasCompleteTeams(draw)) {
      setError("Sorteie os times antes de confirmar.");
      return;
    }

    if (!roundState?.roundId) {
      setError("Cadastre a rodada e os participantes no Supabase antes de confirmar os times.");
      return;
    }

    if (!listClosed) {
      setError("A lista precisa estar fechada para confirmar os times.");
      return;
    }

    if (!await confirm({ title: "Confirmar times?", description: "Os jogadores poderão consultar esta composição e as partidas poderão começar." })) return;
    setIsSaving(true);

    try {
      await checkRoundTeamsState(roundState, 'A rodada mudou. Atualize os times.');
      await confirmRoundDraw(roundState.roundId, roundState.version);
      await reloadPersistedTeams();
      setAdjustMode(false);
      setSelectedPlayerId(null);
      setMessage("Times confirmados com sucesso.");
    } catch (confirmError) {
      logError("Confirmação de times", confirmError);
      setError("Não foi possível confirmar os times. Tente novamente.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section className="flex flex-col gap-3">
      {confirmationDialog}
      <div>
        <ScreenTitle icon={Users}>Times</ScreenTitle>
        <p className="mt-0.5 text-xs font-black uppercase tracking-normal text-zinc-500">
          Sorteio da rodada
        </p>
      </div>

      {organizer && <ViewTabs label="Áreas dos times" value={view} onChange={setView} items={[{ id: "times", label: "Times", icon: Users }, { id: "ajustes", label: "Ajustes", icon: SlidersHorizontal }]} />}

      {roundState ? <>
      <RoundStatusBadge status={roundStatus} />

      <Card className="order-[5] flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-50 text-red-600">
            <AppIcon icon={Users} />
          </div>
          <div>
            <p className="text-xl font-black tracking-normal text-neutral-950">{confirmedPlayersCount} participantes</p>
            <p className="text-xs font-black uppercase tracking-normal text-zinc-500">{getTeamsToFormLabel(teamsToFormCount)}</p>
          </div>
        </div>
      </Card>
      </> : null}

      {organizer && view === "ajustes" && !isLoading && !error && roundState ? (
        <TeamDrawControls
          hasDraw={Boolean(draw)}
          confirmed={confirmed}
          listClosed={listClosed}
          finalized={finalized}
          adjustMode={adjustMode}
          isSaving={isSaving}
          onDraw={handleDrawTeams}
          isDrawing={isDrawing}
          mode={drawMode}
          onModeChange={setDrawMode}
          onToggleAdjust={() => {
            setAdjustMode((current) => !current);
            setSelectedPlayerId(null);
          }}
          onConfirm={handleConfirmTeams}
          canDraw={roundStatus !== "aberto" && hasPlayersToDraw && !isLoading && !error}
        />
      ) : null}

      {error ? <><Feedback tone="error" text={error} /><button className="w-full rounded-lg border border-zinc-300 bg-white p-3 font-bold" disabled={isLoading || isSaving} onClick={async () => {
        setIsLoading(true); setError("");
        try { await reloadPersistedTeams(); } catch { setError("Não foi possível carregar os times desta rodada."); }
        finally { setIsLoading(false); }
      }}>Tentar novamente</button></> : null}
      {message && <SuccessFeedback>{message}</SuccessFeedback>}
      {listClosed && !hasPlayersToDraw ? <Feedback tone="neutral" text="Nenhum participante disponível para sorteio." /> : null}
      {adjustMode && view === "ajustes" ? <Feedback tone="neutral" text="Toque em um jogador e depois em outro jogador de outro time para trocar." /> : null}

      {isLoading ? <LoadingCards label="Carregando times..." /> : null}

      {!canShowTeams && !isLoading && !error ? (
        <Card>
          <p className="text-base font-black">Times ainda nao confirmados.</p>
          <p className="mt-1 text-sm font-bold text-zinc-600">Quando os organizadores confirmarem, os jogadores poderao visualizar aqui.</p>
        </Card>
      ) : null}

      {canShowTeams && draw ? (
        <div className="order-10 space-y-3">
          <p className="flex items-center justify-between text-[10px] font-black uppercase tracking-normal text-zinc-600">Composição dos times<span className="rounded-full bg-zinc-100 px-3 py-1">{confirmed ? "Confirmado" : "Rascunho"}</span></p>
          {balance && <p className="text-xs font-semibold text-zinc-700">Equilíbrio estimado · diferença de {balance.difference.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} pontos entre as médias</p>}
          {draw.teams.map((team) => (
            <TeamCard
              key={team.id}
              team={team}
              estimate={balance?.teams.find(entry => entry.id === team.id)}
              currentPlayerId={profile.id}
              selectedPlayerId={selectedPlayerId}
              adjustMode={view === "ajustes" && adjustMode && organizer && listClosed && !isSaving}
              onPlayerClick={handlePlayerClick}
            />
          ))}
        </div>
      ) : null}

      {canShowTeams && !draw && !isLoading && !error ? (
        <Card className="order-10">
          <EmptyState icon={Users} title="Os times ainda não foram sorteados." description={organizer ? "Feche a lista para sortear e confirmar a composição dos times." : "Assim que forem confirmados, seus companheiros aparecem aqui."} />
        </Card>
      ) : null}
    </section>
  );
}

function Feedback({ text, tone }: { text: string; tone: "error" | "success" | "neutral" }) {
  const toneClass = {
    error: "bg-red-50 text-red-700 ring-red-100",
    success: "bg-emerald-50 text-emerald-700 ring-emerald-100",
    neutral: "bg-zinc-50 text-zinc-700 ring-zinc-100",
  }[tone];

  return <p role={tone === "error" ? "alert" : undefined} className={`rounded-lg p-3 text-sm font-semibold ring-1 ${toneClass}`}>{text}</p>;
}

function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`fk-section ${className}`}>{children}</div>;
}

function getTeamsToFormLabel(teamCount: number) {
  if (teamCount <= 0) {
    return "Nenhum time será formado";
  }

  return teamCount === 1 ? "1 time será formado" : `${teamCount} times serão formados`;
}
