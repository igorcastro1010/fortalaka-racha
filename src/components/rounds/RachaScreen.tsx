"use client";

import { EllipsisVertical, ListChecks, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { lazy, useState } from "react";
import { AppIcon, DisclosureSummary, ScreenTitle, SuccessFeedback } from "@/components/ui/AppIcon";
import { PlayerIdentity } from "@/components/players/PlayerIdentity";
import { ViewTabs } from "@/components/ui/ViewTabs";
import { RoundForm } from "./RoundForm";
import { OwnRegistration } from "./OwnRegistration";
import { PaymentChoice } from "./PaymentChoice";
import { RoundFinance } from "./RoundFinance";
import { RoundManagement } from "./RoundManagement";
import { RoundAttendance } from "./RoundAttendance";
import { PenaltyAdmin } from "./PenaltyAdmin";
import { paymentMethodLabel, type PaymentMethod } from "@/lib/payments/summary";
import { LoadingCards, EmptyState } from "@/components/ui/ScreenState";
import { RoundSummary } from "./RoundSummary";
import { buildOrganizerOverview } from "@/lib/rounds/organizer-overview";
import { type Profile } from "@/lib/auth/roles";
import { type RoundParticipant, type RoundStatus } from "@/lib/teams/repository";
import { useRachaScreen } from "./useRachaScreen";
const CashTool = lazy(() => import("../admin/CashTool"));
const MaterialsTool = lazy(() => import("../admin/MaterialsTool"));
const MonthlyReportTool = lazy(() => import("../admin/MonthlyReportTool"));

export function RachaScreen({ profile, onOpenResults, onOpenTeams, onOpenEvaluation }: {
  profile: Profile;
  onOpenResults?: () => void;
  onOpenTeams?: () => void;
  onOpenEvaluation?: () => void;
}) {
  const {
    organizer, view, setView, round,
    availableProfiles, selectedProfileId, setSelectedProfileId, setSelectedPayment,
    selectedType, setSelectedType, selectedStatus, setSelectedStatus,
    isLoading, isSaving, message, error,
    setConfirmFinish, setEditingRound, confirmationDialog, finalizedMatchCount,
    finishDialog, loadRound, handleRoundSaved, counts, previousPayment,
    effectivePayment, handleAddParticipant, handleUpdateParticipant, handleRemoveParticipant,
    handlePaymentMethod, handleCloseList, handleReopenList, requestFinish,
    finishRound,
  } = useRachaScreen(profile);
  const [showUnavailable, setShowUnavailable] = useState(false);
  const unavailable = round?.participants.filter(participant => participant.status === "ausente" || participant.status === "removido") ?? [];
  const managing = organizer && view === "gestao";
  const canReopen = round?.status === "lista_fechada" || round?.status === "times_confirmados";
  const overview = round && buildOrganizerOverview(round, null, null, null);
  const nextDestination = overview?.primary.destination;
  const nextPage = nextDestination === "teams" ? onOpenTeams : nextDestination === "results" ? onOpenResults : onOpenEvaluation;
  const next = round?.status === "aberto"
    ? { label: "Fechar lista", onClick: handleCloseList, disabled: isSaving }
    : nextPage && overview ? { label: nextDestination === "teams" ? "Gerenciar times" : overview.primary.label, onClick: nextPage } : undefined;
  const rosterCounts = <ul role="list" aria-label="Contagem da lista"
    className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-1 ${managing ? "mt-1 border-t border-zinc-100 pt-1" : "px-1 py-1"}`}>
    <MiniCount label="Participantes" value={counts.fieldPlayers} />
    <MiniCount label="Suplentes" value={counts.substitutes} />
    <li><button type="button" aria-expanded={showUnavailable} aria-controls="pessoas-fora" onClick={() => setShowUnavailable(value => !value)} className="flex min-h-11 items-center gap-1.5 rounded text-left underline decoration-zinc-400 underline-offset-2">
      <strong className="text-sm leading-5 font-black tabular-nums">{counts.unavailable}</strong><span className="text-xs text-zinc-600">Fora</span>
    </button></li>
  </ul>;

  function renderRoster(editable: boolean) {
    if (!round) return null;
    return <>
      <ParticipantSection
        title="Participantes"
        participants={round.participants.filter((participant) => participant.status !== "removido" && participant.type !== "suplente")}
        editable={editable && round.status !== "finalizado"}
        onUpdate={handleUpdateParticipant}
        onRemove={handleRemoveParticipant}
        paymentEditable={editable && round.status === "aberto"}
        busy={isSaving}
        onPaymentMethod={handlePaymentMethod}
      />
      <ParticipantSection
        title="Suplentes"
        participants={round.participants.filter((participant) => participant.status !== "removido" && participant.type === "suplente")}
        editable={editable && round.status !== "finalizado"}
        onUpdate={handleUpdateParticipant}
        onRemove={handleRemoveParticipant}
        paymentEditable={editable && round.status === "aberto"}
        busy={isSaving}
        onPaymentMethod={handlePaymentMethod}
      />
    </>;
  }

  return (
    <section className="space-y-3.5">
      {confirmationDialog}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <ScreenTitle icon={ListChecks}>Racha</ScreenTitle>
          {round && <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${round.status === "aberto" ? "bg-emerald-50 text-emerald-800" : "bg-zinc-200 text-zinc-700"}`}>
            {getStatusLabel(round.status)}
          </span>}
        </div>

        {isLoading && <LoadingCards label="Carregando rodada..." />}
        {managing && isSaving && <p role="status" className="text-sm font-semibold text-zinc-600">Salvando alterações...</p>}
        {error && <Feedback tone="error" text={error} />}
        {message && <SuccessFeedback>{message}</SuccessFeedback>}

        {!isLoading && !round && organizer && <RoundForm onSaved={handleRoundSaved} onEditingChange={setEditingRound} />}
        {!isLoading && !round && !organizer && <Feedback tone="neutral" text="Nenhuma rodada cadastrada. Aguarde um organizador." />}
        {round && <RoundSummary round={round} compact>{managing && rosterCounts}</RoundSummary>}
        {organizer && <ViewTabs compact label="Áreas do racha" value={view} onChange={setView} items={[{ id: "lista", label: "Lista", icon: ListChecks }, { id: "gestao", label: "Gestão", icon: ShieldCheck }]} />}
        {round && <section id="pessoas-fora" aria-label="Pessoas fora da lista" hidden={!showUnavailable} className="rounded-lg border border-zinc-200 bg-white p-3">
          <h3 className="text-sm font-black">Fora da lista</h3>
          {unavailable.length ? <ul className="mt-2 divide-y divide-zinc-100">{unavailable.map(participant => <li key={participant.id} className="flex items-center justify-between gap-3 py-2">
            <PlayerIdentity playerId={participant.jogadorId} name={participant.name} avatarUrl={participant.avatarUrl} size="sm" className="min-w-0 text-sm font-bold" />
            <span className="shrink-0 text-xs font-bold text-zinc-600">{getParticipantStatusLabel(participant.status)}</span>
          </li>)}</ul> : <p className="mt-2 text-sm text-zinc-600">Ninguém está fora da lista.</p>}
        </section>}
        {round && <>
          <div hidden={managing}><OwnRegistration key={`registration-${round.roundId}`} layout="racha" round={round} profile={profile} onUpdated={loadRound} /></div>
          {!managing && rosterCounts}
        </>}
      </div>
      {organizer && <RoundManagement key={round?.roundId ?? "new-round"} visible={managing}
        next={next} onReopen={canReopen ? handleReopenList : undefined} busy={isSaving}
        createNext={round?.status === "finalizado"} tools={{
          participants: round && <div className="mt-2">
            {round.status !== "finalizado" && (
              <details className="border-b border-zinc-200 pb-1">
                <DisclosureSummary className="min-h-11 text-sm font-bold"><span className="flex items-center gap-2"><AppIcon icon={Plus} size={16} />Adicionar jogador</span></DisclosureSummary>
                <div className="space-y-3 pb-2">
                  <select
                    aria-label="Jogador cadastrado"
                    disabled={isSaving}
                    value={selectedProfileId}
                    onChange={(event) => setSelectedProfileId(event.target.value)}
                    className="fk-field min-w-0"
                  >
                    <option value="">Selecionar jogador cadastrado</option>
                    {availableProfiles.map((player) => (
                      <option key={player.id} value={player.id}>
                        {player.name}
                      </option>
                    ))}
                  </select>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      aria-label="Categoria da inscrição"
                      disabled={isSaving}
                      value={selectedType}
                      onChange={(event) => setSelectedType(event.target.value as RoundParticipant["type"])}
                      className="fk-field min-w-0"
                    >
                      <option value="linha">Participante</option>
                      <option value="suplente">Suplente</option>
                    </select>
                    <select
                      aria-label="Situação da inscrição"
                      disabled={isSaving}
                      value={selectedStatus}
                      onChange={(event) => setSelectedStatus(event.target.value as RoundParticipant["status"])}
                      className="fk-field min-w-0"
                    >
                      <option value="confirmado">Confirmado</option>
                      <option value="ausente">Ausente</option>
                      <option value="removido">Removido</option>
                    </select>
                  </div>
                  <PaymentChoice value={effectivePayment} onChange={setSelectedPayment} disabled={isSaving || Boolean(previousPayment)} />
                  {previousPayment && <p className="text-sm text-zinc-600">Lista fechada: a forma de pagamento cadastrada será preservada.</p>}
                  <button
                    onClick={handleAddParticipant}
                    disabled={isSaving || !selectedProfileId || !effectivePayment || round.paymentsAvailable === false}
                    className="fk-primary w-full"
                  >
                    <AppIcon icon={Plus} size={16} />
                    Adicionar
                  </button>
                </div>
              </details>
            )}
            {renderRoster(true)}
          </div>,
          attendance: round && <RoundAttendance roundId={round.roundId} participants={round.participants} />,
          finance: round && round.paymentsAvailable !== false && <RoundFinance roundId={round.roundId} participants={round.participants} onUpdated={loadRound} />,
          cash: profile.active && <CashTool />,
          materials: profile.active && <MaterialsTool />,
          reports: profile.active && <MonthlyReportTool />,
          settings: round && <div className="mt-2 border-t border-zinc-200">
            <RoundForm key={`${round.roundId}-${round.status}-${round.date}-${round.time}-${round.address}`}
              round={round.status === "finalizado" ? undefined : round} onSaved={handleRoundSaved} onEditingChange={setEditingRound} />
          </div>,
          penalties: <PenaltyAdmin />,
          finish: round && round.status !== "finalizado" &&
            <div className="mt-2 border-t border-red-200 py-3">
              <button
                onClick={requestFinish}
                disabled={!profile.active || isSaving || !["times_confirmados", "em_andamento"].includes(round.status) || finalizedMatchCount === null || finalizedMatchCount < 1}
                aria-describedby="finish-round-status"
                className="h-12 w-full rounded-lg bg-red-700 text-sm font-black text-white fk-press hover:bg-red-800 disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-500 disabled:hover:bg-zinc-200"
              >
                FINALIZAR RACHA
              </button>
              <p id="finish-round-status" aria-live="polite" className="mt-3 text-xs font-black uppercase tracking-normal text-zinc-500">
                {finalizedMatchCount === null ? "Verificando partidas da rodada..." : finalizedMatchCount === 0 ? "Finalize pelo menos uma partida antes de encerrar a rodada." : !["times_confirmados", "em_andamento"].includes(round.status) ? "Confirme os times antes de finalizar a rodada." : `${finalizedMatchCount} partidas finalizadas`}
              </p>
              {onOpenResults && nextDestination !== "results" && <button onClick={onOpenResults} className="mt-2 min-h-11 w-full rounded-lg border border-zinc-200 text-xs font-black">IR PARA RESULTADOS</button>}
            </div>,
        }} />}
      {round && !managing && renderRoster(false)}
      {round && (
        <dialog ref={finishDialog} onCancel={event => { event.preventDefault(); if (!isSaving) setConfirmFinish(false); }} aria-labelledby="finish-title" aria-describedby="finish-description" className="fk-sheet bg-white shadow-2xl">
          <h3 id="finish-title" className="text-xl font-black">Finalizar o racha?</h3>
          <p id="finish-description" className="mt-3 text-sm text-zinc-600">Todas as partidas serão preservadas e novas partidas não poderão ser criadas.</p>
          <div className="mt-5 grid grid-cols-2 gap-2">
            <button autoFocus disabled={isSaving} onClick={() => setConfirmFinish(false)} className="min-h-11 rounded-lg border border-zinc-200 font-bold disabled:opacity-60">CANCELAR</button>
            <button disabled={isSaving} onClick={finishRound} className="min-h-11 rounded-lg bg-red-600 font-bold text-white disabled:opacity-60">FINALIZAR</button>
          </div>
        </dialog>
      )}
    </section>
  );
}

