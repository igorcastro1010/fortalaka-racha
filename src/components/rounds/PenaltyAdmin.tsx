"use client";

import { useCallback, useEffect, useState } from "react";
import { DisclosureSummary, SuccessFeedback } from "@/components/ui/AppIcon";
import { PlayerIdentity } from "@/components/players/PlayerIdentity";
import { penaltyRpc } from "@/lib/rounds/penalties";
import { money, parseAmount } from "@/lib/payments/summary";

type Penalty = { id: string; jogador_id: string; nome: string; avatar_url: string | null; data_falta: string | null; valor_centavos: number; status: string; aceito_em: string | null; quitado_em: string | null };
type Panel = { valor_padrao_centavos: number; penalidades: Penalty[]; historico_configuracao: { anterior: number; novo: number; responsavel: string; data: string; motivo: string | null }[] };

export function PenaltyAdmin() {
  const [panel, setPanel] = useState<Panel | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [amount, setAmount] = useState("");
  const [configReason, setConfigReason] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("todos");
  const readPanel = useCallback(() => {
    return Promise.resolve(penaltyRpc("ler_painel_penalidades")).then(({ data, error }) => {
      if (error || !data) throw error;
      setPanel(data as Panel); setAmount(String(data.valor_padrao_centavos / 100).replace(".", ","));
    }).catch(() => { setError("Não foi possível carregar as penalidades."); })
      .finally(() => { setBusy(false); });
  }, []);
  useEffect(() => { void readPanel(); }, [readPanel]);

  async function load() {
    setBusy(true); setError("");
    await readPanel();
  }
  async function save(event: React.FormEvent) {
    event.preventDefault(); if (busy) return;
    setMessage("");
    try {
      const value = parseAmount(amount);
      if (value === null || configReason.trim().length < 3) throw new Error();
      setBusy(true); setError("");
      const { error } = await penaltyRpc("configurar_penalidade_com_motivo", { p_centavos: Math.round(value * 100), p_motivo: configReason.trim() });
      if (error) throw error;
      setConfigReason(""); setMessage("Valor padrão atualizado."); await load();
    } catch { setError("Não foi possível salvar o valor padrão."); }
    finally { setBusy(false); }
  }
  const entries = panel?.penalidades.filter(p => p.nome.toLocaleLowerCase("pt-BR").includes(search.toLocaleLowerCase("pt-BR")) && (filter === "todos" || p.status === filter)) ?? [];
  const pendingByPlayer = new Map<string, number>();
  for (const item of panel?.penalidades ?? []) if (item.status === "pendente" || item.status === "aceita") pendingByPlayer.set(item.jogador_id, (pendingByPlayer.get(item.jogador_id) ?? 0) + item.valor_centavos);
  return <section className="mt-2 space-y-3 border-t border-zinc-200 pt-3" aria-label="Gestão de penalidades">
    <h3 className="text-base font-black">Penalidades da rodada</h3>
    <div aria-busy={busy} className="space-y-3">
      {error && <div><p role="alert" className="text-sm text-red-700">{error}</p>{!panel && <button type="button" onClick={() => void load()} className="fk-secondary">Tentar novamente</button>}</div>}
      {message && <SuccessFeedback>{message}</SuccessFeedback>}
      {busy && <p role="status" className="text-sm">Carregando...</p>}
      {panel && <>
        <form onSubmit={save} className="space-y-2"><label className="block text-sm font-bold">Penalidade padrão (R$)<input className="fk-field mt-1" inputMode="decimal" value={amount} onChange={event => setAmount(event.target.value)} disabled={busy} /></label><label className="block text-sm font-bold">Motivo da alteração<input className="fk-field mt-1" value={configReason} onChange={event => setConfigReason(event.target.value)} minLength={3} maxLength={500} disabled={busy} required /></label><button className="fk-secondary w-full" disabled={busy || configReason.trim().length < 3}>Salvar valor padrão</button><p className="text-xs text-zinc-600">O novo valor vale apenas para faltas futuras.</p></form>
        <dl className="grid grid-cols-3 gap-2 text-sm">{["pendente", "quitada", "isenta"].map(status => { const rows = panel.penalidades.filter(p => p.status === status || (status === "pendente" && p.status === "aceita")); return <div key={status}><dt className="capitalize">{status}</dt><dd className="font-bold">{rows.length} · {money(rows.reduce((sum, p) => sum + p.valor_centavos, 0))}</dd></div>; })}</dl>
        <label className="block text-sm font-bold">Buscar jogador<input className="fk-field mt-1" value={search} onChange={event => setSearch(event.target.value)} /></label>
        <label className="block text-sm font-bold">Status<select className="fk-field mt-1" value={filter} onChange={event => setFilter(event.target.value)}><option value="todos">Todos</option><option value="pendente">Pendente</option><option value="aceita">Aceita</option><option value="quitada">Quitada</option><option value="isenta">Isenta</option></select></label>
        <div className="divide-y divide-zinc-200">{entries.map(p => <div key={p.id} className="py-3"><PlayerIdentity playerId={p.jogador_id} name={p.nome} avatarUrl={p.avatar_url} size="md" /><p className="mt-2 text-sm">Falta: {p.data_falta?.slice(0, 10).split("-").reverse().join("/") ?? "Data indisponível"} · {money(p.valor_centavos)} · {p.status}</p><p className="text-xs text-zinc-600">Pendente do jogador: {money(pendingByPlayer.get(p.jogador_id) ?? 0)}</p>{p.aceito_em && <p className="text-xs text-zinc-600">Último aceite em {new Date(p.aceito_em).toLocaleDateString("pt-BR")}{!p.quitado_em && p.status === "pendente" ? " · pagamento pendente" : ""}</p>}{p.quitado_em && <p className="text-xs text-zinc-600">Quitada em {new Date(p.quitado_em).toLocaleDateString("pt-BR")}</p>}<PenaltyActions penalty={p} onUpdated={load} /></div>)}</div>
        <details><DisclosureSummary className="min-h-11 text-sm font-bold">Histórico do valor padrão</DisclosureSummary>{panel.historico_configuracao.map((h, index) => <p key={`${h.data}-${index}`} className="py-1 text-xs">{new Date(h.data).toLocaleDateString("pt-BR")} · {h.responsavel}: {money(h.anterior)} → {money(h.novo)}{h.motivo ? ` · ${h.motivo}` : ""}</p>)}</details>
      </>}
    </div>
  </section>;
}

