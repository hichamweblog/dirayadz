# AGENTS.md — Diraya (منصة دِراية)

Authoritative engineering guide for AI coding agents working in this repository.
Product requirements are governed by `docs/PRD_v4.1.1_Diraya.md`; visual identity and brand copy are governed by [`docs/diraya-brand-kit-v7.html`](docs/diraya-brand-kit-v7.html). The implementation lives in the codebase design tokens and components.

---

## 1. Product Identity & Hard Domain Constraints

- **Product:** Diraya (`dirayadz.com`) — Arabic-first, mobile-first EdTech web app for **3AS Algerian Baccalaureate students** studying **Islamic Sciences (مادة العلوم الإسلامية)**.
- **Brand Kit v7 copy:** Hero «تعلّم كيف تُجيب، لا ماذا تحفظ فقط.» | Brand tagline «دِراية: من الحفظ إلى الإجابة المنهجية.» | Method tagline «افهم. احفظ. تدرب. أجب بمنهجية.»
- **NO Academic Streams/Branches:** The subject is identical across all Baccalaureate streams. Never add `stream_id`, `branch_id`, or any stream selector/filter to database tables, schemas, forms, exams, or UI.
- **No extra onboarding fields:** Auth is Google OAuth only. Never ask for stream, wilaya, or phone number at signup (shipping info is collected only during COD checkout).
- **Curriculum Scope:** 18 unit files covering 19 ministerial units (Ministerial Unit 13 is merged into Unit 12 — show this clearly in the index without splitting into two app units).
- **Access & Monetization:**
  - Units 01 & 02 are completely free for authenticated users.
  - Paid access is **Season Pass (اشتراك موسم البكالوريا)** — 2,000 DZD default (DB-managed), valid until **June 30** of the active season (NOT 365 days from purchase).
  - Accounts persist across seasons, but student progress and FSRS card states reset per season (`season_id`). Past seasons are archived, never deleted.
- **Single Source of Truth:** After initial ETL import, **Supabase PostgreSQL is the sole operational source of truth**. Original JSON/DOCX files are archive/import inputs only — never overwrite CMS edits from JSON files.
- **Religious Text Integrity:** Never fabricate, alter, or auto-normalize verified Qur'anic verses, Hadith, scholarly attributions, or diacritics. Preserve verified religious text exactly as stored.

---

## 2. Toolchain & Runtime Boundaries (CRITICAL)

Do not confuse the three runtime layers in this project:

1. **Package Manager:** `bun` (pinned via `devEngines` + `bun.lock`). Never switch to `npm`, `yarn`, or `pnpm`. Always commit `bun.lock`.
2. **Dev/Build/Test CLI:** `vite-plus` (`vp` pinned to `1.9.0`), running on Node.js for dev tools.
3. **Production Runtime:** **Cloudflare Workers (`workerd`)** via `@cloudflare/vite-plugin` and `wrangler`.
   - **NEVER** use Bun-specific runtime APIs (`Bun.file`, `Bun.serve`, `Bun.password`, etc.) in application code or Server Functions.
   - Use Web Standards APIs (e.g., `crypto.subtle` for HMAC-SHA256 / AES-GCM) or Workers-verified packages.

### Formatter & Linter Exception (Hardware Constraint)

- This workstation uses **Biome (`@biomejs/biome`)** for formatting and linting instead of `oxfmt`/`oxlint` (which trigger `SIGILL` on the host CPU).
- **DO NOT** run `vp check`, `vp fmt`, or `vp lint`.
- **DO NOT** re-add `fmt` or `lint` blocks (`oxlint`/`oxfmt`) to `vite.config.ts`.
- **DO NOT** modify `isTest` plugin isolation in `vite.config.ts` (Cloudflare Vite plugin must stay excluded during Vitest runs).

### Canonical Commands

