"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, KeyRound, Link2, Trash2 } from "lucide-react";
import type { ViewerSession } from "@/lib/data-service";
import { formatCompactNumber } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import { FileUploadField } from "./file-upload";
import { Button } from "./ui/button";
import { Badge, Card } from "./ui/card";
import { Switch } from "./ui/switch";

export function SettingsClient({
  user,
  socialAccounts,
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
}) {
  const router = useRouter();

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

  // Connect social state
  const [platform, setPlatform] = useState<"youtube" | "instagram" | "tiktok" | "linkedin">("youtube");
  const [handle, setHandle] = useState("");
  const [profileUrl, setProfileUrl] = useState("");
  const [followersCount, setFollowersCount] = useState("5000");
  const [connecting, setConnecting] = useState(false);
  const [unlinkingId, setUnlinkingId] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [updatingPassword, setUpdatingPassword] = useState(false);
  const [deletionScheduledAt, setDeletionScheduledAt] = useState<string | null>(
    user.deletionRequestedAt
  );
  const [togglingDelete, setTogglingDelete] = useState(false);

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
      const res = await fetch("/api/social-accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platform,
          handle,
          profileUrl,
          followersCount: Number(followersCount),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Could not connect social account");
        return;
      }
      toast.success(`Verified ${data.account.handle} (${data.account.verification_code})`);
      setHandle("");
      setProfileUrl("");
      router.refresh();
    } catch {
      toast.error("Connection failed");
    } finally {
      setConnecting(false);
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Account Settings &amp; Social Pages</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Manage your profile, privacy anonymization, UPI payout address, and verified social accounts.
        </p>
      </div>

      {/* Connected Social Accounts */}
      <Card className="space-y-5 p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold">Connected Social Accounts</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Each platform handle binds uniquely to one Velo user to prevent impersonation.
            </p>
          </div>
          <Link2 className="h-4 w-4 text-[var(--accent)]" />
        </div>

        <form onSubmit={handleConnectSocial} className="grid gap-3 rounded-xl bg-[var(--bg-canvas)] p-4 sm:grid-cols-4">
          <select
            value={platform}
            onChange={(e) => setPlatform(e.target.value as typeof platform)}
            className="h-10 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-sm"
          >
            <option value="youtube">YouTube</option>
            <option value="instagram">Instagram</option>
            <option value="tiktok">TikTok</option>
            <option value="linkedin">LinkedIn</option>
          </select>

          <input
            required
            value={handle}
            onChange={(e) => setHandle(e.target.value)}
            placeholder="@channel_handle"
            className="h-10 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-sm"
          />

          <input
            type="url"
            required
            value={profileUrl}
            onChange={(e) => setProfileUrl(e.target.value)}
            placeholder="https://youtube.com/@..."
            className="h-10 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-sm"
          />

          <div className="flex gap-2">
            <input
              type="number"
              min={0}
              value={followersCount}
              onChange={(e) => setFollowersCount(e.target.value)}
              placeholder="Followers"
              className="h-10 w-24 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-sm tabular-nums"
            />
            <Button type="submit" className="flex-1" disabled={connecting}>
              {connecting ? "Linking..." : "Verify & Link"}
            </Button>
          </div>
        </form>

        {socialAccounts.length > 0 && (
          <div className="divide-y divide-[var(--border-hairline)] text-sm">
            {socialAccounts.map((acc) => (
              <div key={acc.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <p className="font-semibold">
                    {acc.platform.toUpperCase()} · {acc.handle}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {formatCompactNumber(acc.followers_count)} followers · Code:{" "}
                    <code>{acc.verification_code}</code>
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone="positive">
                    <CheckCircle2 className="h-3.5 w-3.5" />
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
                    <Trash2 className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Profile & Privacy Preferences */}
      <Card className="p-6">
        <h2 className="mb-4 text-base font-semibold">Profile, Payout &amp; Privacy</h2>
        <form onSubmit={handleSaveProfile} className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <FileUploadField
              label="Creator Avatar"
              hint="PNG / JPG / WebP up to 10 MB"
              folder="avatars"
              accept="image/png,image/jpeg,image/webp"
              valueUrl={avatarUrl}
              valueName="Profile avatar"
              onUploaded={(url) => setAvatarUrl(url)}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">Username</label>
            <input
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">Display Name</label>
            <input
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">Default UPI ID</label>
            <input
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              placeholder="name@okhdfcbank"
              className="h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">Telegram Handle (Priority Support)</label>
            <input
              value={telegramHandle}
              onChange={(e) => setTelegramHandle(e.target.value)}
              placeholder="@handle"
              className="h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">Bio</label>
            <textarea
              rows={2}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-sm"
            />
          </div>

          <div className="flex items-center justify-between rounded-xl border border-[var(--border-hairline)] p-3.5 sm:col-span-2">
            <div>
              <p className="text-sm font-medium">Private Profile</p>
              <p className="text-xs text-[var(--text-secondary)]">
                Masks your username (e.g., r***n) on public leaderboards and live feeds.
              </p>
            </div>
            <Switch
              checked={isPrivateProfile}
              onCheckedChange={setIsPrivateProfile}
              aria-label="Private Profile"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">Notifications</label>
            <select
              value={notificationMode}
              onChange={(e) => setNotificationMode(e.target.value)}
              className="h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm"
            >
              <option value="in_app_and_email">In-app and email</option>
              <option value="in_app_only">In-app only</option>
              <option value="email_only">Email only</option>
            </select>
          </div>

          <div className="flex justify-end sm:col-span-2">
            <Button type="submit" disabled={savingProfile}>
              {savingProfile ? "Saving..." : "Save changes"}
            </Button>
          </div>
        </form>
      </Card>

      {/* Security & Account Lifecycle */}
      <Card className="space-y-6 p-6">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-[var(--accent)]" />
          <h2 className="text-base font-semibold">Security &amp; Account Lifecycle</h2>
        </div>

        <form onSubmit={handleUpdatePassword} className="flex flex-wrap items-end gap-3 border-b border-[var(--border-hairline)] pb-6">
          <div className="flex-1 min-w-[220px]">
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Set / Change Password
            </label>
            <input
              type="password"
              minLength={6}
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm"
            />
          </div>
          <Button type="submit" variant="outline" disabled={updatingPassword}>
            {updatingPassword ? "Updating..." : "Update Password"}
          </Button>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium">Soft Account Deletion (7-Day Grace Period)</p>
            <p className="text-xs text-[var(--text-secondary)]">
              {deletionScheduledAt
                ? `Scheduled on ${new Date(deletionScheduledAt).toLocaleDateString("en-IN")}. You can cancel anytime within 7 days. Ledger & payout records remain anonymized for tax/audit compliance.`
                : "Schedule account deactivation with a 7-day grace period. Anonymized payout/ledger logs are retained for statutory compliance."}
            </p>
          </div>
          {deletionScheduledAt ? (
            <Button
              type="button"
              variant="outline"
              disabled={togglingDelete}
              onClick={() => handleDeletionToggle("cancel")}
            >
              Cancel Deletion
            </Button>
          ) : (
            <Button
              type="button"
              variant="danger"
              disabled={togglingDelete}
              onClick={() => handleDeletionToggle("schedule")}
            >
              Request Deletion
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}
