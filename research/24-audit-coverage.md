# Audit Coverage Report

## 1. Quantitative Route Coverage

$$\text{Discovered Route Coverage} = \frac{\text{Fully Inspected Routes}}{\text{Discovered Routes}} \times 100 = \frac{14}{20} \times 100 = 70.0\%$$

*(Clarification: This percentage measures inspection depth across routes **discovered** during our pre-authentication and authenticated creator sessions. It does **not** prove that every hidden, internal, or brand/admin route on `promote.fun` was discovered. Including partially inspected routes yields `18 / 20 = 90.0%`.)*

### Route Breakdown by Access Status

| Status | Count | Routes |
|---|---:|---|
| **Fully Inspected** | **14** | `/` (Unauth & Auth), `/users`, `/:username` (`/king`), `/leaderboard`, `/campaigns` (Auth), `/account-settings/general`, `/account-settings/security`, `/account-settings/preferences`, `/account-settings/connected-accounts`, `/blogs`, `/blogs/:slug`, `/terms-of-service`, `/privacy-policy`, `cal.com/team/promote/discovery` *(external)* |
| **Partially Inspected** | **4** | `/campaigns/:slug` (`Overview` & `Leaderboard` full; `Rules` locked until join + post-join submission modal gated), `/my-campaigns` (all filters/KPIs inspected; empty joined-campaign state), `/wallet` (all balance cards & empty tables inspected; `Withdraw` modal disabled at `$0.00`), `https://dashboard.promote.fun/` (legacy login screen only) |
| **Unavailable / Inaccessible** | **2** | `/referrals` (bundle chunks observed, live route falls through to `/:username`), Self-Serve Brand Portal (no creator-accessible UI exists) |

---

## 2. Deliverable & Metric Summary

| Metric | Count | Reference |
|---|---:|---|
| Total Discovered Routes | 20 | `02-platform-sitemap.md` |
| Fully Inspected Routes | 14 | `02-platform-sitemap.md` |
| Partially Inspected Routes | 4 | `02-platform-sitemap.md` |
| Inaccessible / Unavailable Routes | 2 | `02-platform-sitemap.md` |
| Discovered Modals / Dialogs | 9 | `02-platform-sitemap.md` |
| Total Identified Features | 44 | `06-master-feature-inventory.md` |
| P0 (Essential) Features | 19 | `06-master-feature-inventory.md` |
| P1 (Important) Features | 10 | `06-master-feature-inventory.md` |
| P2 (Enhancement) Features | 12 | `06-master-feature-inventory.md` |
| P3 (Future Opportunity) Features | 3 | `06-master-feature-inventory.md` |
| Total Documented Business Rules | 22 | `09-business-rules.md` |
| Unresolved / Unknown Promote.fun Rules | 7 | `09-business-rules.md` |
| Identified UX Weaknesses | 14 | `15-ui-ux-audit.md` |
| Proposed Differentiating Features | 14 | `07-feature-parity-analysis.md`, `14-competitor-research.md` |
| Recorded Evidence Entries | 30 (`EV-001`–`EV-030`) + 10 (`EXT-001`–`EXT-010`) | `23-evidence-register.md` |

---

## 3. Explicit Research Limitations
1. **Strict Read-Only Boundary:** Because joining a campaign, linking a social handle, submitting a video, or withdrawing funds modifies live platform state, the unlocked `Rules` tab (`EV-012`), the in-campaign `Submit Video` modal (`EV-028`), populated submission/analytics rows, and the `Withdraw` modal (`EV-029`, disabled at `$0.00`) could not be inspected.
2. **No Brand / Admin Access:** No self-serve brand or admin portal is accessible from a creator account (`EV-016`). All Brand and Admin requirements are derived from creator-facing campaign schemas, ToS, competitor benchmarks, and domain engineering.
3. **Internal Backend Opacity:** Exact database schema, internal Convex functions, view-polling cadence, fraud thresholds, and platform take-rate percentages are server-side and cannot be observed externally without unauthorized inspection.
4. **No Live Financial Execution:** No real deposits, view accruals, or Solana USDC withdrawals were executed.
