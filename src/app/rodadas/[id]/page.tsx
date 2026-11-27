import { redirect, notFound } from 'next/navigation';
import { getCurrentUserProfile } from '@/lib/auth/get-profile';
import { getLatestRoundId } from '@/lib/rounds/server-repository';
import { validPlayerId } from '@/lib/players/public-profile';
import { NotificationRound } from '@/components/notifications/NotificationRound';

export default async function NotificationRoundPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { profile } = await getCurrentUserProfile();
  if (!profile?.active) redirect('/login');
  const { id } = await params;
  if (!validPlayerId(id)) notFound();
  const { destino } = await searchParams;
  if (await getLatestRoundId() === id) redirect(`/?tab=${typeof destino === 'string' && ['racha','teams','results','evaluate'].includes(destino) ? destino : 'results'}`);
  return <main className="mx-auto min-h-screen max-w-[640px] bg-background p-5 text-neutral-950"><NotificationRound key={id} roundId={id} /></main>;
}
