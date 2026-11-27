import { createClient } from "@/lib/supabase/server";

export async function getLatestRoundId() {
  const client = await createClient();
  const { data, error } = await client.from("rachas").select("id")
    .order("data", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(1).maybeSingle();
  if (error) throw new Error("Não foi possível consultar a rodada.");
  return data?.id ?? null;
}