- `vp dev` — Start local dev server (port 3000, Cloudflare Workers dev env).
- `vp build` — Build client + Workers SSR bundle.
- `vp test --run` — Run Vitest unit/integration tests via Vite+.
- `bun run typecheck` — Run `tsc --noEmit`.
- `bun run qa` — Full local gate (`biome check .` + `typecheck` + `vp test --run`). **Run this before finishing any task.**
- `bunx biome check --write .` — Auto-format and fix lint issues.
- `bun run cf-typegen` — Regenerate Cloudflare Worker binding types.
- `vp add -E <pkg>` — Install pinned runtime dependencies (`-D -E` for devDependencies).

### Generated Files (Never Edit Manually)

- `src/routeTree.gen.ts`
- `worker-configuration.d.ts`
- `dist/`, `.wrangler/`, `.vite-hooks/_/`

---

## 3. Clean Code, DRY & Anti-God-Component Rules

### Core Philosophy

- **Functional over Classes:** Prefer pure functions, small composable modules, and explicit typed objects over ES classes in TypeScript, services, and server helpers.
- **SOLID, KISS, Pragmatic DRY:**
  - Keep modules single-purpose and easy to read top-to-bottom.
  - Apply the **Rule of Three** for UI/helper abstractions: deduplicate domain rules, Zod schemas, and core primitives immediately, but avoid premature generic abstractions that couple unrelated features.
- **Strict TypeScript (`strict: true`):**
  - `.ts` and `.tsx` only — never create `.js`/`.jsx` application files.
  - **No `any`** (enforced as an error by Biome). Use `unknown` + Zod validation or narrow types explicitly.
  - Prefer `#/*` path imports (defined in `package.json` `imports`).
  - Always import Vitest APIs from `'vite-plus/test'`, not `'vitest'`.

### Anti-God-Component Policy (Strict)

Never build monolithic components that mix route data loading, business calculations, complex state machines, and large JSX trees.

- **Size & Scope Guardrail:** Treat **~150 lines of JSX/component code** or **more than 3–4 stateful concerns** as a split trigger.
- **3-Layer Feature Separation:**
  1. **Domain Logic (`*.ts`, pure functions):** Business rules, FSRS adapters, progress calculators, Zod schemas, formatters. Zero React imports — trivially unit-testable.
  2. **State & Data Hooks (`use*.ts`):** Encapsulate multi-step state, optimistic UI, and server function mutations.
  3. **UI Components (`*.tsx`):** Thin, composable presentation components receiving typed props. Split complex screens (e.g., Lesson Reader, CMS Editor, Practice Runner) into dedicated sub-components per section.
- **Route Files (`src/routes/**`) Must Stay Thin:** Route files handle routing config, loaders/guards, and top-level layout composition — delegate feature UI and logic to `src/features/<feature>/`.

### Actual Directory Structure

```text
src/
  routes/          # Thin TanStack Start route definitions & loaders (public, _app, admin, auth)
  features/        # Vertical slices: access, admin, auth, billing, dashboard, devices, landing, learning, legal, units
    <feature>/
      components/  # Small, focused UI components
      hooks/       # Feature-specific React hooks
      server/      # TanStack Start Server Functions (thin HTTP/auth/Zod boundaries)
      logic/       # Pure domain functions & Zod schemas (unit-tested)
  components/
    layout/        # AppNav, Brand, icons
    ui/            # Neo-Brutalist primitives (Button, Card, Badge, Alert, Sheet, Decorative)
  lib/             # Infrastructure: dates, env, errors, launch-readiness, support-links, fsrs/, security/, supabase/
  styles/          # tokens.css (Tailwind v4 @theme static design tokens)
supabase/
  migrations/      # Versioned SQL migrations (source of schema truth)
scripts/           # Standalone tooling (import-sot.ts, launch-check.ts)
```

---

## 4. Architecture, Security & Data Invariants

### Server Functions vs PostgreSQL Responsibilities

