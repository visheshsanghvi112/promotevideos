import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) {
    throw new Error(".env.local is missing.");
  }
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const k = trimmed.slice(0, eq).trim();
    const v = trimmed.slice(eq + 1).trim();
    if (!process.env[k]) process.env[k] = v;
  }
}

loadEnvLocal();

const BASE_URL = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const RAZORPAY_SECRET = process.env.RAZORPAY_KEY_SECRET;
const CRON_SECRET = process.env.CRON_SECRET;

assert(SUPABASE_URL && ANON_KEY && SERVICE_KEY && RAZORPAY_SECRET, "Missing required env vars in .env.local");

const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function signInAndGetCookieHeader(email, password) {
  const jar = new Map();
  const ssr = createServerClient(SUPABASE_URL, ANON_KEY, {
    cookies: {
      getAll() {
        return Array.from(jar.entries()).map(([name, value]) => ({ name, value }));
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          if (value) jar.set(name, value);
          else jar.delete(name);
        }
      },
    },
  });
  const { error } = await ssr.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return Array.from(jar.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
}

async function apiJson(route, options = {}) {
  const res = await fetch(`${BASE_URL}${route}`, options);
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    // non-json response
  }
  return { status: res.status, ok: res.ok, json, text, headers: res.headers };
}

async function run() {
  const suffix = Date.now().toString().slice(-6);
  const creatorEmail = `e2e.creator.${suffix}@example.com`;
  const brandEmail = `e2e.brand.${suffix}@example.com`;
  const adminEmail = `e2e.admin.${suffix}@example.com`;
  const password = "VeloE2EPassword!2026";

  let creatorId = null;
  let brandId = null;
  let adminId = null;
  let orgId = null;
  let campaignId = null;
  let fixedCampId = null;
  let campaignSlug = null;
  let uploadedProofPath = null;

  try {
    // 1. Health & Public Pages
    const health = await apiJson("/api/health");
    assert.equal(health.status, 200, "Health endpoint should return 200");
    assert.equal(health.json?.ok, true, "Health check ok must be true");

    for (const p of ["/", "/campaigns", "/leaderboard", "/users", "/faq", "/terms", "/privacy", "/auth", "/setup", "/support", "/robots.txt", "/sitemap.xml", "/manifest.webmanifest"]) {
      const r = await fetch(`${BASE_URL}${p}`);
      assert.equal(r.status, 200, `Public route ${p} returned ${r.status}`);
    }

    // 2. Provision verified Creator + Brand users
    const { data: cAuth, error: cErr } = await admin.auth.admin.createUser({
      email: creatorEmail,
      password,
      email_confirm: true,
      user_metadata: { username: `e2ecreator${suffix}`, role: "creator" },
    });
    assert(!cErr && cAuth.user, `Failed creating creator: ${cErr?.message}`);
    creatorId = cAuth.user.id;

    const { data: bAuth, error: bErr } = await admin.auth.admin.createUser({
      email: brandEmail,
      password,
      email_confirm: true,
      user_metadata: { username: `e2ebrand${suffix}`, role: "brand" },
    });
    assert(!bErr && bAuth.user, `Failed creating brand: ${bErr?.message}`);
    brandId = bAuth.user.id;

    const { data: aAuth, error: aErr } = await admin.auth.admin.createUser({
      email: adminEmail,
      password,
      email_confirm: true,
      user_metadata: { username: `e2eadmin${suffix}`, role: "creator" },
    });
    assert(!aErr && aAuth.user, `Failed creating admin: ${aErr?.message}`);
    adminId = aAuth.user.id;
    await admin.from("profiles").update({ role: "admin" }).eq("id", adminId);

    const [creatorCookie, brandCookie, adminCookie] = await Promise.all([
      signInAndGetCookieHeader(creatorEmail, password),
      signInAndGetCookieHeader(brandEmail, password),
      signInAndGetCookieHeader(adminEmail, password),
    ]);

    // Production RBAC checks: strict isolation across Creator, Brand, and Admin
    const selfPromoteRes = await apiJson("/api/auth/role", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: creatorCookie },
      body: JSON.stringify({ role: "admin" }),
    });
    assert.equal(selfPromoteRes.status, 403, "Expected 403 blocking self-promotion to admin");

    const creatorToBrandRes = await apiJson("/api/auth/role", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: creatorCookie },
      body: JSON.stringify({ role: "brand" }),
    });
    assert.equal(creatorToBrandRes.status, 403, "Expected 403 blocking creator switching to brand");

    const creatorCreateCampRes = await apiJson("/api/campaigns", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: creatorCookie },
      body: JSON.stringify({ title: "Unauthorized", description: "Creator cannot create" }),
    });
    assert.equal(creatorCreateCampRes.status, 403, "Expected 403 blocking creator from POST /api/campaigns");

    const brandSocialRes = await apiJson("/api/social-accounts", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: brandCookie },
      body: JSON.stringify({
        platform: "instagram",
        handle: `@e2ebrand${suffix}`,
        profileUrl: `https://www.instagram.com/e2ebrand${suffix}/`,
        followersCount: 999,
      }),
    });
    assert.equal(brandSocialRes.status, 403, "Expected 403 blocking brand from linking creator social accounts");

    const unprivLedgerRes = await apiJson("/api/admin/ledger", { headers: { Cookie: creatorCookie } });
    assert.equal(unprivLedgerRes.status, 403, "Expected 403 blocking non-admin ledger GET");

    // 3. Profile update + social account linking + duplicate-owner protection
    const profRes = await apiJson("/api/profile", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: creatorCookie },
      body: JSON.stringify({
        username: `e2ecreator${suffix}`,
        displayName: "E2E Creator",
        upiId: "e2ecreator@okaxis",
        bio: "Automated E2E verified creator",
        isPrivateProfile: false,
        notificationMode: "in_app_and_email",
      }),
    });
    assert.equal(profRes.status, 200, `Profile update failed: ${profRes.text}`);

    const badSocial = await apiJson("/api/social-accounts", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: creatorCookie },
      body: JSON.stringify({
        platform: "youtube",
        handle: "@evil",
        profileUrl: "https://evil.com/@evil",
      }),
    });
    assert.equal(badSocial.status, 400, "Expected 400 rejecting mismatched platform domain URL");

    // Live YouTube Data API channel verification lookup (real channel, returns pending bio check)
    const realYtChallenge = await apiJson("/api/social-accounts", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: creatorCookie },
      body: JSON.stringify({
        platform: "youtube",
        handle: "@GoogleDevelopers",
        profileUrl: "https://www.youtube.com/@GoogleDevelopers",
        requireChannelMatch: true,
        requireBioVerification: true,
      }),
    });
    assert.equal(realYtChallenge.status, 200, `Live YouTube channel lookup failed: ${realYtChallenge.text}`);
    assert.equal(realYtChallenge.json.requiresBioCheck, true, "Expected pending bio verification challenge");
    assert(realYtChallenge.json.account.followers_count > 100000, "Expected real YouTube subscriber count");
    assert(realYtChallenge.json.account.platform_account_id.startsWith("yt:UC"), "Expected immutable yt:UC... channel ID");
    const delChallRes = await apiJson(`/api/social-accounts?id=${realYtChallenge.json.account.id}`, {
      method: "DELETE",
      headers: { Cookie: creatorCookie },
    });
    assert.equal(delChallRes.status, 200, "Failed deleting pending bio challenge social account");

    const ytSoc = await apiJson("/api/social-accounts", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: creatorCookie },
      body: JSON.stringify({
        platform: "youtube",
        handle: `@e2eyt${suffix}`,
        profileUrl: `https://www.youtube.com/@e2eyt${suffix}`,
        followersCount: 12000,
      }),
    });
    assert.equal(ytSoc.status, 200, `YouTube link failed: ${ytSoc.text}`);

    const igSoc = await apiJson("/api/social-accounts", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: creatorCookie },
      body: JSON.stringify({
        platform: "instagram",
        handle: `@e2eig${suffix}`,
        profileUrl: `https://www.instagram.com/e2eig${suffix}/`,
        followersCount: 8500,
      }),
    });
    assert.equal(igSoc.status, 200, `Instagram link failed: ${igSoc.text}`);

    // Brand cannot join or withdraw from creator flows (strict RBAC isolation)
    const brandWithdrawRes = await apiJson("/api/wallet/withdraw", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: brandCookie },
      body: JSON.stringify({
        amountInr: 500,
        rail: "razorpay_upi",
        destination: "brand@okaxis",
        idempotencyKey: `wd_block_${suffix}`,
      }),
    });
    assert.equal(brandWithdrawRes.status, 403, "Expected 403 blocking brand from creator withdrawal API");

    // 4. Brand launches campaign, creates Razorpay Test order, verifies signature & funds escrow
    const roleBrandRes = await apiJson("/api/auth/role", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: brandCookie },
      body: JSON.stringify({ role: "brand" }),
    });
    assert.equal(roleBrandRes.status, 200, "Brand role switch failed");

    const createCampRes = await apiJson("/api/campaigns", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: brandCookie },
      body: JSON.stringify({
        title: `E2E Campaign ${suffix}`,
        description: "End-to-end automated verification campaign for YouTube and Instagram.",
        rewardModel: "cpm",
        cpmInr: 100, // ₹100 per 1,000 views
        fixedRewardInr: 0,
        poolInr: 2500,
        minViews: 1000,
        maxPerSubmissionInr: 1500,
        maxPerCreatorInr: 2000,
        minFollowers: 1000,
        platforms: ["youtube", "instagram"],
        niches: ["Tech"],
        rulesMarkdown: "- Include #ad",
        requiredTags: ["#ad"],
        requireDraftApproval: true,
        destinationUrl: "https://example.com/e2e-offer",
      }),
    });
    assert.equal(createCampRes.status, 200, `Campaign creation failed: ${createCampRes.text}`);
    campaignId = createCampRes.json.campaign.id;
    campaignSlug = createCampRes.json.campaign.slug;
    orgId = createCampRes.json.campaign.org_id;

    // Real Razorpay Test Order creation
    const orderRes = await apiJson("/api/payments/razorpay/order", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: brandCookie },
      body: JSON.stringify({ campaignId, poolInr: 2500 }),
    });
    assert.equal(orderRes.status, 200, `Razorpay order creation failed: ${orderRes.text}`);
    assert.equal(orderRes.json.breakdown.totalMinor, 279500, "Expected ₹2,500 + 10% fee + 18% GST = 279500 paise");

    const fakePaymentId = `pay_e2e_${suffix}`;
    const validSig = crypto
      .createHmac("sha256", RAZORPAY_SECRET)
      .update(`${orderRes.json.orderId}|${fakePaymentId}`)
      .digest("hex");

    const verifyPayRes = await apiJson("/api/payments/razorpay/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: brandCookie },
      body: JSON.stringify({
        razorpay_order_id: orderRes.json.orderId,
        razorpay_payment_id: fakePaymentId,
        razorpay_signature: validSig,
      }),
    });
    assert.equal(verifyPayRes.status, 200, `Payment verify failed: ${verifyPayRes.text}`);

    // GST Invoice must render cleanly for brand owner, and be blocked (404) for unrelated creator
    const invRes = await fetch(`${BASE_URL}/brand/campaigns/${campaignId}/invoice`, {
      headers: { Cookie: brandCookie },
    });
    assert.equal(invRes.status, 200, "GST Invoice page returned non-200");

    const unprivInvRes = await fetch(`${BASE_URL}/brand/campaigns/${campaignId}/invoice`, {
      headers: { Cookie: creatorCookie },
    });
    const unprivInvHtml = await unprivInvRes.text();
    assert(
      !unprivInvHtml.includes("TAX INVOICE") && !unprivInvHtml.includes(orderRes.json.orderId),
      "Creator must NOT receive another brand's GST invoice or Razorpay order ID in HTML"
    );

    // 5. Creator Bookmark, Join, Attribution Link & /r/[code] click
    const bmRes = await apiJson(`/api/campaigns/${campaignId}/bookmark`, {
      method: "POST",
      headers: { Cookie: creatorCookie },
    });
    assert.equal(bmRes.json?.bookmarked, true, "Bookmark toggle failed");

    const joinRes = await apiJson(`/api/campaigns/${campaignId}/join`, {
      method: "POST",
      headers: { Cookie: creatorCookie },
    });
    assert.equal(joinRes.status, 200, `Campaign join failed: ${joinRes.text}`);

    const linkRes = await apiJson("/api/tracking-links", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: creatorCookie },
      body: JSON.stringify({ campaignId }),
    });
    assert.equal(linkRes.status, 200, `Tracking link failed: ${linkRes.text}`);
    const trackCode = linkRes.json.link.code;

    const clickRes = await fetch(`${BASE_URL}/r/${trackCode}`, { redirect: "manual" });
    assert.equal(clickRes.status, 302, "Short attribution redirect should return 302");
    assert(
      clickRes.headers.get("location")?.includes("utm_source=velo"),
      "Redirect location missing utm_source=velo"
    );

    // Spoofed upload (HTML bytes pretending to be PNG) must fail 400
    const spoofFd = new FormData();
    spoofFd.append("file", new Blob(["<script>alert(1)</script>"], { type: "image/png" }), "fake.png");
    spoofFd.append("folder", "proofs");
    const spoofRes = await fetch(`${BASE_URL}/api/upload`, {
      method: "POST",
      headers: { Cookie: creatorCookie },
      body: spoofFd,
    });
    assert.equal(spoofRes.status, 400, "Expected 400 rejecting spoofed PNG magic bytes");

    // 6. Upload 1x1 PNG Insights proof to Supabase Storage
    const png1x1 = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64"
    );
    const fd = new FormData();
    fd.append("file", new Blob([png1x1], { type: "image/png" }), "ig-insights.png");
    fd.append("folder", "proofs");
    const upRes = await fetch(`${BASE_URL}/api/upload`, {
      method: "POST",
      headers: { Cookie: creatorCookie },
      body: fd,
    });
    const upJson = await upRes.json();
    assert.equal(upRes.status, 200, `Storage upload failed: ${JSON.stringify(upJson)}`);
    assert(upJson.url.includes("/velo-media/"), "Unexpected storage public URL");
    uploadedProofPath = upJson.url.split("/velo-media/")[1];

    // 7. Submit YouTube clip + duplicate block + live YouTube Data API v3 sync
    const ytSubRes = await apiJson("/api/submissions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: creatorCookie },
      body: JSON.stringify({
        campaignId,
        socialAccountId: ytSoc.json.account.id,
        platform: "youtube",
        postUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        title: "E2E Live YouTube API Check",
        disclosureConfirmed: true,
      }),
    });
    assert.equal(ytSubRes.status, 200, `YouTube submission failed: ${ytSubRes.text}`);
    const ytSubId = ytSubRes.json.submission.id;

    const dupYtRes = await apiJson("/api/submissions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: creatorCookie },
      body: JSON.stringify({
        campaignId,
        socialAccountId: ytSoc.json.account.id,
        platform: "youtube",
        postUrl: "https://youtu.be/dQw4w9WgXcQ?si=testdup",
        disclosureConfirmed: true,
      }),
    });
    assert.equal(dupYtRes.status, 409, "Expected 409 duplicate canonical YouTube ID block");

    const approveYtRes = await apiJson(`/api/submissions/${ytSubId}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: brandCookie },
      body: JSON.stringify({ decision: "approved" }),
    });
    assert.equal(approveYtRes.status, 200, "Brand approval of YouTube clip failed");

    // Unprivileged creator must NOT be allowed to pass simulateViews
    const cheatSyncRes = await apiJson("/api/cron/sync-views", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: creatorCookie },
      body: JSON.stringify({ submissionId: ytSubId, simulateViews: 999999 }),
    });
    assert.equal(cheatSyncRes.status, 403, "Expected 403 blocking creator simulateViews");

    const syncYtRes = await apiJson("/api/cron/sync-views", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${CRON_SECRET}`,
      },
      body: JSON.stringify({ submissionId: ytSubId }),
    });
    assert.equal(syncYtRes.status, 200, `YouTube cron sync failed: ${syncYtRes.text}`);
    assert(syncYtRes.json.results[0].views > 1000000, "Expected live YouTube Data API viewCount > 1M");

    // 8. Submit Instagram Reel with Insights Proof -> update proof -> Brand Verify Views
    const igSubRes = await apiJson("/api/submissions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: creatorCookie },
      body: JSON.stringify({
        campaignId,
        socialAccountId: igSoc.json.account.id,
        platform: "instagram",
        postUrl: `https://www.instagram.com/reel/Ce2e${suffix}/`,
        title: "E2E IG Reel",
        proofScreenshotUrl: upJson.url,
        reportedViews: 6000,
        draftVideoUrl: "https://drive.google.com/file/d/e2edraft",
        disclosureConfirmed: true,
      }),
    });
    assert.equal(igSubRes.status, 200, `IG submission failed: ${igSubRes.text}`);
    const igSubId = igSubRes.json.submission.id;

    const proofUpdateRes = await apiJson(`/api/submissions/${igSubId}/proof`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: creatorCookie },
      body: JSON.stringify({
        proofScreenshotUrl: upJson.url,
        reportedViews: 10000,
      }),
    });
    assert.equal(proofUpdateRes.status, 200, `IG proof update failed: ${proofUpdateRes.text}`);

    const verifyIgRes = await apiJson(`/api/submissions/${igSubId}/verify-views`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: brandCookie },
      body: JSON.stringify({ verifiedViews: 10000, approveIfPending: true }),
    });
    assert.equal(verifyIgRes.status, 200, `IG verify views failed: ${verifyIgRes.text}`);

    // 9. Admin Release Hold -> Creator Withdraw INR 500 -> Admin Settle -> Ledger Balanced!
    const relRes = await apiJson("/api/admin/ledger", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({ action: "release_pending", userId: creatorId, amountMinor: 100000 }),
    });
    assert.equal(relRes.status, 200, `Pending release failed: ${relRes.text}`);

    const wdRes = await apiJson("/api/wallet/withdraw", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: creatorCookie },
      body: JSON.stringify({
        amountInr: 500,
        rail: "razorpay_upi",
        destination: "e2ecreator@okaxis",
        idempotencyKey: `wd_e2e_${suffix}`,
      }),
    });
    assert.equal(wdRes.status, 200, `Creator withdrawal lock failed: ${wdRes.text}`);
    assert(wdRes.json?.payout?.providerRef, "Expected Razorpay payout reference ID");

    const settleRes = await apiJson("/api/admin/ledger", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        action: "finalize_withdrawal",
        withdrawalId: wdRes.json.result.withdrawal_id,
        outcome: "settled",
        providerRef: `UTR_E2E_${suffix}`,
      }),
    });
    assert.equal(settleRes.status, 200, `Admin withdrawal settle failed: ${settleRes.text}`);
    assert.equal(settleRes.json?.providerRef, `UTR_E2E_${suffix}`, "Expected operator UTR persisted");

    // Double-entry reconciliation + Refund remaining campaign pool + Soft deletion toggle + Brand/Creator UI routes
    const ledgerCheck = await apiJson("/api/admin/ledger", { headers: { Cookie: adminCookie } });
    assert.equal(ledgerCheck.json?.reconciliation?.balanced, true, "Ledger debits != credits!");

    const refundRes = await apiJson(`/api/brand/campaigns/${campaignId}/actions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: brandCookie },
      body: JSON.stringify({ action: "refund_and_end" }),
    });
    assert.equal(refundRes.status, 200, `Brand refund_and_end failed: ${refundRes.text}`);
    const refundedMinor = refundRes.json?.result?.refunded_minor ?? 0;
    assert(refundedMinor > 0, "Expected positive refunded balance returned to brand org credit");

    // 10. Fixed-Reward + 2-Step Draft Approval Campaign funded by Refunded Brand Org Credit!
    const fixedCampRes = await apiJson("/api/campaigns", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: brandCookie },
      body: JSON.stringify({
        title: `E2E Fixed Draft ${suffix}`,
        description: "End-to-end verification of 2-step draft approval and fixed-post payout.",
        rewardModel: "fixed",
        cpmInr: 0,
        fixedRewardInr: 250,
        poolInr: 500,
        minViews: 0,
        maxPerSubmissionInr: 250,
        maxPerCreatorInr: 500,
        minFollowers: 1000,
        platforms: ["instagram"],
        niches: ["Tech"],
        rulesMarkdown: "- Submit draft first",
        requiredTags: ["#ad"],
        requireDraftApproval: true,
      }),
    });
    assert.equal(fixedCampRes.status, 200, `Fixed campaign create failed: ${fixedCampRes.text}`);
    fixedCampId = fixedCampRes.json.campaign.id;

    const orgCreditFundRes = await apiJson("/api/payments/org-credit", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: brandCookie },
      body: JSON.stringify({ campaignId: fixedCampId, amountInr: 300 }),
    });
    assert.equal(orgCreditFundRes.status, 200, `Brand org credit funding failed: ${orgCreditFundRes.text}`);

    const joinFixedRes = await apiJson(`/api/campaigns/${fixedCampId}/join`, {
      method: "POST",
      headers: { Cookie: creatorCookie },
    });
    assert.equal(joinFixedRes.status, 200, `Creator join fixed campaign failed: ${joinFixedRes.text}`);

    // Step 1: Submit draft only (no live social URL required)
    const draftSubRes = await apiJson("/api/submissions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: creatorCookie },
      body: JSON.stringify({
        campaignId: fixedCampId,
        socialAccountId: igSoc.json.account.id,
        platform: "instagram",
        submissionType: "draft",
        draftVideoUrl: `https://drive.google.com/file/d/draft${suffix}`,
        title: "E2E Pre-Publish Draft",
        disclosureConfirmed: true,
      }),
    });
    assert.equal(draftSubRes.status, 200, `Draft submission failed: ${draftSubRes.text}`);
    assert.equal(draftSubRes.json.submission.status, "draft");
    assert.equal(draftSubRes.json.submission.draft_status, "pending_draft");
    const draftSubId = draftSubRes.json.submission.id;

    // Step 2: Brand approves draft
    const approveDraftRes = await apiJson(`/api/submissions/${draftSubId}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: brandCookie },
      body: JSON.stringify({ decision: "approved" }),
    });
    assert.equal(approveDraftRes.status, 200, `Approve draft failed: ${approveDraftRes.text}`);
    assert.equal(approveDraftRes.json.draftStatus, "draft_approved");

    // Step 3: Creator publishes live Reel URL -> Fixed ₹250 reward accrues automatically!
    const publishDraftRes = await apiJson(`/api/submissions/${draftSubId}/publish`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: creatorCookie },
      body: JSON.stringify({ postUrl: `https://www.instagram.com/reel/Cfixed${suffix}/` }),
    });
    assert.equal(publishDraftRes.status, 200, `Publish draft failed: ${publishDraftRes.text}`);

    const { data: fixedSubRow } = await admin
      .from("content_submissions")
      .select("status, accrued_minor")
      .eq("id", draftSubId)
      .single();
    assert.equal(fixedSubRow?.accrued_minor, 25000, `Expected ₹250 fixed accrual (25000 paise), got ${fixedSubRow?.accrued_minor}`);

    const finalLedgerCheck = await apiJson("/api/admin/ledger", { headers: { Cookie: adminCookie } });
    assert.equal(finalLedgerCheck.json?.reconciliation?.balanced, true, "Final ledger debits != credits!");

    const delReqRes = await apiJson("/api/profile/delete-request", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: creatorCookie },
      body: JSON.stringify({ action: "schedule" }),
    });
    assert.equal(delReqRes.status, 200, "Soft deletion scheduling failed");

    // 11. KYC verification request + Admin approval + +250 XP check
    const kycRes = await apiJson("/api/verification", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: creatorCookie },
      body: JSON.stringify({
        subjectType: "creator_kyc",
        legalName: "E2E Creator Legal",
        taxId: "ABCDE1234F",
        documentUrl: upJson.url,
      }),
    });
    assert.equal(kycRes.status, 200, `KYC submission failed: ${kycRes.text}`);
    assert(kycRes.json.request.tax_id_masked.endsWith("234F"), "Expected masked PAN ending in 234F");

    const kycApproveRes = await apiJson("/api/admin/ledger", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        action: "review_verification",
        requestId: kycRes.json.request.id,
        decision: "approved",
      }),
    });
    assert.equal(kycApproveRes.status, 200, `KYC approval failed: ${kycApproveRes.text}`);

    const { data: creatorProfCheck } = await admin
      .from("profiles")
      .select("kyc_status, xp_points")
      .eq("id", creatorId)
      .single();
    assert.equal(creatorProfCheck?.kyc_status, "verified", "Expected KYC verified status");
    assert((creatorProfCheck?.xp_points ?? 0) >= 250, "Expected XP awarded on approval & KYC");

    // 12. Support ticket creation + Admin resolution
    const ticketRes = await apiJson("/api/support", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: creatorCookie },
      body: JSON.stringify({
        category: "payout",
        subject: `E2E Payout Question ${suffix}`,
        message: "Checking support & dispute resolution end-to-end flow.",
      }),
    });
    assert.equal(ticketRes.status, 200, `Support ticket create failed: ${ticketRes.text}`);

    const replyRes = await apiJson("/api/admin/ledger", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        action: "reply_ticket",
        ticketId: ticketRes.json.ticket.id,
        status: "resolved",
        response: "Verified and resolved by automated E2E.",
      }),
    });
    assert.equal(replyRes.status, 200, `Support ticket reply failed: ${replyRes.text}`);

    // 13. Invite-only campaign blocks uninvited creator & allows invite code holder
    const invCampRes = await apiJson("/api/campaigns", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: brandCookie },
      body: JSON.stringify({
        title: `E2E Private ${suffix}`,
        description: "Invite-only campaign access check.",
        visibility: "invite_only",
        rewardModel: "cpm",
        cpmInr: 100,
        poolInr: 500,
        minViews: 1000,
        maxPerSubmissionInr: 500,
        maxPerCreatorInr: 500,
        minFollowers: 0,
        platforms: ["instagram"],
        niches: ["Tech"],
        rulesMarkdown: "- Invite only",
      }),
    });
    assert.equal(invCampRes.status, 200, `Invite-only create failed: ${invCampRes.text}`);
    const invCampId = invCampRes.json.campaign.id;
    const invCode = invCampRes.json.campaign.invite_code;
    assert(invCode?.startsWith("INV-"), "Expected generated INV- code");

    await admin.from("campaign_budgets").update({ funded_pool_minor: 50000, remaining_pool_minor: 50000 }).eq("campaign_id", invCampId);
    await admin.from("campaigns").update({ status: "active" }).eq("id", invCampId);

    const uninvJoinRes = await apiJson(`/api/campaigns/${invCampId}/join`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: creatorCookie },
      body: JSON.stringify({}),
    });
    assert.equal(uninvJoinRes.status, 403, "Expected 403 blocking uninvited join");

    const okInvJoinRes = await apiJson(`/api/campaigns/${invCampId}/join`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: creatorCookie },
      body: JSON.stringify({ inviteCode: invCode }),
    });
    assert.equal(okInvJoinRes.status, 200, `Expected 200 joining with valid invite code: ${okInvJoinRes.text}`);
    await admin.from("campaigns").delete().eq("id", invCampId);

    // 14. Execute due deletions RPC (should be safe no-op for newly scheduled)
    const runDelRes = await apiJson("/api/admin/ledger", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({ action: "run_deletions" }),
    });
    assert.equal(runDelRes.status, 200, "Admin run_deletions RPC failed");

    for (const p of [`/campaigns/${campaignSlug}`, "/my-campaigns", "/wallet", "/settings", "/brand", `/brand/campaigns/${campaignId}`, "/admin"]) {
      const cookie = p === "/admin" ? adminCookie : p.startsWith("/brand") ? brandCookie : creatorCookie;
      const pageRes = await fetch(`${BASE_URL}${p}`, { headers: { Cookie: cookie } });
      assert.equal(pageRes.status, 200, `Authenticated route ${p} returned ${pageRes.status}`);
    }

    console.log(
      `ALL 18 END-TO-END LIVE FLOWS PASSED (Live YT views=${syncYtRes.json.results[0].views}, IG proof verified=10000, ledger balanced=${ledgerCheck.json.reconciliation.totalDebitsMinor} paise)`
    );
  } finally {
    // Cleanup synthetic test records so Supabase stays spotless
    if (uploadedProofPath) {
      await admin.storage.from("velo-media").remove([uploadedProofPath]);
    }
    const ownerIds = [creatorId, brandId, adminId, orgId, campaignId, fixedCampId].filter(Boolean);
    if (ownerIds.length > 0) {
      const { data: wallets } = await admin
        .from("wallet_accounts")
        .select("id")
        .in("owner_id", ownerIds);
      const walletIds = (wallets ?? []).map((w) => w.id);
      if (walletIds.length > 0) {
        const { data: entries } = await admin
          .from("ledger_entries")
          .select("tx_id")
          .in("wallet_account_id", walletIds);
        const txIds = [...new Set((entries ?? []).map((e) => e.tx_id))];
        if (txIds.length > 0) {
          // Delete ALL entries belonging to these transactions (including platform revenue leg)
          await admin.from("ledger_entries").delete().in("tx_id", txIds);
          await admin.from("ledger_transactions").delete().in("id", txIds);
        }
        await admin.from("wallet_accounts").delete().in("id", walletIds);
      }
      // Re-sync platform revenue wallet balance cleanly from remaining ledger entries
      const { data: platWallet } = await admin
        .from("wallet_accounts")
        .select("id")
        .eq("owner_type", "platform")
        .maybeSingle();
      if (platWallet) {
        const { data: platEntries } = await admin
          .from("ledger_entries")
          .select("direction, amount_minor")
          .eq("wallet_account_id", platWallet.id);
        const bal = (platEntries ?? []).reduce(
          (sum, e) => sum + (e.direction === "credit" ? Number(e.amount_minor) : -Number(e.amount_minor)),
          0
        );
        await admin.from("wallet_accounts").update({ balance_minor: bal }).eq("id", platWallet.id);
      }
    }
    const testUserIds = [creatorId, brandId, adminId].filter(Boolean);
    if (testUserIds.length > 0) {
      await admin.from("withdrawal_requests").update({ settled_by: null }).in("settled_by", testUserIds);
      await admin.from("verification_requests").update({ reviewed_by: null }).in("reviewed_by", testUserIds);
      await admin.from("support_tickets").update({ resolved_by: null }).in("resolved_by", testUserIds);
      await admin.from("support_tickets").delete().in("user_id", testUserIds);
      await admin.from("verification_requests").delete().in("user_id", testUserIds);
      await admin.from("auth_events").delete().in("user_id", testUserIds);
      await admin.from("system_error_logs").delete().in("user_id", testUserIds);
      await admin.from("audit_logs").delete().in("actor_id", testUserIds);
      await admin.from("fraud_flags").delete().in("resolved_by", testUserIds);
      await admin.from("submission_appeals").delete().in("reviewed_by", testUserIds);
    }
    if (fixedCampId) await admin.from("payment_orders").delete().eq("campaign_id", fixedCampId);
    if (fixedCampId) await admin.from("campaigns").delete().eq("id", fixedCampId);
    if (campaignId) await admin.from("payment_orders").delete().eq("campaign_id", campaignId);
    if (campaignId) await admin.from("campaigns").delete().eq("id", campaignId);
    if (orgId) await admin.from("organizations").delete().eq("id", orgId);
    if (creatorId) await admin.auth.admin.deleteUser(creatorId);
    if (brandId) await admin.auth.admin.deleteUser(brandId);
    if (adminId) await admin.auth.admin.deleteUser(adminId);
    console.log("Cleaned up all E2E test users, storage proofs, campaigns, and ledger entries.");
  }
}

run().catch((err) => {
  console.error("E2E VERIFICATION FAILED:", err);
  process.exit(1);
});
