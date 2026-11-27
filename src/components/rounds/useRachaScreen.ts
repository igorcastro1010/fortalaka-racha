import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useConfirmation } from "@/components/ui/useConfirmation";
import { getRoundMatches } from "@/lib/matches/repository";
import { changePaymentMethod } from "@/lib/payments/repository";
import { type PaymentMethod } from "@/lib/payments/summary";
import { isOrganizer, type Profile } from "@/lib/auth/roles";
import {
  addRoundParticipant,
  getAvailableProfiles,
  getCurrentRoundDetails,
  removeRoundParticipant,
  updateRoundParticipant,
  type PlayerProfileOption,
  type RoundDetails,
} from "@/lib/rounds/repository";
import { createClient } from "@/lib/supabase/client";
import { useLiveRefresh } from '@/components/live/useLiveRefresh';
import { readRoundView, retryView, ROUND_DOMAINS } from '@/lib/live/reads';
import { readMemory } from '@/lib/live/cache';
import { updateRoundStatus, type RoundParticipant } from "@/lib/teams/repository";

export function useRachaScreen(profile: Profile) {
  const organizer = isOrganizer(profile) && profile.active;
  const [view, setView] = useState<"lista" | "gestao">("lista");
  const [round, setRound] = useState<RoundDetails | null>(null);
  const [profiles, setProfiles] = useState<PlayerProfileOption[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState("");
  const [selectedPayment, setSelectedPayment] = useState<PaymentMethod | null>(null);
  const [selectedType, setSelectedType] = useState<RoundParticipant["type"]>("linha");
  const [selectedStatus, setSelectedStatus] = useState<RoundParticipant["status"]>("confirmado");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [editingRound, setEditingRound] = useState(false);
  const { confirm, confirmationDialog } = useConfirmation();
  useLiveRefresh(async (isCurrent, signal) => {
    const data = await readRoundView(signal);
    if (isCurrent()) { setRound(data); setError(''); }
  }, !isLoading && !isSaving && !confirmFinish && !editingRound, undefined, ROUND_DOMAINS, () => setError('Não foi possível atualizar a rodada. Tente novamente.'));

  const [matchSummary, setMatchSummary] = useState<{ roundId: string; count: number | null } | null>(null);
  const onFinalizedCountChange = useCallback((roundId: string, count: number | null) => {
    setMatchSummary({ roundId, count });
  }, []);
  const finalizedMatchCount = matchSummary?.roundId === round?.roundId ? matchSummary?.count ?? null : null;
  const roundId = round?.roundId;
  const roundStatus = round?.status;
  useEffect(() => {
    if (!roundId || !organizer) return;
    let active = true;
    getRoundMatches(roundId).then(data => {
      if (active) onFinalizedCountChange(roundId, data.partidas.filter(match => match.status === "finalizada").length);
    }).catch(() => {
      if (active) setError("Não foi possível verificar as partidas. Consulte a aba Resultados.");
    });
    return () => { active = false; };
  }, [roundId, roundStatus, organizer, onFinalizedCountChange]);

  const finishDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (confirmFinish) finishDialog.current?.showModal();
    else finishDialog.current?.close();
  }, [confirmFinish]);

  async function loadRound() {
    const supabase = createClient();
    const [roundData, profilesData] = await Promise.all([
      getCurrentRoundDetails(supabase),
      organizer ? getAvailableProfiles(supabase) : Promise.resolve([]),
    ]);

    setRound(roundData);
    setProfiles(profilesData);
    setIsLoading(false);
  }

  useEffect(() => {
    let isMounted = true;
    const controller = new AbortController();

    async function loadInitialRound() {
      const supabase = createClient();
      const [roundData, profilesData] = await Promise.all([
        readRoundView(controller.signal, supabase),
        organizer ? retryView(() => readMemory('available-profiles', ['profile'], signal => getAvailableProfiles(supabase, signal), controller.signal), controller.signal) : Promise.resolve([]),
      ]);

      if (!isMounted) {
        return;
      }

      setRound(roundData);
      setProfiles(profilesData);
      setIsLoading(false);
    }

    void loadInitialRound().catch(() => {
      if (isMounted) { setError("Não foi possível carregar os participantes desta rodada."); setIsLoading(false); }
    });

    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [organizer]);

  const counts = useMemo(() => {
    const participants = round?.participants ?? [];

    return {
      fieldPlayers: participants.filter((participant) => participant.type !== "suplente" && participant.status === "confirmado").length,
      substitutes: participants.filter((participant) => participant.type === "suplente").length,
      unavailable: participants.filter((participant) => participant.status === "ausente" || participant.status === "removido").length,
    };
  }, [round?.participants]);

  const availableProfiles = profiles.filter((player) => {
    return !(round?.participants ?? []).some((participant) => participant.jogadorId === player.id && participant.status !== "removido");
  });
  const previousPayment = round?.status !== "aberto" ? round?.participants.find(player => player.jogadorId === selectedProfileId)?.paymentMethod : null;
  const effectivePayment = previousPayment ?? selectedPayment;

  async function handleAddParticipant() {
    const player = availableProfiles.find((profileOption) => profileOption.id === selectedProfileId);

    if (isSaving) return;
    if (!round || !player || !effectivePayment) {
      setError("Selecione um jogador cadastrado e uma forma de pagamento.");
      return;
    }

    setIsSaving(true);
    setError("");
    setMessage("");

    try {
      const supabase = createClient();
      await addRoundParticipant(supabase, {
        roundId: round.roundId,
        player,
        type: selectedType,
        status: selectedStatus,
        paymentMethod: effectivePayment,
        listOpen: round.status === "aberto",
      });
      setSelectedProfileId("");
      setSelectedPayment(null);
      await loadRound();
    } catch {
      setError("Nao foi possivel adicionar o jogador. Confira se ele ja esta na rodada.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleUpdateParticipant(participant: RoundParticipant, field: "type" | "status", value: string) {
    setIsSaving(true);
    setError("");
    setMessage("");

    try {
      const supabase = createClient();
      await updateRoundParticipant(supabase, participant.id, {
        type: field === "type" ? (value as RoundParticipant["type"]) : participant.type,
        status: field === "status" ? (value as RoundParticipant["status"]) : participant.status,
      });
      await loadRound();
    } catch {
      setError("Nao foi possivel atualizar o participante.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleRemoveParticipant(participant: RoundParticipant) {
    if (!organizer || isSaving || !await confirm({ title: "Remover participante?", description: `Remover ${participant.name} da rodada?` })) {
      return;
    }

    setIsSaving(true);
    setError("");
    setMessage("");

    try {
      const supabase = createClient();
      await removeRoundParticipant(supabase, participant.id);
      await loadRound();
    } catch {
      setError("Nao foi possivel remover o participante.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handlePaymentMethod(participant: RoundParticipant, method: PaymentMethod) {
    if (isSaving) return;
    setIsSaving(true); setError(""); setMessage("");
    try { await changePaymentMethod(participant.id, method); await loadRound(); setMessage("Forma de pagamento atualizada."); }
    catch { setError("Não foi possível alterar a forma de pagamento. Confira se a lista está aberta."); }
    finally { setIsSaving(false); }
  }

  async function handleCloseList() {
    if (!organizer || !round || isSaving || !await confirm({ title: "Fechar lista?", description: "Jogadores não poderão entrar ou sair até ela ser reaberta." })) {
      return;
    }

    setError("");
    setMessage("");

    setIsSaving(true);

    try {
      const supabase = createClient();
      await updateRoundStatus(supabase, round.roundId, "lista_fechada");
      await loadRound();
      setMessage("Lista fechada. A edicao normal esta bloqueada ate um organizador reabrir.");
    } catch {
      setError("Nao foi possivel fechar a lista.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleReopenList() {
    if (!organizer || isSaving || !round || !await confirm({ title: "Reabrir lista?", description: "A lista será reaberta para editar participantes." })) {
      return;
    }

    setIsSaving(true);
    setError("");
    setMessage("");

    try {
      const supabase = createClient();
      await updateRoundStatus(supabase, round.roundId, "aberto");
      await loadRound();
      setMessage("Lista reaberta para ajustes.");
    } catch {
      setError("Nao foi possivel reabrir a lista.");
    } finally {
      setIsSaving(false);
    }
  }


  async function requestFinish() {
    if (!organizer || !profile.active || !round || round.status === "finalizado" || isSaving) return;
    setIsSaving(true); setError(""); setMessage("");
    try {
      const matches = await getRoundMatches(round.roundId);
      const count = matches.partidas.filter(match => match.status === "finalizada").length;
      onFinalizedCountChange(round.roundId, count);
      if (count > 0) setConfirmFinish(true);
    } catch (e) { console.error("Verificação de partidas", e); setError("Não foi possível verificar as partidas."); }
    finally { setIsSaving(false); }
  }
  async function finishRound() {
    if (!organizer || !profile.active || !round || round.status === "finalizado" || isSaving) return;
    setIsSaving(true); setError(""); setMessage("");
    try {
      const { error } = await createClient().rpc("finalizar_rodada", { p_racha: round.roundId });
      if (error) throw new Error(error.code === "PGRST202" ? "Aplique a migração finalizar-rodada.sql no Supabase antes de finalizar a rodada." : error.message);
      setConfirmFinish(false);
      await loadRound();
      setMessage("Rodada finalizada. As avaliações poderão ser abertas.");
    } catch (e) { console.error("Finalização da rodada", e); setError("Não foi possível finalizar a rodada. Tente novamente."); }
    finally { setIsSaving(false); }
  }
  return {
    organizer, view, setView, round,
    availableProfiles, selectedProfileId, setSelectedProfileId, setSelectedPayment,
    selectedType, setSelectedType, selectedStatus, setSelectedStatus,
    isLoading, isSaving, message, error,
    setConfirmFinish, setEditingRound, confirmationDialog, finalizedMatchCount,
    finishDialog, loadRound, counts, previousPayment,
    effectivePayment, handleAddParticipant, handleUpdateParticipant, handleRemoveParticipant,
    handlePaymentMethod, handleCloseList, handleReopenList, requestFinish,
    finishRound,
  };
}
