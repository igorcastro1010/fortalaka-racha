"use client";

import { Save, Wallet } from "lucide-react";
import { AppIcon, SuccessFeedback } from "@/components/ui/AppIcon";
import { useEffect, useRef, useState } from "react";
import { PlayerIdentity } from "@/components/players/PlayerIdentity";
import { getRoundPenaltyCharges, PaymentConflictError, updatePayment, type PenaltyCharge } from "@/lib/payments/repository";
import { buildFinancialSummary, money, parseAmount, paymentMethodLabel, type PaymentStatus } from "@/lib/payments/summary";
import type { RoundParticipant } from "@/lib/teams/repository";

export function RoundFinance({ roundId, participants, onUpdated }: { roundId: string; participants: RoundParticipant[]; onUpdated: () => void | Promise<void> }) {
  const summary = buildFinancialSummary(participants);
  const [charges, setCharges] = useState<Record<string, PenaltyCharge> | null>(null);
  const [chargeError, setChargeError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    getRoundPenaltyCharges(roundId).then(data => {
      if (active) {
        setCharges(data);
        setChargeError(false);
      }
    }).catch(() => { if (active) setChargeError(true); });
    return () => { active = false; };
  }, [roundId, participants, retry]);
  const penaltyRevenue = participants.reduce((sum, p) => {
    const c = charges?.[p.id];
    return sum + (c && !c.conflito && p.paymentStatus === 'recebido' && Math.round((p.paymentAmount ?? -1) * 100) === c.total_centavos ? c.penalidade_centavos : 0);
  }, 0);
  const pendingTotal = participants.reduce((sum, p) => {
    if (p.paymentStatus === 'recebido' || p.status !== 'confirmado') return sum;
    const c = charges?.[p.id];
    if (c && !c.conflito) return sum + c.total_centavos;
    return sum + (p.paymentAmount != null ? Math.round(p.paymentAmount * 100) : 0);
  }, 0);
  const withoutAmount = participants.filter(p => p.status === 'confirmado' && p.paymentStatus !== 'recebido' && p.paymentAmount == null && !charges?.[p.id]).length;
  const visible = participants;
  return <section aria-label="Financeiro da rodada" className="mt-2 space-y-3 border-t border-zinc-200 pt-3">
    <h3 className="flex items-center gap-2 text-lg font-black"><AppIcon icon={Wallet} className="text-red-700" />Financeiro da rodada</h3>
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
      <div><dt className="text-sm text-zinc-600">Recebidos</dt><dd className="text-xl font-black tabular-nums">{summary.received}</dd></div>
      <div><dt className="text-sm text-zinc-600">Pendentes</dt><dd className="text-xl font-black tabular-nums">{summary.pending}</dd></div>
      <div className="col-span-2 border-t border-zinc-200 pt-3"><dt className="text-sm text-zinc-600">Total arrecadado</dt><dd className="text-2xl font-black tabular-nums">{money(summary.collectedCents)}</dd></div>
      {charges && <><div><dt className="text-xs text-zinc-600">Receita de participação e outros</dt><dd className="text-sm font-bold">{money(summary.collectedCents - penaltyRevenue)}</dd></div><div><dt className="text-xs text-zinc-600">Receita de penalidades</dt><dd className="text-sm font-bold">{money(penaltyRevenue)}</dd></div></>}
      <div className="col-span-2"><dt className="text-xs text-zinc-600">Valor pendente cadastrado</dt><dd className="text-sm font-bold tabular-nums">{money(pendingTotal)}</dd></div>
    </dl>
    {withoutAmount > 0 && <p className="text-sm text-zinc-600">{withoutAmount} {withoutAmount === 1 ? "inscrição sem valor informado" : "inscrições sem valor informado"}.</p>}
    {charges === null && !chargeError && <p role="status" className="text-sm text-zinc-600">Carregando cobranças...</p>}
    {chargeError && <div><p role="alert" className="text-sm text-red-700">Não foi possível consultar as penalidades. Atualize antes de alterar pagamentos.</p><button type="button" className="fk-secondary mt-2" onClick={() => { setCharges(null); setChargeError(false); setRetry(value => value + 1); }}>Atualizar cobranças</button></div>}
    <div className="divide-y divide-zinc-200">{visible.map(player => <PaymentEditor key={player.id} participant={player} charge={charges?.[player.id]} chargesReady={charges !== null && !chargeError} onUpdated={onUpdated} />)}</div>
    {!visible.length && <p className="text-sm text-zinc-600">Nenhum pagamento para conferir nesta rodada.</p>}
  </section>;
}

