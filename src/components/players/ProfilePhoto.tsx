"use client";

import { logError } from "@/lib/logger";
import { useEffect, useState } from "react";
import type { Profile } from "@/lib/auth/roles";
import { saveProfilePhoto } from "@/lib/players/avatar-repository";
import { PlayerAvatar } from "./PlayerAvatar";
import { Camera } from "lucide-react";
import { readAvatarView } from '@/lib/live/reads';

export function ProfilePhoto({ profile }: { profile: Profile }) {
  const [url, setUrl] = useState<string | null>(profile.avatar_url ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [fileName, setFileName] = useState("");
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    readAvatarView(profile.id, controller.signal)
      .then(data => {
        if (!active) return;
        setUrl(data);
      }).catch(() => { if (active) setError("Não foi possível carregar sua foto."); });
    return () => { active = false; controller.abort(); };
  }, [profile.id]);

  async function upload(file: File) {
    setMessage(""); setError("");
    const extensions: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
    if (!extensions[file.type] || file.size > 2097152) { setError("Escolha uma foto PNG, JPEG ou WebP de até 2 MB."); return; }
    setBusy(true);
    try {
      setUrl(await saveProfilePhoto(profile.id, file, extensions[file.type]));
      setMessage("Foto salva. Ela aparecerá na rodada e nos times.");
    } catch (e) {
      logError("Foto do perfil", e);
      setError("Não foi possível salvar sua foto. Tente novamente.");
    } finally { setBusy(false); }
  }

  return <section className="fk-section min-w-0 border-t border-zinc-200 py-5">
    <div className="flex items-center gap-3"><PlayerAvatar name={profile.name} avatarUrl={url} /><h3 className="text-lg font-black">Sua foto</h3></div>
    <label className={`fk-secondary relative mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border border-zinc-300 text-sm font-bold text-zinc-800 hover:bg-zinc-50 focus-within:ring-2 focus-within:ring-red-700 focus-within:ring-offset-2 ${busy ? "cursor-wait opacity-60" : "cursor-pointer"}`}>
      <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} className="sr-only"
        onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) { setFileName(file.name); void upload(file); } }} />
      <Camera size={16} aria-hidden="true" /><span>ALTERAR FOTO</span>
    </label>
    {fileName && <p className="mt-2 break-words text-center text-xs text-zinc-700" aria-live="polite">{fileName}</p>}
    <p className="mt-2.5 text-center text-xs text-zinc-600">PNG, JPEG ou WebP, até 2 MB.</p>
    {busy && <p role="status" className="mt-2 text-sm">Salvando foto...</p>}
    {error && <p role="alert" className="mt-2 text-sm font-bold text-red-700">{error}</p>}
    {message && <p role="status" className="mt-2 text-sm font-bold">{message}</p>}
  </section>;
}
