import { createClient } from "@/lib/supabase/client";
import { withReadSignal } from '@/lib/live/read-signal';

export type PlayerStatistics = {
  jogador_id: string;
  nome: string;
  avatar_url: string | null;
  jogos: number;
  gols: number;
  assistencias: number;
  vitorias: number;
  nota_geral_100: number | null;
  quantidade_avaliacoes: number;
};
export type MatchPlayer = { jogador_id: string; nome: string; avatar_url: string | null; time_id: string; participou: boolean; gols: number; assistencias: number };
export type Coverage = { id: string; ausenteId: string; ausente: string; substituto: string; timeCoberto: string; timeOriginal: string; timeCobertoId: string; timeOriginalId: string; confrontoSubstituto: string | null };
export async function registerMatchCoverage(matchId: string, absent: string, replacement: string, version: number) {
  const { error } = await createClient().rpc("registrar_cobertura_confronto", { p_partida: matchId, p_ausente: absent, p_substituto: replacement, p_versao: version });
  check(error);
}
export async function getRoundCoverages(roundId: string): Promise<Coverage[]> {
  const { data, error } = await createClient().rpc("ler_coberturas_rodada", { p_racha: roundId });
  check(error);
  return (data ?? []) as Coverage[];
}
export async function registerCoverage(roundId: string, absent: string, replacement: string, version: number) {
  const { error } = await createClient().rpc("registrar_cobertura_rodada", { p_racha: roundId, p_ausente: absent, p_substituto: replacement, p_versao_partida: version });
  check(error);
}
export async function endCoverage(roundId: string, id: string) {
  const { error } = await createClient().rpc("encerrar_cobertura_rodada", { p_racha: roundId, p_cobertura: id });
  check(error);
}
export type Match = {
  id: string;
  versao: number;
  timeAId: string;
  timeBId: string;
  timeA: string;
  timeB: string;
  placarA: number;
  placarB: number;
  status: "aberta" | "finalizada" | "cancelada";
  createdAt: string | null;
  finalizadaAt: string | null;
  jogadores: MatchPlayer[];
};
export type MatchQueue = { order: string[]; version: number; currentMatchId: string | null };
export type MatchesState = {
  roundStatus?: string; times: { id: string; nome: string }[]; partidas: Match[]; fila?: MatchQueue | null };

function check(error: { message: string; code?: string } | null) {
  if (error) throw new Error(error.code === "PGRST202" ? "Execute o SQL de partidas e estatísticas no Supabase." : error.message);
}
export async function getPlayerStatistics(playerId?: string, signal?: AbortSignal): Promise<PlayerStatistics[]> {
  const { data, error } = await withReadSignal(createClient().rpc("ler_estatisticas_jogadores", { p_jogador: playerId ?? null }), signal);
  check(error);
  return (data ?? []) as PlayerStatistics[];
}
export async function getSeasonRanking(start: string, end: string, signal?: AbortSignal): Promise<PlayerStatistics[]> {
  const { data, error } = await withReadSignal(createClient().rpc("ler_ranking_periodo", { p_inicio: start, p_fim: end }), signal);
  if (error) throw new Error(error.message);
  return (data ?? []) as PlayerStatistics[];
}
export async function getRoundMatches(roundId: string, signal?: AbortSignal): Promise<MatchesState> {
  const { data, error } = await withReadSignal(createClient().rpc("ler_partidas_rodada", { p_racha: roundId }), signal);
  check(error);
  return data as MatchesState;
}
export async function createMatch(roundId: string, teamA: string, teamB: string) {
  const { data, error } = await createClient().rpc("criar_partida", { p_racha: roundId, p_time_a: teamA, p_time_b: teamB });
  check(error); return data as string;
}
export async function createNextMatch(roundId: string, version: number) {
  const { data, error } = await createClient().rpc("criar_proxima_partida", { p_racha: roundId, p_versao: version });
  if (error) throw new Error(error.code === "PGRST202" ? "Aplique fluxo-principal.sql no Supabase para liberar a fila." : error.message);
  return data as string;
}
export async function saveMatch(match: Match, status: Match["status"], penaltyWinner: string | null = null) {
  const { data, error } = await createClient().rpc("salvar_partida_com_desempate", {
    p_partida: match.id, p_versao: match.versao, p_placar_a: match.placarA, p_placar_b: match.placarB, p_status: status,
    p_jogadores: match.jogadores.map(({ jogador_id, participou, gols, assistencias }) => ({ jogador_id, participou, gols, assistencias })),
    p_vencedor_penaltis: penaltyWinner,
  });
  check(error); return data as { aviso: string | null };
}
