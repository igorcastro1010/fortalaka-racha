"use client";

import { useState } from "react";
import { useViewData } from "@/components/live/useViewData";
import { adminOperation, exportCsv, fortalezaToday, formatMoney } from "@/lib/admin/operations";
import type { CashSummary } from "./CashTool";

const sportLabels = {
  rachas:"Rachas realizados", participantes:"Participantes únicos", participacoes:"Participações", partidas:"Partidas disputadas",
  gols:"Gols", assistencias:"Assistências", vitorias:"Vitórias individuais",
} as const;
const adminLabels = {
  presencas:"Presenças registradas", ausencias:"Ausências registradas", penalidades_geradas:"Penalidades geradas",
  penalidades_quitadas:"Penalidades quitadas", penalidades_isentas:"Penalidades isentas",
  equipamentos_adquiridos:"Unidades adquiridas", equipamentos_movimentados:"Unidades movimentadas",
} as const;
const financeLabels = {
  saldo_inicial:"Saldo inicial", participacoes:"Receitas de participação", penalidades:"Receitas de penalidades",
  outras_receitas:"Outras receitas", despesas:"Despesas", pendente:"A receber no período", saldo_final:"Saldo final",
} as const;
const expenseLabels: Record<string,string> = {
  quadra:"Aluguel da quadra",bolas:"Bolas",coletes:"Coletes",equipamentos:"Equipamentos",manutencao:"Manutenção",outras:"Outras despesas",
};
type Highlight = { nome: string; valor: number };
type Finance = Omit<Extract<CashSummary,{ configurado: true }>, "lancamentos"> & { outras_receitas: number; despesas_por_categoria: Record<string,number> };
type Monthly = {
  inicio: string;
  esporte: Record<keyof typeof sportLabels,number> & { artilheiro: Highlight | null; lider_assistencias: Highlight | null; destaques: Highlight[] };
  administracao: Record<keyof typeof adminLabels,number>;
  financeiro: Finance | null;
};
type Comparison = { atual: Monthly; anterior: Monthly };
type ReportRow = [string, number | null, number | null];

function compare(labels: Record<string,string>, current: Record<string,unknown> | null, previous: Record<string,unknown> | null): ReportRow[] {
  return Object.entries(labels).map(([key,label]) => [label,
    typeof current?.[key] === "number" ? current[key] : null, typeof previous?.[key] === "number" ? previous[key] : null]);
}

function formatMonth(month: string) {
  return new Intl.DateTimeFormat("pt-BR",{ month:"long", year:"numeric", timeZone:"UTC" }).format(new Date(month + "T12:00:00Z"));
}

function showPrintable(title: string, sections: { title: string; lines: string[] }[]) {
  const preview = window.open("", "_blank");
  if (!preview) return false;
  preview.opener = null;
  const doc = preview.document;
  doc.title = title;
  const style = doc.createElement("style");
  style.textContent = "body{font:14px system-ui;color:#171717;margin:24px}h1{color:#a51b23}section{break-inside:avoid}p{margin:4px 0}";
  doc.head.append(style);
  const heading = doc.createElement("h1");
  heading.textContent = title;
  doc.body.append(heading);
  for (const section of sections) {
    const block = doc.createElement("section");
    const name = doc.createElement("h2");
    name.textContent = section.title;
    block.append(name);
    for (const line of section.lines) {
      const item = doc.createElement("p");
      item.textContent = line;
      block.append(item);
    }
    doc.body.append(block);
  }
  preview.focus();
  preview.print();
  return true;
}

