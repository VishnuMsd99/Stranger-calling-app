---
trigger: always_on
description: Permanent development standards, automatic skill routing, verification workflow, and deployment guardrails for the Webtooliner Dating & Calling platform.
---

# Webtooliner Project Development Rules

These rules apply permanently across every session and task in this repository.

## 1. Automatic Skill Identification & Activation

Before planning or editing code, identify every relevant category below and read each corresponding `SKILL.md` first:

| Domain | Installed Skills to Activate | Notes / Scope |
| :--- | :--- | :--- |
| **Audio & Video Calling** | `webtooliner-call-flow` (`.agents/skills/webtooliner-call-flow/SKILL.md`) | Mandatory for matching, chat, mic permissions, voice, two-party video consent, Socket.IO/LiveKit recovery, and call controls. |
| **Payments, Coins & Host Earnings** | `webtooliner-billing` (`.agents/skills/webtooliner-billing/SKILL.md`) | Mandatory for INR quotes, per-second coin charging, Razorpay / Google Play billing, host earnings, TDS/GST, receipts, refunds, and UPI payouts. |
| **Security, Moderation & Privacy** | `webtooliner-privacy` (`.agents/skills/webtooliner-privacy/SKILL.md`) | Mandatory for anonymous handles/aliases, 18+ gating, host KYC data, report/block logic, push notification previews, admin PII boundaries, and account deletion. |
| **Website Development (Next.js / React)** | `vercel-react-best-practices`, `web-design-guidelines` | Apply on `apps/web/src/**` data fetching, bundle size, hooks, rendering performance, and web interface accessibility. |
| **UI / UX Improvements** | `frontend-design`, `web-design-guidelines`, `flutter-build-responsive-layout`, `flutter-fix-layout-issues` | Use `frontend-design` + `web-design-guidelines` for `apps/web`; use Flutter layout/a11y skills (`flutter_a11y_agent`) for mobile client UI. |
| **Mobile App Development (Flutter / Dart)** | `flutter-apply-architecture-best-practices`, `flutter-setup-declarative-routing`, `flutter-setup-localization`, `flutter-use-http-package`, `flutter-build-responsive-layout`, `flutter-fix-layout-issues`, `flutter-implement-json-serialization`, `flutter-add-widget-preview`, `dart-*` | Apply when creating or editing Flutter/Dart mobile code. Keep shared API contracts compatible with `apps/api`. |
| **Automated Testing** | `webtooliner-call-flow`, `webtooliner-billing`, `webtooliner-privacy`, `flutter-add-widget-test`, `flutter-add-integration-test`, `dart-add-unit-test`, `dart-generate-test-mocks`, `dart-collect-coverage` | Run `apps/api` tests (`apps/api/tests/`) for TypeScript changes; use synthetic A/B participants for call/billing/privacy flows; use Flutter/Dart test skills for mobile code. |
| **Bug Fixing & Systematic Debugging** | `dart-fix-runtime-errors`, `dart-run-static-analysis`, `flutter-fix-layout-issues`, `webtooliner-call-flow`, `webtooliner-billing` | Always trace state end-to-end and locate the root cause before editing. Note: no standalone Node/TypeScript debugging skill is installed; inspect server routes, schemas, and client state directly. |
| **Performance Optimisation** | `vercel-react-best-practices` | Optimize Next.js re-renders, bundles, and waterfalled fetches. Note: no standalone SQL/LiveKit profiling skill is installed; check DB indexes and interval queries manually. |
| **Database Management** | *(Manual verification required — no dedicated DB skill installed)* | Maintain strict parity between `apps/api/src/db/schema.sql` (PostgreSQL) and `apps/api/src/db/sqlite-schema.sql` (SQLite). Avoid dialect-specific SQL (e.g., use JS bounds instead of SQLite `MAX(a, b)`). |

## 2. Mandatory Development Workflow

For every development task:

1. **Identify and activate skills first:** Read all applicable `SKILL.md` files before modifying code.
2. **Understand existing code before changing it:** Read target routes (`apps/api/src/**`), DB schemas (`apps/api/src/db/**`), services, and components (`apps/web/src/**`) before editing. Never edit from assumptions.
3. **Preserve working functionality:** Keep existing API shapes, Socket.IO events, database columns, caller/host billing rules, and safety controls backward-compatible unless an intentional breaking change is requested. Do not rebuild the existing project from scratch.
4. **Root-cause debugging:** Reproduce or trace the exact failing state transition, type mismatch, or SQL/socket bug before applying a minimal, targeted fix.
5. **Test every modification:** Run relevant checks after final edits (unit/API tests, TypeScript checks, static analysis, unused-import checks, or synthetic two-user verification). If local dependencies (`node_modules`) are unavailable, report the exact verification gap explicitly instead of guessing pass status.
6. **Check regressions & compatibility:**
   - Verify changes across **both** Male Caller and Female Host roles, desktop and mobile viewports, and **both** PostgreSQL (`schema.sql`) and SQLite (`sqlite-schema.sql`).
   - Protect `phone`, OTP hashes, UPI/PAN details, and private logs from leaking into peer payloads or public endpoints.
   - Keep financial amounts in integer paise on the server and verify GST/TDS/coin math stays exact.
7. **Never declare completion without verification:** Report only directly observed test runs, file paths, symbol names, and command outputs.
8. **Report gaps transparently:** Flag any missing skills, missing dependencies, untested payment/media providers, or unresolved edge cases upfront.

## 3. Deployment & Repository Guardrails

- **Do NOT deploy without explicit user approval:** Never run production deployments, Hostinger/VPS scripts, `git push` to deployment branches, or live service restarts unless the user explicitly asks to deploy or push in the current request.
- **No destructive rebuilds:** Never recreate the repository or wipe existing databases/configurations (`apps/api`, `apps/web`, `infra`) when adding features or fixing bugs.
