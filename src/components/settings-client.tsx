"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Building2, CheckCircle2, Copy, Gift, KeyRound, Link2, ShieldCheck, Trash2 } from "lucide-react";
import type { ViewerSession } from "@/lib/data-service";
import { formatCompactNumber, formatMoney } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import { FileUploadField } from "./file-upload";
import { Button } from "./ui/button";
import { Badge, Card } from "./ui/card";
import { FieldLabel, Input, Select, Textarea } from "./ui/form";
import { PageHeader } from "./ui/page-header";
import { Switch } from "./ui/switch";

export function SettingsClient({
  user,
  socialAccounts,
  brandOrg,
  referralSummary = { referredCount: 0, pendingBonusMinor: 0, creditedBonusMinor: 0 },
  latestVerificationStatus = null,
}: {
  user: NonNullable<ViewerSession["user"]>;
  socialAccounts: {
    id: string;
    platform: string;
    handle: string;
    profile_url: string;
    followers_count: number;
    verification_code: string | null;
    status: string;
  }[];
  brandOrg: {
    name: string;
    website_url: string | null;
    gstin: string | null;
    billing_address: string | null;
    kyb_status?: string;
  } | null;
  referralSummary?: {
    referredCount: number;
    pendingBonusMinor: number;
    creditedBonusMinor: number;
  };
  latestVerificationStatus?: string | null;
}) {
  const router = useRouter();
  const isBrand = user.role === "brand";

  // Profile state
  const [username, setUsername] = useState(user.username);
  const [displayName, setDisplayName] = useState(user.displayName);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(user.avatarUrl);
  const [bio, setBio] = useState(user.bio);
  const [telegramHandle, setTelegramHandle] = useState(user.telegramHandle ?? "");
  const [upiId, setUpiId] = useState(user.upiId ?? "");
  const [isPrivateProfile, setIsPrivateProfile] = useState(user.isPrivateProfile);
  const [notificationMode, setNotificationMode] = useState(user.notificationMode);
  const [savingProfile, setSavingProfile] = useState(false);

  // Brand Org GST state
  const [orgName, setOrgName] = useState(brandOrg?.name ?? `${user.displayName} Studio`);
  const [websiteUrl, setWebsiteUrl] = useState(brandOrg?.website_url ?? "");
  const [gstin, setGstin] = useState(brandOrg?.gstin ?? "");
  const [billingAddress, setBillingAddress] = useState(brandOrg?.billing_address ?? "");
  const [savingOrg, setSavingOrg] = useState(false);

  // Connect social state (Creator only)
  const [platform, setPlatform] = useState<"youtube" | "instagram" | "tiktok" | "linkedin">("youtube");
  const [handle, setHandle] = useState("");
  const [profileUrl, setProfileUrl] = useState("");
  const [followersCount, setFollowersCount] = useState("5000");
  const [connecting, setConnecting] = useState(false);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [unlinkingId, setUnlinkingId] = useState<string | null>(null);

  // Security & Verification state
  const [newPassword, setNewPassword] = useState("");
  const [updatingPassword, setUpdatingPassword] = useState(false);
  const [legalName, setLegalName] = useState(isBrand ? brandOrg?.name ?? "" : user.displayName);
  const [taxId, setTaxId] = useState(isBrand ? brandOrg?.gstin ?? "" : "");
  const [verifyDocUrl, setVerifyDocUrl] = useState<string | null>(null);
  const [submittingVerify, setSubmittingVerify] = useState(false);
  const [deletionScheduledAt, setDeletionScheduledAt] = useState<string | null>(
    user.deletionRequestedAt
  );
  const [togglingDelete, setTogglingDelete] = useState(false);

  const verificationStatus = isBrand ? brandOrg?.kyb_status ?? "unverified" : user.kycStatus;

  async function handleSubmitVerification(e: React.FormEvent) {
    e.preventDefault();
    if (!verifyDocUrl) {
      toast.error("Upload an identity or business verification document first.");
      return;
    }
    setSubmittingVerify(true);
    try {
      const res = await fetch("/api/verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subjectType: isBrand ? "brand_kyb" : "creator_kyc",
          legalName,
          taxId,
          documentUrl: verifyDocUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Verification submission failed");
        return;
      }
      toast.success("Verification documents submitted for review.");
      setTaxId("");
      setVerifyDocUrl(null);
      router.refresh();
    } catch {
      toast.error("Verification submission failed");
    } finally {
      setSubmittingVerify(false);
    }
  }

  async function handleSaveOrg(e: React.FormEvent) {
    e.preventDefault();
    setSavingOrg(true);
    try {
      const res = await fetch("/api/brand/org", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: orgName,
          websiteUrl: websiteUrl.trim() || null,
          gstin: gstin.trim() || null,
          billingAddress: billingAddress.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to update organization");
        return;
      }
      toast.success("Brand billing details saved");
      router.refresh();
    } catch {
      toast.error("Failed to save organization");
    } finally {
      setSavingOrg(false);
    }
  }

  async function handleUnlinkSocial(accountId: string) {
    setUnlinkingId(accountId);
    try {
      const res = await fetch(`/api/social-accounts?id=${encodeURIComponent(accountId)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Could not unlink account");
        return;
      }
      toast.success("Social page unlinked");
      router.refresh();
    } catch {
      toast.error("Unlink failed");
    } finally {
      setUnlinkingId(null);
    }
  }

  async function handleUpdatePassword(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast.error("Password must be at least 6 characters.");
      return;
    }
    setUpdatingPassword(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      fetch("/api/logs/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventType: "password_updated", provider: "email" }),
        keepalive: true,
      }).catch(() => {});
      toast.success("Password updated");
      setNewPassword("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Password update failed");
    } finally {
      setUpdatingPassword(false);
    }
  }

  async function handleDeletionToggle(action: "schedule" | "cancel") {
    setTogglingDelete(true);
    try {
      const res = await fetch("/api/profile/delete-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Request failed");
        return;
      }
      setDeletionScheduledAt(data.deletionRequestedAt);
      toast.success(
        action === "schedule"
          ? "Account scheduled for 7-day soft deletion (financial audit logs preserved)."
          : "Account deletion cancelled."
      );
      router.refresh();
    } catch {
      toast.error("Action failed");
    } finally {
      setTogglingDelete(false);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await fetch("/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          displayName,
          avatarUrl,
          bio,
          telegramHandle: telegramHandle || null,
          upiId: upiId || null,
          isPrivateProfile,
          notificationMode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to update profile");
        return;
      }
      toast.success("Profile saved");
      router.refresh();
    } catch {
      toast.error("Failed to save profile");
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleConnectSocial(e: React.FormEvent) {
    e.preventDefault();
    setConnecting(true);
    try {
      const payload =
        platform === "youtube"
          ? {
            platform,
            handle,
            profileUrl,
            requireChannelMatch: true,
            requireBioVerification: true,
          }
          : {
            platform,
            handle,
            profileUrl,
            followersCount: Number(followersCount),
          };

      const res = await fetch("/api/social-accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Could not connect social account");
        return;
      }
      if (data.requiresBioCheck) {
        toast.success(
          `Found ${data.channelTitle ?? data.account.handle}. Paste ${data.account.verification_code} in your YouTube About bio, then click Verify Bio Code.`
        );
      } else {
        toast.success(`Verified ${data.account.handle} (${data.account.verification_code})`);
      }
      setHandle("");
      setProfileUrl("");
      router.refresh();
    } catch {
      toast.error("Connection failed");
    } finally {
      setConnecting(false);
    }
  }

  async function handleVerifyBio(accountId: string) {
    setVerifyingId(accountId);
    try {
      const res = await fetch("/api/social-accounts/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountId }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Bio verification failed");
        return;
      }
      toast.success(`Ownership verified for ${data.account.handle}!`);
      router.refresh();
    } catch {
      toast.error("Verification request failed");
    } finally {
      setVerifyingId(null);
    }
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title={isBrand ? "Brand Workspace Settings" : "Creator Settings & Social Pages"}
        subtitle={
          isBrand
            ? "Manage your Brand organization details, GST invoicing info, and account security."
            : "Manage connected social channels, Razorpay UPI defaults, privacy anonymization, and security."
        }
        badge={
          <Badge tone={isBrand ? "accent" : "neutral"} className="capitalize">
            {user.role} Account
          </Badge>
        }
      />

      {isBrand ? (
        /* Brand Organization & GST Billing Card */
        <Card className="space-y-5 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold">Brand Organization &amp; GST Billing</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Appears on campaign briefs and downloadable GST tax invoices for Razorpay escrow top-ups.
              </p>
            </div>
            <Building2 className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
          </div>

          <form onSubmit={handleSaveOrg} className="grid gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="org-name">Brand / Legal Name</FieldLabel>
              <Input
                id="org-name"
                required
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder="Acme Consumer Labs Pvt Ltd"
              />
            </div>
            <div>
              <FieldLabel htmlFor="org-website">Website URL (optional)</FieldLabel>
              <Input
                id="org-website"
                type="url"
                spellCheck={false}
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://yourbrand.com"
              />
            </div>
            <div>
              <FieldLabel htmlFor="org-gstin">GSTIN (optional)</FieldLabel>
              <Input
                id="org-gstin"
                spellCheck={false}
                value={gstin}
                onChange={(e) => setGstin(e.target.value.toUpperCase())}
                placeholder="27ABCDE1234F1Z5"
              />
            </div>
            <div>
              <FieldLabel htmlFor="org-address">Billing Address (optional)</FieldLabel>
              <Input
                id="org-address"
                value={billingAddress}
                onChange={(e) => setBillingAddress(e.target.value)}
                placeholder="Registered office street, city, PIN"
              />
            </div>
            <div className="flex justify-end sm:col-span-2">
              <Button type="submit" disabled={savingOrg} className="w-full sm:w-auto">
                {savingOrg ? "Saving…" : "Save Brand Details"}
              </Button>
            </div>
          </form>
        </Card>
      ) : (
        /* Creator Connected Social Accounts (Clean 2-row responsive grid, never squished) */
        <Card className="space-y-5 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold">Connected Social Accounts</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Each platform handle binds uniquely to one Velo creator to prevent impersonation.
              </p>
            </div>
            <Link2 className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
          </div>

          <form
            onSubmit={handleConnectSocial}
            className="grid gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)]/40 p-4 sm:grid-cols-2 lg:grid-cols-12"
          >
            <div className="lg:col-span-2">
              <FieldLabel htmlFor="social-platform">Platform</FieldLabel>
              <Select
                id="social-platform"
                value={platform}
                onChange={(e) => setPlatform(e.target.value as typeof platform)}
              >
                <option value="youtube">YouTube</option>
                <option value="instagram">Instagram</option>
                <option value="tiktok">TikTok</option>
                <option value="linkedin">LinkedIn</option>
              </Select>
            </div>

            <div className="lg:col-span-3">
              <FieldLabel htmlFor="social-handle">Channel Handle</FieldLabel>
              <Input
                id="social-handle"
                required
                spellCheck={false}
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                placeholder="@channel_handle"
              />
            </div>

            <div className={platform === "youtube" ? "sm:col-span-2 lg:col-span-7" : "sm:col-span-2 lg:col-span-4"}>
              <FieldLabel htmlFor="social-url">Profile URL</FieldLabel>
              <Input
                id="social-url"
                type="url"
                required
                spellCheck={false}
                value={profileUrl}
                onChange={(e) => setProfileUrl(e.target.value)}
                placeholder={
                  platform === "youtube"
                    ? "https://youtube.com/@handle"
                    : platform === "instagram"
                      ? "https://instagram.com/handle"
                      : platform === "tiktok"
                        ? "https://tiktok.com/@handle"
                        : "https://linkedin.com/in/handle"
                }
              />
            </div>

            {platform !== "youtube" && (
              <div className="lg:col-span-3">
                <FieldLabel htmlFor="social-followers">Declared Followers</FieldLabel>
                <Input
                  id="social-followers"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={followersCount}
                  onChange={(e) => setFollowersCount(e.target.value)}
                  placeholder="5000"
                  className="tabular-nums"
                />
              </div>
            )}

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:col-span-2 lg:col-span-12">
              <p className="text-[11px] text-[var(--text-secondary)]">
                {platform === "youtube"
                  ? "Subscriber count is fetched live via YouTube Data API v3. Bio code confirms channel ownership."
                  : "Instagram, TikTok & LinkedIn clips verify views via Insights Screenshot Proof during review."}
              </p>
              <Button type="submit" disabled={connecting} className="w-full sm:w-auto shrink-0">
                {connecting
                  ? "Checking…"
                  : platform === "youtube"
                    ? "Lookup Channel & Get Code"
                    : "Link Account"}
              </Button>
            </div>
          </form>

          {socialAccounts.length > 0 && (
            <div className="divide-y divide-[var(--border-hairline)] text-sm">
              {socialAccounts.map((acc) => (
                <div
                  key={acc.id}
                  className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold">
                      {acc.platform.toUpperCase()} · {acc.handle}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {formatCompactNumber(acc.followers_count)}{" "}
                      {acc.platform === "youtube" ? "subscribers" : "followers"} · Code:{" "}
                      <code className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[11px]">
                        {acc.verification_code}
                      </code>
                    </p>
                    {acc.status === "pending" && acc.verification_code && (
                      <p className="mt-1 text-[11px] text-[var(--status-warning)]">
                        Add <strong>{acc.verification_code}</strong> to your YouTube channel About description, then click Verify Bio Code.
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
                    {acc.status === "pending" && acc.verification_code && (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            navigator.clipboard.writeText(acc.verification_code ?? "");
                            toast.success("Copied verification code");
                          }}
                        >
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          Copy Code
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="primary"
                          disabled={verifyingId === acc.id}
                          onClick={() => handleVerifyBio(acc.id)}
                        >
                          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          {verifyingId === acc.id ? "Checking…" : "Verify Bio Code"}
                        </Button>
                      </>
                    )}
                    <Badge tone={acc.status === "verified" ? "positive" : "warning"}>
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      {acc.status}
                    </Badge>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={unlinkingId === acc.id}
                      onClick={() => handleUnlinkSocial(acc.id)}
                      aria-label={`Unlink ${acc.handle}`}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-[var(--text-secondary)]" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Profile & Preferences */}
      <Card className="p-5 sm:p-6">
        <h2 className="mb-4 text-base font-semibold">
          {isBrand ? "Account Profile & Notifications" : "Profile, Razorpay Payout & Privacy"}
        </h2>
        <form onSubmit={handleSaveProfile} className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <FileUploadField
              label="Avatar"
              hint="PNG / JPG / WebP up to 10 MB"
              folder="avatars"
              accept="image/png,image/jpeg,image/webp"
              valueUrl={avatarUrl}
              valueName="Profile avatar"
              onUploaded={(url) => setAvatarUrl(url)}
            />
          </div>
          <div>
            <FieldLabel htmlFor="prof-username">Username</FieldLabel>
            <Input
              id="prof-username"
              required
              spellCheck={false}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </div>
          <div>
            <FieldLabel htmlFor="prof-display">Display Name</FieldLabel>
            <Input
              id="prof-display"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          </div>
          {!isBrand && (
            <div>
              <FieldLabel htmlFor="prof-upi">Default Razorpay UPI ID</FieldLabel>
              <Input
                id="prof-upi"
                spellCheck={false}
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="name@okhdfcbank"
              />
            </div>
          )}
          <div>
            <FieldLabel htmlFor="prof-telegram">Telegram Handle (Priority Support)</FieldLabel>
            <Input
              id="prof-telegram"
              spellCheck={false}
              value={telegramHandle}
              onChange={(e) => setTelegramHandle(e.target.value)}
              placeholder="@handle"
            />
          </div>
          <div className="sm:col-span-2">
            <FieldLabel htmlFor="prof-bio">Bio</FieldLabel>
            <Textarea
              id="prof-bio"
              rows={2}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
            />
          </div>

          {!isBrand && (
            <div className="flex items-center justify-between gap-4 rounded-xl border border-[var(--border-hairline)] p-3.5 sm:col-span-2">
              <div className="min-w-0">
                <p className="text-sm font-medium">Private Profile</p>
                <p className="text-xs text-[var(--text-secondary)]">
                  Masks your username on public leaderboards and hides your portfolio.
                </p>
              </div>
              <Switch
                checked={isPrivateProfile}
                onCheckedChange={setIsPrivateProfile}
                aria-label="Private Profile"
              />
            </div>
          )}

          <div className="sm:col-span-2">
            <FieldLabel htmlFor="prof-notif">Notifications</FieldLabel>
            <Select
              id="prof-notif"
              value={notificationMode}
              onChange={(e) => setNotificationMode(e.target.value)}
            >
              <option value="in_app_and_email">In-app and email</option>
              <option value="in_app_only">In-app only</option>
              <option value="email_only">Email only</option>
            </Select>
          </div>

          <div className="flex justify-end sm:col-span-2">
            <Button type="submit" disabled={savingProfile} className="w-full sm:w-auto">
              {savingProfile ? "Saving…" : "Save changes"}
            </Button>
          </div>
        </form>
      </Card>

      {/* KYC / KYB Verification */}
      <Card className="space-y-5 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">
              {isBrand ? "Business KYB Verification" : "Creator KYC Verification"}
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              {isBrand
                ? "Verify your business entity to unlock higher campaign escrow tiers and verified Brand badge."
                : "Submit PAN + ID document for compliance, TDS readiness, and +250 XP Verified Creator badge."}
            </p>
          </div>
          <Badge
            tone={
              verificationStatus === "verified"
                ? "positive"
                : verificationStatus === "pending"
                  ? "warning"
                  : "neutral"
            }
          >
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            {verificationStatus}
          </Badge>
        </div>

        {verificationStatus === "verified" ? (
          <p className="text-xs font-medium text-[var(--status-positive)]">
            Your account is verified. Tax ID details are stored strictly in masked form.
          </p>
        ) : (
          <form onSubmit={handleSubmitVerification} className="grid gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="kyc-legal">
                {isBrand ? "Legal Business Name" : "Full Legal Name (per PAN/ID)"}
              </FieldLabel>
              <Input
                id="kyc-legal"
                required
                value={legalName}
                onChange={(e) => setLegalName(e.target.value)}
                placeholder={isBrand ? "Acme Labs Pvt Ltd" : "Your legal name"}
              />
            </div>
            <div>
              <FieldLabel htmlFor="kyc-tax">
                {isBrand ? "GSTIN / CIN Number" : "PAN / Tax ID"}
              </FieldLabel>
              <Input
                id="kyc-tax"
                required
                spellCheck={false}
                value={taxId}
                onChange={(e) => setTaxId(e.target.value.toUpperCase())}
                placeholder={isBrand ? "27ABCDE1234F1Z5" : "ABCDE1234F"}
              />
            </div>
            <div className="sm:col-span-2">
              <FileUploadField
                label={isBrand ? "GST / Incorporation Certificate" : "Government ID / PAN Copy"}
                hint="PNG / JPG / WebP / PDF up to 10 MB"
                folder="proofs"
                accept="image/png,image/jpeg,image/webp,application/pdf"
                valueUrl={verifyDocUrl}
                valueName="Verification document"
                onUploaded={(url) => setVerifyDocUrl(url)}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2">
              <span className="text-[11px] text-[var(--text-secondary)]">
                {latestVerificationStatus === "rejected"
                  ? "Previous submission needs a clearer document — re-upload above."
                  : "Stored masked (last 4 characters only) after submission."}
              </span>
              <Button type="submit" disabled={submittingVerify} className="w-full sm:w-auto">
                {submittingVerify ? "Submitting…" : "Submit for Review"}
              </Button>
            </div>
          </form>
        )}
      </Card>

      {/* Creator Referral Program */}
      {!isBrand && user.referralCode && (
        <Card className="space-y-4 p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-semibold">Creator Referral Program</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Earn ₹100 bonus for every creator who joins via your link and completes their first verified payout.
              </p>
            </div>
            <Gift className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <code className="flex-1 truncate rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5 text-xs">
              {`${(process.env.NEXT_PUBLIC_APP_URL ?? "").replace(/\/$/, "")}/auth?tab=register&ref=${user.referralCode}`}
            </code>
            <Button
              type="button"
              variant="outline"
              size="md"
              onClick={() => {
                navigator.clipboard.writeText(
                  `${window.location.origin}/auth?tab=register&ref=${user.referralCode}`
                );
                toast.success("Referral invite link copied!");
              }}
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              Copy Link
            </Button>
          </div>

          <div className="grid grid-cols-3 gap-3 border-t border-[var(--border-hairline)] pt-4 text-xs tabular-nums">
            <div>
              <span className="text-[var(--text-secondary)]">Referred Creators</span>
              <p className="mt-0.5 text-base font-semibold">{referralSummary.referredCount}</p>
            </div>
            <div>
              <span className="text-[var(--text-secondary)]">Pending Bonus</span>
              <p className="mt-0.5 text-base font-semibold text-[var(--status-warning)]">
                {formatMoney(referralSummary.pendingBonusMinor, "INR")}
              </p>
            </div>
            <div>
              <span className="text-[var(--text-secondary)]">Credited Bonus</span>
              <p className="mt-0.5 text-base font-semibold text-[var(--status-positive)]">
                {formatMoney(referralSummary.creditedBonusMinor, "INR")}
              </p>
            </div>
          </div>
        </Card>
      )}

      {/* Security & Account Lifecycle */}
      <Card className="space-y-6 p-5 sm:p-6">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
          <h2 className="text-base font-semibold">Security &amp; Account Lifecycle</h2>
        </div>

        <form
          onSubmit={handleUpdatePassword}
          className="flex flex-col gap-3 border-b border-[var(--border-hairline)] pb-6 sm:flex-row sm:items-end"
        >
          <div className="min-w-0 flex-1">
            <FieldLabel htmlFor="sec-password">Set / Change Password</FieldLabel>
            <Input
              id="sec-password"
              type="password"
              autoComplete="new-password"
              minLength={6}
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 6 characters"
            />
          </div>
          <Button type="submit" variant="outline" disabled={updatingPassword} className="w-full sm:w-auto">
            {updatingPassword ? "Updating…" : "Update Password"}
          </Button>
        </form>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium">Soft Account Deletion (7-Day Grace Period)</p>
            <p className="text-xs text-[var(--text-secondary)]">
              {deletionScheduledAt
                ? `Scheduled on ${new Date(deletionScheduledAt).toLocaleDateString("en-IN")}. You can cancel anytime within 7 days.`
                : "Schedule account deactivation with a 7-day grace period. Anonymized payout logs remain for audit compliance."}
            </p>
          </div>
          {deletionScheduledAt ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={togglingDelete}
              onClick={() => handleDeletionToggle("cancel")}
              className="w-full sm:w-auto"
            >
              Cancel Deletion
            </Button>
          ) : (
            <Button
              type="button"
              variant="danger"
              size="sm"
              disabled={togglingDelete}
              onClick={() => handleDeletionToggle("schedule")}
              className="w-full sm:w-auto"
            >
              Request Deletion
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}
