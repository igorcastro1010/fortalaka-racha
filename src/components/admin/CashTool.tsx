"use client";

import { useRef, useState, type FormEvent } from "react";
import { useViewData } from "@/components/live/useViewData";
import { useConfirmation } from "@/components/ui/useConfirmation";
import { adminOperation, exportCsv, fortalezaToday, formatMoney, monthBounds, parseMoney } from "@/lib/admin/operations";

export const cashCategories = [
  ["quadra", "Aluguel da quadra"], ["bolas", "Bolas"], ["coletes", "Coletes"], ["equipamentos", "Equipamentos"],
  ["manutencao", "Manutenção"], ["outras", "Outras despesas"],
] as const;
const categories = [...cashCategories, ["extraordinaria", "Receita extraordinária"], ["participacao", "Participação"], ["penalidade", "Penalidade"]] as const;
const categoryLabel = (value: string) => categories.find(([id]) => id === value)?.[1] ?? value;
const inputStyle = "min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm";
type LedgerEntry = {
  id: string; data: string; tipo: string; categoria: string; valor_centavos: number;
  descricao: string; forma: string | null; responsavel: string | null;
  reverte: string | null; estornado: boolean; automatico: boolean;
};
export type CashSummary = { configurado: false } | {
  configurado: true; inicio: string; saldo_inicial: number; saldo_final: number; saldo_disponivel: number;
  receitas: number; despesas: number; participacoes: number; penalidades: number; pendente: number; lancamentos: LedgerEntry[];
};

