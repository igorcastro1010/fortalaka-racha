import { RefreshCw, Shuffle } from "lucide-react";

export function TeamDrawControls({
  hasDraw,
  confirmed,
  listClosed,
  finalized,
  adjustMode,
  isSaving,
  onDraw,
  onToggleAdjust,
  onConfirm,
  canDraw,
}: {
  hasDraw: boolean;
  confirmed: boolean;
  listClosed: boolean;
  finalized: boolean;
  adjustMode: boolean;
  isSaving: boolean;
  onDraw: () => void;
  onToggleAdjust: () => void;
  onConfirm: () => void;
  canDraw: boolean;
}) {
  return (
    <div className="order-20 grid gap-2">
      {!listClosed && !confirmed && !finalized && <p className="text-sm text-zinc-600">Feche a lista na aba Racha para sortear os times.</p>}
      <button
        onClick={onDraw}
        disabled={(!listClosed && !confirmed) || finalized || !canDraw || isSaving}
        className="flex h-12 items-center justify-center gap-2 rounded-lg bg-red-600 text-sm font-black uppercase tracking-normal text-white shadow-md shadow-red-600/20 transition hover:bg-red-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {hasDraw ? <RefreshCw size={18} /> : <Shuffle size={18} />}
        {hasDraw ? "Sortear novamente" : "Sortear times"}
      </button>
      <div className="grid grid-cols-2 gap-2">
        <button
          onClick={onToggleAdjust}
          disabled={!hasDraw || !listClosed || finalized || isSaving}
          className="order-2 h-11 rounded-lg border border-zinc-200 bg-white text-xs font-bold uppercase text-zinc-700 transition hover:bg-zinc-50 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {adjustMode ? "Concluir ajuste" : "Ajustar times"}
        </button>
        <button
          onClick={onConfirm}
          disabled={!hasDraw || !listClosed || isSaving || finalized}
          className="h-11 rounded-lg bg-neutral-950 text-xs font-black uppercase text-white shadow-sm transition hover:bg-neutral-800 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isSaving ? "Salvando..." : "Confirmar times"}
        </button>
      </div>
    </div>
  );
}
