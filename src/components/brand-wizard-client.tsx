"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { CreditCard, ShieldCheck } from "lucide-react";
import { formatMoney } from "@/lib/format";
import { openRazorpayCheckout } from "@/lib/razorpay-checkout";
import { FileUploadField } from "./file-upload";
import { Button } from "./ui/button";
import { Badge, Card } from "./ui/card";

export function BrandWizardClient({ razorpayReady }: { razorpayReady: boolean }) {
  const router = useRouter();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [assetUrl, setAssetUrl] = useState<string | null>(null);
  const [assetName, setAssetName] = useState<string>("Brand Assets Pack");
  const [rewardModel, setRewardModel] = useState<"cpm" | "fixed" | "hybrid">("cpm");
  const [cpmInr, setCpmInr] = useState("150");
  const [fixedRewardInr, setFixedRewardInr] = useState("0");
  const [poolInr, setPoolInr] = useState("10000");
  const [minViews, setMinViews] = useState("1000");
  const [maxPerSubmissionInr, setMaxPerSubmissionInr] = useState("5000");
  const [maxPerCreatorInr, setMaxPerCreatorInr] = useState("15000");
  const [minFollowers, setMinFollowers] = useState("500");
  const [platforms, setPlatforms] = useState<string[]>(["youtube", "instagram"]);
  const [niche, setNiche] = useState("Tech");
  const [rulesMarkdown, setRulesMarkdown] = useState(
    "- Keep clips 25s–55s vertical 9:16.\n- Mention brand handle in caption and include #ad.\n- Original edits only."
  );
  const [tags, setTags] = useState("#ad");
  const [destinationUrl, setDestinationUrl] = useState("");
  const [requireDraftApproval, setRequireDraftApproval] = useState(false);
  const [loading, setLoading] = useState(false);

  const poolMinor = Math.max(0, Math.round(Number(poolInr || 0) * 100));
  const feeMinor = Math.round(poolMinor * 0.1);
  const taxMinor = Math.round(feeMinor * 0.18);
  const totalMinor = poolMinor + feeMinor + taxMinor;

  function togglePlatform(p: string) {
    setPlatforms((prev) =>
      prev.includes(p) ? (prev.length > 1 ? prev.filter((x) => x !== p) : prev) : [...prev, p]
    );
  }

  async function handleLaunch(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const createRes = await fetch("/api/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description,
          coverUrl,
          assetLinks: assetUrl ? [{ name: assetName, url: assetUrl }] : [],
          rewardModel,
          cpmInr: Number(cpmInr || 0),
          fixedRewardInr: Number(fixedRewardInr || 0),
          poolInr: Number(poolInr),
          minViews: Number(minViews),
          maxPerSubmissionInr: Number(maxPerSubmissionInr),
          maxPerCreatorInr: Number(maxPerCreatorInr),
          minFollowers: Number(minFollowers),
          platforms,
          niches: [niche],
          rulesMarkdown,
          requiredTags: tags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean),
          requireDraftApproval,
          destinationUrl: destinationUrl.trim() || null,
        }),
      });
      const createData = await createRes.json();
      if (!createRes.ok) {
        toast.error(createData.error ?? "Failed to save campaign");
        return;
      }

      const campaignId = createData.campaign.id;

      if (!razorpayReady) {
        toast.success("Campaign saved as Pending Funding. Add Razorpay Test keys in .env.local to pay & activate.");
        router.push(`/brand/campaigns/${campaignId}`);
        return;
      }

      const orderRes = await fetch("/api/payments/razorpay/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campaignId, poolInr: Number(poolInr) }),
      });
      const orderData = await orderRes.json();
      if (!orderRes.ok) {
        toast.error(orderData.error ?? "Could not initialize Razorpay order");
        router.push(`/brand/campaigns/${campaignId}`);
        return;
      }

      await openRazorpayCheckout({
        keyId: orderData.keyId,
        orderId: orderData.orderId,
        amountMinor: orderData.breakdown.totalMinor,
        currency: orderData.currency ?? "INR",
        name: "Velo Escrow (Test Mode)",
        description: `Fund ${orderData.campaignTitle}`,
        onVerified: () => {
          toast.success("Payment verified! Escrow funded and campaign is now Active.");
          router.push("/brand");
          router.refresh();
        },
        onError: (msg) => {
          toast.error(msg);
          router.push(`/brand/campaigns/${campaignId}`);
        },
        onDismiss: () => {
          toast.info("Checkout dismissed. Campaign saved as Pending Funding.");
          router.push(`/brand/campaigns/${campaignId}`);
        },
      });
    } catch {
      toast.error("Failed to launch campaign");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Launch Brand Campaign</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Configure creative rules, caps, and fund escrow directly via Razorpay Test Mode.
          </p>
        </div>
        <Badge tone={razorpayReady ? "positive" : "warning"}>
          {razorpayReady ? "Razorpay Test API Ready" : "Razorpay Keys Missing (Saves Draft)"}
        </Badge>
      </div>

      <form onSubmit={handleLaunch} className="grid gap-6 lg:grid-cols-3">
        <Card className="space-y-5 p-6 lg:col-span-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Campaign Title
            </label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., FinFlow AI — January Shorts Push"
              className="h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Campaign Brief
            </label>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain your product, target hook, and what creators should showcase."
              className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-sm"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Reward Model
              </label>
              <select
                value={rewardModel}
                onChange={(e) => setRewardModel(e.target.value as typeof rewardModel)}
                className="h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm"
              >
                <option value="cpm">Pure CPM</option>
                <option value="fixed">Fixed / Approved Post</option>
                <option value="hybrid">Hybrid (Fixed + CPM)</option>
              </select>
            </div>

            {rewardModel !== "fixed" && (
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  CPM Rate (₹ / 1k views)
                </label>
                <input
                  type="number"
                  min={10}
                  required
                  value={cpmInr}
                  onChange={(e) => setCpmInr(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm tabular-nums"
                />
              </div>
            )}

            {rewardModel !== "cpm" && (
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Fixed Fee (₹ / post)
                </label>
                <input
                  type="number"
                  min={0}
                  value={fixedRewardInr}
                  onChange={(e) => setFixedRewardInr(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm tabular-nums"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Reward Pool (₹)
              </label>
              <input
                type="number"
                min={500}
                required
                value={poolInr}
                onChange={(e) => setPoolInr(e.target.value)}
                className="h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Min Views
              </label>
              <input
                type="number"
                min={0}
                value={minViews}
                onChange={(e) => setMinViews(e.target.value)}
                className="h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Min Followers
              </label>
              <input
                type="number"
                min={0}
                value={minFollowers}
                onChange={(e) => setMinFollowers(e.target.value)}
                className="h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Cap / Clip (₹)
              </label>
              <input
                type="number"
                min={100}
                value={maxPerSubmissionInr}
                onChange={(e) => setMaxPerSubmissionInr(e.target.value)}
                className="h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Cap / Creator (₹)
              </label>
              <input
                type="number"
                min={100}
                value={maxPerCreatorInr}
                onChange={(e) => setMaxPerCreatorInr(e.target.value)}
                className="h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="mb-2 block text-xs font-medium text-[var(--text-secondary)]">
              Accepted Platforms
            </label>
            <div className="flex flex-wrap gap-2">
              {["youtube", "instagram", "tiktok", "linkedin"].map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => togglePlatform(p)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-medium capitalize cursor-pointer ${
                    platforms.includes(p)
                      ? "border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)]"
                      : "border-[var(--border-hairline)] text-[var(--text-secondary)]"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Primary Niche
              </label>
              <input
                value={niche}
                onChange={(e) => setNiche(e.target.value)}
                className="h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Required Tags (comma separated)
              </label>
              <input
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                className="h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Rules &amp; Deliverables (Shown upfront before creators join)
            </label>
            <textarea
              rows={3}
              value={rulesMarkdown}
              onChange={(e) => setRulesMarkdown(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-sm"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Attribution Target URL (optional)
              </label>
              <input
                type="url"
                value={destinationUrl}
                onChange={(e) => setDestinationUrl(e.target.value)}
                placeholder="https://yourbrand.com/offer"
                className="h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm"
              />
            </div>
            <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs cursor-pointer">
              <div>
                <p className="font-semibold text-[var(--text-primary)]">Require Pre-Publish Draft URL</p>
                <p className="text-[11px] text-[var(--text-secondary)]">Creators attach an unlisted draft link before approval</p>
              </div>
              <input
                type="checkbox"
                checked={requireDraftApproval}
                onChange={(e) => setRequireDraftApproval(e.target.checked)}
                className="h-4 w-4"
              />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FileUploadField
              label="Campaign Cover Image"
              hint="PNG / JPG / WebP"
              folder="covers"
              accept="image/png,image/jpeg,image/webp"
              valueUrl={coverUrl}
              valueName="Cover image"
              onUploaded={(url) => setCoverUrl(url)}
            />
            <FileUploadField
              label="Brand Guidelines / Asset Pack"
              hint="ZIP or PDF up to 10 MB"
              folder="assets"
              accept="application/pdf,application/zip,application/x-zip-compressed"
              valueUrl={assetUrl}
              valueName={assetName}
              onUploaded={(url, name) => {
                setAssetUrl(url);
                if (name) setAssetName(name);
              }}
            />
          </div>
        </Card>

        {/* Escrow Checkout Summary */}
        <div>
          <Card className="sticky top-20 space-y-4 p-6">
            <div className="flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-[var(--accent)]" />
              <h2 className="text-base font-semibold">Escrow Summary</h2>
            </div>

            <div className="space-y-2.5 border-y border-[var(--border-hairline)] py-4 text-sm">
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">Creator reward pool</span>
                <span className="font-medium tabular-nums">{formatMoney(poolMinor, "INR")}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">Platform fee (10%)</span>
                <span className="font-medium tabular-nums">{formatMoney(feeMinor, "INR")}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">GST on fee (18%)</span>
                <span className="font-medium tabular-nums">{formatMoney(taxMinor, "INR")}</span>
              </div>
              <div className="flex justify-between border-t border-[var(--border-hairline)] pt-2.5 text-base font-semibold">
                <span>Total payable</span>
                <span className="tabular-nums">{formatMoney(totalMinor, "INR")}</span>
              </div>
            </div>

            <div className="flex items-start gap-2 text-xs text-[var(--text-secondary)]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-positive)]" />
              <span>
                Creators earn 100% of your displayed CPM/fixed rate. Unused pool remains locked in escrow.
              </span>
            </div>

            <Button type="submit" size="lg" className="w-full" disabled={loading}>
              {loading
                ? "Preparing checkout..."
                : razorpayReady
                ? "Fund & Launch (Razorpay Test)"
                : "Save Campaign Draft"}
            </Button>
          </Card>
        </div>
      </form>
    </div>
  );
}