- **TypeScript Server Functions:** Validate inputs with **Zod**, authenticate via Supabase SSR (`getClaims()`), verify RBAC role / MFA (`aal2`) / device validity, run JS domain logic (like `ts-fsrs`), and format responses.
- **PostgreSQL Transactions / RPCs:** Own multi-table atomicity and invariants (voucher redemption, order approval + code generation, COD delivery confirmation + code activation, practice/exam attempt recording, atomic CMS saves/deletes/restores/publishing). Never implement `ts-fsrs` inside PL/pgSQL.

### Supabase SSR & Authentication

- Always use `@supabase/ssr` with PKCE and SSR cookies.
- Create a **fresh server client per request** — never share a cookie-bound client across requests.
- Never rely on route guards alone: verify JWT via `getClaims()` inside every protected Server Function.
- Client uses `sb_publishable_` only. Server uses `sb_secret_` **only** for explicitly authorized privileged operations — never casually bypass RLS on behalf of regular users.

### Security & Access Isolation (Non-Negotiable)

- **RLS enabled on every exposed table.** Students can never read another student's data or unpaid units (units > 02 without active Season Pass).
- **Zero Answer Leakage:** Separate answer keys, explanations, and model answers into server-protected tables. **Never** ship correct answers, explanations, or model answers in initial loader/API payloads before submission or the allowed reveal action. Never rely on hiding answers in React state/CSS.
- **Admin RBAC & MFA:** Store admin roles in DB tables (`admin_roles`: `owner`, `admin`, `order_manager`), never in `user_metadata`. Owner/admin require TOTP MFA; sensitive admin actions enforce `aal2` server-side via `private.has_aal2()` and log to `admin_audit_logs`. `order_manager` is scoped strictly to orders/payments/COD (`private.is_order_staff()`) — zero access to CMS, settings, content reports, or promo voucher batches.
- **`SECURITY DEFINER` Functions:** Must explicitly pin `SET search_path = ''` (or fixed safe schemas) and explicitly validate `auth.uid()` and required role.
- **Registered Devices (Max 4, NO FIFO):** Allow up to 4 registered devices per account. On a 5th device, prompt the user to manually choose an old device to remove — never silently evict the oldest device. Revoked devices must be blocked server-side on protected requests.
- **Idempotency & Concurrency:** Practice submission, FSRS review, voucher redemption, order approval, shipment creation, and shipment status updates must be idempotent (`idempotency_key` / unique constraints). CMS edits enforce optimistic concurrency (`expected_updated_at` -> `CONCURRENT_EDIT`).

---

## 5. Core Feature Invariants

- **Navigation:** 4 main destinations: `اليوم` (`/today`), `الوحدات` (`/units`, plus unified question bank `/units?bank=true`), `المراجعة` (`/review`), `حسابي` (`/account`, `/account/subscription`, `/account/devices`). Unit screen defaults to `?tab=overview` (`UnitPath`) plus 4 unit tabs: `الدرس`, `المراجعة`, `التدريب`, `الامتحان`.
- **Free Learning & Honest Progress:** Users may navigate any accessible unit/tab freely without forced locking. Track last visited position and suggest next step. Keep progress indicators separate (**القراءة**, **التدريب**, **الذاكرة**, **الامتحان**) — never equate reading completion with mastery.
- **FSRS (`ts-fsrs`):**
  - Calculate schedules on the server only; persist per `(user_id, season_id, card_id)` plus an append-only `fsrs_review_logs` table.
  - System decides daily new card count (no manual numeric daily goal picker for students).
  - Store `fsrs_model_version`. Store all timestamps in **UTC**; compute student day boundaries in **`Africa/Algiers`**.
  - Arabic rating labels: `نسيتها`, `صعبة`, `جيدة`, `سهلة`.
- **Practice & Exam:**
  - Practice: one question at a time; immediate correction and explanation for **both** correct and incorrect answers.
  - Open exam questions: student writes/confirms attempt first → clicks «كشف الإجابة النموذجية» → self-rates (`أجبت بدقة`, `إجابتي ناقصة`, `أحتاج إلى مراجعة`). No numeric grading rubric in v1.
