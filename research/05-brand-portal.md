# Brand & Advertiser Portal Audit (`promote.fun`)

## 1. Access Status & Current Reality
- **Audit Status:** **`Inaccessible / Not Implemented Self-Serve`** (`EV-016`).
- Inspecting the authenticated creator account confirmed there is **no role switcher**, **no `/brand` or `/advertiser` portal**, and **no self-serve campaign creation wizard** visible to logged-in users (`EV-016`).
- Every active and completed campaign inspected on the platform displays **`Created by: promote.fun`** (`EV-011`).

---

## 2. Observed Brand Acquisition & Onboarding Funnel
1. **Landing Page Copy (`EV-001`):** `"Brands set a budget and CPM; Promote turns it into organic reach."`
2. **Primary Brand CTA (`EV-016`):** Footer link **`Launch Your Own Campaign`** routes externally to **`https://cal.com/team/promote/discovery`** (*"Promote Discovery Call — 15 min — Book a discovery call with the Promote team."*).
3. **Contractual & Escrow Terms (`EV-017`, Terms of Service):**
   - **Pre-Funded Budget:** Brands pre-deposit campaign budgets held by Promote Media, Inc.
   - **Non-Refundable Deposits (Sec. 5.1):** *"All brand deposits are non-refundable."*
   - **Commercial IP License (Sec. 10):** Creators grant brands a worldwide, perpetual, royalty-free commercial license to repost, edit, remix, advertise, and distribute approved submissions.
   - **Content Moderation Rights (Sec. 7):** Brands/Promote can request removal or modification of non-compliant clips with a 24-hour creator compliance SLA.

---

## 3. Observable Campaign Configuration Schema (Inferred from Creator-Facing Pages)
Although the brand creation UI is internal/inaccessible, every campaign on `/campaigns/:slug` exposes the exact configuration fields Promote's internal team sets up for a brand (`EV-010`, `EV-011`, `EV-012`):

| Category | Fields Observed on Public/Creator Campaign Pages |
|---|---|
| **Identity & Metadata** | Title, slug, cover artwork (R2 presigned image), `Created by`, `Launch Date`, status (`Live` / `Ended`), niche labels (`Movie`, `Music`, `TV`, `Gaming`, `Content`, `Podcast`, `Memes`, `Edits`, `Fanpages`, `Sound`) |
| **Platform & Reach Rules** | Accepted Platforms (`TikTok`, `Instagram`, `YouTube`, `X`, `Facebook`), target audience tiers (`T1, T2`), target language, min account age, min follower count |
| **Financial Parameters** | Total Budget (`$2,660`–`$25,000` observed), `Rate per 1k views` (`$0.45`–`$4.00` observed), per-creator payout cap (`View cap info`) |
| **Creative Brief & Assets** | Overview description, external brand/audio URLs, required `@mentions`/tags, pinned comment rules, link-in-bio rules (+ post-campaign retention days), brand assets pack (`.zip`), guidelines (`.pdf`) |

---

## 4. Major Brand Gaps (Opportunities for Our Independent Platform)
Because Promote.fun currently operates brand onboarding manually via Cal.com calls:
1. **No Self-Serve Campaign Wizard:** Brands cannot launch, edit, pause, top-up, or duplicate campaigns on demand.
2. **No Self-Serve Moderation Queue:** Brands appear to rely on Promote staff to review submissions, or lack a live brand-side approve/reject/request-revision inbox.
3. **No Conversion / Attribution Analytics:** Brands see aggregate views (`34.7K` views, `$86.93` paid), not creator-specific link clicks, UTMs, landing-page conversions, or CAC/ROAS.
4. **No Pre-Publication Draft Approval:** Clippers post publicly first and submit links afterward; brands cannot review drafts before going live.
5. **No GST / Tax Invoicing or INR Funding:** Brands operating in India lack compliant GST tax invoices, INR/Razorpay payment flows, and transparent escrow ledgers (`EXT-008`).
6. **Non-Refundable Deposit Friction:** Strict non-refundable deposit policy (`EV-017`) deters cautious B2B/SaaS/D2C brands compared to milestone-locked or unused-budget credit/refund policies.
