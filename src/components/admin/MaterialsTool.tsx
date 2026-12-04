"use client";

import { useRef, useState, type FormEvent } from "react";
import { useViewData } from "@/components/live/useViewData";
import { adminOperation, formatMoney, parseMoney } from "@/lib/admin/operations";

const categories = [["bolas","Bolas"],["coletes","Coletes"],["apitos","Apitos"],["cronometros","Cronômetros"],
  ["bombas","Bombas de ar"],["bolsas","Bolsas"],["outros","Outros"]] as const;
const conditions = [["bom","Bom estado"],["manutencao","Necessita manutenção"],["danificado","Danificado"],["indisponivel","Indisponível"]] as const;
const movements = [["entrada","Entrada"],["saida","Saída"],["compra","Compra"],["perda","Perda"],["reposicao","Reposição"],["conservacao","Conservação"]] as const;
const inputStyle = "min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm";

type Material = { id: string; nome: string; categoria: string; estado: string; quantidade: number; minimo: number; responsavel: string };
type Inventory = {
  itens: Material[];
  historico: { id: string; tipo: string; nome: string; quantidade: number; estado: string; data: string; caixa_id: string | null;
    responsavel: string; registrado_por: string; descricao: string }[];
  despesas: { id: string; descricao: string; data: string; valor_centavos: number }[];
  caixa_ativo: boolean;
};

function options(items: readonly (readonly [string, string])[]) {
  return items.map(([id,label]) => <option value={id} key={id}>{label}</option>);
}

