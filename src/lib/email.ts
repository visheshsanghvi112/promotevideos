export interface SendEmailParams {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

/**
 * Zero-dependency transactional email adapter powered by Resend REST API.
 * Gracefully skips when RESEND_API_KEY is unset so local/prototype builds never fail.
 */
export async function sendTransactionalEmail(
  params: SendEmailParams
): Promise<{ sent: boolean; skipped?: boolean; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim() || "Velo <notifications@velo.app>";

  if (!apiKey) {
    return { sent: false, skipped: true };
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: params.subject,
        text: params.text,
        ...(params.html ? { html: params.html } : {}),
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      return { sent: false, error: `Resend HTTP ${res.status}: ${errBody.slice(0, 160)}` };
    }

    return { sent: true };
  } catch (err) {
    return { sent: false, error: err instanceof Error ? err.message : "Email dispatch failed" };
  }
}
