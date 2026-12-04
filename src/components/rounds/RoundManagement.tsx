"use client";

import { Activity, Suspense, useId, useState, type ReactNode } from "react";
import { ArrowRight, Banknote, CalendarDays, CircleAlert, ClipboardCheck, FileChartColumn, Package, Settings2, ShieldAlert, UsersRound, Wallet } from "lucide-react";
import { AppIcon, DisclosureSummary } from "@/components/ui/AppIcon";

const frequentTools = [
  { id: "participants", label: "Participantes", icon: UsersRound },
  { id: "attendance", label: "Presença", icon: ClipboardCheck },
  { id: "finance", label: "Financeiro", icon: Wallet },
] as const;

const otherTools = [
  { id: "settings", label: "Dados da rodada", icon: CalendarDays },
  { id: "penalties", label: "Penalidades", icon: ShieldAlert },
  { id: "finish", label: "Encerrar rodada", icon: CircleAlert },
  { id: "cash", label: "Caixa", icon: Banknote },
  { id: "materials", label: "Materiais", icon: Package },
  { id: "reports", label: "Relatórios", icon: FileChartColumn },
] as const;

type Tool = (typeof frequentTools | typeof otherTools)[number];
type ToolId = Tool["id"];

export function RoundManagement({ visible, tools, next, onReopen, busy, createNext }: {
  visible: boolean;
  tools: Partial<Record<ToolId, ReactNode>>;
  next?: { label: string; onClick: () => void; disabled?: boolean };
  onReopen?: () => void;
  busy: boolean;
  createNext: boolean;
}) {
  const [selected, setSelected] = useState<ToolId | null>(null);
  const [visited, setVisited] = useState<ReadonlySet<ToolId>>(() => new Set());
  const id = useId();
  const frequent = frequentTools.filter(tool => tools[tool.id]);
  const secondary = otherTools.filter(tool => tools[tool.id] && tool.id !== "finish");

  function select(tool: ToolId) {
    setSelected(current => current === tool ? null : tool);
    setVisited(current => current.has(tool) ? current : new Set([...current, tool]));
  }

  function toolButton(tool: Tool, featured = false) {
    const isSelected = selected === tool.id;
    return <button key={tool.id} type="button" onClick={() => select(tool.id)}
      aria-expanded={isSelected} aria-controls={`${id}-${tool.id}`}
      className={`fk-press flex min-h-11 min-w-0 items-center gap-2 rounded-lg px-2 text-left text-sm font-bold motion-safe:transition-colors
        ${featured ? "flex-col justify-center gap-1 border py-2 text-center text-xs" : "w-full"}
        ${isSelected ? "border-red-700 bg-red-50 text-red-800" : "border-zinc-200 bg-white text-zinc-800 hover:bg-zinc-50"}
        ${tool.id === "finish" ? "text-red-800" : ""}`}>
      <AppIcon icon={tool.icon} size={20} className={`shrink-0 ${isSelected || tool.id === "finish" ? "text-red-700" : "text-zinc-600"}`} />
      <span className="min-w-0 break-words">{tool.id === "settings" && createNext ? "Criar próxima rodada" : tool.label}</span>
    </button>;
  }

  return <section hidden={!visible} aria-label="Central de gestão da rodada">
    {next && <div className="rounded-xl bg-neutral-950 p-2.5 text-white">
      <p className="px-1 text-xs font-semibold text-zinc-300">Próxima ação</p>
      <button type="button" onClick={next.onClick} disabled={next.disabled}
        className="fk-press mt-1 flex min-h-11 w-full items-center justify-between gap-2 rounded-lg bg-red-700 px-3 text-left text-sm font-black text-white hover:bg-red-800 disabled:opacity-60">
        {next.label}<AppIcon icon={ArrowRight} size={20} className="shrink-0" />
      </button>
    </div>}
    {frequent.length > 0 && <div role="group" aria-label="Ferramentas da rodada"
      className="mt-2 grid grid-cols-[repeat(auto-fit,minmax(min(92px,100%),1fr))] gap-2">
      {frequent.map(tool => toolButton(tool, true))}
    </div>}
    <details className="mt-1">
      <DisclosureSummary className="min-h-11 text-sm font-bold text-zinc-700">
        <span className="flex items-center gap-2"><AppIcon icon={Settings2} size={16} />Mais opções</span>
      </DisclosureSummary>
      <div className="grid gap-1 pb-2">
        {secondary.map(tool => toolButton(tool))}
        {onReopen && <button type="button" disabled={busy} onClick={onReopen} className="fk-secondary min-h-11 justify-self-start">Reabrir lista</button>}
        {tools.finish && <div className="mt-1 border-t border-zinc-200 pt-1">{toolButton(otherTools[2])}</div>}
      </div>
    </details>
    {[...frequentTools, ...otherTools].map(tool => tools[tool.id] && <div
      key={tool.id} id={`${id}-${tool.id}`} hidden={selected !== tool.id}>
      {visited.has(tool.id) && (tool.id === "settings" || tool.id === "cash" || tool.id === "materials" || tool.id === "reports"
        ? <Activity mode={visible && selected === tool.id ? "visible" : "hidden"}><Suspense fallback={<p role="status">Carregando ferramenta…</p>}>{tools[tool.id]}</Suspense></Activity>
        : tools[tool.id])}
    </div>)}
  </section>;
}
