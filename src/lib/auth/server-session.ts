import { createClient } from "@/lib/supabase/server";

export async function signOutServerSession() {
  const supabase = await createClient();
  return supabase.auth.signOut();
}
