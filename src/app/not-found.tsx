import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] px-4">
      <Card className="w-full max-w-md p-8 text-center">
        <p className="text-xs font-semibold text-[var(--accent)]">404</p>
        <h1 className="mt-2 text-xl font-semibold tracking-tight">Page not found</h1>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">
          The route you requested does not exist or has been moved.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link href="/">
            <Button variant="primary">Back to Home</Button>
          </Link>
          <Link href="/campaigns">
            <Button variant="outline">Browse Marketplace</Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}
