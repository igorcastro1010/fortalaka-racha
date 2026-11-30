"use client";

import { Lock, Mail } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FormEvent, MouseEvent } from "react";
import { AuthButton, AuthFeedback, AuthField } from "./AuthControls";
import styles from "./auth.module.css";
import { AuthShell } from "@/components/auth/AuthShell";
import { readSignInProfile, sendPasswordRecovery, signInWithPassword, signOutBrowserSession } from "@/lib/auth/browser-session";

export function LoginForm({ initialError }: { initialError?: string }) {
  const router = useRouter();
  const [authenticated, setAuthenticated] = useState(false);
  const [error, setError] = useState(initialError ?? "");
  const [message, setMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isSendingReset, setIsSendingReset] = useState(false);

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "");
    const password = String(form.get("password") ?? "");
    setError("");
    setMessage("");
    setIsLoading(true);

    try {
      const { data, error: signInError } = await signInWithPassword({
        email,
        password,
      });

      if (signInError || !data.user) {
        setError("E-mail ou senha invalidos.");
        return;
      }

      const { data: profile, error: profileError } = await readSignInProfile(data.user.id);

      if (profileError) { setError('Não foi possível consultar seu perfil agora. Tente novamente.'); return; }
      if (!profile) { setError('Seu perfil não foi encontrado. Procure um dos organizadores.'); return; }
      if (!profile?.active) {
        await signOutBrowserSession();
        setError("Seu acesso esta desativado. Procure um dos organizadores.");
        return;
      }

      setAuthenticated(true);
      router.replace("/");
      router.refresh();
    } catch {
      setError("Nao foi possivel entrar agora. Tente novamente.");
    } finally {
      setIsLoading(false);
    }
  }

  async function handlePasswordReset(event: MouseEvent<HTMLButtonElement>) {
    const form = event.currentTarget.form;
    const email = form ? String(new FormData(form).get("email") ?? "") : "";
    setError("");
    setMessage("");

    if (!email) {
      setError("Informe seu e-mail para receber o link de recuperacao.");
      return;
    }

    setIsSendingReset(true);

    try {
      const { error: resetError } = await sendPasswordRecovery(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });

      if (resetError) {
        setError("Nao foi possivel enviar o link de recuperacao. Confira o e-mail e tente novamente.");
        return;
      }

      setMessage("Enviamos um link de recuperacao para o seu e-mail.");
    } catch {
      setError("Nao foi possivel enviar o link de recuperacao agora.");
    } finally {
      setIsSendingReset(false);
    }
  }

  return (
    <AuthShell title="Entre para o racha" login>
      <form onSubmit={handleLogin} className={styles.form} aria-busy={isLoading || isSendingReset}>
        <AuthField id="email" name="email" label="E-mail" icon={Mail} type="email"
          autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="voce@email.com"
          disabled={isLoading || authenticated} required />
        <AuthField id="password" name="password" label="Senha" icon={Lock} type="password"
          autoComplete="current-password" placeholder="Sua senha" disabled={isLoading || authenticated} required />

        {error && <AuthFeedback tone="error">{error}</AuthFeedback>}
        {message && <AuthFeedback>{message}</AuthFeedback>}

        <div className={styles.actions}>
          <AuthButton disabled={isLoading || isSendingReset || authenticated}
            pending={isLoading && !authenticated} confirmed={authenticated}>
            {authenticated ? "Acesso confirmado" : isLoading ? "Entrando…" : "Entrar"}
          </AuthButton>
          <AuthButton type="button" secondary onClick={handlePasswordReset} pending={isSendingReset}
            disabled={isLoading || isSendingReset || authenticated}>
            {isSendingReset ? "Enviando…" : "Esqueci minha senha"}
          </AuthButton>
        </div>

        <p className={styles.footer}>
          Não tem uma conta? <Link href="/cadastro">Criar conta</Link>
        </p>
        <span className="sr-only" role="status">
          {authenticated ? "Acesso confirmado" : isLoading ? "Entrando…" : isSendingReset ? "Enviando…" : ""}
        </span>
      </form>
    </AuthShell>
  );
}
