import * as React from "react";
import { cn } from "./button";

export function Card({
  className,
  interactive = false,
  elevated = false,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { interactive?: boolean; elevated?: boolean }) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-[var(--border-hairline)] shadow-[var(--shadow-card)]",
        elevated ? "bg-[var(--bg-elevated)]" : "bg-[var(--bg-surface)]",
        interactive && "card-interactive",
        className
      )}
      {...props}
    />
  );
}

export function Badge({
  children,
  tone = "neutral",
  className,
}: {
  children: React.ReactNode;
  tone?: "neutral" | "positive" | "warning" | "danger" | "accent";
  className?: string;
}) {
  const toneClass = {
    neutral: "bg-[var(--bg-subtle)] text-[var(--text-secondary)] border border-[var(--border-hairline)]",
    positive: "bg-[var(--status-positive-bg)] text-[var(--status-positive)] border border-[var(--status-positive)]/20",
    warning: "bg-[var(--status-warning-bg)] text-[var(--status-warning)] border border-[var(--status-warning)]/20",
    danger: "bg-[var(--status-danger-bg)] text-[var(--status-danger)] border border-[var(--status-danger)]/20",
    accent: "bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/20",
  }[tone];

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-medium tracking-tight",
        toneClass,
        className
      )}
    >
      {children}
    </span>
  );
}
