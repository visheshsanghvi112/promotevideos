"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { LifeBuoy, Send } from "lucide-react";
import { Button } from "./ui/button";
import { Badge, Card } from "./ui/card";
import { FieldLabel, Input, Select, Textarea } from "./ui/form";
import { PageHeader } from "./ui/page-header";

export function SupportClient({
  tickets,
}: {
  tickets: {
    id: string;
    category: string;
    subject: string;
    message: string;
    status: string;
    admin_response: string | null;
    created_at: string;
  }[];
}) {
  const router = useRouter();
  const [category, setCategory] = useState<"payout" | "campaign" | "kyc" | "account" | "other">("payout");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category, subject, message }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to create ticket");
        return;
      }
      toast.success("Support ticket created. Our team will reply directly here.");
      setSubject("");
      setMessage("");
      router.refresh();
    } catch {
      toast.error("Failed to submit ticket");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="Support &amp; Disputes"
        subtitle="Open a ticket for Razorpay payout issues, campaign rejections, KYC/KYB verification, or account questions."
      />

      <Card className="p-5 sm:p-6">
        <div className="mb-4 flex items-center gap-2">
          <LifeBuoy className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
          <h2 className="text-base font-semibold">Open New Ticket</h2>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <FieldLabel htmlFor="sup-cat">Category</FieldLabel>
              <Select
                id="sup-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as typeof category)}
              >
                <option value="payout">Payout / Razorpay</option>
                <option value="campaign">Campaign Dispute</option>
                <option value="kyc">KYC / KYB</option>
                <option value="account">Account &amp; Security</option>
                <option value="other">Other</option>
              </Select>
            </div>
            <div className="sm:col-span-2">
              <FieldLabel htmlFor="sup-subj">Subject</FieldLabel>
              <Input
                id="sup-subj"
                required
                minLength={4}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Brief summary of the issue"
              />
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="sup-msg">Details</FieldLabel>
            <Textarea
              id="sup-msg"
              required
              minLength={12}
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Include campaign name, submission URL, or payout reference if applicable."
            />
          </div>

          <div className="flex justify-end">
            <Button type="submit" disabled={submitting}>
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              {submitting ? "Sending…" : "Submit Ticket"}
            </Button>
          </div>
        </form>
      </Card>

      <Card className="p-5 sm:p-6">
        <h2 className="mb-4 text-base font-semibold">Your Tickets ({tickets.length})</h2>
        {tickets.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">No support tickets submitted yet.</p>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)]">
            {tickets.map((t) => (
              <div key={t.id} className="space-y-2 py-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold">{t.subject}</p>
                    <p className="text-[11px] uppercase text-[var(--text-secondary)]">
                      {t.category} · {new Date(t.created_at).toLocaleDateString("en-IN")}
                    </p>
                  </div>
                  <Badge
                    className="capitalize"
                    tone={
                      t.status === "resolved" || t.status === "closed"
                        ? "positive"
                        : t.status === "in_progress"
                        ? "accent"
                        : "warning"
                    }
                  >
                    {t.status.replace("_", " ")}
                  </Badge>
                </div>
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{t.message}</p>
                {t.admin_response && (
                  <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-xs">
                    <span className="font-semibold text-[var(--accent)]">Velo Support Reply:</span>{" "}
                    <span className="text-[var(--text-primary)]">{t.admin_response}</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
