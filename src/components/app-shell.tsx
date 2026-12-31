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
  LifeBuoy,
  LogOut,
  Menu,
  Moon,
  Plus,
  PlusCircle,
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
import { Badge, Card } from "./ui/card";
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
  const [switchingAdmin, setSwitchingAdmin] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifs, setNotifs] = useState<NotificationRow[]>([]);
  const [unreadCount, setUnreadCount] = useState(session.unreadNotifications);
  const [loadingNotifs, setLoadingNotifs] = useState(false);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((v) => !v);
      } else if (e.key === "Escape") {
        setCmdOpen(false);
        setNotifOpen(false);
        setMobileOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const activeRole = session.user?.role ?? "creator";
  const isCreator = !session.user || activeRole === "creator";
  const isBrand = activeRole === "brand";
  const isAdmin = activeRole === "admin";
  const showSidebar = Boolean(session.user) || pathname !== "/";

  const publicTopLinks = [
    { href: "/campaigns", label: "Marketplace" },
    { href: "/users", label: "Creators" },
    { href: "/leaderboard", label: "Leaderboard" },
    { href: "/faq", label: "FAQ" },
  ];

  // Strictly role-scoped navigation (zero cross-role leakage)
  const navItems = [
    { href: "/", label: "Home", icon: Home, show: true },
    { href: "/campaigns", label: "Marketplace", icon: Compass, show: true },
    { href: "/users", label: "Creators", icon: Users, show: true },
    {
      href: "/my-campaigns",
      label: "My Campaigns",
      icon: FolderKanban,
      show: Boolean(session.user) && (isCreator || isAdmin),
    },
    {
      href: "/wallet",
      label: "Wallet & Payouts",
      icon: Wallet,
      show: Boolean(session.user) && (isCreator || isAdmin),
    },
    {
      href: "/brand",
      label: "Brand Studio",
      icon: Briefcase,
      show: Boolean(session.user) && (isBrand || isAdmin),
    },
    {
      href: "/brand/new",
      label: "Launch Campaign",
      icon: PlusCircle,
      show: Boolean(session.user) && (isBrand || isAdmin),
    },
    { href: "/leaderboard", label: "Leaderboard", icon: Trophy, show: true },
    {
      href: "/admin",
      label: "Admin Ops",
      icon: ShieldCheck,
      show: Boolean(session.user?.canAccessAdmin),
    },
    {
      href: "/settings",
      label: "Settings",
      icon: Settings,
      show: Boolean(session.user),
    },
    {
      href: "/support",
      label: "Support",
      icon: LifeBuoy,
      show: Boolean(session.user),
    },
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

  async function openAdminOps() {
    if (!session.user?.canAccessAdmin) return;
    if (activeRole === "admin") {
      router.push("/admin");
      return;
    }
    setSwitchingAdmin(true);
    try {
      const res = await fetch("/api/auth/role", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: "admin" }),
      });
      if (!res.ok) throw new Error();
      router.push("/admin");
      router.refresh();
    } catch {
      toast.error("Admin authentication failed.");
    } finally {
      setSwitchingAdmin(false);
    }
  }

  async function handleSignOut() {
    try {
      await fetch("/api/logs/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventType: "logout", provider: "system" }),
        keepalive: true,
      }).catch(() => {});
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
    <div className="flex min-h-screen flex-col overflow-x-clip bg-[var(--bg-canvas)] text-[var(--text-primary)]">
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
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(!mobileOpen)}
              className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] lg:hidden"
              aria-label="Toggle navigation"
            >
              {mobileOpen ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Menu className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
            <Link href="/" className="flex shrink-0 items-center gap-2 font-semibold tracking-tight">
              <VeloLogo size={28} />
              <span className="font-display text-base tracking-[-0.02em]" translate="no">
                Velo
              </span>
            </Link>
            {session.user && (
              <Badge
                tone={isBrand ? "accent" : isAdmin ? "warning" : "neutral"}
                className="hidden capitalize sm:inline-flex"
              >
                {activeRole}
              </Badge>
            )}
            {!showSidebar && (
              <nav aria-label="Primary navigation" className="ml-3 hidden items-center gap-1 md:flex">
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

          <div className="relative flex shrink-0 items-center gap-1.5 sm:gap-2">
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

            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              aria-label="Toggle color theme"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            {session.user ? (
              <>
                {/* Strictly role-scoped top CTA: Wallet for Creators, Launch Campaign for Brands */}
                {isCreator && (
                  <Link
                    href="/wallet"
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs font-semibold tabular-nums hover:bg-[var(--bg-subtle)] sm:px-3"
                  >
                    <Wallet className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                    <span>{formatMoney(session.wallet.availableMinor, "INR")}</span>
                  </Link>
                )}

                {(isBrand || isAdmin) && (
                  <Link href="/brand/new" className="hidden sm:inline-flex">
                    <Button size="sm" variant="primary">
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Launch Campaign
                    </Button>
                  </Link>
                )}

                {session.user.canAccessAdmin && activeRole !== "admin" && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={switchingAdmin}
                    onClick={openAdminOps}
                    className="hidden md:inline-flex"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Admin
                  </Button>
                )}

                <button
                  type="button"
                  onClick={toggleNotifications}
                  className="relative inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                  aria-label="Notifications"
                >
                  <Bell className="h-4 w-4" aria-hidden="true" />
                  {unreadCount > 0 && (
                    <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[var(--accent)]" />
                  )}
                </button>

                {notifOpen && (
                  <Card className="fixed right-3 top-16 z-50 w-[calc(100vw-1.5rem)] max-w-sm p-4 shadow-xl sm:absolute sm:right-0 sm:top-12 sm:w-80">
                    <div className="mb-3 flex items-center justify-between">
                      <span className="text-sm font-semibold">Notifications</span>
                      <button
                        type="button"
                        onClick={markAllRead}
                        className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"
                      >
                        <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        Mark all read
                      </button>
                    </div>
                    {loadingNotifs ? (
                      <p className="py-4 text-center text-xs text-[var(--text-secondary)]">Loading…</p>
                    ) : notifs.length === 0 ? (
                      <p className="py-4 text-center text-xs text-[var(--text-secondary)]">
                        You&apos;re all caught up.
                      </p>
                    ) : (
                      <div className="max-h-72 divide-y divide-[var(--border-hairline)] overflow-y-auto overscroll-contain">
                        {notifs.map((n) => (
                          <Link
                            key={n.id}
                            href={n.href ?? (isBrand ? "/brand" : "/my-campaigns")}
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

                <Button
                  size="sm"
                  variant="ghost"
                  onClick={handleSignOut}
                  aria-label="Sign out"
                  className="hidden sm:inline-flex"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                </Button>
              </>
            ) : (
              <div className="flex items-center gap-1.5 sm:gap-2">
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
              <strong>Preview Mode:</strong> Add your Supabase URL &amp; keys in{" "}
              <code className="rounded bg-black/5 px-1 py-0.5 dark:bg-white/10">.env.local</code> to persist accounts, campaigns, and Razorpay Test payments.
            </span>
            <Link href="/setup" className="font-semibold underline">
              View 3-step setup guide
            </Link>
          </div>
        </div>
      )}

      <div className={cn("mx-auto flex w-full flex-1 gap-6 px-3 py-5 sm:px-6 sm:py-6", showSidebar ? "max-w-7xl" : "max-w-6xl py-7")}>
        {/* Desktop Sidebar (Role-Scoped) */}
        {showSidebar && (
          <aside className="hidden w-56 shrink-0 lg:block">
            <div className="sticky top-20 flex flex-col justify-between gap-6">
              <nav aria-label="Workspace navigation" className="space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.href === "/"
                      ? pathname === "/"
                      : item.href === "/brand"
                      ? pathname === "/brand" || (pathname.startsWith("/brand/campaigns"))
                      : pathname.startsWith(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={cn(
                        "flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
                        active
                          ? "border border-[var(--accent)]/20 bg-[var(--accent-soft)] text-[var(--accent)]"
                          : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]/70 hover:text-[var(--text-primary)]"
                      )}
                    >
                      <Icon
                        aria-hidden="true"
                        className={cn("h-4 w-4", active ? "text-[var(--accent)]" : "text-[var(--text-secondary)]")}
                      />
                      {item.label}
                    </Link>
                  );
                })}
              </nav>

              {session.user && (
                <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 shadow-[var(--shadow-card)]">
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      href={isBrand ? "/brand" : `/u/${session.user.username}`}
                      className="flex min-w-0 items-center gap-2.5 hover:opacity-85"
                    >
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
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                    >
                      <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </aside>
        )}

        {/* Mobile Slide-Over Drawer */}
        {mobileOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation"
            className="fixed inset-0 z-50 flex overscroll-contain bg-black/50 backdrop-blur-xs lg:hidden"
            onClick={() => setMobileOpen(false)}
          >
            <div
              className="flex h-full w-72 max-w-[85vw] flex-col justify-between bg-[var(--bg-surface)] p-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="space-y-4 overflow-y-auto">
                <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-3">
                  <Link
                    href="/"
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center gap-2 font-semibold"
                  >
                    <VeloLogo size={26} />
                    <span className="font-display text-base">Velo</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => setMobileOpen(false)}
                    aria-label="Close navigation"
                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg hover:bg-[var(--bg-subtle)]"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <nav className="space-y-1">
                  {navItems.map((item) => {
                    const Icon = item.icon;
                    const active =
                      item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                        className={cn(
                          "flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                          active
                            ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                            : "text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                        )}
                      >
                        <Icon className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                        {item.label}
                      </Link>
                    );
                  })}
                </nav>
              </div>

              {session.user ? (
                <div className="space-y-3 border-t border-[var(--border-hairline)] pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold">{session.user.displayName}</p>
                      <p className="truncate text-[11px] capitalize text-[var(--text-secondary)]">
                        @{session.user.username} · {activeRole}
                      </p>
                    </div>
                    <Badge tone={isBrand ? "accent" : "neutral"} className="capitalize">
                      {activeRole}
                    </Badge>
                  </div>
                  <div className="flex gap-2">
                    {(isBrand || isAdmin) ? (
                      <Link
                        href="/brand/new"
                        onClick={() => setMobileOpen(false)}
                        className="flex-1"
                      >
                        <Button size="sm" variant="primary" className="w-full">
                          Launch Campaign
                        </Button>
                      </Link>
                    ) : (
                      <Link
                        href="/wallet"
                        onClick={() => setMobileOpen(false)}
                        className="flex-1"
                      >
                        <Button size="sm" variant="outline" className="w-full">
                          Wallet ({formatMoney(session.wallet.availableMinor, "INR")})
                        </Button>
                      </Link>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setMobileOpen(false);
                        handleSignOut();
                      }}
                      aria-label="Sign out"
                    >
                      <LogOut className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2 border-t border-[var(--border-hairline)] pt-3">
                  <Link href="/auth" onClick={() => setMobileOpen(false)}>
                    <Button size="sm" variant="outline" className="w-full">
                      Sign in
                    </Button>
                  </Link>
                  <Link href="/auth?tab=register" onClick={() => setMobileOpen(false)}>
                    <Button size="sm" variant="primary" className="w-full">
                      Get started
                    </Button>
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Main Content */}
        <main id="main-content" className="min-w-0 flex-1">
          {children}
        </main>
      </div>

      {/* Footer */}
      <footer className="mt-12 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]/50">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-xs text-[var(--text-secondary)] sm:px-6">
          <span>Velo — Creator &amp; Brand Distribution Marketplace</span>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/faq" className="hover:text-[var(--text-primary)]">
              FAQ
            </Link>
            <Link href="/setup" className="hover:text-[var(--text-primary)]">
              System Health
            </Link>
            <Link href="/terms" className="hover:text-[var(--text-primary)]">
              Terms
            </Link>
            <Link href="/privacy" className="hover:text-[var(--text-primary)]">
              Privacy
            </Link>
          </div>
        </div>
      </footer>

      {/* Cmd+K Quick Command Palette (Strictly Role-Filtered) */}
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
                placeholder="Jump to a workspace page…"
                className="w-full bg-transparent text-sm outline-none"
              />
            </div>
            <div className="mt-2 max-h-64 space-y-0.5 overflow-y-auto">
              {[...navItems, { href: "/setup", label: "System Health & Setup", icon: ShieldCheck, show: true }]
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
                      <Icon className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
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
