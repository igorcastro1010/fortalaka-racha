export type TeamPlayer = {
  id: string;
  name: string;
  jogadorId?: string | null;
  avatarUrl?: string | null;
};

export type DrawTeam = {
  id: string;
  name: string;
  number: number;
  players: TeamPlayer[];
};

export type TeamDraw = {
  teams: DrawTeam[];
};

export type DrawMode = "random" | "balanced";
export type OverallByPlayer = ReadonlyMap<string, number>;

export const MAX_PLAYERS_PER_TEAM = 5;

export function getTeamCount(playerCount: number) {
  return Math.ceil(playerCount / MAX_PLAYERS_PER_TEAM);
}

export function drawTeams(players: TeamPlayer[], overalls?: OverallByPlayer): TeamDraw {
  if (!players.length) {
    throw new Error("Nenhum participante disponível para sorteio.");
  }
  if (new Set(players.map((p) => p.id)).size !== players.length) {
    throw new Error("Existem jogadores repetidos na lista do sorteio.");
  }

  const shuffled = shuffle(players);
  const teamCount = getTeamCount(shuffled.length);
  const basePlayersPerTeam = Math.floor(shuffled.length / teamCount);
  const teamsWithExtraPlayer = shuffled.length % teamCount;
  let nextPlayerIndex = 0;

  const teams: DrawTeam[] = Array.from({ length: teamCount }, (_, teamIndex) => {
    const number = teamIndex + 1;
    const teamSize = basePlayersPerTeam + (teamIndex < teamsWithExtraPlayer ? 1 : 0);
    const teamPlayers = shuffled.slice(nextPlayerIndex, nextPlayerIndex + teamSize);
    nextPlayerIndex += teamSize;

    return {
      id: `time-${number}`,
      name: `Time ${number}`,
      number,
      players: teamPlayers,
    };
  });

  if (overalls) balanceTeams(teams, shuffled, overalls);
  return { teams };
}

function ratingReference(players: readonly TeamPlayer[], overalls: OverallByPlayer) {
  const scores = players.flatMap(player => {
    const score = overalls.get(player.jogadorId ?? player.id);
    return score !== undefined && Number.isFinite(score) && score >= 0 && score <= 100 ? [[player.id, score] as const] : [];
  });
  const sorted = scores.map(([, score]) => score).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const midpoint = Math.floor(sorted.length / 2);
  return {
    byId: new Map(scores),
    median: (sorted[midpoint] + sorted[Math.floor((sorted.length - 1) / 2)]) / 2,
  };
}

function balanceTeams(teams: DrawTeam[], players: TeamPlayer[], overalls: OverallByPlayer) {
  const reference = ratingReference(players, overalls);
  if (!reference || teams.length < 2) return;
  const score = (player: TeamPlayer) => reference.byId.get(player.id) ?? reference.median;
  const groups = teams.map(team => ({ team, size: team.players.splice(0).length, sum: 0 }));
  const ordered = [...players].sort((a, b) => score(b) - score(a));
  for (const player of ordered) {
    const target = groups.filter(g => g.team.players.length < g.size).reduce((a, b) => {
      const projected = (g: typeof a) => (g.sum + (g.size - g.team.players.length) * reference.median) / g.size;
      return projected(b) < projected(a) ? b : a;
    });
    target.team.players.push(player);
    target.sum += score(player);
  }
  // Single exchanges improve the distance to the roster mean while preserving team sizes.
  const mean = ordered.reduce((sum, player) => sum + score(player), 0) / ordered.length;
  for (let pass = 0; pass < ordered.length; pass++) {
    let bestGain = 1e-8;
    let exchange: (() => void) | undefined;
    for (const [index, a] of groups.entries()) for (const b of groups.slice(index + 1)) {
      const deviation = (sum: number, size: number) => (sum / size - mean) ** 2;
      const before = deviation(a.sum, a.size) + deviation(b.sum, b.size);
      for (const [i, first] of a.team.players.entries()) for (const [j, second] of b.team.players.entries()) {
        const delta = score(second) - score(first);
        const gain = before - deviation(a.sum + delta, a.size) - deviation(b.sum - delta, b.size);
        if (gain <= bestGain) continue;
        bestGain = gain;
        exchange = () => {
          a.team.players[i] = second;
          b.team.players[j] = first;
          a.sum += delta;
          b.sum -= delta;
        };
      }
    }
    if (!exchange) break;
    exchange();
  }
}

export function summarizeBalance(draw: TeamDraw, overalls: OverallByPlayer) {
  const reference = ratingReference(draw.teams.flatMap(team => team.players), overalls);
  if (!reference) return null;
  const teams = draw.teams.map(team => {
    const scores = team.players.map(player => reference.byId.get(player.id));
    const unassessed = scores.filter(score => score === undefined).length;
    const average = scores.length ? scores.reduce<number>((sum, score) => sum + (score ?? reference.median), 0) / scores.length : 0;
    return { id: team.id, average, unassessed };
  });
  const averages = teams.map(team => team.average);
  return { teams, difference: Math.max(...averages) - Math.min(...averages) };
}

export function swapPlayers(draw: TeamDraw, fromPlayerId: string, toPlayerId: string): TeamDraw {
  if (fromPlayerId === toPlayerId) {
    return draw;
  }

  const nextTeams = draw.teams.map((team) => ({
    ...team,
    players: [...team.players],
  }));
  const from = findPlayerPosition(nextTeams, fromPlayerId);
  const to = findPlayerPosition(nextTeams, toPlayerId);

  if (!from || !to || from.teamIndex === to.teamIndex) {
    return draw;
  }

  const fromPlayer = nextTeams[from.teamIndex].players[from.playerIndex];
  const toPlayer = nextTeams[to.teamIndex].players[to.playerIndex];

  nextTeams[from.teamIndex].players[from.playerIndex] = toPlayer;
  nextTeams[to.teamIndex].players[to.playerIndex] = fromPlayer;

  return { teams: nextTeams };
}

export function hasCompleteTeams(draw: TeamDraw) {
  if (!draw.teams.length || draw.teams.some((team) => !team.players.length || team.players.length > MAX_PLAYERS_PER_TEAM)) {
    return false;
  }
  const players = draw.teams.flatMap((team) => team.players);
  if (new Set(players.map((p) => p.id)).size !== players.length ||
      new Set(draw.teams.map((t) => t.number)).size !== draw.teams.length ||
      draw.teams.length !== getTeamCount(players.length)) return false;

  const teamSizes = draw.teams.map((team) => team.players.length);
  const smallestTeam = Math.min(...teamSizes);
  const largestTeam = Math.max(...teamSizes);

  return largestTeam - smallestTeam <= 1;
}

function shuffle(players: TeamPlayer[]) {
  const shuffled = [...players];

  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const target = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[target]] = [shuffled[target], shuffled[index]];
  }

  return shuffled;
}

function findPlayerPosition(teams: DrawTeam[], playerId: string) {
  for (let teamIndex = 0; teamIndex < teams.length; teamIndex += 1) {
    const playerIndex = teams[teamIndex].players.findIndex((player) => player.id === playerId);

    if (playerIndex >= 0) {
      return { teamIndex, playerIndex };
    }
  }

  return null;
}
