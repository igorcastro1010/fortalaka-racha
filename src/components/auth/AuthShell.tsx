import type { ReactNode } from "react";
import Image from "next/image";
import styles from "./auth.module.css";

export function AuthShell({ title, children, login = false }: {
  title: string;
  children: ReactNode;
  login?: boolean;
}) {
  return (
    <main className={styles.shell} data-login={login || undefined} aria-labelledby="auth-title">
      <Stadium />
      <div className={styles.content}>
        <header className={styles.brand}>
          <div className={styles.crest}>
            <Image src="/fortalaka-escudo.jpeg" alt="Escudo oficial Fortalaka" fill
              sizes="(max-width: 480px) 34vw, 153px" loading="eager" fetchPriority="high" />
          </div>
          <p className={styles.wordmark}>RACHA <span>FORTALAKA</span></p>
          <h1 id="auth-title" className={styles.title}>{title}</h1>
        </header>
        <div className={styles.panel}>{children}</div>
      </div>
    </main>
  );
}

function Stadium() {
  return (
    <div className={styles.stadium} aria-hidden="true">
      <div className={styles.stands} />
      <div className={styles.pitch} />
      <Floodlight side="left" />
      <Floodlight side="right" />
      <svg className={styles.corner} viewBox="0 0 200 110">
        <path fill="#460d14" opacity=".62" d="M0 0h200C116 19 49 54 0 110Z" />
        <path fill="#ef071f" d="M56 0h79C80 21 37 53 0 95V76C16 45 36 19 56 0Z" />
        <path fill="#760a15" opacity=".5" d="M56 0h79C80 21 37 53 0 95V84C19 48 39 18 56 0Z" />
      </svg>
      <svg className={styles.cornerEnd} viewBox="0 0 200 110">
        <path fill="#520d14" opacity=".65" d="M0 0h200C110 18 43 58 0 110Z" />
        <path fill="#d70720" d="M54 0h120C104 11 46 40 0 83V65C14 38 32 16 54 0Z" />
        <path fill="#fa0c26" d="M0 65C46 35 103 12 174 0h-17C90 9 36 33 0 57Z" />
      </svg>
    </div>
  );
}

function Floodlight({ side }: { side: "left" | "right" }) {
  return (
    <div className={styles.floodlight} data-side={side}>
      <svg viewBox="0 0 130 100">
        <path className={styles.pole} d="M50 28 38 99h4l12-69Z" />
        <g transform="rotate(23 56 31)">
          {[21, 34, 47, 60, 73, 86].map((x) => (
            <g key={x}>
              <ellipse cx={x} cy="24" rx="5.2" ry="6.4" />
              <ellipse cx={x} cy="38" rx="5.2" ry="6.4" />
            </g>
          ))}
        </g>
      </svg>
    </div>
  );
}
