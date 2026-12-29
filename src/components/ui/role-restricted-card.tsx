import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { Button } from "./button";
import { Card } from "./card";

export function RoleRestrictedCard({
  requiredRole,
  currentRole,
}: {
  requiredRole: "creator" | "brand" | "admin";
  currentRole: "creator" | "brand" | "admin";
}) {
  const homeHref =
    currentRole === "brand" ? "/brand" : currentRole === "admin" ? "/admin" : "/";
  const homeLabel =
    currentRole === "brand"
      ? "Return to Brand Studio"
      : currentRole === "admin"
      ? "Return to Admin Ops"
      : "Return to Creator Home";

  const requiredLabel =
    requiredRole === "brand"
      ? "Brand / Advertiser"
      : requiredRole === "admin"
      ? "Platform Administrator"
      : "Creator";

  return (
    <div className="mx-auto max-w-lg py-10">
      <Card className="p-8 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--status-warning-bg)] text-[var(--status-warning)]">
          <ShieldAlert className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-lg font-semibold tracking-tight">
          {requiredLabel} Workspace Required
        </h1>
        <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
          You are currently signed in with a <strong className="capitalize">{currentRole}</strong> account. Creator and Brand workspaces are strictly separated—register a separate account email to access {requiredLabel.toLowerCase()} tools.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2.5">
          <Link href={homeHref}>
            <Button variant="primary" size="md">
              {homeLabel}
            </Button>
          </Link>
          <Link href="/campaigns">
            <Button variant="outline" size="md">
              Browse Marketplace
            </Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}