export default function CashTool() {
  const [month, setMonth] = useState(() => fortalezaToday().slice(0, 7));
  const [category, setCategory] = useState("");
  const [type, setType] = useState("despesa");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const retry = useRef<{ key: string; id: string } | null>(null);
  const { confirm, confirmationDialog } = useConfirmation();
  const state = useViewData(`cash:${month}`, ["payments"], signal => adminOperation<CashSummary>("ler_caixa", monthBounds(month), signal));
  const data = state.data;
  const entries = data?.configurado ? data.lancamentos.filter(entry => !category || entry.categoria === category) : [];

  async function write(name: string, args: Record<string, unknown>, message: string) {
    if (inFlight.current) return false;
    inFlight.current = true;
    setBusy(true);
    setNotice(""); setError("");
    try {
      await adminOperation(name, args);
      state.reload();
      setNotice(message);
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível gravar.");
      return false;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>, opening = false) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const cents = parseMoney(String(fields.get("valor")));
    if (cents === null || (!opening && cents <= 0)) { setError("Informe um valor válido em reais."); return; }
    if (opening) {
      if (await confirm({ title: "Iniciar controle do caixa?", description: "Confira a data e o saldo inicial. Pagamentos anteriores não entram automaticamente." })) {
        await write("configurar_caixa", { p_inicio: fields.get("data"), p_saldo_centavos: cents }, "Caixa aberto.");
      }
      return;
    }
    const args = { p_tipo: type, p_categoria: type === "receita" ? "extraordinaria" : fields.get("categoria"),
      p_centavos: cents, p_data: fields.get("data"), p_descricao: fields.get("descricao"), p_forma: fields.get("forma") || null };
    const key = JSON.stringify(args);
    if (retry.current?.key !== key) retry.current = { key, id: crypto.randomUUID() };
    if (await write("registrar_caixa", { ...args, p_requisicao: retry.current.id }, "Lançamento registrado.")) {
      retry.current = null;
      form.reset();
    }
  }

  return <section className="fk-section mt-2 space-y-3" aria-label="Caixa geral">
    {confirmationDialog}
    <h3 className="text-lg font-black">Caixa geral</h3>
    {state.loading && <p role="status">Carregando caixa…</p>}
    {state.error && <p role="alert">{state.error} <button type="button" onClick={state.reload} className="min-h-11 underline">Tentar novamente</button></p>}
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
    {data && !data.configurado && <form onSubmit={event => void submit(event, true)} className="grid gap-2">
      <p className="text-sm text-zinc-600">Confira o saldo real e defina quando começa o controle.</p>
      <label>Data de início<input className={inputStyle} type="date" name="data" required min={fortalezaToday()} defaultValue={fortalezaToday()} /></label>
      <label>Saldo inicial (R$)<input className={inputStyle} type="text" name="valor" inputMode="decimal" required /></label>
      <button type="submit" disabled={busy} className="fk-primary">Abrir caixa</button>
    </form>}
    {data?.configurado && <>
      <label className="block text-xs font-bold">Mês do extrato <input type="month" className={inputStyle} value={month} onChange={event => { if (event.target.value) setMonth(event.target.value); }} /></label>
      <dl className="grid grid-cols-2 gap-2 text-xs">
        {[
          ["Saldo disponível",data.saldo_disponivel],["A receber no mês",data.pendente],["Receitas no mês",data.receitas],
          ["Despesas no mês",data.despesas],["Participações",data.participacoes],["Penalidades",data.penalidades],
          ["Saldo inicial do mês",data.saldo_inicial],["Saldo final do mês",data.saldo_final],
        ].map(([label,value]) => <div key={label} className="rounded-lg bg-zinc-50 p-2"><dt>{label}</dt><dd className="mt-1 text-sm font-black">{formatMoney(Number(value))}</dd></div>)}
      </dl>
      <details><summary className="min-h-11 cursor-pointer content-center font-bold">Novo lançamento</summary>
        <form className="grid gap-2" onSubmit={event => void submit(event)}>
          <label>Tipo<select className={inputStyle} value={type} onChange={event => setType(event.target.value)}><option value="despesa">Despesa</option><option value="receita">Receita extraordinária</option></select></label>
          {type === "despesa" && <label>Categoria<select aria-label="Categoria" name="categoria" className={inputStyle}>{cashCategories.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>}
          <label>Valor (R$)<input className={inputStyle} name="valor" inputMode="decimal" required /></label>
          <label>Data<input className={inputStyle} name="data" type="date" required min={data.inicio} max={fortalezaToday()} defaultValue={fortalezaToday()} /></label>
          <label>Descrição<input className={inputStyle} name="descricao" required maxLength={200} /></label>
          <label>Forma<select className={inputStyle} name="forma"><option value="">Não informada</option><option value="pix">Pix</option><option value="dinheiro">Dinheiro</option><option value="outro">Outra</option></select></label>
          <button type="submit" disabled={busy} className="fk-primary">Registrar lançamento</button>
        </form>
      </details>
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex-1 text-xs font-bold">Categoria do extrato<select className={inputStyle} value={category} onChange={event => setCategory(event.target.value)}><option value="">Todas</option>{categories.map(([id,label]) => <option key={id} value={id}>{label}</option>)}</select></label>
        <button className="fk-secondary" type="button" disabled={!entries.length} onClick={() => exportCsv(`caixa-${month}`, [
          ["Data","Tipo","Categoria","Centavos","Descrição","Forma","Responsável","Estorno de"],
          ...entries.map(entry => [entry.data,entry.tipo,categoryLabel(entry.categoria),entry.valor_centavos,entry.descricao,entry.forma,entry.responsavel,entry.reverte]),
        ])}>Exportar CSV</button>
      </div>
      {entries.length === 0 && <p className="text-sm text-zinc-600">Nenhum lançamento neste filtro.</p>}
      <ul className="divide-y divide-zinc-200">
        {entries.map(entry => <li key={entry.id} className="space-y-1 py-2">
          <div className="flex justify-between gap-2 text-sm"><strong className="min-w-0 break-words">{entry.descricao}</strong><span className="shrink-0">{formatMoney(entry.valor_centavos)}</span></div>
          <p className="text-xs text-zinc-600">{entry.data} · {categoryLabel(entry.categoria)} · {entry.responsavel ?? "Sistema"} {entry.estornado && "· Estornado"} {entry.reverte && "· Estorno"}</p>
          {!entry.automatico && !entry.estornado && !entry.reverte && <details><summary className="min-h-11 cursor-pointer content-center text-sm font-bold text-red-800">Estornar</summary>
            <form className="grid gap-2" onSubmit={async event => {
              event.preventDefault();
              const reason = new FormData(event.currentTarget).get("motivo");
              if (await confirm({ title: "Estornar lançamento?", description: "Um lançamento inverso será adicionado ao extrato e o original ficará no histórico." })) {
                await write("reverter_caixa", { p_lancamento: entry.id, p_motivo: reason }, "Estorno registrado.");
              }
            }}><label>Motivo<input className={inputStyle} name="motivo" required maxLength={200} /></label><button type="submit" disabled={busy} className="fk-secondary">Confirmar estorno</button></form>
          </details>}
        </li>)}
      </ul>
    </>}
  </section>;
}
