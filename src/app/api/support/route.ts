import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabase, createAdminSupabase } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/rate-limit";

const CreateTicketSchema = z.object({
  category: z.enum(["payout", "campaign", "kyc", "account", "other"]),
  subject: z.string().trim().min(4).max(120),
  message: z.string().trim().min(12).max(2000),
});

export async function GET() {
  const supabase = await createServerSupabase();
  if (!supabase) return NextResponse.json({ tickets: [] });

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data } = await supabase
    .from("support_tickets")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(25);

  return NextResponse.json({ tickets: data ?? [] });
}

export async function POST(req: Request) {
  const supabase = await createServerSupabase();
  const admin = createAdminSupabase();
  if (!supabase || !admin) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const rl = checkRateLimit({ key: `support:${user.id}`, limit: 6, windowMs: 60_000 });
  if (!rl.ok) return rl.response;

  const body = await req.json().catch(() => null);
  const parsed = CreateTicketSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Enter a clear subject (4+ chars) and message (12+ chars)." },
      { status: 400 }
    );
  }

  const { data: ticket, error } = await admin
    .from("support_tickets")
    .insert({
      user_id: user.id,
      category: parsed.data.category,
      subject: parsed.data.subject,
      message: parsed.data.message,
      status: "open",
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  await admin.from("audit_logs").insert({
    actor_id: user.id,
    action: "support.ticket_created",
    entity_type: "support_ticket",
    entity_id: ticket.id,
    metadata: { category: parsed.data.category },
  });

  return NextResponse.json({ ok: true, ticket });
}
