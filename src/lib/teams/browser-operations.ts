import { readMemory } from "@/lib/live/cache";
import { readRoundView, retryView } from "@/lib/live/reads";
import { createClient } from "@/lib/supabase/client";
import type { RoundDetails } from "@/lib/rounds/repository";
import type { DrawTeam } from "./draw";
import { confirmTeams, getCurrentRoundTeamsState, saveDraftTeams, type RoundTeamsState } from "./repository";

export function fetchRoundTeamsState(round?: RoundDetails, signal?: AbortSignal) {
  return getCurrentRoundTeamsState(createClient(), round, signal);
}

export function fetchRoundTeamsView(signal?: AbortSignal) {
  return retryView(() => readMemory("current-teams", ["round", "teams", "profile"], async next => {
    const client = createClient();
    const round = await readRoundView(next, client);
    return round ? getCurrentRoundTeamsState(client, round, next) : null;
  }, signal), signal);
}

export async function checkRoundTeamsState(expected: RoundTeamsState, staleMessage: string) {
  const fresh = await fetchRoundTeamsState();
  if (!fresh || fresh.roundId !== expected.roundId || fresh.version !== expected.version || fresh.status !== expected.status) {
    throw new Error(staleMessage);
  }
  return fresh;
}

export function saveRoundDraw(roundId: string, teams: DrawTeam[], version: number) {
  return saveDraftTeams(createClient(), roundId, teams, version);
}

export function confirmRoundDraw(roundId: string, version: number) {
  return confirmTeams(createClient(), roundId, version);
}