- **Payments & Unified Voucher Engine:**
  - Code format: `DRY-XXXX-XXXX-XXXX` (unambiguous alphanumeric).
  - Never store plaintext vouchers: store `code_hash` (`HMAC-SHA256`, separate secret) + `code_encrypted` (`AES-GCM` with key version for rotation) only when redisplay/printing is required.
  - States: `available`, `reserved`, `active`, `redeemed`, `revoked`. One active Season Pass per user per season (enforced atomically in PostgreSQL). Track `purchased_by` and `redeemed_by` separately to support gifting.
  - **CCP / BaridiMob:** Private Supabase Storage bucket (`payment-receipts`, short-lived 120s signed URLs for admin). Enforce `receipt_sha256` and `transaction_ref_norm` anti-fraud uniqueness; manual bank-statement reconciliation → approval generates code atomically → student gets direct «تفعيل اشتراكي» button (plus optional copy-to-gift).
  - **Yalidine COD (v1):** Reserved printed card code is NOT redeemable until manual admin action «تأكيد التسليم وتفعيل الكود» transitions shipment to `delivered` and code `reserved → active` atomically with audit log. Returns execute «تأكيد الإرجاع وإبطال الكود» (`revoked`). Do not build Yalidine API/Webhook integration in v1.
- **CMS (Full v1):** All content types editable from `/admin` WYSIWYG editor (no JSON editing) backed by 9 atomic `cms_*` PostgreSQL RPCs. Saving updates live content immediately, preserves unedited metadata columns, enforces optimistic concurrency (`CONCURRENT_EDIT` via `expected_updated_at`), and writes a restorable snapshot to `content_revisions` (including composite practice/exam delete snapshots; restoring creates a new revision, never erases history). Soft-delete (`is_deleted`) any item referenced by student attempts. Unified error report button captures `unit_id`, active tab, and `item_id` with a direct link to CMS.

---

## 6. UI, Arabic RTL & Accessibility Standards (Flat Neo-Brutalism)

- **RTL Arabic-First:** `<html lang="ar" dir="rtl">`. Wrap emails, codes, and Latin strings in `<bdi>`. Use Western digits (`0–9`) in UI while keeping verified script in religious texts.
- **Light Mode Only in v1.** No dark mode toggle. No watermarks inside the learning UI.
- **Design Language (Neo-Brutalism / نيو-بروتاليست مسطّح):**
  - Visual and brand-copy authority: [`docs/diraya-brand-kit-v7.html`](docs/diraya-brand-kit-v7.html). Implementation source: `src/styles/tokens.css`, `src/styles.css`, `src/components/ui/{primitives.tsx,Sheet.tsx,Decorative.tsx}`, and `src/components/layout/{AppNav.tsx,Brand.tsx}`.
  - Flat Neo-Brutalist aesthetic: 2px ink borders (`#122D52`) on cards, buttons, inputs, dialogs (`<dialog>`), and segmented tabs; hard offset shadows without blur (`3px`/`4px`/`6px`); tactile raised-press interaction (`hover:-translate-x-0.5 hover:-translate-y-0.5`, flush press `active:shadow-none`); inline geometric SVG accents only (`DotGrid`, `CornerFrame`, `StepBars` — no gradients, no photos, no faces).
  - Applies across landing, legal, and student app; `.admin-workspace` reuses the same tokens with flat `.study-panel` (`box-shadow: none`) and 1px `#C9D3E4` row dividers.
