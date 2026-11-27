import { readMemory } from "@/lib/live/cache";
import { readRoundView, retryView } from "@/lib/live/reads";
import { createClient } from "@/lib/supabase/client";
import { updateRoundStatus, type RoundStatus } from "@/lib/teams/repository";
import {
  addRoundParticipant,
  createRound,
  getAvailableProfiles,
  getCurrentRoundDetails,
  removeRoundParticipant,
  updateRoundParticipant,
  type RoundDetails,
} from "./repository";

export function readCurrentRound(signal?: AbortSignal) {
  return getCurrentRoundDetails(createClient(), signal);
}

export function loadRoundManagement(organizer: boolean, signal?: AbortSignal) {
  const client = createClient();
  const round = signal ? readRoundView(signal, client) : getCurrentRoundDetails(client);
  const profiles = organizer
    ? signal
      ? retryView(() => readMemory("available-profiles", ["profile"], next => getAvailableProfiles(client, next), signal), signal)
      : getAvailableProfiles(client)
    : Promise.resolve([]);
  return Promise.all([round, profiles]);
}

export function addParticipant(input: Parameters<typeof addRoundParticipant>[1]) {
  return addRoundParticipant(createClient(), input);
}

export function updateParticipant(id: string, input: Parameters<typeof updateRoundParticipant>[2]) {
  return updateRoundParticipant(createClient(), id, input);
}

export function removeParticipant(id: string) {
  return removeRoundParticipant(createClient(), id);
}

export function setRoundStatus(id: string, status: RoundStatus) {
  return updateRoundStatus(createClient(), id, status);
}

export async function finalizeRound(id: string) {
  const { error } = await createClient().rpc("finalizar_rodada", { p_racha: id });
  if (error) throw new Error(error.code === "PGRST202" ? "Aplique a migração finalizar-rodada.sql no Supabase antes de finalizar a rodada." : error.message);
}

export async function saveRound(round: RoundDetails | undefined, date: string, time: string, address: string) {
  const client = createClient();
  if (!round) {
    await createRound(client, { name: "Racha Fortalaka", date, time, address });
    return;
  }
  const { error } = await client.from("rachas").update({ data: date, horario: time, endereco: address }).eq("id", round.roundId);
  if (error) throw error;
}
