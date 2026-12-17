"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Share2, X } from "lucide-react";
import { toast } from "sonner";
import { formatMoney } from "@/lib/format";
import { Button } from "./ui/button";
import { Card } from "./ui/card";

const PRESETS = [
  { name: "Apple Graphite", bg1: "#1D1D1F", bg2: "#2C2C2E", accent: "#0A84FF", text: "#F5F5F7" },
  { name: "Cobalt Blue", bg1: "#0051A8", bg2: "#0071E3", accent: "#FFFFFF", text: "#FFFFFF" },
  { name: "Emerald", bg1: "#064E3B", bg2: "#16A34A", accent: "#D1FAE5", text: "#FFFFFF" },
  { name: "Porcelain Light", bg1: "#FFFFFF", bg2: "#F5F5F7", accent: "#0071E3", text: "#1D1D1F" },
] as const;

export function RevenueCardModal({
  open,
  onClose,
  username,
  lifetimeMinor,
  availableMinor,
}: {
  open: boolean;
  onClose: () => void;
  username: string;
  lifetimeMinor: number;
  availableMinor: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [presetIdx, setPresetIdx] = useState(0);
  const [aspect, setAspect] = useState<"16:9" | "9:16">("16:9");
  const [showUsername, setShowUsername] = useState(true);

  useEffect(() => {
    if (!open || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const width = aspect === "16:9" ? 960 : 540;
    const height = aspect === "16:9" ? 540 : 960;
    canvas.width = width;
    canvas.height = height;

    const preset = PRESETS[presetIdx];
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, preset.bg1);
    grad.addColorStop(1, preset.bg2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Subtle border frame
    ctx.strokeStyle = preset.text === "#1D1D1F" ? "rgba(0,0,0,0.08)" : "rgba(255,255,255,0.14)";
    ctx.lineWidth = 2;
    ctx.strokeRect(28, 28, width - 56, height - 56);

    // Header brand badge
    ctx.fillStyle = preset.accent;
    ctx.font = "600 22px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
    ctx.fillText("VELO CREATOR EARNINGS", 56, 84);

    if (showUsername) {
      ctx.fillStyle = preset.text;
      ctx.globalAlpha = 0.75;
      ctx.font = "500 22px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
      ctx.fillText(`@${username}`, 56, 122);
      ctx.globalAlpha = 1;
    }

    // Main figure
    ctx.fillStyle = preset.text;
    ctx.font = "700 72px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
    const totalStr = formatMoney(lifetimeMinor, "INR");
    ctx.fillText(totalStr, 56, aspect === "16:9" ? 280 : 420);

    ctx.globalAlpha = 0.72;
    ctx.font = "500 22px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
    ctx.fillText("Verified Total Creator Earnings", 56, aspect === "16:9" ? 324 : 464);
    ctx.globalAlpha = 1;

    // Available sub-pill
    ctx.fillStyle = preset.text;
    ctx.globalAlpha = 0.85;
    ctx.font = "600 20px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
    ctx.fillText(
      `Withdrawable Balance: ${formatMoney(availableMinor, "INR")}`,
      56,
      height - 64
    );
    ctx.globalAlpha = 1;
  }, [open, presetIdx, aspect, showUsername, username, lifetimeMinor, availableMinor]);

  if (!open) return null;

  function handleDownload() {
    if (!canvasRef.current) return;
    const link = document.createElement("a");
    link.download = `velo-earnings-${aspect.replace(":", "x")}.png`;
    link.href = canvasRef.current.toDataURL("image/png");
    link.click();
    toast.success("Downloaded PNG revenue card");
  }

  async function handleCopySummary() {
    const text = `Earned ${formatMoney(lifetimeMinor, "INR")} on Velo (@${username})`;
    await navigator.clipboard.writeText(text);
    toast.success("Copied summary to clipboard");
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <Card className="w-full max-w-2xl space-y-5 p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold">Share Revenue Card</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Export a clean PNG summary card for social proof or portfolio sharing.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close modal">
            <X className="h-4 w-4 text-[var(--text-secondary)]" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p, i) => (
              <button
                key={p.name}
                type="button"
                onClick={() => setPresetIdx(i)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer ${
                  presetIdx === i
                    ? "border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)]"
                    : "border-[var(--border-hairline)] text-[var(--text-secondary)]"
                }`}
              >
                {p.name}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 text-xs">
            <button
              type="button"
              onClick={() => setAspect(aspect === "16:9" ? "9:16" : "16:9")}
              className="rounded-lg border border-[var(--border-hairline)] px-2.5 py-1 font-medium cursor-pointer"
            >
              Aspect: {aspect}
            </button>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={showUsername}
                onChange={(e) => setShowUsername(e.target.checked)}
              />
              Show @{username}
            </label>
          </div>
        </div>

        <div className="flex justify-center rounded-2xl bg-[var(--bg-canvas)] p-4">
          <canvas
            ref={canvasRef}
            className="max-h-72 w-auto rounded-xl border border-[var(--border-hairline)] shadow-sm"
          />
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={handleCopySummary}>
            <Share2 className="h-4 w-4" />
            Copy summary
          </Button>
          <Button variant="primary" onClick={handleDownload}>
            <Download className="h-4 w-4" />
            Download PNG
          </Button>
        </div>
      </Card>
    </div>
  );
}
