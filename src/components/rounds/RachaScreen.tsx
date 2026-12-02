"use client";

import { EllipsisVertical, ListChecks, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { ScreenTitle, SuccessFeedback } from "@/components/ui/AppIcon";
import { PlayerIdentity } from "@/components/players/PlayerIdentity";
import { ViewTabs } from "@/components/ui/ViewTabs";
import { RoundForm } from "./RoundForm";
import { OwnRegistration } from "./OwnRegistration";
import { PaymentChoice } from "./PaymentChoice";
import { RoundFinance } from "./RoundFinance";
import { RoundAttendance } from "./RoundAttendance";
import { PenaltyAdmin } from "./PenaltyAdmin";
import { paymentMethodLabel, type PaymentMethod } from "@/lib/payments/summary";
import { LoadingCards, EmptyState } from "@/components/ui/ScreenState";
import { RoundSummary } from "./RoundSummary";
import { type Profile } from "@/lib/auth/roles";
import { type RoundParticipant } from "@/lib/teams/repository";
import { useRachaScreen } from "./useRachaScreen";

export function RachaScreen({ profile, onOpenResults }: { profile: Profile; onOpenResults?: () => void }) {
  const {
    organizer, view, setView, round,
    availableProfiles, selectedProfileId, setSelectedProfileId, setSelectedPayment,
    selectedType, setSelectedType, selectedStatus, setSelectedStatus,
    isLoading, isSaving, message, error,
    setConfirmFinish, setEditingRound, confirmationDialog, finalizedMatchCount,
    finishDialog, loadRound, counts, previousPayment,
    effectivePayment, handleAddParticipant, handleUpdateParticipant, handleRemoveParticipant,
    handlePaymentMethod, handleCloseList, handleReopenList, requestFinish,
    finishRound,
  } = useRachaScreen(profile);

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
        {error && <Feedback tone="error" text={error} />}
        {message && <SuccessFeedback>{message}</SuccessFeedback>}

        {!isLoading && !round && organizer && <RoundForm onSaved={loadRound} onEditingChange={setEditingRound} />}
        {!isLoading && !round && !organizer && <Feedback tone="neutral" text="Nenhuma rodada cadastrada. Aguarde um organizador." />}
        {round && <RoundSummary round={round} compact />}
        {organizer && <ViewTabs compact label="Áreas do racha" value={view} onChange={setView} items={[{ id: "lista", label: "Lista", icon: ListChecks }, { id: "gestao", label: "Gestão", icon: ShieldCheck }]} />}
        {round && <>
          <OwnRegistration key={`registration-${round.roundId}`} round={round} profile={profile} onUpdated={loadRound} />
          <ul aria-label="Contagem da lista" className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-1 py-1">
            <MiniCount label="Participantes" value={counts.fieldPlayers} />
            <MiniCount label="Suplentes" value={counts.substitutes} />
            <MiniCount label="Fora" value={counts.unavailable} />
          </ul>
        </>}
      </div>
      {round && organizer && view === "gestao" && <details className="border-y border-zinc-200 py-2"><summary className="min-h-11 cursor-pointer content-center text-sm font-bold">{round.status === "finalizado" ? "CRIAR PRÓXIMA RODADA" : "EDITAR DADOS DA RODADA"}</summary><RoundForm key={`${round.roundId}-${round.status}-${round.date}-${round.time}-${round.address}`} round={round.status === "finalizado" ? undefined : round} onSaved={loadRound} onEditingChange={setEditingRound} /></details>}
      {round && round.paymentsAvailable !== false && organizer && view === "gestao" && <RoundFinance roundId={round.roundId} participants={round.participants} onUpdated={loadRound} />}
      {round && organizer && view === "gestao" && <RoundAttendance key={`attendance-${round.roundId}`} roundId={round.roundId} participants={round.participants} />}
      {organizer && view === "gestao" && <PenaltyAdmin />}

      {round ? (
        <>
          {organizer && view === "gestao" && round.status !== "finalizado" ? (
            <details className="border-y border-zinc-200 py-1">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center gap-2 text-sm font-bold text-neutral-950 [&::-webkit-details-marker]:hidden"><Plus size={16} aria-hidden="true" /> Adicionar jogador</summary>
              <div className="mt-4 space-y-3">
              <select
                value={selectedProfileId}
                onChange={(event) => setSelectedProfileId(event.target.value)}
                className="h-12 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm font-bold outline-none"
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
                  value={selectedType}
                  onChange={(event) => setSelectedType(event.target.value as RoundParticipant["type"])}
                  className="h-11 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm font-bold outline-none"
                >
                  <option value="linha">Participante</option>
                  <option value="suplente">Suplente</option>
                </select>
                <select
                  value={selectedStatus}
                  onChange={(event) => setSelectedStatus(event.target.value as RoundParticipant["status"])}
                  className="h-11 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm font-bold outline-none"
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
                className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-red-600 text-sm font-black uppercase tracking-normal text-white shadow-md shadow-red-600/20 transition hover:bg-red-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Plus size={16} aria-hidden="true" />
                Adicionar
              </button>
              </div>
            </details>
          ) : null}

          {organizer && view === "gestao" ? (
            <div className="grid gap-2">
              {round.status === "aberto" ? (
                <button
                  onClick={handleCloseList}
                  disabled={isSaving}
                  className="h-12 rounded-lg bg-neutral-950 text-sm font-black uppercase tracking-normal text-white shadow-sm fk-press hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Fechar lista
                </button>
              ) : null}
              {(round.status === "lista_fechada" || round.status === "times_confirmados") ? (
                <button
                  onClick={handleReopenList}
                  disabled={isSaving}
                  className="h-11 rounded-lg border border-zinc-200 bg-white text-xs font-black uppercase text-neutral-950 shadow-sm fk-press hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Reabrir lista
                </button>
              ) : null}
            </div>
          ) : null}

          <dialog ref={finishDialog} onCancel={event => { event.preventDefault(); if (!isSaving) setConfirmFinish(false); }} aria-labelledby="finish-title" aria-describedby="finish-description" className="fk-sheet bg-white shadow-2xl">
            <h3 id="finish-title" className="text-xl font-black">Finalizar o racha?</h3>
            <p id="finish-description" className="mt-3 text-sm text-zinc-600">Todas as partidas serão preservadas e novas partidas não poderão ser criadas.</p>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button autoFocus disabled={isSaving} onClick={() => setConfirmFinish(false)} className="min-h-11 rounded-lg border border-zinc-200 font-bold disabled:opacity-60">CANCELAR</button>
              <button disabled={isSaving} onClick={finishRound} className="min-h-11 rounded-lg bg-red-600 font-bold text-white disabled:opacity-60">FINALIZAR</button>
            </div>
          </dialog>
          {organizer && view === "gestao" && round.status !== "finalizado" ? (
            <Card>
              <button
                onClick={requestFinish}
                disabled={!profile.active || isSaving || !["times_confirmados", "em_andamento"].includes(round.status) || finalizedMatchCount === null || finalizedMatchCount < 1}
                aria-describedby="finish-round-status"
                className="h-12 w-full rounded-lg bg-neutral-950 text-sm font-black text-white fk-press hover:bg-neutral-800 disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-500 disabled:hover:bg-zinc-200"
              >
                FINALIZAR RACHA
              </button>
              <p id="finish-round-status" aria-live="polite" className="mt-3 text-xs font-black uppercase tracking-normal text-zinc-500">
                {finalizedMatchCount === null ? "Verificando partidas da rodada..." : finalizedMatchCount === 0 ? "Finalize pelo menos uma partida antes de encerrar a rodada." : !["times_confirmados", "em_andamento"].includes(round.status) ? "Confirme os times antes de finalizar a rodada." : `${finalizedMatchCount} partidas finalizadas`}
              </p>
              {onOpenResults && <button onClick={onOpenResults} className="mt-2 min-h-11 w-full rounded-lg border border-zinc-200 text-xs font-black">IR PARA RESULTADOS</button>}
            </Card>
          ) : null}

          <ParticipantSection
            title="Participantes"
            participants={round.participants.filter((participant) => participant.status !== "removido" && participant.type !== "suplente")}
            editable={organizer && view === "gestao" && round.status !== "finalizado"}
            onUpdate={handleUpdateParticipant}
            onRemove={handleRemoveParticipant}
            paymentEditable={organizer && view === "gestao" && round.status === "aberto"}
            busy={isSaving}
            onPaymentMethod={handlePaymentMethod}
          />
          <ParticipantSection
            title="Suplentes"
            participants={round.participants.filter((participant) => participant.status !== "removido" && participant.type === "suplente")}
            editable={organizer && view === "gestao" && round.status !== "finalizado"}
            onUpdate={handleUpdateParticipant}
            onRemove={handleRemoveParticipant}
            paymentEditable={organizer && view === "gestao" && round.status === "aberto"}
            busy={isSaving}
            onPaymentMethod={handlePaymentMethod}
          />
        </>
      ) : null}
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
                  value={participant.type === "suplente" ? "suplente" : "linha"}
                  onChange={(event) => onUpdate(participant, "type", event.target.value)}
                  className="h-11 rounded-lg border border-zinc-200 bg-zinc-50 px-2 text-xs font-bold outline-none"
                >
                  <option value="linha">Participante</option>
                  <option value="suplente">Suplente</option>
                </select>
                <select
                  aria-label={`Situação da inscrição de ${participant.name}`}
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

function getStatusLabel(status: string) {
  const labels: Record<string, string> = {
    aberto: "Lista aberta",
    lista_fechada: "Lista fechada",
    times_confirmados: "Times confirmados",
    em_andamento: "Racha em andamento",
    finalizado: "Rodada finalizada",
  };

  return labels[status] ?? status;
}

function getParticipantStatusLabel(status: RoundParticipant["status"]) {
  const labels = {
    confirmado: "Confirmado",
    ausente: "Ausente",
    removido: "Removido",
  };

  return labels[status];
}