function PaymentEditor({ participant, charge, chargesReady, onUpdated }: { participant: RoundParticipant; charge?: PenaltyCharge; chargesReady: boolean; onUpdated: () => void | Promise<void> }) {
  const [open, setOpen] = useState(false);
  return <details className="min-w-0 py-3" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary className="min-h-11 cursor-pointer text-sm font-bold">
      <span className="ml-1 break-words">{participant.name}</span>
      <span className={`ml-2 text-xs ${participant.paymentStatus === "recebido" ? "text-emerald-700" : "text-zinc-600"}`}>{participant.paymentStatus === "recebido" ? "Recebido" : "Pendente"}</span>
      {participant.status !== "confirmado" && <span className="ml-2 text-xs text-zinc-600">Fora da lista</span>}
    </summary>
    {open && <PaymentFields participant={participant} charge={charge} chargesReady={chargesReady} onUpdated={onUpdated} />}
  </details>;
}

function PaymentFields({ participant, charge, chargesReady, onUpdated }: { participant: RoundParticipant; charge?: PenaltyCharge; chargesReady: boolean; onUpdated: () => void | Promise<void> }) {
  const [amount, setAmount] = useState(participant.paymentAmount == null ? "" : String(participant.paymentAmount).replace(".", ","));
  const [status, setStatus] = useState<PaymentStatus>(participant.paymentStatus ?? "pendente");
  const [source, setSource] = useState({ status: participant.paymentStatus ?? "pendente", amount: participant.paymentAmount ?? null });
  const changedExternally = source.status !== (participant.paymentStatus ?? "pendente") || source.amount !== (participant.paymentAmount ?? null);
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || changedExternally) return;
    setError(""); setMessage("");
    let value: number | null;
    try {
      value = charge ? charge.total_centavos / 100 : parseAmount(amount);
      if (status === "recebido" && value === null) throw new Error("Informe o valor recebido antes de confirmar o pagamento.");
    } catch (e) { setError(e instanceof Error ? e.message : "Confira o valor informado."); return; }
    submitting.current = true; setBusy(true);
    try {
      await updatePayment(participant.id, status, value, source);
      setSource({ status, amount: value });
      await onUpdated();
      setMessage("Pagamento atualizado.");
    } catch (error) {
      setError(error instanceof PaymentConflictError ? error.message : 'Não foi possível salvar o pagamento. Confira o valor e tente novamente.');
      if (error instanceof PaymentConflictError) await onUpdated();
    }
    finally { submitting.current = false; setBusy(false); }
  }
  return <form onSubmit={save} aria-label={`Pagamento de ${participant.name}`} aria-busy={busy} className="mt-3 space-y-3">
      <PlayerIdentity playerId={participant.jogadorId} name={participant.name} avatarUrl={participant.avatarUrl} size="md" className="text-sm" />
      <p className="text-sm text-zinc-600">{paymentMethodLabel(participant.paymentMethod)}{participant.status !== "confirmado" ? " · Fora da lista" : ""}</p>
      {charge ? <dl className="space-y-1 text-sm"><div><dt>Participação</dt><dd className="font-bold">{money(charge.valor_racha_centavos)}</dd></div><div><dt>Penalidades</dt><dd className="font-bold text-red-700">{money(charge.penalidade_centavos)}</dd></div><div><dt>Total devido</dt><dd className="font-bold">{money(charge.total_centavos)}</dd></div></dl> : <label className="block text-sm font-bold">Valor (R$)<input className="fk-field mt-1" inputMode="decimal" autoComplete="off" value={amount} disabled={busy || !chargesReady} onChange={event => setAmount(event.target.value)} placeholder="Não informado" /></label>}
      {charge?.conflito && <p role="alert" className="text-sm text-red-700">Esta cobrança precisa ser revisada: as penalidades ou o recebimento mudaram.</p>}
      <label className="block text-sm font-bold">Status financeiro<select className="fk-field mt-1" value={status} disabled={busy} onChange={event => setStatus(event.target.value as PaymentStatus)}><option value="pendente">Pendente</option><option value="recebido">Recebido</option></select></label>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {message && <SuccessFeedback>{message}</SuccessFeedback>}
      {changedExternally && !busy && <p role="alert" className="text-sm text-red-700">Este pagamento mudou. Feche e reabra os detalhes para conferir os dados antes de salvar.</p>}
      <button className="fk-primary w-full" disabled={busy || changedExternally || !chargesReady || charge?.conflito}><Save size={18} aria-hidden="true" />{busy ? "Salvando..." : "Salvar pagamento"}</button>
    </form>;
}
