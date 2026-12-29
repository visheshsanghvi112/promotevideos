"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, Send } from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/form";

export function PublishDraftInline({
  submissionId,
  platform,
  draftStatus,
}: {
  submissionId: string;
  platform: string;
  draftStatus?: string | null;
}) {
  const router = useRouter();
  const [postUrl, setPostUrl] = useState("");
  const [publishing, setPublishing] = useState(false);

  if (draftStatus !== "draft_approved") {
    return null;
  }

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    if (!postUrl.trim()) return;
    setPublishing(true);
    try {
      const res = await fetch(`/api/submissions/${submissionId}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ postUrl: postUrl.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to publish live post URL");
        return;
      }
      toast.success("Live post URL attached — view tracking & payouts are now active!");
      setPostUrl("");
      router.refresh();
    } catch {
      toast.error("Failed to attach live URL");
    } finally {
      setPublishing(false);
    }
  }

  return (
    <form
      onSubmit={handlePublish}
      className="mt-2 space-y-2 rounded-xl border border-[var(--status-positive)]/30 bg-[var(--status-positive-bg)]/50 p-3"
    >
      <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--status-positive)]">
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        Draft Approved — Paste your published {platform.toUpperCase()} link to start earning
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          type="url"
          spellCheck={false}
          required
          value={postUrl}
          onChange={(e) => setPostUrl(e.target.value)}
          placeholder={`https://${platform}.com/...`}
          className="h-9 flex-1 text-xs"
        />
        <Button type="submit" size="sm" variant="primary" disabled={publishing}>
          <Send className="h-3.5 w-3.5" aria-hidden="true" />
          {publishing ? "Publishing…" : "Publish Live URL"}
        </Button>
      </div>
    </form>
  );
}
