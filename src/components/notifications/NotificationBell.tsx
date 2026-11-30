"use client";

import { useEffect, useState } from 'react';
import { Bell } from 'lucide-react';
import { AppIcon } from '@/components/ui/AppIcon';
import { getUnreadCount } from '@/lib/notifications/repository';
import { subscribeLiveRefresh } from '@/lib/live/refresh';

export function NotificationBell() {
  const [{ count, ring }, setUnread] = useState<{ count: number | null; lastCount: number | null; ring: number }>({ count: null, lastCount: null, ring: 0 });
  useEffect(() => {
    let active = true, pending = false;
    async function refresh() {
      if (pending || document.visibilityState === 'hidden') return;
      pending = true;
      try {
        const total = await getUnreadCount();
        if (active) setUnread(previous => previous.count === total ? previous : {
          count: total,
          lastCount: total,
          ring: previous.lastCount !== null && total > previous.lastCount ? previous.ring + 1 : previous.ring,
        });
      }
      catch { if (active) setUnread(previous => previous.count === null ? previous : { ...previous, count: null }); }
      finally { pending = false; }
    }
    void refresh();
    const unsubscribe = subscribeLiveRefresh(refresh);
    return () => { active = false; unsubscribe(); };
  }, []);
  return <a href="/notificacoes" aria-label={`Notificações${count ? `, ${count} não lidas` : ''}`} title="Notificações" className="fk-press relative flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700">
    <AppIcon key={ring} icon={Bell} motion={ring ? "ring" : undefined} />
    {count != null && count > 0 && <span aria-hidden="true" className="absolute -right-1 -top-1 min-w-5 rounded-full bg-red-700 px-1 text-center text-[11px] font-bold text-white">{count > 99 ? '99+' : count}</span>}
  </a>;
}
