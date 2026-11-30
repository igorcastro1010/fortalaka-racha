"use client";

import { useState } from "react";
import { ArrowRight, Check, Eye, EyeOff } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import styles from "./auth.module.css";

type FieldProps = Omit<ComponentProps<"input">, "id" | "name" | "type"> & {
  id: string;
  name: string;
  label: string;
  icon: LucideIcon;
  type: "text" | "email" | "password";
};

export function AuthField({ id, label, icon: Icon, type, ...props }: FieldProps) {
  const [revealed, setRevealed] = useState(false);
  const isPassword = type === "password";

  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <div className={styles.inputRow}>
        <Icon className={styles.fieldIcon} aria-hidden="true" strokeWidth={1.8} />
        <input id={id} type={revealed ? "text" : type} {...props} />
        {isPassword && (
          <button aria-label={revealed ? "Ocultar senha" : "Mostrar senha"} aria-controls={id} data-revealed={revealed || undefined}
            className={styles.visibility} type="button" disabled={props.disabled}
            onClick={() => setRevealed(!revealed)}>
            <Eye className={styles.eyeOpen} aria-hidden="true" />
            <EyeOff className={styles.eyeClosed} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}

export function AuthButton({ children, pending, confirmed, secondary, ...props }: ComponentProps<"button"> & {
  pending?: boolean;
  confirmed?: boolean;
  secondary?: boolean;
}) {
  return (
    <button {...props} className={secondary ? styles.secondary : styles.primary}>
      {children}
      {pending ? <span className={styles.spinner} aria-hidden="true" /> : confirmed
        ? <Check key="confirmed" className={styles.confirmed} aria-hidden="true" />
        : !secondary && <ArrowRight className={styles.arrow} aria-hidden="true" />}
    </button>
  );
}

export function AuthFeedback({ children, tone = "success" }: {
  children: ReactNode;
  tone?: "error" | "success" | "neutral";
}) {
  return (
    <p className={styles.feedback} data-tone={tone} role={tone === "error" ? "alert" : "status"}>
      {children}
    </p>
  );
}
