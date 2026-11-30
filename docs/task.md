# AXORA: Task Plan

20 weeks in ten 2-week sprints, 30 Nov 2026 to 18 Apr 2027. **The dates are assumptions** because the synopsis gives no schedule. Adjust for exams and college deadlines. If time runs short, defer P1 work; do not cut security or tests.

**Owners:** **SC** Sandhya (lead, matching, integration), **RA** Radhika (backend, database), **SU** Shivani (UI/UX, React). The synopsis gives no one sole frontend ownership beyond UI support, so SU leads and SC and RA help with feature screens.

**Status:** `[ ]` to do, `[~]` in progress, `[x]` done.

## Definition of done
- Passes its checks in `acceptance_criteria.md` and matches the API and schema documents.
- Validation and server-side permission checks included.
- Tests pass in CI, including a negative permission test.
- UI has loading, empty and error states and works at 360 px with a keyboard.
- Reviewed by another member; no secrets committed.
- Documents updated if behaviour changed.

## Sprint 0: Foundation (30 Nov - 13 Dec)
- [ ] T0.1 (SC) Get guide approval for every change listed in PRD §12
- [ ] T0.2 (SC) Create repository, branch protection, issue board
- [ ] T0.3 (RA) Express app: config validation, errors, logging, health routes
- [ ] T0.4 (SU) Vite + React, router, API client, Tailwind tokens, layout
- [ ] T0.5 (SC) Flask skeleton with health route, tests, Dockerfile
- [ ] T0.6 (RA) Docker Compose with MongoDB replica set; shared enums
- [ ] T0.7 (SC) CI: lint, test, build, dependency and secret checks
- [ ] T0.8 (SU) Review `design.md`; make visual mockups of core screens and test them with a few users
- [ ] T0.9 (SC) Choose and register domain; confirm hosting and email budget
- [ ] T0.10 (all) Deploy the skeleton to staging
- [ ] T0.11 (SC) Add `.env.example` files, npm scripts and README setup; verify on a fresh clone

**Exit:** a fresh clone runs with documented commands; CI is green.

## Sprint 1: Authentication (14 - 27 Dec)
- [ ] T1.1 (RA) User, session, token and consent models
- [ ] T1.2 (RA) Register, login, refresh rotation, logout, logout-all (AUTH-1, 3, 4)
- [ ] T1.3 (RA) Mailer, verification, password reset (AUTH-2, 5)
- [ ] T1.4 (RA) Auth, verified, status middleware; CSRF checks; rate limits
- [ ] T1.5 (SU) Auth screens, protected routes, silent refresh with multi-tab lock
- [ ] T1.6 (RA) Change password (AUTH-6, P1)
- [ ] T1.8 (RA, SU) Continue with Google: server flow, completion screen, linking, Google console setup (AUTH-7)
- [ ] T1.7 (SC) Tests: T01, T02, T10, token reuse and expiry, revoked access token rejected

## Sprint 2: Profiles and skills (28 Dec - 10 Jan)
- [ ] T2.1 (SC) Skill catalogue (~150) and aliases; seed script (PRO-2)
- [ ] T2.2 (RA) Profile model, completeness and `matchEligible` service (PRO-3, 4)
- [ ] T2.3 (RA) Skills, own profile and public profile APIs (PRO-1, 5)
- [ ] T2.4 (SU) Onboarding wizard, edit and public profile
- [ ] T2.5 (SC) Tests: T03, alias normalisation, no private fields exposed

## Sprint 3: Projects (11 - 24 Jan)
- [ ] T3.1 (RA) Project and membership models, indexes, transaction helper
- [ ] T3.2 (RA) Create, browse, search, detail, edit, status APIs (PRJ-1 to 4)
- [ ] T3.3 (SU) Feed, filters, detail, form
- [ ] T3.4 (SC) Tests: T04, ownership, transitions
- [ ] T3.5 (SC) Build labelled synthetic set: about 20 projects and 100 profiles; label before tuning

## Sprint 4: Matching (25 Jan - 7 Feb)
- [ ] T4.0 (RA) Block model, block and unblock APIs, shared `isBlocked` check (SAF-2)
- [ ] T4.1 (SC) Text preprocessing with `C++`, `C#`, `.NET` tests
- [ ] T4.2 (SC) Five factors, both ranking endpoints, API key, limits
- [ ] T4.3 (RA) Eligibility query, candidate pool, matcher client, timeout, fallback (MAT-1 to 5)
- [ ] T4.4 (RA) Recommendation and recommended-project APIs (PRJ-5 is P1)
- [ ] T4.5 (SU) Match list, breakdown, fallback notice
- [ ] T4.6 (SC) Tests: T05, T06, hand-calculated scores, empty text, ties, matcher down
- [ ] T4.7 (SC) Report Precision@5 against the skill-only baseline; tune on one split, report on a held-out split

## Sprint 5: Team formation and notifications (8 - 21 Feb)
- [ ] T5.1 (RA) Requests, invitations, state transitions, restrictions, block cancellation (TEAM-1 to 3)
- [ ] T5.2 (RA) Leave and remove (TEAM-4)
- [ ] T5.3 (RA) Notification service and APIs (NTF-1)
- [ ] T5.4 (SU) Request screens, my projects, dashboard, notifications
- [ ] T5.5 (SC) Tests: T07, two accepts for the last seat, duplicate requests