export default function MonthlyReportTool() {
  const [month,setMonth] = useState(() => fortalezaToday().slice(0,7));
  const [notice,setNotice] = useState("");
  const state = useViewData(`monthly:${month}`,["round","statistics","ratings","payments"],signal =>
    adminOperation<Comparison>("ler_relatorio_mensal",{ p_mes: month + "-01" },signal));
  const report = state.data;
  const date = report ? formatMonth(report.atual.inicio) : "";
  const past = report ? formatMonth(report.anterior.inicio) : "";
  const sport = compare(sportLabels,report?.atual.esporte ?? null,report?.anterior.esporte ?? null);
  const administration = compare(adminLabels,report?.atual.administracao ?? null,report?.anterior.administracao ?? null);
  const finance = [
    ...compare(financeLabels,report?.atual.financeiro ?? null,report?.anterior.financeiro ?? null),
    ...compare(expenseLabels,report?.atual.financeiro?.despesas_por_categoria ?? null,report?.anterior.financeiro?.despesas_por_categoria ?? null)
      .filter(([,current,previous])=>current !== null || previous !== null),
  ];
  const highlights = report ? [
    "Artilharia: " + (report.atual.esporte.artilheiro ? `${report.atual.esporte.artilheiro.nome} (${report.atual.esporte.artilheiro.valor} gols)` : "sem dados"),
    "Liderança em assistências: " + (report.atual.esporte.lider_assistencias ? `${report.atual.esporte.lider_assistencias.nome} (${report.atual.esporte.lider_assistencias.valor})` : "sem dados"),
    ...report.atual.esporte.destaques.map(item=>`Destaque: ${item.nome} · overall ${item.valor}`),
  ] : [];
  const groups = [
    { label:"Esportivo", rows:sport, money:false }, { label:"Administrativo", rows:administration,money:false },
    { label:"Financeiro",rows:finance,money:true },
  ];
  const display = (value: number | null, money: boolean) => value === null ? "—" : money ? formatMoney(value) : String(value);
  async function shareSports() {
    const title = `FORTALAKA · ${date}`;
    const text = [title,...sport.map(([label,n])=>`${label}: ${display(n,false)}`),...highlights].join("\n");
    try {
      if (navigator.share) await navigator.share({ title, text });
      else { await navigator.clipboard.writeText(text); setNotice("Resumo esportivo copiado."); }
    } catch (error) {
      if (!(error instanceof DOMException) || error.name !== "AbortError") setNotice("Não foi possível compartilhar o resumo.");
    }
  }

  return <section className="fk-section mt-2 space-y-3" aria-label="Relatório mensal">
    <h3 className="text-lg font-black">Relatório mensal</h3>
    <label className="block text-xs font-bold">Mês e ano <input className="min-h-11 w-full rounded-lg border border-zinc-300 px-3 text-sm"
      type="month" value={month} min="2000-01" max={fortalezaToday().slice(0,7)} onChange={event=>{ if(event.target.value) setMonth(event.target.value); }} /></label>
    {state.loading && <p role="status">Carregando relatório…</p>}
    {state.error && <p role="alert">{state.error} <button type="button" className="min-h-11 underline" onClick={state.reload}>Tentar novamente</button></p>}
    {notice && <p role="status">{notice}</p>}
    {report && <>
      <p className="text-xs text-zinc-600 capitalize">{date} e {past}</p>
      {groups.map(group=><details key={group.label} open={group.label==="Esportivo"}>
        <summary className="min-h-11 cursor-pointer content-center font-bold">{group.label}</summary>
        {group.money && !report.atual.financeiro && <p className="text-sm text-zinc-600">Sem controle de caixa no mês selecionado.</p>}
        <table className="w-full table-fixed text-left text-sm"><thead className="text-xs text-zinc-600"><tr><th scope="col" className="w-1/2">Indicador</th><th scope="col">Atual</th><th scope="col">Anterior</th></tr></thead>
          <tbody className="divide-y divide-zinc-200">{group.rows.map(([label,current,previous])=><tr key={label}><th scope="row" className="py-2 pr-1 font-medium">{label}</th><td className="break-words">{display(current,group.money)}</td><td className="break-words">{display(previous,group.money)}</td></tr>)}</tbody>
        </table>
        {group.label==="Esportivo" && <ul className="mt-2 space-y-1 text-sm">{highlights.map(item=><li key={item}>{item}</li>)}</ul>}
      </details>)}
      <div className="flex flex-wrap gap-2">
        <button className="fk-secondary" type="button" onClick={()=>exportCsv(`fortalaka-${month}`,[
          ["Seção","Indicador",date,past],...groups.flatMap(group=>group.rows.map(([label,current,previous])=>[group.label,label,display(current,group.money),display(previous,group.money)])),
          ...highlights.map(text=>["Destaques",text,"",""]),
        ])}>Exportar CSV</button>
        <button className="fk-secondary" type="button" onClick={()=>{
          if (!showPrintable(`FORTALAKA · ${date}`,[
            ...groups.map(group=>({title:group.label,lines:group.rows.map(([label,current,previous])=>
              `${label}: ${display(current,group.money)} · mês anterior: ${display(previous,group.money)}`)})),
            {title:"Destaques do mês",lines:highlights},
          ])) setNotice("Autorize a abertura da janela para salvar em PDF.");
        }}>Salvar em PDF</button>
        <button className="fk-primary" type="button" onClick={()=>void shareSports()}>Compartilhar resumo esportivo</button>
      </div>
    </>}
  </section>;
}
