import { Users } from "lucide-react";
import type { RoundStatus } from "@/lib/teams/repository";

export function RoundStatusBadge({ status }: { status: RoundStatus }) {
  const labels: Record<RoundStatus, string> = {
    aberto: "Rodada aberta",
    lista_fechada: "Lista fechada",
    times_confirmados: "Times confirmados",
    em_andamento: "Racha em andamento",
    finalizado: "Racha finalizado",
  };

  return (
    <div className="flex items-center gap-2 py-2">
      <Users size={16} aria-hidden="true" className="text-zinc-500" />
      <p className="text-xs font-bold">{labels[status]}</p>
    </div>
  );
}