type History = { acao: string; responsavel: string; motivo: string | null; valor_centavos: number; data: string };
function PenaltyActions({ penalty, onUpdated }: { penalty: Penalty; onUpdated: () => Promise<void> }) {
  const [history, setHistory] = useState<History[] | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function readHistory() {
    setBusy(true); setError("");
    try { const { data, error } = await penaltyRpc("ler_historico_penalidade", { p_id: penalty.id }); if (error) throw error; setHistory(data as History[]); }
    catch { setError("Não foi possível carregar o histórico."); } finally { setBusy(false); }
  }
  async function exempt(event: React.FormEvent) {
    event.preventDefault(); if (busy || reason.trim().length < 3) return;
    setBusy(true); setError("");
    try { const { error } = await penaltyRpc("isentar_penalidade", { p_id: penalty.id, p_motivo: reason.trim() }); if (error) throw error; await onUpdated(); setReason(""); setHistory(null); }
    catch { setError("Não foi possível isentar. Atualize os dados e tente novamente."); } finally { setBusy(false); }
  }
  return <details className="mt-2"><summary onClick={() => { if (!history && !busy) void readHistory(); }} className="min-h-11 cursor-pointer content-center text-sm font-bold">Histórico e ações</summary>
    {history?.map((item, index) => <p key={`${item.data}-${index}`} className="py-1 text-xs">{new Date(item.data).toLocaleString("pt-BR")} · {item.acao} · {item.responsavel} · {money(item.valor_centavos)}{item.motivo ? ` · ${item.motivo}` : ""}</p>)}
    {(penalty.status === "pendente" || penalty.status === "aceita") && <form onSubmit={exempt} className="space-y-2"><label className="block text-sm font-bold">Justificativa da isenção<textarea className="fk-field mt-1" minLength={3} maxLength={500} value={reason} onChange={event => setReason(event.target.value)} disabled={busy} required /></label><button className="fk-secondary w-full" disabled={busy || reason.trim().length < 3}>Isentar esta penalidade</button></form>}
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
  </details>;
}
