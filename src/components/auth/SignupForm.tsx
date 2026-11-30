"use client";

import { Lock, Mail, User } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FormEvent } from "react";
import { AuthButton, AuthFeedback, AuthField } from "./AuthControls";
import styles from "./auth.module.css";
import { AuthShell } from "@/components/auth/AuthShell";
import { signUp } from "@/lib/auth/browser-session";

export function SignupForm({ initialError }: { initialError?: string }) {
  const router = useRouter();
  const [error, setError] = useState(initialError ?? "");
  const [message, setMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  function validateForm(name: string, email: string, password: string, confirmPassword: string) {
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    if (trimmedName.length < 2) {
      return "Informe seu nome com pelo menos 2 caracteres.";
    }

    if (!trimmedEmail) {
      return "Informe seu e-mail.";
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      return "Informe um e-mail valido.";
    }

    if (password.length < 6) {
      return "A senha precisa ter pelo menos 6 caracteres.";
    }

    if (!confirmPassword) {
      return "Confirme sua senha.";
    }

    if (password !== confirmPassword) {
      return "As senhas nao conferem.";
    }

    return "";
  }

  async function handleSignup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");

    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") ?? "");
    const email = String(form.get("email") ?? "");
    const password = String(form.get("password") ?? "");
    const confirmPassword = String(form.get("confirm-password") ?? "");
    const validationError = validateForm(name, email, password, confirmPassword);

    if (validationError) {
      setError(validationError);
      return;
    }

    setIsLoading(true);

    try {
      const { data, error: signupError } = await signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            name: name.trim(),
          },
        },
      });

      if (signupError) {
        const messageText = signupError.message.toLowerCase();

        if (messageText.includes("already") || messageText.includes("registered") || messageText.includes("exists")) {
          setError("Ja existe uma conta com este e-mail.");
          return;
        }

        setError("Nao foi possivel criar a conta. Confira os dados e tente novamente.");
        return;
      }

      if (data.session) {
        router.replace("/");
        router.refresh();
        return;
      }

      setMessage("Conta criada! Verifique seu e-mail para confirmar seu cadastro.");
    } catch {
      setError("Nao foi possivel criar a conta agora.");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <AuthShell title="Crie sua conta">
      {message ? (
        <div className={styles.form}>
          <AuthFeedback>{message}</AuthFeedback>
          <p className={styles.footer}><Link href="/login">Voltar para o login</Link></p>
        </div>
      ) : (
        <form onSubmit={handleSignup} className={styles.form} aria-busy={isLoading}>
          <AuthField id="signup-name" name="name" label="Nome" icon={User} type="text"
            autoComplete="name" placeholder="Seu nome" disabled={isLoading} required />
          <AuthField id="signup-email" name="email" label="E-mail" icon={Mail} type="email"
            autoComplete="email" autoCapitalize="none" spellCheck={false} placeholder="voce@email.com"
            disabled={isLoading} required />
          <AuthField id="signup-password" name="password" label="Senha" icon={Lock} type="password"
            autoComplete="new-password" placeholder="Pelo menos 6 caracteres" disabled={isLoading} required />
          <AuthField id="signup-confirm-password" name="confirm-password" label="Confirmar senha" icon={Lock}
            type="password" autoComplete="new-password" placeholder="Confirme sua senha" disabled={isLoading} required />

          {error && <AuthFeedback tone="error">{error}</AuthFeedback>}
          <AuthButton disabled={isLoading} pending={isLoading}>
            {isLoading ? "Criando conta…" : "Criar conta"}
          </AuthButton>
          <p className={styles.footer}>Já tenho uma conta <Link href="/login">Entrar</Link></p>
        </form>
      )}
    </AuthShell>
  );
}
