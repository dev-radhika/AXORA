# AXORA Build Progress

Last updated: 29 Nov 2026

## Done
- **Sprint 0 — Foundation (`T0.3–T0.7`, `T0.11`, `T3.1`)**:
  - Documentation saved in `docs/` with `README.md` at root; exact `architecture.md` §2 layout (`frontend/`, `backend/`, `backend/matcher/`, `docs/`, `.github/workflows/`, `docker-compose.yml`).
  - Root npm workspaces, `.env.example` files, `.gitignore`, `.nvmrc`, `eslint.config.js`, CI workflow, `docker-compose.yml`.
  - Backend pipeline (`env.js`, `errors.js`, `logger.js` with redaction, Helmet CSP, CORS allow-list, rate limits with `Retry-After`, Zod `.strict()` validation, `/health`, `/ready`, `/meta`, Socket.IO server with live JWT/session handshake verification).
  - All 18 Mongoose models and indexes with `strict: 'throw'` and `withTransaction()` helper.
  - Matcher skeleton in `backend/matcher/` (`GET /health` + `X-Matcher-Key`).
  - Frontend design system tokens (`design.md` greyscale + error-red), IBM Plex Sans, Lucide icons, base components, responsive `AppShell`, `Sidebar`, `BottomNav`.
- **Sprint 1 — Authentication, Continue with Google & Consent (`AUTH-1` to `AUTH-7`, `PRV-1`)**:
  - Argon2id password hashing (19 MiB, t=2, p=1), HS256 short-lived access JWTs, opaque SHA-256 hashed refresh tokens in `HttpOnly; SameSite=Strict; Path=/api/v1/auth` cookies with conditional rotation and full-family reuse revocation.
  - CSRF enforcement (`Origin` allow-list + `X-Requested-With: axora`) on refresh, logout, and Google complete/link/unlink.
  - Atomic daily email budget (`MailCounter`) capping verification emails at 70% of `MAIL_DAILY_LIMIT` while reserving 30% for password resets; registration succeeds even if mail fails or budget is exhausted.
  - Account lockout after 5 consecutive login failures; identical `401 INVALID_CREDENTIALS` for unknown, wrong password, locked, and Google-only accounts; `403 ACCOUNT_SUSPENDED` only after correct password; immediate token & Socket.IO rejection on suspension and `POST /auth/logout-all`.
  - Server-side Google OAuth 2.0 Authorization Code + PKCE (S256) + OpenID Connect (`google-auth-library`), `state`, `nonce`, encrypted `A256GCM` JWE `axora_oauth` & `axora_signup` cookies, 18+ and policy completion screen, safe account handling (never silently link verified accounts; authoritative Gmail/`hd` deletes unverified account; password reset on unverified account verifies and clears pre-verification profile data), link & unlink with password (`409 PASSWORD_NOT_SET` for Google-only accounts). Client secret strictly server-side; zero `VITE_GOOGLE_CLIENT_ID` or Firebase/client Google SDK.
  - Consent version gate (`403 CONSENT_REQUIRED`) exempting `/me`, `/me/consents`, and `/auth/logout-all`, plus public draft legal pages (`/terms`, `/privacy`, `/contact`) clearly marked **DRAFT — pending qualified legal review**.
  - Frontend auth & recovery screens (`/login`, `/register`, `/check-email`, `/verify-email` button-triggered POST, `/auth/callback`, `/auth/google/complete`, `/forgot-password`, `/reset-password`), `AuthProvider` with Web Locks API + `BroadcastChannel` multi-tab refresh coordination, `ProtectedRoute`, `ConsentGateModal`.
- **Sprint 2 — Skills Catalogue, Profiles, Onboarding, Public Profile & Block (`PRO-1` to `PRO-5`, `SAF-2`)**:
  - ~155 normalised skills with non-colliding aliases (distinct `C`, `C++`, `C#`, `.NET`, `Node.js`, plus empty-alias skills) and idempotent `npm run db:seed-skills` script (`backend/scripts/seed-skills.js`).
  - `GET /api/v1/skills` (Auth access) and `POST /api/v1/reports` supporting `skill_request` for unverified Auth users.
  - `GET/PUT /api/v1/me/profile`, `GET/PATCH /api/v1/me`, `GET /api/v1/users/:userId`, `GET /api/v1/users/:userId/reviews`: strict Zod validation, single-function `recomputeMatchEligibility()`, completeness gate (`>=3` skills, `>=1` interest, `experienceLevel`, `hoursPerWeek`), visibility & availability toggles, public profile field stripping, 404 for deleted or blocked pairs.
  - Bidirectional `isBlocked()` helper, transactional `PUT/DELETE /api/v1/users/:userId/block` (cancelling pending requests/invites while keeping active shared projects, incrementing `accessVersion` on both users), and `GET /api/v1/me/blocks`.
  - Frontend `SkillSelect` combobox (keyboard support + missing skill request), `ProfileChecklist`, 5-step `OnboardingPage` (`/onboarding`), `EditProfilePage` (`/profile/edit`), `PublicProfilePage` (`/users/:userId`), and `SettingsPage` (`/settings`).
- **Automated Tests Verified**:
  - Backend: 7 files, 43/43 tests passing (`config`, `logger`, `health`, `models`, `auth`, `google-oauth`, `profile-skills-block`).
  - Frontend: 2 files, 17/17 tests passing (`foundation`, `auth-profile`).

## Not Done
- **Live external integration tests (awaiting secrets)**: Live MongoDB Atlas connection/transaction test, live `npm run db:seed-skills` against Atlas, and live end-to-end Google OAuth callback against Google (automated Google OAuth tests pass with test-only mock adapter).
- **Python Matcher runtime tests**: Python `pip`/`flask`/`scikit-learn`/`pytest` are not installed in this Node container; matcher remains organized in `backend/matcher/` for separate hosting.
- **Sprint 3–4 (Projects & Matching)**: `PRJ-1` to `PRJ-5`, `MAT-1` to `MAT-5`, full Python matcher ranking routes + basic fallback, `AC-PRO-3.3` join-request incomplete-profile gate (`422 PROFILE_INCOMPLETE`), synthetic demo seed script.
- **Sprint 5–7 (Team, Tasks, Chat, Reviews, Safety, Admin, Privacy)**: `TEAM-1` to `TEAM-4`, `TSK-1` to `TSK-2`, `CHT-1` to `CHT-2`, `NTF-1`, `REP-1` to `REP-3`, full `SAF-1` reporting, `ADM-1` to `ADM-2`, `PRV-2` to `PRV-3` (deletion + outbox ledger + data export), daily cleanup job.
- **Sprint 8–9 (Hardening & Launch)**: Full permission test sweep, Playwright E2E, k6 performance checks, restore rehearsal, qualified legal review of draft legal pages, release sign-off.

## Next Step
1. Configure secrets in AI Studio Secrets (`MONGODB_URI`, `JWT_ACCESS_SECRET`, `MATCHER_API_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `OAUTH_COOKIE_SECRET`, and optionally `RESEND_API_KEY` / `MAIL_PROVIDER`), run `npm run db:indexes` and `npm run db:seed-skills`, and complete the manual auth/Google/profile verification list.
2. Begin **Prompt 3**: Projects (`PRJ-1` to `PRJ-5`) and Matching (`MAT-1` to `MAT-5`).
