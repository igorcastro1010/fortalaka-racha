import { PlayerAvatar } from "@/components/players/PlayerAvatar";
import { PlayerIdentity } from "@/components/players/PlayerIdentity";
import type { DrawTeam, TeamPlayer } from "@/lib/teams/draw";

export function TeamCard({
  team,
  estimate,
  currentPlayerId,
  selectedPlayerId,
  adjustMode,
  onPlayerClick,
}: {
  team: DrawTeam;
  estimate?: { average: number; unassessed: number };
  currentPlayerId: string;
  selectedPlayerId: string | null;
  adjustMode: boolean;
  onPlayerClick: (player: TeamPlayer) => void;
}) {
  return (
    <div className="fk-section space-y-2 border-t-2 border-neutral-950">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="break-words text-lg font-black">{team.name}</h3>
          <p className="text-xs font-black uppercase tracking-normal text-zinc-500">{team.players.length} jogadores</p>
          {estimate && <p className="text-xs text-zinc-600">Overall médio estimado {estimate.average.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} · {estimate.unassessed} sem nota válida</p>}
        </div>
        <span className="rounded-full bg-neutral-950 px-3 py-1 text-xs font-black text-white">
          #{String(team.number).padStart(2, "0")}
        </span>
      </div>
      <div className="divide-y divide-zinc-100">
        {team.players.map((player) => (
          <PlayerPill
            key={player.id}
            player={player}
            isCurrentPlayer={player.jogadorId === currentPlayerId}
            selected={selectedPlayerId === player.id}
            clickable={adjustMode}
            onClick={() => onPlayerClick(player)}
          />
        ))}
      </div>
    </div>
  );
}

function PlayerPill({
  player,
  isCurrentPlayer = false,
  selected = false,
  clickable = false,
  onClick,
}: {
  player: TeamPlayer;
  isCurrentPlayer?: boolean;
  selected?: boolean;
  clickable?: boolean;
  onClick?: () => void;
}) {
  if (!clickable) return (
    <div data-current-player={isCurrentPlayer ? "true" : undefined} className={`flex min-h-11 w-full items-center gap-2.5 rounded-lg py-1 ${isCurrentPlayer ? "bg-emerald-100 px-2" : "bg-transparent"}`}>
      <PlayerIdentity playerId={player.jogadorId} name={player.name} avatarUrl={player.avatarUrl} size="sm" className="flex-1 text-neutral-950 [&>span]:font-black [&>span]:leading-snug" />
      {isCurrentPlayer && <span className="shrink-0 text-xs font-bold text-emerald-800">Você</span>}
    </div>
  );
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!clickable}
      className={`flex min-h-11 w-full items-center gap-2.5 rounded-lg py-1 text-left transition ${
        isCurrentPlayer ? "bg-emerald-100 px-2" : selected ? "bg-red-50" : "bg-transparent"
      } ${selected ? "ring-2 ring-red-500" : ""} ${clickable ? "active:scale-[0.99]" : "cursor-default"}`}
    >
      <PlayerAvatar name={player.name} avatarUrl={player.avatarUrl} size="sm" />
      <span className="min-w-0 flex-1 break-words text-sm font-black leading-snug text-neutral-950">{player.name}</span>
      {isCurrentPlayer && <span className="shrink-0 text-xs font-bold text-emerald-800">Você</span>}
    </button>
  );
}
