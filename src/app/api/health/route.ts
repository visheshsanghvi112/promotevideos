import { NextResponse } from "next/server";
import { getPublicEnvStatus } from "@/lib/env";
import { createAdminSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const env = getPublicEnvStatus();
  const admin = createAdminSupabase();

  let dbConnected = false;
  let storageReady = false;
  let campaignsCount = 0;

  if (admin) {
    const [{ count, error: dbErr }, { data: buckets }] = await Promise.all([
      admin.from("campaigns").select("id", { count: "exact", head: true }),
      admin.storage.listBuckets(),
    ]);

    if (!dbErr) {
      dbConnected = true;
      campaignsCount = count ?? 0;
    }
    storageReady = Boolean(buckets?.some((b) => b.id === "velo-media"));
  }

  return NextResponse.json({
    ok: dbConnected && env.supabase && env.supabaseAdmin && env.razorpayTest,
    paymentMode: env.razorpayMode,
    env,
    checks: {
      postgres: dbConnected,
      storageBucket: storageReady,
      campaignsCount,
    },
    timestamp: new Date().toISOString(),
  });
}