function ParticipantSection({
  title,
  participants,
  editable,
  onUpdate,
  onRemove,
  paymentEditable,
  busy,
  onPaymentMethod,
}: {
  title: string;
  participants: RoundParticipant[];
  editable: boolean;
  onUpdate: (participant: RoundParticipant, field: "type" | "status", value: string) => void;
  onRemove: (participant: RoundParticipant) => void;
  paymentEditable: boolean;
  busy: boolean;
  onPaymentMethod: (participant: RoundParticipant, method: PaymentMethod) => void;
}) {
  return (
    <Card>
      <div className="mb-2.5 flex items-center justify-between">
        <h3 className="text-2xl font-black text-red-600">{title}</h3>
        <span className="rounded-full bg-zinc-100 px-3 py-1 text-xs font-black text-zinc-700">
          {participants.length}
        </span>
      </div>
      <div className="divide-y divide-zinc-100">
        {participants.map((participant) => (
          <div key={participant.id} className="py-2">
            <div className="flex items-center gap-3">
              <div className={`min-w-0 flex-1 ${editable ? "pr-11" : ""}`}>
                <PlayerIdentity playerId={participant.jogadorId} name={participant.name} avatarUrl={participant.avatarUrl} size="md" className="text-sm [&>span]:font-black" />
                <div className="mt-1 ml-12 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-bold text-zinc-500"><span>{getParticipantStatusLabel(participant.status)}</span><span>{participant.type === "suplente" ? "Suplente" : "Participante"}</span></div>
                <p className="mt-1 ml-12 text-xs font-bold text-zinc-700">{paymentMethodLabel(participant.paymentMethod)} · {participant.paymentStatus === "recebido" ? "Recebido" : "Pendente"}</p>
              </div>
            </div>
            {editable ? (
              <details className="relative -mt-11">
                <summary aria-label={`Editar ${participant.name}`} className="ml-auto flex h-11 w-11 cursor-pointer list-none items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 [&::-webkit-details-marker]:hidden"><EllipsisVertical size={20} aria-hidden="true" /></summary>
                <div className="mt-2 grid grid-cols-2 gap-2 rounded-lg bg-zinc-50 p-3">
                <select
                  aria-label={`Categoria de ${participant.name}`}
                  disabled={busy}
                  value={participant.type === "suplente" ? "suplente" : "linha"}
                  onChange={(event) => onUpdate(participant, "type", event.target.value)}
                  className="h-11 rounded-lg border border-zinc-200 bg-zinc-50 px-2 text-xs font-bold outline-none"
                >
                  <option value="linha">Participante</option>
                  <option value="suplente">Suplente</option>
                </select>
                <select
                  aria-label={`Situação da inscrição de ${participant.name}`}
                  disabled={busy}
                  value={participant.status}
                  onChange={(event) => onUpdate(participant, "status", event.target.value)}
                  className="h-11 rounded-lg border border-zinc-200 bg-zinc-50 px-2 text-xs font-bold outline-none"
                >
                  <option value="confirmado">Confirmado</option>
                  <option value="ausente">Ausente</option>
                  <option value="removido">Removido</option>
                </select>
                {paymentEditable && <label className="col-span-2 text-xs font-bold">Forma de pagamento<select aria-label={`Forma de pagamento de ${participant.name}`} className="fk-field mt-1" value={participant.paymentMethod ?? ""} disabled={busy} onChange={event => onPaymentMethod(participant, event.target.value as PaymentMethod)}><option value="" disabled>Não informada</option><option value="pix">PIX</option><option value="dinheiro">Dinheiro</option></select></label>}
                <button disabled={busy} onClick={() => onRemove(participant)} className="col-span-2 flex min-h-11 items-center justify-center gap-2 rounded-lg border border-red-100 bg-white text-xs font-black text-red-600 transition hover:bg-red-50"><Trash2 size={15} /> Remover da rodada</button>
              </div>
              </details>
            ) : null}
          </div>
        ))}
        {!participants.length ? (
          <EmptyState title="Ninguém por aqui ainda" description="Os jogadores aparecem nesta lista quando forem inscritos." />
        ) : null}
      </div>
    </Card>
  );
}

function MiniCount({ label, value }: { label: string; value: number }) {
  return (
    <li className="flex items-baseline gap-1.5">
      <strong className="text-sm leading-5 font-black tabular-nums">{value}</strong>
      <span className="text-xs text-zinc-600">{label}</span>
    </li>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return <div className="fk-section">{children}</div>;
}

function Feedback({ text, tone }: { text: string; tone: "error" | "neutral" }) {
  const toneClass = {
    error: "bg-red-50 text-red-700 ring-red-100",
    success: "bg-emerald-50 text-emerald-700 ring-emerald-100",
    neutral: "bg-zinc-50 text-zinc-700 ring-zinc-100",
  }[tone];

  return <p role={tone === "error" ? "alert" : undefined} className={`rounded-lg p-3 text-sm font-semibold ring-1 ${toneClass}`}>{text}</p>;
}

function getStatusLabel(status: RoundStatus) {
  if (status === "aberto") return "Lista aberta";
  if (status === "finalizado") return "Rodada finalizada";
  return "Lista fechada";
}

function getParticipantStatusLabel(status: RoundParticipant["status"]) {
  const labels = {
    confirmado: "Confirmado",
    ausente: "Ausente",
    removido: "Removido",
  };

  return labels[status];
}
