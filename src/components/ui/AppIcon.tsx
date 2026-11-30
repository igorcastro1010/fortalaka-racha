import { Check, ChevronDown, type LucideIcon } from "lucide-react";
import type { ComponentPropsWithoutRef, ReactNode } from "react";

export type IconMotion = "lift" | "list" | "team" | "star" | "flag" | "ring" | "confirm" | "refresh" | "shuffle";

export function AppIcon({ icon: Icon, size = 20, className, motion }: {
  icon: LucideIcon;
  size?: 16 | 20 | 24;
  className?: string;
  motion?: IconMotion;
}) {
  return <Icon size={size} aria-hidden="true" focusable="false" data-icon-motion={motion} className={className} />;
}

export function SuccessFeedback({ children }: { children: ReactNode }) {
  return <p role="status" className="fk-success-feedback">
    <span className="fk-success-mark"><AppIcon icon={Check} size={16} motion="confirm" /></span>
    <span>{children}</span>
  </p>;
}

export function ScreenTitle({ icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return <h2 className="flex min-w-0 items-center gap-3 text-[29px] font-black leading-tight">
    <span className="fk-heading-icon"><AppIcon icon={icon} size={24} /></span>
    <span className="min-w-0 break-words">{children}</span>
  </h2>;
}

export function DisclosureSummary({ children, className, ...props }: ComponentPropsWithoutRef<"summary">) {
  return <summary {...props} className={`fk-disclosure ${className ?? ""}`}>
    <span className="min-w-0">{children}</span>
    <AppIcon icon={ChevronDown} size={16} className="fk-disclosure-chevron" />
  </summary>;
}
