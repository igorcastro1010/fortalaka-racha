"use client";

import { useEffect, useState } from "react";
import { fetchRoundTeamsState } from "@/lib/teams/browser-operations";
import { readCurrentRound } from "@/lib/rounds/browser-operations";
import { endCoverage, getRoundCoverages, getRoundMatches, registerCoverage, registerMatchCoverage, type Coverage, type Match, type MatchesState } from "@/lib/matches/repository";
import type { DrawTeam } from "@/lib/teams/draw";
import type { RoundParticipant } from "@/lib/teams/repository";

export function MatchCoverage({ roundId, match, disabled, onSaved, onPendingChange }: {
  roundId: string; match: Match; disabled: boolean; onSaved: (data: MatchesState) => void; onPendingChange: (pending: boolean) => void;
}) {
  const [teams, setTeams] = useState<DrawTeam[]>([]);
  const [participants, setParticipants] = useState<RoundParticipant[]>([]);
  const [alternates, setAlternates] = useState<Record<string, string>>({});
  const [covers, setCovers] = useState<Coverage[]>([]);
  const [absent, setAbsent] = useState("");
  const [replacement, setReplacement] = useState("");
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  async function load() {
    const [state, response, round] = await Promise.all([
      fetchRoundTeamsState(),
      getRoundCoverages(roundId),
      readCurrentRound(),
    ]);
    if (!state || state.roundId !== roundId || round?.roundId !== roundId) throw new Error("Não foi possível carregar as coberturas.");
    setTeams(state.teams);
    setCovers(response);
    setParticipants(round.participants);
  }
  useEffect(() => {
    let alive = true;
    async function initialLoad() {
      try {
        const [state, response, round] = await Promise.all([
          fetchRoundTeamsState(),
          getRoundCoverages(roundId),
          readCurrentRound(),
        ]);
        if (!state || state.roundId !== roundId || round?.roundId !== roundId) throw new Error();
        if (alive) { setTeams(state.teams); setCovers(response); setParticipants(round.participants); }
      } catch { if (alive) setError("Não foi possível carregar as coberturas."); }
    }
    void initialLoad();
    return () => { alive = false; };
  }, [roundId]);
  const players = teams.flatMap(team => team.players.map(player => ({ ...player, teamId: team.id, teamName: team.name })));
  const absentPlayer = players.find(player => player.jogadorId === absent);
  async function register() {
    if (!absent || !replacement || busy || disabled) return;
    setBusy(true); setError(""); setMessage("");
    try {
      await registerCoverage(roundId, absent, replacement, match.versao);
      onSaved(await getRoundMatches(roundId));
      await load(); setAbsent(""); setReplacement("");
      setMessage("Cobertura registrada para o restante do racha.");
    } catch (e) { setError(e instanceof Error ? e.message : "Não foi possível registrar a cobertura. Atualize e tente novamente."); }
    finally { setBusy(false); }
  }
  async function finish(id: string) {
    if (busy || disabled) return;
    setBusy(true); setError(""); setMessage("");
    try {
      await endCoverage(roundId, id);
      await load(); setMessage("Cobertura encerrada para as próximas partidas.");
    } catch { setError("Não foi possível encerrar a cobertura."); }
    finally { setBusy(false); }
  }
  async function registerAlternate(coverage: Coverage) {
    const playerId = alternates[coverage.id];
    if (!playerId || busy || disabled) return;
    setBusy(true); setError(""); setMessage("");
    try {
      await registerMatchCoverage(match.id, coverage.ausenteId, playerId, match.versao);
      onSaved(await getRoundMatches(roundId));
      await load();
      setMessage("Substituto deste confronto confirmado.");
    } catch (e) { setError(e instanceof Error ? e.message : "Não foi possível registrar o substituto."); }
    finally { setBusy(false); }
  }
  const playingTeams = [match.timeAId, match.timeBId];
  const pending = covers.some(c => playingTeams.includes(c.timeCobertoId) && playingTeams.includes(c.timeOriginalId) && !c.confrontoSubstituto);
  useEffect(() => { onPendingChange(pending); }, [pending, onPendingChange]);
  const candidates = participants.filter(p => p.status === "confirmado" && p.jogadorId && !match.jogadores.some(j => j.jogador_id === p.jogadorId));
  return <details open={pending || expanded} onToggle={event => setExpanded(event.currentTarget.open)} className="border-y border-zinc-200 py-2">
    <summary className="min-h-11 cursor-pointer content-center text-sm font-bold">Cobrir jogador ausente</summary>
    <div className="space-y-3 pb-3">
      <p className="text-xs text-zinc-600">A cobertura vale até ser encerrada. Em confronto direto, o jogador atua no time original.</p>
      {covers.map(c => <div key={c.id} className="rounded bg-zinc-50 p-3 text-sm">
        <p><strong>{c.substituto}</strong> cobre {c.ausente} no {c.timeCoberto}.</p>
        <p className="text-xs text-zinc-600">Time original: {c.timeOriginal}</p>
        {playingTeams.includes(c.timeCobertoId) && playingTeams.includes(c.timeOriginalId) && <>
          {c.confrontoSubstituto ? <p className="mt-2 text-xs font-bold">Neste confronto: {c.confrontoSubstituto} cobre {c.ausente}.</p> : <>
            <p className="mt-2 text-xs font-bold text-red-700">{c.substituto} joga pelo time original. Escolha quem cobre {c.ausente} nesta partida.</p>
            <label className="mt-2 block text-xs font-bold">Substituto para este confronto
              <select className="fk-field mt-1 w-full" value={alternates[c.id] ?? ""} disabled={busy || disabled} onChange={e => setAlternates(value => ({...value,[c.id]:e.target.value}))}>
                <option value="">Escolher jogador</option>{candidates.map(p => <option key={p.id} value={p.jogadorId!}>{p.name}{p.type === "suplente" ? " · Suplente" : ""}</option>)}
              </select>
            </label>
            {!candidates.length && <p className="mt-2 text-xs text-zinc-600">Nenhum jogador disponível fora dos times desta partida.</p>}
            <button type="button" disabled={busy || disabled || !alternates[c.id]} onClick={() => void registerAlternate(c)} className="fk-primary mt-2 min-h-11 w-full text-xs font-bold disabled:opacity-50">Confirmar substituto deste confronto</button>
          </>}
        </>}
        <button type="button" disabled={busy || disabled} onClick={() => void finish(c.id)} className="min-h-11 text-xs font-bold underline">Encerrar cobertura</button>
      </div>)}
      <label className="block text-xs font-bold">Quem faltou
        <select className="fk-field mt-1 w-full" value={absent} disabled={busy || disabled} onChange={e => { setAbsent(e.target.value); setReplacement(""); }}>
          <option value="">Escolher jogador</option>{players.filter(p => p.jogadorId).map(p => <option key={p.id} value={p.jogadorId!}>{p.name} · {p.teamName}</option>)}
        </select>
      </label>
      <label className="block text-xs font-bold">Quem vai cobrir
        <select className="fk-field mt-1 w-full" value={replacement} disabled={busy || disabled || !absent} onChange={e => setReplacement(e.target.value)}>
          <option value="">Escolher jogador</option>{players.filter(p => p.jogadorId && p.teamId !== absentPlayer?.teamId).map(p => <option key={p.id} value={p.jogadorId!}>{p.name} · {p.teamName}</option>)}
        </select>
      </label>
      <button type="button" disabled={busy || disabled || !absent || !replacement} onClick={() => void register()} className="fk-primary min-h-11 w-full text-xs font-bold disabled:opacity-50">Registrar cobertura</button>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {message && <p role="status" className="text-sm text-emerald-800">{message}</p>}
    </div>
  </details>;
}
