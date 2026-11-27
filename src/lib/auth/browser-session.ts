import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import type { Profile } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/client";

type BrowserAuth = ReturnType<typeof createClient>["auth"];

export const signInWithPassword = (credentials: Parameters<BrowserAuth["signInWithPassword"]>[0]) =>
  createClient().auth.signInWithPassword(credentials);

export const signUp = (credentials: Parameters<BrowserAuth["signUp"]>[0]) =>
  createClient().auth.signUp(credentials);

export const signOutBrowserSession = () => createClient().auth.signOut();

export const sendPasswordRecovery = (...args: Parameters<BrowserAuth["resetPasswordForEmail"]>) =>
  createClient().auth.resetPasswordForEmail(...args);

export const watchBrowserAuth = (callback: (event: AuthChangeEvent, session: Session | null) => void) =>
  createClient().auth.onAuthStateChange(callback);

export const exchangeRecoveryCode = (code: string) => createClient().auth.exchangeCodeForSession(code);
export const getBrowserSession = () => createClient().auth.getSession();
export const updatePassword = (password: string) => createClient().auth.updateUser({ password });

export function readSignInProfile(userId: string) {
  return createClient().from("profiles").select("id, name, email, role, active").eq("id", userId).maybeSingle<Profile>();
}
