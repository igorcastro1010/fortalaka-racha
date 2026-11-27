import { createClient } from "@/lib/supabase/client";

export async function saveProfilePhoto(playerId: string, file: File, extension: string) {
  const client = createClient();
  const path = `${playerId}/${crypto.randomUUID()}.${extension}`;
  let uploaded = false;
  try {
    const { data: { user }, error: authError } = await client.auth.getUser();
    if (authError || user?.id !== playerId) throw new Error("Entre novamente para alterar sua foto.");
    const result = await client.storage.from("avatars").upload(path, file, { contentType: file.type, upsert: false });
    if (result.error) throw new Error("Não foi possível enviar a foto. Confira o bucket avatars e suas policies.");
    uploaded = true;
    const { data: { publicUrl } } = client.storage.from("avatars").getPublicUrl(path);
    const resultProfile = await client.from("profiles").update({ avatar_url: publicUrl }).eq("id", user.id).select("avatar_url").single();
    if (resultProfile.error) throw new Error("Não foi possível salvar a URL da foto no perfil.");
    return resultProfile.data.avatar_url as string;
  } catch (e) {
    if (uploaded) {
      try { await client.storage.from("avatars").remove([path]); } catch { /* Preserve o erro original do salvamento. */ }
    }
    throw e;
  }
}
