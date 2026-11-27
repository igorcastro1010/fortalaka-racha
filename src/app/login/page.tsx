import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/LoginForm";
import { getCurrentUserProfile } from "@/lib/auth/get-profile";
import { signOutServerSession } from "@/lib/auth/server-session";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export default async function LoginPage() {
  if (!isSupabaseConfigured()) {
    return <LoginForm initialError="O acesso esta indisponivel no momento. Tente novamente mais tarde." />;
  }

  const { user, profile } = await getCurrentUserProfile();

  if (user && profile?.active) {
    redirect("/");
  }

  if (user && profile && !profile.active) {
    await signOutServerSession();
    return <LoginForm initialError="Seu acesso esta desativado. Procure um dos organizadores." />;
  }

  return <LoginForm initialError={user && !profile ? 'Seu perfil não foi encontrado. Procure um dos organizadores ou entre com outra conta.' : undefined} />;
}
