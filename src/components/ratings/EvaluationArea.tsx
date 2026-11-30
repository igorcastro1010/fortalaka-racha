"use client";

import { Activity, useState } from "react";
import { ChartNoAxesColumnIncreasing, Star } from "lucide-react";
import { DisclosureSummary, ScreenTitle } from "@/components/ui/AppIcon";
import { isOrganizer, type Profile } from "@/lib/auth/roles";
import { useCurrentRound } from "@/components/rounds/useCurrentRound";
import { RoundLoadStatus, RoundSummary } from "@/components/rounds/RoundSummary";
import { EvaluationAdminPanel } from "./EvaluationAdminPanel";
import { EvaluationScreen } from "./EvaluationScreen";
import { ViewTabs } from "@/components/ui/ViewTabs";
import type { EvaluationState } from "@/lib/ratings/repository";
import { EvaluationDetails } from './EvaluationDetails';

export function EvaluationArea({ profile }: { profile: Profile }) {
  const [editing, setEditing] = useState(false);
  const { round, loading, error, retry } = useCurrentRound(!editing);
  const [view, setView] = useState<"avaliar" | "progresso">(isOrganizer(profile) && profile.active ? "progresso" : "avaliar");
  const [revision, setRevision] = useState(0);
  const [personal, setPersonal] = useState<EvaluationState | null>(null);
  const [readStatus, setReadStatus] = useState({ loading: true, error: "" });
  const organizer = isOrganizer(profile) && profile.active;

  return <section className="min-w-0 space-y-5">
    <div><ScreenTitle icon={Star}>Avaliação</ScreenTitle><p className="mt-1 text-sm font-bold text-zinc-600">Notas pós-jogo do seu time</p></div>
    <RoundLoadStatus loading={loading} error={error} empty={!round} retry={retry} />
    {!loading && !error && round && <>
      <ViewTabs label="Visualização das avaliações" value={view} onChange={setView} items={[{ id: "avaliar", label: "Avaliar", icon: Star }, { id: "progresso", label: "Progresso", icon: ChartNoAxesColumnIncreasing }]} />
      <div hidden={view !== "avaliar"}>
        <Activity mode={view === 'avaliar' ? 'visible' : 'hidden'}>
        <EvaluationScreen key={round.roundId} roundId={round.roundId} refreshToken={revision} onStateChange={setPersonal} onReadStatusChange={setReadStatus} onEditingChange={setEditing} />
        </Activity>
      </div>
      <div hidden={view !== "progresso"} className="space-y-5">
        <Activity mode={view === 'progresso' ? 'visible' : 'hidden'}>
        <details className="border-b border-zinc-200 pb-4"><DisclosureSummary className="min-h-11 cursor-pointer content-center text-sm font-bold focus-visible:outline-2 focus-visible:outline-red-600">Resumo da rodada</DisclosureSummary><div className="pt-3"><RoundSummary round={round} /></div></details>
        <EvaluationAdminPanel key={round.roundId} roundId={round.roundId} roundStatus={round.status} organizer={organizer} personalState={organizer ? personal : undefined} personalLoading={readStatus.loading} personalError={readStatus.error} onOpenEvaluate={() => setView("avaliar")} onUpdated={() => setRevision(value => value + 1)} />
        {organizer && <button onClick={() => setView("avaliar")} className="fk-secondary min-h-12 w-full rounded-lg border border-zinc-300 px-3 text-sm font-bold">Ver minhas avaliações</button>}
        {organizer && <EvaluationDetails roundId={round.roundId} />}
        </Activity>
      </div>
    </>}
  </section>;
}
