"use client";

import { Bell } from 'lucide-react';
import { useState } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import Link from 'next/link';
import { getUnreadCount } from '@/lib/notifications/repository';
import { useViewData } from '@/components/live/useViewData';

export function NotificationBell() {
  const state = useViewData('unread-count', ['notifications'], signal => getUnreadCount(signal));
  const count = state.error ? null : state.data;
  const [previous, setPrevious] = useState<{ count: number | null; ring: number }>({ count: null, ring: 0 });
  if (count != null && count !== previous.count) {
    setPrevious({ count, ring: previous.count != null && count > previous.count ? previous.ring + 1 : previous.ring });
  }
  return <Link href="/notificacoes" aria-label={`Notificações${count ? `, ${count} não lidas` : ''}`} title="Notificações" className="fk-press relative flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700">
    <AppIcon key={previous.ring} icon={Bell} motion={previous.ring ? "ring" : undefined} />
    {count != null && count > 0 && <span aria-hidden="true" className="absolute -right-1 -top-1 min-w-5 rounded-full bg-red-700 px-1 text-center text-[11px] font-bold text-white">{count > 99 ? '99+' : count}</span>}
  </Link>;
}
