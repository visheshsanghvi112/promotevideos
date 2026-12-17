"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "./ui/button";

export function SeedButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleSeed() {
    setLoading(true);
    try {
      const res = await fetch("/api/seed", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Sign in first to seed campaigns.");
        return;
      }
      toast.success(`Seeded ${data.seeded} sample campaigns into Supabase.`);
      router.refresh();
    } catch {
      toast.error("Failed to seed campaigns.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Button variant="outline" onClick={handleSeed} disabled={loading}>
      {loading ? "Seeding..." : "Seed 3 sample campaigns"}
    </Button>
  );
}
