import { createClient } from "@/lib/supabase/client";
import type { PaymentMethod } from "@/lib/payments/summary";

export type PenaltyProposal = {
  penalidades: string[];
  detalhes: { id: string; data: string | null }[];
  valor_racha_centavos: number;
  penalidade_centavos: number;
  total_centavos: number;
};

export async function getPenaltyProposal(roundId: string, revision = false): Promise<PenaltyProposal> {
  const { data, error } = await createClient().rpc(revision ? "consultar_revisao_financeira" : "consultar_penalidades_inscricao", { p_racha: roundId });
  if (error || !data || !Array.isArray(data.penalidades) || !Array.isArray(data.detalhes) || data.penalidades.length !== data.detalhes.length || !Number.isSafeInteger(data.total_centavos) || !Number.isSafeInteger(data.valor_racha_centavos) || !Number.isSafeInteger(data.penalidade_centavos)) throw new Error("Não foi possível consultar as penalidades.");
  return data as PenaltyProposal;
}

export async function acceptPenaltyRevision(roundId: string, proposal: PenaltyProposal) {
  const { error } = await createClient().rpc("aceitar_revisao_financeira", { p_racha: roundId, p_aceito: true, p_total_centavos: proposal.total_centavos, p_penalidades: proposal.penalidades });
  if (error) throw new Error("Não foi possível confirmar a revisão da cobrança.");
}

export async function acceptPenaltyAndJoin(roundId: string, method: PaymentMethod, proposal: PenaltyProposal) {
  const { error } = await createClient().rpc("aceitar_penalidades_e_inscrever", { p_racha: roundId, p_forma_pagamento: method, p_aceito: true, p_total_centavos: proposal.total_centavos, p_penalidades: proposal.penalidades });
  if (error) throw new Error("Não foi possível confirmar a inscrição. Confira a proposta atualizada.");
}

export function penaltyRpc(name: string, args?: Record<string, unknown>) {
  return createClient().rpc(name, args);
}
