"use client";

import { Lock } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { AuthButton, AuthFeedback, AuthField } from "./AuthControls";
import styles from "./auth.module.css";
import { AuthShell } from "@/components/auth/AuthShell";
import { exchangeRecoveryCode, getBrowserSession, signOutBrowserSession, updatePassword, watchBrowserAuth } from "@/lib/auth/browser-session";

type RecoveryState = "checking" | "ready" | "invalid" | "success";

export function ResetPasswordForm() {
  const router = useRouter();
  const [recoveryState, setRecoveryState] = useState<RecoveryState>("checking");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let isMounted = true;

    const recoveryHint =
      window.location.hash.includes("type=recovery") ||
      window.location.search.includes("type=recovery") ||
      new URLSearchParams(window.location.search).has("code");

    const {
      data: { subscription },
    } = watchBrowserAuth((event, session) => {
      if (!isMounted) {
        return;
      }

      if (event === "PASSWORD_RECOVERY" && session) {
        setRecoveryState("ready");
      }
    });

    async function prepareRecoverySession() {
      const code = new URLSearchParams(window.location.search).get("code");

      if (code) {
        const { error: exchangeError } = await exchangeRecoveryCode(code);

        if (!isMounted) {
          return;
        }

        if (exchangeError) {
          setRecoveryState("invalid");
          return;
        }

        setRecoveryState("ready");
        return;
      }

      const {
        data: { session },
      } = await getBrowserSession();

      if (!isMounted) {
        return;
      }

      if (session && recoveryHint) {
        setRecoveryState("ready");
        return;
      }

      timeoutId = setTimeout(() => {
        if (isMounted) {
          setRecoveryState("invalid");
        }
      }, 1200);
    }

    void prepareRecoverySession();

    return () => {
      isMounted = false;
      subscription.unsubscribe();
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const form = new FormData(event.currentTarget);
    const password = String(form.get("new-password") ?? "");
    const confirmPassword = String(form.get("confirm-password") ?? "");
    if (password.length < 6) {
      setError("A nova senha precisa ter pelo menos 6 caracteres.");
      return;
    }

    if (password !== confirmPassword) {
      setError("As senhas nao conferem.");
      return;
    }

    setIsSubmitting(true);

    try {
      const { error: updateError } = await updatePassword(password);

      if (updateError) {
        setError("Nao foi possivel alterar a senha. Solicite um novo link.");
        return;
      }

      setRecoveryState("success");
      await signOutBrowserSession();
      setTimeout(() => {
        router.replace("/login");
        router.refresh();
      }, 1400);
    } catch {
      setError("Nao foi possivel alterar a senha agora.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthShell title="Redefina sua senha">
      {recoveryState === "checking" && (
        <AuthFeedback tone="neutral">Validando link… Aguarde um instante.</AuthFeedback>
      )}
      {recoveryState === "invalid" && (
        <div className={styles.form}>
          <AuthFeedback tone="error">
            Este link de recuperação é inválido ou expirou. Solicite um novo link.
          </AuthFeedback>
          <AuthButton type="button" onClick={() => router.replace("/login")}>
            Voltar para o login
          </AuthButton>
        </div>
      )}
      {recoveryState === "success" && <AuthFeedback>Senha alterada com sucesso.</AuthFeedback>}
      {recoveryState === "ready" && (
        <form onSubmit={handleSubmit} className={styles.form} aria-busy={isSubmitting}>
          <AuthField id="new-password" name="new-password" label="Nova senha" icon={Lock}
            type="password" autoComplete="new-password" placeholder="Pelo menos 6 caracteres"
            disabled={isSubmitting} required />
          <AuthField id="confirm-password" name="confirm-password" label="Confirmar nova senha" icon={Lock}
            type="password" autoComplete="new-password" placeholder="Confirme a nova senha"
            disabled={isSubmitting} required />

          {error && <AuthFeedback tone="error">{error}</AuthFeedback>}
          <AuthButton disabled={isSubmitting} pending={isSubmitting}>
            {isSubmitting ? "Alterando…" : "Alterar senha"}
          </AuthButton>
        </form>
      )}
    </AuthShell>
  );
}
