import { redirect } from "next/navigation";
import { FortalakaApp } from "@/components/app/FortalakaApp";
import { getCurrentUserProfile } from "@/lib/auth/get-profile";
import { signOutServerSession } from "@/lib/auth/server-session";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export default async function HomePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!isSupabaseConfigured()) {
    redirect("/login");
  }

  const { user, profile } = await getCurrentUserProfile();

  if (!user || !profile) {
    redirect("/login");
  }

  if (!profile.active) {
    await signOutServerSession();
    redirect("/login");
  }

  const { tab } = await searchParams;
  const initialTab = typeof tab === 'string' && ['home','racha','teams','evaluate','results','profile'].includes(tab) ? tab as 'home' | 'racha' | 'teams' | 'evaluate' | 'results' | 'profile' : 'home';
  return <FortalakaApp profile={profile} initialTab={initialTab} />;
}