export default function MaterialsTool() {
  const [page, setPage] = useState(0);
  const [type, setType] = useState("entrada");
  const [materialId, setMaterialId] = useState("");
  const [expenseMode, setExpenseMode] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ error: boolean; text: string } | null>(null);
  const pending = useRef<{ key: string; id: string; sending: boolean } | null>(null);
  const state = useViewData(`materials:${page}`, ["payments"], signal => adminOperation<Inventory>("ler_materiais", { p_pagina: page }, signal));
  const data = state.data;
  const material = data?.itens.find(item => item.id === materialId);

  async function submit(event: FormEvent<HTMLFormElement>, register: boolean) {
    event.preventDefault();
    if (pending.current?.sending) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const price = type === "compra" && expenseMode === "new" ? parseMoney(String(fields.get("valor"))) : null;
    if (!register && type === "compra" && expenseMode === "new" && (price === null || price <= 0)) {
      setFeedback({ error: true, text: "Informe o valor da compra em reais." }); return;
    }
    const args = register
      ? { p_nome: fields.get("nome"), p_categoria: fields.get("categoria"), p_estado: fields.get("estado"),
        p_quantidade: Number(fields.get("quantidade")), p_minimo: Number(fields.get("minimo")), p_responsavel: fields.get("responsavel") }
      : { p_material: materialId, p_tipo: type, p_quantidade: type === "conservacao" ? 0 : Number(fields.get("quantidade")),
        p_estado: fields.get("estado"), p_responsavel: fields.get("responsavel"), p_descricao: fields.get("descricao"),
        p_despesa: type === "compra" && expenseMode === "existing" ? fields.get("despesa") : null, p_centavos: price };
    const key = JSON.stringify(args);
    const id = pending.current?.key === key ? pending.current.id : crypto.randomUUID();
    const submission = { key, id, sending: true };
    pending.current = submission;
    setFeedback(null);
    setBusy(true);
    try {
      await adminOperation(register ? "cadastrar_material" : "movimentar_material", { ...args, p_requisicao: id });
      pending.current = null;
      setPage(0);
      state.reload();
      form.reset();
      setFeedback({ error: false, text: register ? "Material cadastrado." : "Movimentação registrada." });
    } catch (cause) {
      submission.sending = false;
      setFeedback({ error: true, text: cause instanceof Error ? cause.message : "Não foi possível gravar a movimentação." });
    } finally { setBusy(false); }
  }

  return <section className="fk-section mt-2 space-y-3" aria-label="Controle de materiais">
    <h3 className="text-lg font-black">Materiais</h3>
    {state.loading && <p role="status">Carregando inventário…</p>}
    {state.error && <p role="alert">{state.error} <button type="button" className="min-h-11 underline" onClick={state.reload}>Tentar novamente</button></p>}
    {feedback && <p role={feedback.error ? "alert" : "status"}>{feedback.text}</p>}
    {data && <>
      <details><summary className="min-h-11 cursor-pointer content-center font-bold">Cadastrar equipamento</summary>
        <form className="grid gap-2" onSubmit={event => void submit(event,true)}>
          <label>Nome<input className={inputStyle} name="nome" required maxLength={100} /></label>
          <label>Categoria<select className={inputStyle} name="categoria">{options(categories)}</select></label>
          <label>Conservação<select className={inputStyle} name="estado">{options(conditions)}</select></label>
          <div className="grid grid-cols-2 gap-2">
            <label>Quantidade inicial<input className={inputStyle} type="number" min={0} max={99999} name="quantidade" required /></label>
            <label>Estoque mínimo<input className={inputStyle} type="number" min={0} max={99999} name="minimo" required /></label>
          </div>
          <label>Responsável<input className={inputStyle} name="responsavel" required maxLength={100} /></label>
          <button className="fk-primary" disabled={busy} type="submit">Salvar equipamento</button>
        </form>
      </details>
      {data.itens.length === 0 ? <p className="text-sm text-zinc-600">Nenhum equipamento registrado. Comece pelo inventário real.</p> : <ul className="divide-y divide-zinc-200">
        {data.itens.map(item => <li key={item.id} className="py-2">
          <div className="flex justify-between gap-2"><strong className="break-words">{item.nome}</strong><strong className="shrink-0">{item.quantidade} un.</strong></div>
          <p className="text-xs text-zinc-600">{conditions.find(([id])=>id===item.estado)?.[1]} · {item.responsavel}</p>
          {item.quantidade < item.minimo && <p className="text-xs font-bold text-red-800">Reposição necessária · mínimo {item.minimo}</p>}
        </li>)}
      </ul>}
      {data.itens.length > 0 && <details><summary className="min-h-11 cursor-pointer content-center font-bold">Registrar movimentação</summary>
        <form className="grid gap-2" onSubmit={event => void submit(event,false)}>
          <label>Equipamento<select aria-label="Equipamento" className={inputStyle} required value={materialId} onChange={event=>setMaterialId(event.target.value)}><option value="">Selecione</option>{data.itens.map(item=><option key={item.id} value={item.id}>{item.nome}</option>)}</select></label>
          <label>Movimento<select aria-label="Movimento" className={inputStyle} value={type} onChange={event=>setType(event.target.value)}>{options(movements)}</select></label>
          {type !== "conservacao" && <label>Quantidade<input className={inputStyle} type="number" name="quantidade" min={1} max={99999} required /></label>}
          <label>Conservação<select key={materialId + "-status"} name="estado" className={inputStyle} defaultValue={material?.estado}>{options(conditions)}</select></label>
          <label>Responsável<input key={materialId + "-owner"} className={inputStyle} name="responsavel" defaultValue={material?.responsavel} required maxLength={100} /></label>
          <label>Descrição<input className={inputStyle} name="descricao" required maxLength={200} /></label>
          {type === "compra" && <>
            <label>Despesa do Caixa<select aria-label="Despesa do Caixa" className={inputStyle} value={expenseMode} onChange={event=>setExpenseMode(event.target.value)}><option value="">Registrar somente no inventário</option><option value="existing" disabled={!data.despesas.length}>Vincular despesa existente</option><option value="new" disabled={!data.caixa_ativo}>Criar despesa associada</option></select></label>
            {expenseMode === "existing" && <label>Despesa<select aria-label="Despesa" className={inputStyle} name="despesa" required><option value="">Selecione</option>{data.despesas.map(item=><option key={item.id} value={item.id}>{item.data} · {item.descricao} · {formatMoney(item.valor_centavos)}</option>)}</select></label>}
            {expenseMode === "new" && <label>Valor (R$)<input className={inputStyle} name="valor" inputMode="decimal" required /></label>}
          </>}
          <button className="fk-primary" type="submit" disabled={busy}>Salvar movimentação</button>
        </form>
      </details>}
      <details><summary className="min-h-11 cursor-pointer content-center font-bold">Histórico de movimentos</summary>
        {data.historico.length === 0 && <p className="text-sm text-zinc-600">Nenhum movimento nesta página.</p>}
        <ul className="divide-y divide-zinc-200">{data.historico.slice(0,20).map(item=><li key={item.id} className="py-2 text-sm">
          <strong>{item.nome} · {movements.find(([id])=>id===item.tipo)?.[1] ?? "Inventário"} · {item.quantidade} un.</strong>
          <p>{item.descricao}</p><p className="text-xs text-zinc-600">{item.data} · {item.responsavel} · Registro de {item.registrado_por}{item.caixa_id && " · Vinculado ao Caixa"}</p>
        </li>)}</ul>
        <div className="flex gap-2">
          {page > 0 && <button type="button" className="fk-secondary" onClick={()=>setPage(n=>n-1)}>Mais recentes</button>}
          {data.historico.length > 20 && <button type="button" className="fk-secondary" onClick={()=>setPage(n=>n+1)}>Mais antigos</button>}
        </div>
      </details>
    </>}
  </section>;
}
