"use client";

import { useState } from "react";
import { PlayerIdentity } from "@/components/players/PlayerIdentity";
import { createClient } from "@/lib/supabase/client";
import { money, parseAmount } from "@/lib/payments/summary";

type Penalty = { id: string; jogador_id: string; nome: string; avatar_url: string | null; data_falta: string | null; valor_centavos: number; status: string; aceito_em: string | null; quitado_em: string | null };
type Panel = { valor_padrao_centavos: number; penalidades: Penalty[]; historico_configuracao: { anterior: number; novo: number; responsavel: string; data: string }[] };

export function PenaltyAdmin() {
  const [panel, setPanel] = useState<Panel | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [amount, setAmount] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("todos");
  async function load() {
    setBusy(true); setError("");
    try {
      const { data, error } = await createClient().rpc("ler_painel_penalidades");
      if (error || !data) throw error;
      setPanel(data as Panel); setAmount(String(data.valor_padrao_centavos / 100).replace(".", ","));
    } catch { setError("Não foi possível carregar as penalidades."); }
    finally { setBusy(false); }
  }
  async function save(event: React.FormEvent) {
    event.preventDefault(); if (busy) return;
    try {
      const value = parseAmount(amount);
      if (value === null) throw new Error();
      setBusy(true); setError("");
      const { error } = await createClient().rpc("configurar_penalidade", { p_centavos: Math.round(value * 100) });
      if (error) throw error;
      await load();
    } catch { setError("Não foi possível salvar o valor padrão."); }
    finally { setBusy(false); }
  }
  const entries = panel?.penalidades.filter(p => p.nome.toLocaleLowerCase("pt-BR").includes(search.toLocaleLowerCase("pt-BR")) && (filter === "todos" || p.status === filter)) ?? [];
  return <section className="fk-section"><details onToggle={event => { const value = event.currentTarget.open; setOpen(value); if (value) void load(); }}>
    <summary className="min-h-11 cursor-pointer content-center font-bold">Penalidades</summary>
    {open && <div aria-busy={busy} className="space-y-4">
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {busy && <p role="status" className="text-sm">Carregando...</p>}
      {panel && <>
        <form onSubmit={save} className="space-y-2"><label className="block text-sm font-bold">Penalidade padrão (R$)<input className="fk-field mt-1" inputMode="decimal" value={amount} onChange={event => setAmount(event.target.value)} disabled={busy} /></label><button className="fk-secondary w-full" disabled={busy}>Salvar valor padrão</button><p className="text-xs text-zinc-600">O novo valor vale apenas para faltas futuras.</p></form>
        <dl className="grid grid-cols-3 gap-2 text-sm">{["pendente", "quitada", "isenta"].map(status => { const rows = panel.penalidades.filter(p => p.status === status); return <div key={status}><dt className="capitalize">{status}</dt><dd className="font-bold">{rows.length} · {money(rows.reduce((sum, p) => sum + p.valor_centavos, 0))}</dd></div>; })}</dl>
        <label className="block text-sm font-bold">Buscar jogador<input className="fk-field mt-1" value={search} onChange={event => setSearch(event.target.value)} /></label>
        <label className="block text-sm font-bold">Status<select className="fk-field mt-1" value={filter} onChange={event => setFilter(event.target.value)}><option value="todos">Todos</option><option value="pendente">Pendente</option><option value="quitada">Quitada</option><option value="isenta">Isenta</option></select></label>
        <div className="divide-y divide-zinc-200">{entries.map(p => <div key={p.id} className="py-3"><PlayerIdentity playerId={p.jogador_id} name={p.nome} avatarUrl={p.avatar_url} size="md" /><p className="mt-2 text-sm">Falta: {p.data_falta?.slice(0, 10).split("-").reverse().join("/") ?? "Data indisponível"} · {money(p.valor_centavos)} · {p.status}</p><p className="text-xs text-zinc-600">Pendente do jogador: {money(panel.penalidades.filter(item => item.jogador_id === p.jogador_id && (item.status === "pendente" || item.status === "aceita")).reduce((sum, item) => sum + item.valor_centavos, 0))}</p>{p.aceito_em && <p className="text-xs text-zinc-600">Aceita em {new Date(p.aceito_em).toLocaleDateString("pt-BR")}{!p.quitado_em && p.status === "pendente" ? " · pagamento pendente" : ""}</p>}{p.quitado_em && <p className="text-xs text-zinc-600">Quitada em {new Date(p.quitado_em).toLocaleDateString("pt-BR")}</p>}</div>)}</div>
        <details><summary className="cursor-pointer text-sm font-bold">Histórico do valor padrão</summary>{panel.historico_configuracao.map((h, index) => <p key={`${h.data}-${index}`} className="py-1 text-xs">{new Date(h.data).toLocaleDateString("pt-BR")} · {h.responsavel}: {money(h.anterior)} → {money(h.novo)}</p>)}</details>
      </>}
    </div>}
  </details></section>;
}
