import * as React from "react";
import { cn } from "./button";

export function Card({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)]",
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
    neutral: "bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
    positive: "bg-[var(--status-positive-bg)] text-[var(--status-positive)]",
    warning: "bg-[var(--status-warning-bg)] text-[var(--status-warning)]",
    danger: "bg-[var(--status-danger-bg)] text-[var(--status-danger)]",
    accent: "bg-[var(--accent)]/12 text-[var(--accent)]",
  }[tone];

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium",
        toneClass,
        className
      )}
    >
      {children}
    </span>
  );
}
