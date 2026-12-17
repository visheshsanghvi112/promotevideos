# Observable Technology Stack & Network Analysis (`promote.fun`)

> All findings are strictly derived from legitimate DOM, asset, header, and normal navigation metadata (`EV-027`). Zero source code, cookies, tokens, or restricted endpoints were accessed.

## 1. Observable Stack Classification

| Layer | Technology Identified | Evidence Signal | Classification |
|---|---|---|---|
| **Hosting & Edge CDN** | **Vercel** | HTTP response headers `server: Vercel`, `x-vercel-cache: HIT`, `x-vercel-id`, `strict-transport-security: max-age=63072000` | **Confirmed** |
| **Frontend Framework & Bundler** | **React + Vite (SPA)** | `<div id="root">`, `/assets/index-*.js` entry bundle, modulepreload chunk graph | **Confirmed** |
| **Client-Side Routing** | **TanStack Router** | DOM comment `title managed by TanStack Router HeadContent`; `useRouter`, `useNavigate`, `Match` chunks | **Confirmed** |
| **Server State / Caching** | **TanStack Query** | `useInfiniteQuery` chunk symbols | **Confirmed** |
| **UI Primitives & Styling** | **Base UI (`@base-ui/react`) + Tailwind CSS** | Chunk symbols (`DialogTitle`, `ToolbarRootContext`, `useLabelableId`, `CompositeList`, `FieldItemContext`, `useRender`), `.dark` theme class | **Confirmed** |
| **Schema Validation & Motion** | **Zod + Motion / Framer Motion** | Chunk references (`Zod`, `AnimatePresence`) | **Confirmed** |
| **Typography & Graphics** | **Space Grotesk (self-hosted woff2) + Rive (`@rive-app/webgl2@2.37.1`) + Iconify/Unisvg** | Network requests to `unpkg.com/@rive-app/webgl2@2.37.1/rive.wasm`, `api.iconify.design`, `api.unisvg.com` | **Confirmed** |
| **Authentication** | **Clerk** | `https://clerk.promote.fun/npm/@clerk/clerk-js@5.128.3/dist/clerk.browser.js`, `/v1/environment`, `/v1/client`, Google OAuth at `/v1/oauth_callback` | **Confirmed** |
| **Backend / Realtime DB** | **Convex** | Clerk exchanges session tokens via `POST https://clerk.promote.fun/v1/client/sessions/.../tokens/convex`; dynamic campaign IDs follow Convex's 32-char lowercase base32-like pattern (`jx70nmrm47r2nt4xvxxcfc20398m4myb`) | **Confirmed** (JWT target) / **Strongly Inferred** (full backend) |
| **Media & Asset Storage** | **Cloudflare R2** | Campaign covers & avatars served from `promote-prod.<account>.r2.cloudflarestorage.com` with S3 `AWS4-HMAC-SHA256` presigned URLs | **Confirmed** |
| **Blog CMS** | **Sanity CMS** | `/blogs` images loaded from `cdn.sanity.io/images/wtxf30mv/production/...` | **Confirmed** |
| **Analytics & Product Telemetry** | **Google Analytics (`G-JBV5YBZ6RH`) + PostHog Proxy (`/ingest/e/`)** | Consent-mode ping to GA; `/ingest/e/` and `/ingest/flags/?v=2` requests (returning HTTP `405` on unaccepted/blocked calls) | **Confirmed** (GA) / **Strongly Inferred** (PostHog proxy) |
| **Payout Rail** | **Solana USDC** | Tutorial (`EV-003`) and `/wallet` (`Solana Withdrawals`, `EV-023`) | **Confirmed** (rail) / **Unknown** (custody/signing provider) |
| **View Scraping / Social Sync Infra** | Unknown | Server-side workers (not visible in browser) | **Unknown** |

---

## 2. Observable Network & Data Architecture Patterns
- **Real-Time Subscriptions over WebSocket (Inferred via Convex):** No traditional `/api/campaigns` or `/graphql` REST payloads appear during campaign filtering or live community feed updates, indicating real-time query/subscription transport via Convex alongside Clerk JWT exchange (`EV-027`).
- **Media Delivery:** Presigned R2 GET URLs ensure private/bucket-protected objects load directly from edge without proxying through app compute.
- **Observed Telemetry Bug:** Every page transition attempts `/ingest/e/` and `/ingest/flags/?v=2` which log HTTP `405 Method Not Allowed` console errors (`EV-027`), likely a misconfigured Vercel rewrite or disabled proxy route.
- **Architectural Implication for Our Platform:** Promote.fun's SPA + Convex + Clerk + R2 stack optimizes for rapid MVP speed and live tickers, **not** relational financial integrity. For a multi-currency marketplace handling INR escrow, Razorpay webhooks, GST invoicing, and double-entry ledgers, **PostgreSQL ACID transactions** provide dramatically stronger financial guarantees than document/BaaS stores.