- **Design Tokens (`src/styles/tokens.css` `@theme static`):**
  - Canvas `#FBF7EE` (`--color-canvas`) | Surface `#FFFFFF` (`--color-surface`) | Soft Surface `#EAF0FF` (`--color-surface-soft`) | Tint `#F5EFE2` (`--color-surface-tint`) | Primary `#2F55E0` (`--color-on-primary: #FFFFFF`; hover `#2446C9`, press `#1B369E`) | Link `#2446C9` | Text `#122D52` | Muted `#52647F` | Secondary `#006575` | Secondary Soft `#E8F7F6` | Accent Cyan `#39D5DC` (**MUST pair with `#122D52` text — `text-muted` fails contrast**) | Accent Yellow `#FFD34D` (**MUST pair with `#122D52` text — `text-muted` fails contrast**) | Control Border `#122D52` (2px) | Border `#122D52` (2px) | Soft Border `#C9D3E4` (1px dividers).
  - Shadows: `--shadow-hard-sm` `3px 3px 0 #122D52`, `--shadow-hard` `4px 4px 0 #122D52`, `--shadow-hard-lg` `6px 6px 0 #122D52`; focus ring `--focus-ring: 3px solid #122D52` with surface halo.
  - Status (always combine color + `StatusIcon` + text): Success `#137A50`/`#EAF7F0`, Error `#B82F3D`/`#FFF1F2`, Warning `#775400`/`#FFF8DC`.
- **Typography & Font Loading:**
  - Headings: `Tajawal` (700/800) | UI/Buttons: `Readex Pro` (400/500/600) | Lesson/Question body: `Readex Pro` 20px/500 | Helper text: `Readex Pro` 16px/500.
  - Load `Tajawal`/`Readex Pro` via `preconnect` + `<link>` in `src/routes/__root.tsx` — **never** use render-blocking `@import url(...)` inside `src/styles.css`.
  - Qur'an: `Amiri Quran` 30–34px, line-height `2.4` (always include surah + ayah) | Hadith: `Amiri` 26–28px, line-height `2.1`. Load `Amiri`/`Amiri Quran` on demand via `ScriptFont` in `BookSegments.tsx`.
  - **Never** use 12–14px for paragraphs, questions, or errors. **Never** apply `letter-spacing` or faux italics to Arabic text.
- **Mobile-First & WCAG 2.2 AA:**
  - Must work cleanly from `320px` width upward (`320px`, `390px`, 200% zoom reflow `640px`, `1366px`) with zero horizontal scroll; never disable zoom.
  - Include accessible skip links (`.skip-link` -> `#main-content`), explicit `width`/`height` attributes on images (`Brand`), and explicit contrast >= 4.5:1 on all surfaces.
  - Touch targets ≥ `48×48px` (including header `Brand` anchor and inline CMS buttons); primary button height `52px`; clickable question option row ≥ `56px`.
  - Max lesson reader width `720px`; max app container `1248px`; 4px spacing scale; `8px` radius (buttons/inputs), `12px` (cards). Respect `prefers-reduced-motion`.

---

## 7. PWA & Caching Rules (Online-First)

- Diraya is **Online-First** (caching optimizes speed, never promises full offline learning).
- `public/sw.js` (`diraya-v4`) caches versioned static assets (`/assets/*`, `/icons/*`, `/manifest.webmanifest`) only; `public/_headers` disables edge caching on `/sw.js` and `/manifest.webmanifest`.
- **NEVER** cache auth responses, personal user data, payment receipts, answer keys, or paid content in the Service Worker cache or Cloudflare Shared Cache. Navigation fallback serves a lightweight Arabic offline notice preserving open tab drafts.
- On network failure, show a clear state and preserve unsent input safely in session without faking success.

---

## 8. Agent Execution Checklist

Before reporting a task complete:

1. Keep changes narrowly scoped to the requested step; avoid drive-by refactors.
2. Verify no God components, no `any`, no hardcoded secrets, and no answer leakage to the client.
3. Run `bun run qa` and ensure zero Biome, TypeScript, or Vitest errors.
4. Run `bun run launch:check` and `vp build` if routes, Vite config, env settings, server entries, or dependencies changed.
5. Never deploy to production (`supabase db push` / `bun run deploy`) without explicit owner authorization, and never skip `.vite-hooks/pre-commit` (`--no-verify` is forbidden).
