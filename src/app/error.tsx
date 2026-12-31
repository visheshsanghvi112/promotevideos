"use client";

import Link from "next/link";
import { useEffect } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function AppError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const digest =
    error instanceof Error && "digest" in error
      ? String((error as Error & { digest?: string }).digest ?? "")
      : "";

  useEffect(() => {
    console.error("Velo route error:", error);
    const msg = error instanceof Error ? error.message : String(error ?? "Unknown route error");
    fetch("/api/logs/error", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        severity: "error",
        route: typeof window !== "undefined" ? window.location.pathname : null,
        message: msg.slice(0, 800),
        digest: digest || undefined,
      }),
    }).catch(() => {});
  }, [error, digest]);

  return (
    <div className="flex min-h-[70vh] items-center justify-center bg-[var(--bg-canvas)] px-4 py-12">
      <Card className="w-full max-w-md space-y-4 p-8 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--status-danger-bg)] text-[var(--status-danger)]">
          <AlertTriangle className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <h1 className="text-lg font-semibold tracking-tight">Something went wrong</h1>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
            An unexpected error interrupted this page. Your funds and ledger entries remain safe.
            {digest ? ` Reference ID: ${digest}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-2.5 pt-1">
          <Button type="button" variant="primary" size="md" onClick={() => retry()}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Try again
          </Button>
          <Link href="/">
            <Button variant="outline" size="md">
              Go Home
            </Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}
