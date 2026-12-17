"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Bell,
  Briefcase,
  CheckCheck,
  Compass,
  FolderKanban,
  HelpCircle,
  Home,
  LogOut,
  Menu,
  Moon,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  Trophy,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { ViewerSession } from "@/lib/data-service";
import { formatMoney } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import { useTheme } from "./theme-provider";
import { Button, cn } from "./ui/button";
import { Card } from "./ui/card";
import { VeloLogo } from "./velo-logo";

interface NotificationRow {
  id: string;
  title: string;
  body: string;
  href: string | null;
  is_read: boolean;
  created_at: string;
}

export function AppShell({
  session,
  children,
}: {
  session: ViewerSession;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [switchingRole, setSwitchingRole] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((v) => !v);
      } else if (e.key === "Escape") {
        setCmdOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Notifications drawer state
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifs, setNotifs] = useState<NotificationRow[]>([]);
  const [unreadCount, setUnreadCount] = useState(session.unreadNotifications);
  const [loadingNotifs, setLoadingNotifs] = useState(false);

  const activeRole = session.user?.role ?? "creator";
  const showSidebar = Boolean(session.user) || pathname !== "/";

  const publicTopLinks = [
    { href: "/campaigns", label: "Marketplace" },
    { href: "/users", label: "Creators" },
    { href: "/leaderboard", label: "Leaderboard" },
    { href: "/faq", label: "FAQ" },
  ];

  const navItems = [
    { href: "/", label: "Home", icon: Home, show: true },
    { href: "/campaigns", label: "Marketplace", icon: Compass, show: true },
    { href: "/users", label: "Creators", icon: Users, show: true },
    { href: "/my-campaigns", label: "My Campaigns", icon: FolderKanban, show: activeRole === "creator" || !session.user },
    { href: "/wallet", label: "Wallet", icon: Wallet, show: activeRole === "creator" || !session.user },
    { href: "/leaderboard", label: "Leaderboard", icon: Trophy, show: true },
    { href: "/brand", label: "Brand Studio", icon: Briefcase, show: activeRole === "brand" || Boolean(session.user) },
    { href: "/admin", label: "Admin Ops", icon: ShieldCheck, show: Boolean(session.user?.canAccessAdmin) },
    { href: "/settings", label: "Settings", icon: Settings, show: Boolean(session.user) },
    { href: "/faq", label: "Help & FAQ", icon: HelpCircle, show: true },
  ].filter((item) => item.show);

  async function toggleNotifications() {
    const next = !notifOpen;
    setNotifOpen(next);
    if (next && session.user) {
      setLoadingNotifs(true);
      try {
        const res = await fetch("/api/notifications");
        if (res.ok) {
          const data = await res.json();
          setNotifs(data.notifications ?? []);
          setUnreadCount(data.unreadCount ?? 0);
        }
      } finally {
        setLoadingNotifs(false);
      }
    }
  }

  async function markAllRead() {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    setNotifs((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadCount(0);
    router.refresh();
  }

  async function handleRoleSwitch(role: "creator" | "brand" | "admin") {
    if (!session.user) {
      router.push("/auth");
      return;
    }
    setSwitchingRole(true);
    try {
      const res = await fetch("/api/auth/role", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      if (!res.ok) throw new Error("Failed to switch workspace");
      toast.success(`Switched to ${role} workspace`);
      router.refresh();
      if (role === "brand") router.push("/brand");
      else if (role === "admin") router.push("/admin");
      else router.push("/");
    } catch {
      toast.error("Could not switch workspace");
    } finally {
      setSwitchingRole(false);
    }
  }

  async function handleSignOut() {
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      toast.success("Signed out");
      router.push("/");
      router.refresh();
    } catch {
      toast.error("Sign out failed");
    }
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-[var(--accent)] focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white"
      >
        Skip to content
      </a>
      {/* Translucent Sticky Header */}
      <header
        style={{ viewTransitionName: "persistent-nav" }}
        className="sticky top-0 z-40 border-b border-[var(--border-hairline)] bg-[var(--bg-translucent)] backdrop-blur-md"
      >
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(!mobileOpen)}
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] lg:hidden"
              aria-label="Toggle navigation"
            >
              {mobileOpen ? <X className="h-4 w-4" aria-hidden="true" /> : <Menu className="h-4 w-4" aria-hidden="true" />}
            </button>
            <Link href="/" className="flex items-center gap-2.5 font-semibold tracking-tight">
              <VeloLogo size={28} />
              <span className="font-display text-base tracking-[-0.02em]" translate="no">Velo</span>
            </Link>
            {!showSidebar && (
              <nav aria-label="Primary navigation" className="ml-4 hidden items-center gap-1 md:flex">
                {publicTopLinks.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className="rounded-lg px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)]/70 hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                  >
                    {link.label}
                  </Link>
                ))}
              </nav>
            )}
          </div>

          <div className="relative flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              aria-label="Quick navigation"
              className="hidden h-9 cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] sm:inline-flex"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Jump to…</span>
              <kbd className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px]">⌘&nbsp;K</kbd>
            </button>
            {session.user && (
              <div className="hidden items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5 md:flex">
                {(session.user.canAccessAdmin
                  ? (["creator", "brand", "admin"] as const)
                  : (["creator", "brand"] as const)
                ).map((r) => (
                  <button
                    key={r}
                    type="button"
                    disabled={switchingRole}
                    onClick={() => handleRoleSwitch(r)}
                    className={cn(
                      "rounded-lg px-2.5 py-1 text-xs font-medium capitalize transition-colors cursor-pointer",
                      activeRole === r
                        ? "bg-[var(--accent)] text-white"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    )}
                  >
                    {r}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              aria-label="Toggle color theme"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {session.user ? (
              <>
                <Link
                  href="/wallet"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold tabular-nums hover:bg-[var(--bg-subtle)]"
                >
                  <Wallet className="h-3.5 w-3.5 text-[var(--accent)]" />
                  {formatMoney(session.wallet.availableMinor, "INR")}
                </Link>

                <button
                  type="button"
                  onClick={toggleNotifications}
                  className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                  aria-label="Notifications"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[var(--accent)]" />
                  )}
                </button>

                {notifOpen && (
                  <Card className="absolute right-0 top-12 z-50 w-80 p-4 shadow-xl">
                    <div className="mb-3 flex items-center justify-between">
                      <span className="text-sm font-semibold">Notifications</span>
                      <button
                        type="button"
                        onClick={markAllRead}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        <CheckCheck className="h-3.5 w-3.5" />
                        Mark all read
                      </button>
                    </div>
                    {loadingNotifs ? (
                      <p className="py-4 text-center text-xs text-[var(--text-secondary)]">Loading...</p>
                    ) : notifs.length === 0 ? (
                      <p className="py-4 text-center text-xs text-[var(--text-secondary)]">
                        You&apos;re all caught up.
                      </p>
                    ) : (
                      <div className="max-h-72 divide-y divide-[var(--border-hairline)] overflow-y-auto">
                        {notifs.map((n) => (
                          <Link
                            key={n.id}
                            href={n.href ?? "/my-campaigns"}
                            onClick={() => setNotifOpen(false)}
                            className="block py-2.5 text-xs hover:opacity-80"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-[var(--text-primary)]">
                                {n.title}
                              </span>
                              {!n.is_read && (
                                <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
                              )}
                            </div>
                            <p className="mt-0.5 text-[var(--text-secondary)]">{n.body}</p>
                          </Link>
                        ))}
                      </div>
                    )}
                  </Card>
                )}

                <Link href="/brand/new" className="hidden sm:inline-flex">
                  <Button size="sm" variant="primary">
                    <Plus className="h-3.5 w-3.5" />
                    Launch Campaign
                  </Button>
                </Link>
                <Button size="sm" variant="ghost" onClick={handleSignOut} aria-label="Sign out">
                  <LogOut className="h-4 w-4" />
                </Button>
              </>
            ) : (
              <div className="flex items-center gap-2">
                <Link href="/auth">
                  <Button size="sm" variant="outline">
                    Sign in
                  </Button>
                </Link>
                <Link href="/auth?tab=register">
                  <Button size="sm" variant="primary">
                    Get started
                  </Button>
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Preview Mode Banner if Supabase isn't configured yet */}
      {session.mode === "preview" && (
        <div className="border-b border-[var(--border-hairline)] bg-[var(--status-warning-bg)] px-4 py-2 text-xs text-[var(--status-warning)]">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
            <span>
              <strong>Preview Mode:</strong> Add your free Supabase URL &amp; anon/service keys in{" "}
              <code className="rounded bg-black/5 px-1 py-0.5 dark:bg-white/10">.env.local</code> to persist accounts, campaigns, and Razorpay Test payments.
            </span>
            <Link href="/setup" className="font-semibold underline">
              View 3-step setup guide
            </Link>
          </div>
        </div>
      )}

      <div className={cn("mx-auto flex gap-6 px-4 py-6 sm:px-6", showSidebar ? "max-w-7xl" : "max-w-6xl py-8")}>
        {/* Desktop Sidebar (Authenticated Workspace & Inner Routes) */}
        {showSidebar && (
          <aside className="hidden w-56 shrink-0 lg:block">
            <div className="sticky top-20 flex flex-col justify-between gap-6">
              <nav className="space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={cn(
                        "flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition-all",
                        active
                          ? "border border-[var(--accent)]/20 bg-[var(--accent-soft)] text-[var(--accent)]"
                          : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]/70 hover:text-[var(--text-primary)]"
                      )}
                    >
                      <Icon className={cn("h-4 w-4", active ? "text-[var(--accent)]" : "text-[var(--text-secondary)]")} />
                      {item.label}
                    </Link>
                  );
                })}
              </nav>

              {session.user && (
                <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 shadow-[var(--shadow-card)]">
                  <div className="flex items-center justify-between gap-2">
                    <Link href={`/u/${session.user.username}`} className="flex min-w-0 items-center gap-2.5 hover:opacity-85">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-xs font-semibold uppercase text-[var(--accent)]">
                        {session.user.displayName.slice(0, 2)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                          {session.user.displayName}
                        </p>
                        <p className="truncate text-[11px] capitalize text-[var(--text-secondary)]">
                          @{session.user.username} · {activeRole}
                        </p>
                      </div>
                    </Link>
                    <Link
                      href="/settings"
                      aria-label="Account Settings"
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                    >
                      <Settings className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </aside>
        )}

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 bg-black/40 lg:hidden" onClick={() => setMobileOpen(false)}>
            <div
              className="h-full w-64 bg-[var(--bg-surface)] p-4 shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-4 flex items-center justify-between">
                <span className="font-semibold">Navigation</span>
                <button type="button" onClick={() => setMobileOpen(false)}>
                  <X className="h-4 w-4" />
                </button>
              </div>
              <nav className="space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                    >
                      <Icon className="h-4 w-4 text-[var(--accent)]" />
                      {item.label}
                    </Link>
                  );
                })}
              </nav>
            </div>
          </div>
        )}

        {/* Main Content */}
        <main id="main-content" className="min-w-0 flex-1">{children}</main>
      </div>

      {/* Footer */}
      <footer className="mt-12 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]/50">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-xs text-[var(--text-secondary)] sm:px-6">
          <span>Velo — Creator &amp; Brand Distribution Marketplace</span>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/faq" className="hover:text-[var(--text-primary)]">FAQ</Link>
            <Link href="/setup" className="hover:text-[var(--text-primary)]">System Health</Link>
            <Link href="/terms" className="hover:text-[var(--text-primary)]">Terms</Link>
            <Link href="/privacy" className="hover:text-[var(--text-primary)]">Privacy</Link>
          </div>
        </div>
      </footer>

      {/* Cmd+K Quick Command Palette */}
      {cmdOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Quick navigation"
          className="fixed inset-0 z-50 flex items-start justify-center overscroll-contain bg-black/50 p-4 pt-20 backdrop-blur-xs"
          onClick={() => setCmdOpen(false)}
        >
          <Card
            className="w-full max-w-md overflow-hidden p-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 border-b border-[var(--border-hairline)] pb-2">
              <Search className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
              <input
                id="cmd-palette-search"
                name="cmd-palette-search"
                aria-label="Search routes"
                autoFocus
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder="Navigate to Marketplace, Wallet, Brand Studio, Admin…"
                className="w-full bg-transparent text-sm outline-none"
              />
            </div>
            <div className="mt-2 max-h-64 space-y-0.5 overflow-y-auto">
              {[...navItems, { href: "/brand/new", label: "Launch Campaign Wizard", icon: Plus, show: true }, { href: "/setup", label: "Environment & Health Setup", icon: ShieldCheck, show: true }]
                .filter((item) => item.label.toLowerCase().includes(cmdQuery.trim().toLowerCase()))
                .map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => {
                        setCmdOpen(false);
                        setCmdQuery("");
                      }}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm hover:bg-[var(--bg-subtle)]"
                    >
                      <Icon className="h-4 w-4 text-[var(--accent)]" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
