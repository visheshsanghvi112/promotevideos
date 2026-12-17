"use client";

export interface RazorpaySuccessPayload {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayInstance {
  open: () => void;
  on: (event: string, cb: (payload: { error?: { description?: string } }) => void) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);

  return new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(true));
      existing.addEventListener("error", () => resolve(false));
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export async function openRazorpayCheckout(params: {
  keyId: string;
  orderId: string;
  amountMinor: number;
  currency?: string;
  name: string;
  description: string;
  onVerified: () => void;
  onError: (message: string) => void;
  onDismiss?: () => void;
}) {
  const loaded = await loadRazorpayScript();
  if (!loaded || !window.Razorpay) {
    params.onError("Could not load Razorpay Checkout script.");
    return;
  }

  const rzp = new window.Razorpay({
    key: params.keyId,
    amount: params.amountMinor,
    currency: params.currency ?? "INR",
    name: params.name,
    description: params.description,
    order_id: params.orderId,
    modal: {
      ondismiss: () => {
        params.onDismiss?.();
      },
    },
    handler: async (response: RazorpaySuccessPayload) => {
      try {
        const verifyRes = await fetch("/api/payments/razorpay/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(response),
        });
        const verifyData = await verifyRes.json().catch(() => ({}));
        if (!verifyRes.ok) {
          params.onError(verifyData.error ?? "Payment signature verification failed.");
          return;
        }
        params.onVerified();
      } catch {
        params.onError("Network error while verifying payment.");
      }
    },
    theme: { color: "#0071E3" },
  });

  rzp.on("payment.failed", (resp) => {
    params.onError(resp.error?.description ?? "Payment failed in Razorpay Checkout.");
  });

  rzp.open();
}
