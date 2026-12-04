"use client";

import { useEffect, useRef, useState } from "react";
import { CircleCheck, ListPlus, LogOut } from "lucide-react";
import { AppIcon, SuccessFeedback } from "@/components/ui/AppIcon";
import { useConfirmation } from "@/components/ui/useConfirmation";
import type { Profile } from "@/lib/auth/roles";
import { setOwnRegistration, type RoundDetails } from "@/lib/rounds/repository";
import { changePaymentMethod } from "@/lib/payments/repository";
import { paymentMethodLabel, type PaymentMethod } from "@/lib/payments/summary";
import { PaymentChoice, PixCard } from "./PaymentChoice";
import { acceptPenaltyAndJoin, acceptPenaltyRevision, getPenaltyProposal, type PenaltyProposal } from "@/lib/rounds/penalties";
import { penaltyRpc } from "@/lib/rounds/penalties";

export function OwnRegistration({ round, profile, onUpdated, layout = "default" }: {
  round: RoundDetails;
  profile: Profile;
  onUpdated: () => void | Promise<void>;
  layout?: "default" | "home" | "racha";
}) {
  const onRacha = layout === "racha";
  const registration = round.participants.find(player => player.jogadorId === profile.id && player.status === "confirmado");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [choice, setChoice] = useState<PaymentMethod | null>(null);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [proposal, setProposal] = useState<PenaltyProposal | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [revisionRequired, setRevisionRequired] = useState(false);
  const [revisionMode, setRevisionMode] = useState(false);
  const penaltyDialog = useRef<HTMLDialogElement>(null);
  const paymentsAvailable = round.paymentsAvailable !== false;
  const method = (round.status === "aberto" ? choice : null) ?? registration?.paymentMethod ?? null;
  const canChange = round.status === "aberto" && profile.active;
  const { confirm, confirmationDialog } = useConfirmation();
  useEffect(() => {
    if (!registration) return;
    let active = true;
    void Promise.resolve(penaltyRpc("precisa_reaceitar_penalidades", { p_racha: round.roundId })).then(({data,error}) => {
      if (active && !error) setRevisionRequired(data === true);
    }).catch(() => { if (active) setError("Não foi possível verificar a cobrança atualizada."); });
    return () => { active = false; };
  }, [round, registration]);
  useEffect(() => {
    const dialog = penaltyDialog.current;
    if (proposal && dialog && !dialog.open) dialog.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, [proposal]);

  async function startJoin() {
    const revision = Boolean(registration && revisionRequired);
    if (submitting.current || (!canChange && !revision)) return;
    submitting.current = true; setBusy(true); setError("");
    try {
      const current = await getPenaltyProposal(round.roundId, revision);
      setRevisionMode(revision);
      if (current.penalidades.length || revisionRequired) { setAccepted(false); setProposal(current); }
      else setPaymentOpen(true);
    } catch { setError("Não foi possível consultar as penalidades. Tente novamente."); }
    finally { submitting.current = false; setBusy(false); }
  }

  async function acceptAndJoin() {
    if (!proposal || !accepted || (!revisionMode && !method) || submitting.current) return;
    submitting.current = true; setBusy(true); setError("");
    try {
      if (revisionMode) await acceptPenaltyRevision(round.roundId, proposal);
      else if (method) await acceptPenaltyAndJoin(round.roundId, method, proposal);
      setProposal(null); setAccepted(false); setChoice(null); setRevisionRequired(false);
      await onUpdated(); setMessage(revisionMode ? "Cobrança atualizada" : "Você entrou na lista");
    } catch {
      setAccepted(false);
      try {
        const latest = await getPenaltyProposal(round.roundId, revisionMode);
        if (latest.penalidades.length || revisionRequired) setProposal(latest);
        else { setProposal(null); setPaymentOpen(true); }
        setError("Não foi possível confirmar. Confira os valores atualizados e tente novamente.");
      } catch { setError("Não foi possível atualizar a proposta. Cancele e tente novamente."); }
    } finally { submitting.current = false; setBusy(false); }
  }

  async function submit(join: boolean) {
    if (!canChange || submitting.current) return;
    if (!join && !await confirm({ title: "Sair da lista?", description: "Você será retirado da lista desta rodada. Enquanto a lista estiver aberta, poderá entrar novamente." })) return;
    submitting.current = true;
    setBusy(true); setError(""); setMessage("");
    try {
      await setOwnRegistration(round.roundId, join, method, paymentsAvailable);
      await onUpdated();
      setChoice(null);
      setPaymentOpen(false);
      setMessage(join ? "Você entrou na lista" : "Você saiu da lista");
    } catch {
      if (join) {
        try {
          const latest = await getPenaltyProposal(round.roundId);
          if (latest.penalidades.length) { setPaymentOpen(false); setAccepted(false); setProposal(latest); }
        } catch { /* O erro de inscrição permanece visível. */ }
      }
      setError(join ? "Não foi possível entrar na lista. Tente novamente." : "Não foi possível sair da lista. Tente novamente.");
    } finally { submitting.current = false; setBusy(false); }
  }

  async function saveMethod() {
    if (!canChange || !registration || !method || submitting.current) return;
    submitting.current = true;
    setBusy(true); setError(""); setMessage("");
    try {
      await changePaymentMethod(registration.id, method);
      await onUpdated();
      setChoice(null);
      setPaymentOpen(false);
      setMessage("Forma de pagamento atualizada.");
    } catch { setError("Não foi possível alterar a forma de pagamento. Tente novamente."); }
    finally { submitting.current = false; setBusy(false); }
  }

  const registrationStatus = <p className={`flex items-center text-xs font-black text-neutral-950 ${onRacha ? "gap-1.5" : "gap-2"}`}>
    {registration && <AppIcon icon={CircleCheck} size={16} className="shrink-0 text-emerald-700" />}
    {registration ? "VOCÊ ESTÁ NA LISTA" : "Você ainda não está na lista."}
  </p>;
  const paymentStatus = registration && <p className="text-sm text-zinc-700">{paymentMethodLabel(registration.paymentMethod)} · {registration.paymentStatus === "recebido" ? "Recebido" : "Pendente"}</p>;
  const openPayment = registration && !revisionRequired && paymentsAvailable && !paymentOpen && (canChange || method === "pix") && <button type="button" onClick={() => setPaymentOpen(true)} className={onRacha ? "min-h-11 rounded-md px-1 text-left text-sm font-semibold underline hover:bg-zinc-100" : "min-h-11 text-sm font-semibold underline"}>{canChange ? "Ver ou alterar pagamento" : "Ver dados PIX"}</button>;
  const closePayment = paymentOpen && <button type="button" disabled={busy} onClick={() => { setPaymentOpen(false); setChoice(null); }} className={onRacha && registration ? "fk-secondary px-2" : "fk-secondary w-full"}>{registration ? "Fechar pagamento" : "Cancelar inscrição"}</button>;
  const reviewPayment = registration && revisionRequired && <button type="button" disabled={busy || !profile.active} onClick={() => void startJoin()} className={onRacha ? "fk-secondary px-2" : "fk-secondary w-full"}>Revisar cobrança</button>;
  const leaveAction = canChange && registration && <button type="button" disabled={busy} onClick={() => void submit(false)} className={onRacha ? "inline-flex min-h-11 min-w-11 shrink-0 items-center gap-1.5 rounded-md px-1 text-sm font-semibold text-red-800 hover:bg-red-50 disabled:opacity-60" : "fk-secondary w-full"}>
    <AppIcon icon={LogOut} size={16} />
    {busy ? "AGUARDE..." : onRacha ? "Sair da lista" : "SAIR DA LISTA"}
  </button>;

  return <section aria-busy={busy} className={onRacha ? "space-y-1 rounded-lg border border-zinc-200 bg-white px-3 pt-2 pb-1" : layout === "home" ? "space-y-3 border-t border-zinc-200 pt-4" : "fk-section space-y-3"}>
    {confirmationDialog}
    {proposal && <dialog ref={penaltyDialog} aria-labelledby="penalty-title" onCancel={event => { event.preventDefault(); if (!busy) { setProposal(null); setAccepted(false); setChoice(null); } }} className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded-lg border border-zinc-200 bg-white p-5 text-zinc-950 backdrop:bg-black/40">
      <h3 id="penalty-title" className="text-lg font-black">Aviso de penalidade</h3>
      <p className="mt-3 text-sm text-zinc-700">{proposal.penalidades.length ? "Devido à sua ausência em rachas anteriores, você possui penalidades pendentes. Para participar deste racha, será necessário aceitar o valor adicional informado abaixo." : "Sua cobrança foi alterada. Confira e aceite o valor atualizado para participar."}</p>
      <p className="mt-3 text-sm font-bold">{proposal.penalidades.length} {proposal.penalidades.length === 1 ? "penalidade" : "penalidades"}</p>
      <ul className="mt-1 text-sm text-zinc-700">{proposal.detalhes.map(item => <li key={item.id}>Falta: {item.data ? item.data.slice(0, 10).split("-").reverse().join("/") : "Data indisponível"}</li>)}</ul>
      <dl className="my-4 space-y-2 rounded-lg bg-red-50 p-3 text-sm"><div className="flex justify-between gap-3"><dt>Valor do racha</dt><dd>{(proposal.valor_racha_centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</dd></div><div className="flex justify-between gap-3 font-bold text-red-700"><dt>Penalidades</dt><dd>{(proposal.penalidade_centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</dd></div><div className="flex justify-between gap-3 border-t border-red-200 pt-2 text-base font-black"><dt>Total a pagar</dt><dd>{(proposal.total_centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</dd></div></dl>
      {!revisionMode && <PaymentChoice value={method} onChange={setChoice} disabled={busy} />}
      {method === "pix" && <div className="mt-3"><PixCard totalCentavos={proposal.total_centavos} /></div>}
      <label className="my-4 flex items-start gap-2 text-sm font-bold"><input type="checkbox" checked={accepted} disabled={busy} onChange={event => setAccepted(event.target.checked)} className="mt-1 accent-red-700" />{proposal.penalidades.length ? "Estou ciente da penalidade e aceito pagar o valor total para participar deste racha." : "Estou ciente do valor atualizado e aceito pagar o total para participar deste racha."}</label>
      {error && <p role="alert" className="mb-3 text-sm font-bold text-red-700">{error}</p>}
      <div className="grid grid-cols-2 gap-2"><button type="button" autoFocus disabled={busy} onClick={() => { setProposal(null); setAccepted(false); setChoice(null); setError(""); }} className="fk-secondary">Cancelar</button><button type="button" disabled={busy || !accepted || (!revisionMode && !method)} onClick={() => void acceptAndJoin()} className="fk-primary">{busy ? "Aguarde..." : "Aceitar e continuar"}</button></div>
    </dialog>}
    {layout === "default" && <h3 className="text-xs font-bold text-zinc-500">Sua inscrição</h3>}
    {onRacha ? <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">{registrationStatus}{paymentStatus}</div> : registrationStatus}
    {!registration && canChange && paymentOpen && <p className="text-sm text-zinc-600">Sua entrada na lista só será confirmada após selecionar uma forma de pagamento.</p>}
    {!onRacha && paymentStatus}
    {!paymentsAvailable && <p role="status" className="text-sm text-zinc-600">Pagamentos temporariamente indisponíveis. Tente novamente mais tarde.</p>}
    {registration && revisionRequired && <div className="space-y-2"><p role="status" className="text-sm font-bold text-red-700">Sua cobrança mudou. Confira e aceite os valores atualizados.</p>{!onRacha && reviewPayment}</div>}
    {!onRacha && openPayment}
    {paymentOpen && canChange && paymentsAvailable && <PaymentChoice value={method} onChange={setChoice} disabled={busy} />}
    {paymentOpen && method === "pix" && <PixCard />}
    {paymentOpen && canChange && registration && method !== registration.paymentMethod && method && <button disabled={busy} onClick={saveMethod} className="fk-primary w-full">{busy ? "SALVANDO..." : "SALVAR FORMA DE PAGAMENTO"}</button>}
    {(!onRacha || !registration) && closePayment}
    {onRacha && (reviewPayment || openPayment || (registration && closePayment) || leaveAction) && (
      <div className="flex items-stretch justify-between gap-x-1">
        {reviewPayment}
        {openPayment}
        {registration && closePayment}
        {leaveAction}
      </div>
    )}
    {message && (message === "Você saiu da lista" ? <p role="status" className="text-xs font-bold text-zinc-700">{message}</p> : <SuccessFeedback>{message}</SuccessFeedback>)}
    {error && !proposal && <p role="alert" className="text-sm font-bold text-red-700">{error}</p>}
    {canChange ? registration ? !onRacha && leaveAction : <button disabled={busy || (paymentOpen && !method) || !paymentsAvailable} onClick={() => paymentOpen ? submit(true) : startJoin()} className="fk-primary w-full"><AppIcon icon={ListPlus} size={16} />{busy ? "ENTRANDO..." : paymentOpen ? "CONFIRMAR INSCRIÇÃO" : "ENTRAR NA LISTA"}</button> : <p className="text-sm text-zinc-600">{round.status === "finalizado" ? "Racha finalizado. Inscrições preservadas." : "Lista fechada para inscrições e saídas."}</p>}
  </section>;
}
