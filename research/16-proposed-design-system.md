# Proposed Design System — Apple-Inspired Consumer & Marketing Intelligence Experience

## 1. Design Philosophy
Our platform rejects generic cyberpunk/crypto-neon templates and cluttered developer consoles. It pairs **Apple/macOS/iOS clarity** with **Linear precision**, **Stripe financial trust**, and **Airbnb discovery warmth**:
- **Creator Marketplace:** Feels like an editorial consumer discovery app (clean media cards, effortless filtering, instant clarity).
- **Brand Portal:** Feels like a calm, authoritative marketing intelligence suite (clean KPI bands, transparent spend vs. outcome charts, swift moderation inbox).
- **Admin Operations:** Prioritizes speed, tabular precision, keyboard navigation, and unmistakable risk/financial state cues.

---

## 2. Color Foundation (Light-First with Adaptive Dark Mode)

| Token Role | Light Mode | Dark Mode | Usage Rule |
|---|---|---|---|
| **Canvas Background** | `#F5F5F7` | `#0A0A0A` | Primary page canvas |
| **Elevated Surface** | `#FFFFFF` | `#1C1C1E` | Cards, tables, sheets, modals |
| **Subtle Surface / Hover** | `#F0F0F3` | `#2C2C2E` | Segmented control tracks, secondary fills |
| **Hairline Border** | `rgba(0,0,0,0.08)` | `rgba(255,255,255,0.10)` | Crisp 1px structural separation |
| **Primary Text** | `#1D1D1F` | `#F5F5F7` | Headings, primary data, tabular figures |
| **Secondary Text** | `#6E6E73` | `#A1A1A6` | Labels, helper text, metadata |
| **Primary Brand Accent** | `#0071E3` | `#0A84FF` | Primary CTAs, active rings, links |
| **Positive / Settled** | `#16A34A` (subtle bg `#ECFDF5`) | `#30D158` | Approved clips, available payouts, positive trend |
| **Warning / Pending** | `#D97706` (subtle bg `#FFFBEB`) | `#FF9F0A` | Pending review, holding window, low budget |
| **Danger / Rejected** | `#DC2626` (subtle bg `#FEF2F2`) | `#FF453A` | Denied clips, fraud hold, failed payouts |

> **Strict Restraint Rule:** Status colors (green/amber/red) are reserved exclusively for genuine financial/moderation states—never decorative badges.

---

## 3. Typography & Numeric Precision
- **Font Stack:** `-apple-system, BlinkMacSystemFont, "Inter", sans-serif`
- **Tabular Numerals (`font-variant-numeric: tabular-nums`):** Mandatory on every currency balance, CPM rate, view counter, table column, and countdown timer so figures align vertically and never jitter during updates.
- **Hierarchy:** Tight-tracked editorial headings (`-0.02em`), crisp `14px`/`15px` body copy (`1.5` line height), and `12px` uppercase-or-medium metadata labels.

---

## 4. Layout, Components & Motion Rules
- **Selective Translucency:** Apply `backdrop-filter: blur(16px)` with translucent fills *only* on sticky navigation bars, floating filter bars, modal overlays, and campaign card pills—never on data tables or forms.
- **Appropriate Surface Selection:**
  - *Bento & Media Cards:* Creator Home overview and Campaign Marketplace discovery.
  - *Dense Clean Tables:* Wallet transactions, payout reconciliations, Admin moderation queues, and Brand clip review tables.
  - *Slide-Over Sheets & Command Palette (`⌘K`):* Fast campaign switching, clip preview/moderation without losing scroll position, and payout detail inspection.
- **Restrained Spring Motion:** Subtle `150ms–220ms` ease-out / spring transitions on tab switches, segmented controls, and drawers; strictly honor `prefers-reduced-motion: reduce`.
- **No Dead-End States:** Always pair empty states with next actions, skeleton loaders matching exact card geometry, and unlocked `Withdraw` / `Campaign Rules` previews so users always understand eligibility before acting.
