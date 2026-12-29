"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Camera, ExternalLink } from "lucide-react";
import { formatCompactNumber } from "@/lib/format";
import { FileUploadField } from "./file-upload";
import { Button } from "./ui/button";

export function SubmissionProofUpdater({
  submissionId,
  platform,
  status,
  initialProofUrl,
  initialReportedViews,
  currentVerifiedViews,
}: {
  submissionId: string;
  platform: string;
  status: string;
  initialProofUrl: string | null;
  initialReportedViews: number;
  currentVerifiedViews: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [proofUrl, setProofUrl] = useState<string | null>(initialProofUrl);
  const [proofName, setProofName] = useState<string | undefined>(
    initialProofUrl ? "Insights screenshot" : undefined
  );
  const [reportedViews, setReportedViews] = useState(
    String(initialReportedViews || currentVerifiedViews || 0)
  );
  const [saving, setSaving] = useState(false);

  if (platform === "youtube" || status === "draft" || status === "denied" || status === "clawed_back") {
    return null;
  }

  async function saveProof(e: React.FormEvent) {
    e.preventDefault();
    const numericViews = Math.max(0, Math.floor(Number(reportedViews) || 0));
    if (!proofUrl) {
      toast.error("Upload your Insights screenshot showing current views.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/submissions/${submissionId}/proof`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          proofScreenshotUrl: proofUrl,
          reportedViews: numericViews,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Could not save Insights proof");
        return;
      }
      toast.success("Insights proof sent to brand reviewers.");
      setOpen(false);
      router.refresh();
    } catch {
      toast.error("Could not save Insights proof");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-2 pt-1">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {initialProofUrl && (
          <a
            href={initialProofUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline"
          >
            <ExternalLink className="h-3 w-3" />
            Insights proof ({formatCompactNumber(initialReportedViews)} reported)
          </a>
        )}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          <Camera className="h-3 w-3" />
          {open ? "Close" : initialProofUrl ? "Update Views Proof" : "Upload Insights Proof"}
        </button>
      </div>

      {open && (
        <form
          onSubmit={saveProof}
          className="space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3"
        >
          <FileUploadField
            label="Insights Screenshot"
            hint="PNG/JPG/WebP"
            folder="proofs"
            accept="image/png,image/jpeg,image/webp"
            valueUrl={proofUrl}
            valueName={proofName}
            onUploaded={(url, name) => {
              setProofUrl(url);
              setProofName(name);
            }}
          />
          <div className="flex flex-wrap items-end gap-2">
            <div className="flex-1 min-w-[140px]">
              <label className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
                Reported Total Views
              </label>
              <input
                type="number"
                min={0}
                required
                value={reportedViews}
                onChange={(e) => setReportedViews(e.target.value)}
                className="h-8 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs tabular-nums outline-none focus:border-[var(--accent)]"
              />
            </div>
            <Button type="submit" size="sm" disabled={saving}>
              {saving ? "Saving..." : "Submit View Proof"}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
