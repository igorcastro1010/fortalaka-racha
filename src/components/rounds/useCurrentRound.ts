"use client";

import { useViewData } from '@/components/live/useViewData';
import { readCurrentRound } from '@/lib/rounds/browser-operations';
import { ROUND_DOMAINS } from '@/lib/live/reads';

export function useCurrentRound(live = true) {
  const state = useViewData('current-round', ROUND_DOMAINS, readCurrentRound, live);
  return { round: state.data, loading: state.loading, error: state.error, retry: state.reload };
}
