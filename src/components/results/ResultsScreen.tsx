"use client";

import { Activity, useState } from "react";
import { Flag, Trophy } from "lucide-react";
import { ScreenTitle } from "@/components/ui/AppIcon";
import { isOrganizer, type Profile } from "@/lib/auth/roles";
import { RankingScreen } from "@/components/players/StatisticsViews";
import { MatchesPanel } from "@/components/rounds/MatchesPanel";
import { RoundLoadStatus } from "@/components/rounds/RoundSummary";
import { useCurrentRound } from "@/components/rounds/useCurrentRound";
import type { RankingSort } from "@/lib/players/ranking";
import { ViewTabs } from "@/components/ui/ViewTabs";
import { ResultsEmpty } from "./ResultsVisuals";

export function ResultsScreen({ profile, onOpenTeams }: { profile: Profile; onOpenTeams?: () => void }) {
  const [view, setView] = useState<"matches" | "ranking">("matches");
  const [rankingVisited, setRankingVisited] = useState(false);
  const [rankingSort, setRankingSort] = useState<RankingSort>("geral");
  const [editing, setEditing] = useState(false);
  const { round, loading, error, retry } = useCurrentRound(!editing && view === 'matches');

  return <section className="fk-results-screen space-y-2.5">
    <div><ScreenTitle icon={Flag}>Resultados</ScreenTitle><p className="mt-0.5 text-sm font-semibold text-zinc-600">Partidas, placares e desempenho</p></div>
    <ViewTabs compact className="fk-results-main-tabs" label="Áreas de Resultados" value={view} onChange={next => { setView(next); if (next === "ranking") setRankingVisited(true); }} items={[{ id: "matches", label: "Partidas", icon: Flag }, { id: "ranking", label: "Ranking", icon: Trophy }]} />
    {rankingVisited && <div hidden={view !== "ranking"} className="fk-results-pane"><Activity mode={view === 'ranking' ? 'visible' : 'hidden'}><RankingScreen sort={rankingSort} onSortChange={setRankingSort} /></Activity></div>}
    <div hidden={view !== "matches"} className="fk-results-pane space-y-2.5">
    <Activity mode={view === 'matches' ? 'visible' : 'hidden'}>
      <RoundLoadStatus loading={loading} error={error} empty={false} retry={retry} />
      {!loading && !error && !round && <ResultsEmpty title="O próximo racha vem aí">A próxima rodada aparecerá aqui quando for cadastrada.</ResultsEmpty>}
      {!loading && !error && round && <MatchesPanel key={round.roundId} round={round} roundId={round.roundId} roundStatus={round.status} roundDate={round.date} onOpenTeams={onOpenTeams} onEditingChange={setEditing} organizer={isOrganizer(profile) && profile.active} />}
    </Activity></div>
  </section>;
}
