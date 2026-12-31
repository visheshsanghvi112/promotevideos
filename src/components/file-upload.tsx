"use client";

import { useId, useRef, useState } from "react";
import { toast } from "sonner";
import { FileCheck2, Trash2, Upload } from "lucide-react";
import { Button } from "./ui/button";

export function FileUploadField({
  label,
  hint,
  folder,
  accept,
  valueUrl,
  valueName,
  onUploaded,
}: {
  label: string;
  hint: string;
  folder: "avatars" | "covers" | "assets" | "proofs";
  accept: string;
  valueUrl: string | null;
  valueName?: string;
  onUploaded: (url: string | null, name?: string) => void;
}) {
  const fieldId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", folder);

      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Upload failed");
        return;
      }
      onUploaded(data.url, data.name);
      toast.success(`Uploaded ${data.name}`);
    } catch {
      toast.error("File upload failed");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
        <label htmlFor={fieldId} className="block text-xs font-medium text-[var(--text-secondary)]">
          {label}
        </label>
        <span className="text-[11px] text-[var(--text-secondary)]">{hint}</span>
      </div>

      <input
        id={fieldId}
        ref={inputRef}
        type="file"
        accept={accept}
        onChange={handleFileChange}
        className="hidden"
      />

      {valueUrl ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2">
          <div className="flex min-w-0 items-center gap-2.5">
            {folder !== "assets" ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={valueUrl}
                alt={label}
                className="h-9 w-9 shrink-0 rounded-lg object-cover border border-[var(--border-hairline)]"
              />
            ) : (
              <FileCheck2 className="h-5 w-5 shrink-0 text-[var(--status-positive)]" />
            )}
            <a
              href={valueUrl}
              target="_blank"
              rel="noreferrer"
              className="truncate text-xs font-medium text-[var(--accent)] hover:underline"
            >
              {valueName ?? "Uploaded file"}
            </a>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={uploading}
              onClick={() => inputRef.current?.click()}
            >
              Replace
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => onUploaded(null)}
              aria-label="Remove uploaded file"
            >
              <Trash2 className="h-3.5 w-3.5 text-[var(--status-danger)]" />
            </Button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-3 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          <Upload className="h-4 w-4 text-[var(--accent)]" />
          {uploading ? "Uploading to Supabase Storage..." : `Choose file to upload (${hint})`}
        </button>
      )}
    </div>
  );
}
