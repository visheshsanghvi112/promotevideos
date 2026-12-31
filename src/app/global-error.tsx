"use client";

import { useEffect } from "react";

export default function GlobalError({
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
    const msg = error instanceof Error ? error.message : String(error ?? "Critical layout error");
    fetch("/api/logs/error", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        severity: "critical",
        route: typeof window !== "undefined" ? window.location.pathname : "global-error",
        message: msg.slice(0, 800),
        digest: digest || undefined,
      }),
    }).catch(() => {});
  }, [error, digest]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
          background: "#0B0E17",
          color: "#F8FAFC",
          padding: "24px",
        }}
      >
        <div
          style={{
            maxWidth: "420px",
            width: "100%",
            borderRadius: "20px",
            border: "1px solid rgba(255,255,255,0.12)",
            background: "rgba(255,255,255,0.04)",
            padding: "32px",
            textAlign: "center",
          }}
        >
          <title>Velo — Application Error</title>
          <h1 style={{ fontSize: "20px", margin: "0 0 8px" }}>Unable to load Velo</h1>
          <p style={{ fontSize: "13px", lineHeight: 1.5, color: "#94A3B8", margin: "0 0 20px" }}>
            A critical layout error occurred. Your account balances and ledger remain intact.
            {digest ? ` (Ref: ${digest})` : ""}
          </p>
          <button
            type="button"
            onClick={() => retry()}
            style={{
              cursor: "pointer",
              border: "none",
              borderRadius: "12px",
              background: "#0071E3",
              color: "#FFFFFF",
              padding: "10px 20px",
              fontSize: "13px",
              fontWeight: 600,
            }}
          >
            Reload App
          </button>
        </div>
      </body>
    </html>
  );
}
