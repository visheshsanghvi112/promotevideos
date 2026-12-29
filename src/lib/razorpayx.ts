import crypto from "crypto";

export interface RazorpayXPayoutParams {
  withdrawalId: string;
  userId: string;
  name: string;
  email: string;
  rail: "razorpay_upi" | "razorpay_imps";
  destination: string;
  ifsc?: string;
  amountMinor: number;
}

export type RazorpayXPayoutResult =
  | {
      ok: true;
      mode: "razorpayx_live_api" | "queued_for_settlement";
      contactId: string | null;
      fundAccountId: string | null;
      payoutId: string;
      status: "queued" | "processing" | "processed" | "pending_approval";
    }
  | {
      ok: false;
      mode: "razorpayx_live_api";
      error: string;
    };

function getRazorpayAuthHeader(): string | null {
  const keyId = process.env.RAZORPAY_KEY_ID ?? process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) return null;
  return `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`;
}

async function rzpRequest<T>(
  path: string,
  authHeader: string,
  body: Record<string, unknown>,
  extraHeaders?: Record<string, string>
): Promise<{ ok: true; data: T } | { ok: false; status: number; message: string }> {
  const res = await fetch(`https://api.razorpay.com/v1${path}`, {
    method: "POST",
    headers: {
      Authorization: authHeader,
      "Content-Type": "application/json",
      ...(extraHeaders ?? {}),
    },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as { error?: { description?: string } } & T;
  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      message: json?.error?.description ?? `Razorpay HTTP ${res.status}`,
    };
  }
  return { ok: true, data: json };
}

/**
 * Initiates a direct creator payout through RazorpayX Payouts API
 * (Contacts -> Fund Accounts -> Payouts) when RAZORPAYX_ACCOUNT_NUMBER is configured.
 * Surfaces real RazorpayX API failures transparently instead of fabricating fake refs.
 * When RAZORPAYX_ACCOUNT_NUMBER is omitted (Standard Checkout keys only), queues the
 * withdrawal honestly as `queued_for_settlement` (`pending_approval`) for operator processing.
 */
export async function initiateRazorpayXPayout(
  params: RazorpayXPayoutParams
): Promise<RazorpayXPayoutResult> {
  const authHeader = getRazorpayAuthHeader();
  const xAccountNumber = process.env.RAZORPAYX_ACCOUNT_NUMBER?.trim();
  const queueRef = `manual_rzp_queue_${crypto.randomBytes(5).toString("hex")}`;

  if (!authHeader || !xAccountNumber) {
    return {
      ok: true,
      mode: "queued_for_settlement",
      contactId: null,
      fundAccountId: null,
      payoutId: queueRef,
      status: "pending_approval",
    };
  }

  // Step 1: Create RazorpayX Contact
  const contactRes = await rzpRequest<{ id: string }>("/contacts", authHeader, {
    name: params.name.slice(0, 50) || "Velo Creator",
    email: params.email,
    type: "vendor",
    reference_id: params.userId.slice(0, 40),
  });

  if (!contactRes.ok) {
    return {
      ok: false,
      mode: "razorpayx_live_api",
      error: `RazorpayX Contact failed: ${contactRes.message}`,
    };
  }

  // Step 2: Create RazorpayX Fund Account (UPI VPA or IMPS Bank Account)
  const faBody =
    params.rail === "razorpay_upi"
      ? {
          contact_id: contactRes.data.id,
          account_type: "vpa",
          vpa: { address: params.destination.trim() },
        }
      : {
          contact_id: contactRes.data.id,
          account_type: "bank_account",
          bank_account: {
            name: params.name.slice(0, 50) || "Velo Creator",
            ifsc: (params.ifsc ?? "").trim().toUpperCase(),
            account_number: params.destination.trim(),
          },
        };

  const faRes = await rzpRequest<{ id: string }>("/fund_accounts", authHeader, faBody);
  if (!faRes.ok) {
    return {
      ok: false,
      mode: "razorpayx_live_api",
      error: `RazorpayX Fund Account failed: ${faRes.message}`,
    };
  }

  // Step 3: Trigger Payout
  const payoutRes = await rzpRequest<{ id: string; status?: string }>(
    "/payouts",
    authHeader,
    {
      account_number: xAccountNumber,
      fund_account_id: faRes.data.id,
      amount: params.amountMinor,
      currency: "INR",
      mode: params.rail === "razorpay_upi" ? "UPI" : "IMPS",
      purpose: "payout",
      queue_if_low_balance: true,
      reference_id: params.withdrawalId,
      narration: "Velo Creator Payout",
    },
    { "X-Payout-Idempotency": `wd_${params.withdrawalId}` }
  );

  if (!payoutRes.ok) {
    return {
      ok: false,
      mode: "razorpayx_live_api",
      error: `RazorpayX Payout failed: ${payoutRes.message}`,
    };
  }

  const mappedStatus =
    payoutRes.data.status === "processed"
      ? "processed"
      : payoutRes.data.status === "processing"
      ? "processing"
      : "queued";

  return {
    ok: true,
    mode: "razorpayx_live_api",
    contactId: contactRes.data.id,
    fundAccountId: faRes.data.id,
    payoutId: payoutRes.data.id,
    status: mappedStatus,
  };
}