**Milestone (21 Feb):** register to team formation works on staging.

## Sprint 6: Tasks and chat (22 Feb - 7 Mar)
- [ ] T6.1 (RA) Task APIs, ordering, versioning (TSK-1, 2)
- [ ] T6.2 (SU) Kanban with drag-and-drop and Move menu
- [ ] T6.3 (RA) Socket server, auth, rooms, eviction
- [ ] T6.4 (RA) Message storage, `seq`, history, idempotent send (CHT-1, 2)
- [ ] T6.5 (SC) Chat client: retry, reconnect, deduplicate, apply `chat:updated`
- [ ] T6.6 (SC) Tests: T08, T09, stale edits, removed member loses live access and cannot delete tasks

## Sprint 7: Reputation, safety and privacy (8 - 21 Mar)
- [ ] T7.1 (RA) Completion snapshot and reviews (REP-1 to 3)
- [ ] T7.2 (RA) Reports (SAF-1); verify block behaviour end to end (SAF-2)
- [ ] T7.3 (RA) Admin APIs, audit log, admin script (ADM-1; skills ADM-2 is P1)
- [ ] T7.4 (RA) Account deletion (PRV-2), deletion outbox and external ledger; export (PRV-3, P1)
- [ ] T7.8 (RA) Daily retention cleanup job, its scheduler and failure alert
- [ ] T7.5 (SU) Review, report, block, settings and admin screens
- [ ] T7.6 (SC) Draft privacy policy, terms, grievance contact; consent flow (PRV-1); arrange qualified review
- [ ] T7.7 (SC) Tests: T11, review eligibility, deletion, admin access

**Milestone (21 Mar):** all P0 features complete. Feature freeze.

## Sprint 8: Hardening and closed beta (22 Mar - 4 Apr)
- [ ] T8.1 (RA) Permission test sweep of every protected route and socket event
- [ ] T8.2 (RA) Security review against OWASP; CSP, headers, log redaction, dependency audit
- [ ] T8.3 (SC) Playwright end-to-end tests of main journeys
- [ ] T8.4 (SC) k6 test of PRD targets on production-like instances using pre-issued staging tokens; check indexes with `explain`
- [ ] T8.5 (SU) Accessibility and device testing
- [ ] T8.6 (RA) Backups and restore rehearsal, including re-applying deletions
- [ ] T8.7 (SC) Monitoring, alerts, incident runbook
- [ ] T8.8 (all) Closed beta with about 10-15 users; triage feedback

## Sprint 9: Launch (5 - 18 Apr)
- [ ] T9.1 (all) Fix all critical and high defects
- [ ] T9.2 (SC) Provision paid production services, database tier, domain, SPF, DKIM, DMARC
- [ ] T9.3 (RA) Production indexes, skill seed, admin account
- [ ] T9.4 (SC) Go-live checklist and rollback rehearsal
- [ ] T9.5 (all) Wider beta (target 50), onboarded in batches within email limits
- [ ] T9.6 (SC) Collect measured metrics against PRD §8
- [ ] T9.7 (SC) Final report: screenshots, Postman evidence, test results, URLs, repository (synopsis Appendix B)
- [ ] T9.8 (SU) Demo script and usability summary

## After launch
- [ ] DPDP readiness check before May 2027 with a qualified reviewer
- [ ] Monitor fallback rate, errors, storage and email quota

## Synopsis test cases
| ID | Priority | Scenario | Sprint | Level |
|---|---|---|---|---|
| T01 | High | Valid registration and login succeed | 1 | API, E2E |
| T02 | High | Duplicate email or wrong password rejected | 1 | API |
| T03 | High | Updated skills and interests persist | 2 | API, E2E |
| T04 | High | Created project appears in feed | 3 | API, E2E |
| T05 | High | High skill-overlap candidate ranks top (other factors held equal) | 4 | Unit, API |
| T06 | High | Owner, member and unavailable users excluded | 4 | API |
| T07 | High | Eligible join request recorded | 5 | API, E2E |
| T08 | High | Task create, update, delete persist | 6 | API, E2E |
| T09 | Medium | Message delivered to project members | 6 | Socket |
| T10 | High | Unauthenticated call rejected (401); forbidden call 403 or 404 | 1, 8 | API |
| T11 | Medium | Review stored and reputation updated | 7 | API |

## Go-live checklist
- [ ] PRD §9 release criteria met
- [ ] Production secrets unique; no demo data
- [ ] CORS, cookies, HTTPS and WebSockets verified on the real domain
- [ ] Matcher private and keyed
- [ ] Verification email reaches Gmail and college inboxes
- [ ] Rate limits verified behind the proxy (`TRUST_PROXY`)
- [ ] Backup and restore proven
- [ ] Uptime and error alerts reach a named person
- [ ] Legal pages reviewed and published

## Start here
1. T0.1: guide approval.
2. T0.2: repository.
3. T0.3 to T0.6 in parallel.
4. T0.8: review the design before Sprint 1 UI work.

When using an AI coding assistant, give it the PRD, schema, API document and **one task ID at a time**, and ask for tests with each task.
