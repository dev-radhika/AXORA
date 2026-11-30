# AXORA: Five Build Prompts

## Before you start
1. Remove the old attached files. Attach the **updated** documents (all `.md` files from the new zip). If `.env.example.md` is hidden or rejected, copy it into a file named `env-example.md`.
2. Type Prompt 1 in the box. **Do not press "I'm feeling lucky".**
3. Use the **same app** for all five prompts.
4. Send the next prompt only after the current one's report has no unexplained FAIL.
5. If a response is cancelled or a daily limit is reached, use the Resume prompt later.
6. Save a copy (GitHub or download, where available) after every prompt.
7. Enter keys only in secret settings, never in chat. Use a **development** database and synthetic data.

Five prompts are the plan, not a guarantee. Expect to use the Fix prompt.

---

## Prompt 1: Check and foundation
```text
You are building AXORA, a production web app for real users. Read ALL attached documents first.
PRD.md defines behaviour, database_schema.md data, api_documentation.md the API, design.md the UI,
architecture.md the structure, acceptance_criteria.md the pass/fail checks.

RULES FOR THIS AND EVERY LATER PROMPT
- Save all documents in Axora/docs/ and keep README.md at the Axora root.
- Use exactly the layout in architecture.md section 2: Axora/frontend, Axora/backend,
  Axora/backend/matcher. Backend modules use routes, controller, service, model, schema.
- Stack: React + Vite + Tailwind, Node + Express, MongoDB Atlas + Mongoose, Socket.IO,
  Python Flask + scikit-learn. Do NOT use Firebase, Firestore or any substitute without my approval.
- No mock APIs, fake success messages, hardcoded users or data, dead buttons or TODO placeholders
  in features you report as done. Test doubles are allowed only inside tests.
- No secrets in code or chat. Follow .env.example.md.
- Do not weaken, skip or delete tests or security checks to make something pass.
- Never say something works unless you ran it. Report each check as PASS, FAIL or NOT RUN, with the
  command and real output or the reason.
- If documents conflict, or this environment cannot do something, stop and ask me.
- Keep docs/PROGRESS.md updated after each completed part: done, not done, next step.

FIRST: COMPATIBILITY CHECK
Run small real tests: Node/Express server; MongoDB Atlas connection with a transaction (ask me for
the secret through secret settings); Python Flask + scikit-learn running beside Node; Socket.IO;
HttpOnly cookies; a server redirect for Google OAuth. Report the results.
If MongoDB, Express or cookies fail, STOP. If only Python cannot run here, tell me, still write and
organise the matcher for separate hosting, and mark its runtime tests NOT RUN.
If this preview needs one server and port, Express may serve the built frontend, with the folders
kept separate.

THEN: BUILD THE FOUNDATION (task.md T0.3-T0.7, T0.11, T3.1)
- npm workspaces, scripts from README.md, .env.example files, .gitignore, docker-compose.yml, CI
- Config validation, error format, request IDs, logging with redaction, security headers, CORS,
  rate limiting, health and ready routes, transaction helper
- All Mongoose models and indexes from database_schema.md
- Matcher skeleton with health route and API key check
- Test setup for backend, frontend and Python
- design.md tokens, IBM Plex Sans, Lucide, base components, app shell, navigation,
  loading, empty and error states

End with: file tree, test report, secrets I must add, and the preview URL.
```

## Prompt 2: Login, Google OAuth, profiles
```text
Follow the rules from my first message. Read docs/PROGRESS.md.
Build completely, frontend and backend together:
- AUTH-1 to AUTH-7, including email verification, password reset, refresh rotation, CSRF checks,
  rate limits and the email budget
- Continue with Google exactly as in api_documentation.md and architecture.md: server-side OAuth 2.0
  code flow with PKCE and OpenID Connect, state and nonce, 18+ and terms completion step, safe
  account handling, link and unlink. Client secret on the server only. No VITE_GOOGLE_CLIENT_ID.
  Remove any other Google or Firebase login method.
- Consent versions (PRV-1) and legal pages, clearly marked DRAFT pending review
- Skill catalogue (about 150, with aliases) and seed script
- Profile, onboarding wizard, public profile (PRO-1 to PRO-5)
- Block model, block/unblock API and shared isBlocked check
- Related screens from design.md and user_flow.md

Write tests named with acceptance criteria IDs (sections 0, 1, 2 and PRV-1). Include T01, T02, T03,
T10 and the Google attack cases AC-AUTH-7.3 to 7.5. Mock Google only inside automated tests.
Then tell me the exact redirect URI to add in Google, how to set the secrets, and a manual test list.
Report PASS, FAIL or NOT RUN for each criterion.
```

## Prompt 3: Projects, matching, teams
```text
Follow the rules from my first message. Read docs/PROGRESS.md. First re-run existing tests and fix
any failures.
Build completely, frontend and backend together:
- PRJ-1 to PRJ-5: create, feed, search, filters, detail, edit, status changes
- Matcher: both ranking endpoints, the exact formula in PRD.md 5.4, token handling for C, C++, C#,
  .NET and Node.js, request limits, API key
- MAT-1 to MAT-5: eligibility, candidate pool, score breakdown, timeout and labelled basic fallback.
  Never show random or hardcoded scores.
- TEAM-1 to TEAM-4: requests, invites, accept, reject, withdraw, leave, remove, restrictions,
  transactions for capacity
- NTF-1 notifications for the events built so far
- Dashboard, Explore, project, matches, requests and notification screens

Test sections 3, 4 and 5 and NTF-1 of acceptance_criteria.md, including T04-T07, the score example
that must give 83, two simultaneous accepts for the last seat, and the matcher being down.
Create labelled synthetic demo data with a seed script that refuses to run in production.
Report PASS, FAIL or NOT RUN for each criterion.
```

## Prompt 4: Collaboration, reviews, safety, admin
```text
Follow the rules from my first message. Read docs/PROGRESS.md. First re-run existing tests and fix
any failures.
Build completely, frontend and backend together:
- TSK-1, TSK-2: Kanban with drag and drop and a Move to menu, ordering, version conflicts
- CHT-1, CHT-2: Socket.IO with auth and membership checks, history, seq, retry without duplicates,
  reconnect catch-up, delete, immediate removal of users who lose access
- Remaining notifications
- REP-1 to REP-3 reviews and reputation
- SAF-1, SAF-2, ADM-1, ADM-2: report, block effects, admin screens, audit log, create-admin script
- PRV-2, PRV-3: account deletion with deletion outbox and ledger, data export
- Daily cleanup job, and a documented way to schedule it
- Settings and all remaining screens in user_flow.md and design.md

Test the rest of sections 6, 7 and 8 of acceptance_criteria.md, including T08, T09 and T11, using at
least two users for chat and a non-member for blocked actions.
Report PASS, FAIL or NOT RUN for each criterion.
```

## Prompt 5: Full testing, security and release check
```text
Follow the rules from my first message. Read docs/PROGRESS.md. Add no new features.
1. Make a table of every PRD requirement, every API route, every socket event and every route in
   user_flow.md: implemented? connected frontend to backend? tested? Finish anything missing.
2. Search for mocks, hardcoded data, placeholders, dead buttons, TODOs and unused Firebase or
   Google client-side login code. Fix them.
3. Run lint, build, backend, frontend and matcher tests. Run Playwright journeys: register, verify,
   login, profile, create project, matches, invite, accept, task, chat between two users, complete,
   review, delete account. Google login with the real provider is a manual test: give me the steps.
4. Security: permission tests for every protected route and socket event, input validation,
   rate limits, cookies, CORS, CSP, XSS, secrets in the frontend bundle and logs, dependency audit.
5. UI: design.md section 16.4 at 360, 768 and 1280 px, keyboard use, accessibility scan, no console
   errors.
6. Run the performance checks in acceptance_criteria.md section 9 if possible.
7. Fix failures and re-run the WHOLE test suite.
8. Write docs/TEST_REPORT.md with every acceptance criterion marked PASS, FAIL or NOT RUN with
   evidence, plus known bugs, manual steps, and the remaining go-live checklist from task.md.
Do not call the app production ready if any P0 criterion is FAIL or NOT RUN.
```

---

## Resume prompt (after a cancel or daily limit)
```text
The last response stopped early. Follow the rules from my first message. Read docs/PROGRESS.md and
inspect the real code; do not trust the notes alone. List what is unfinished or broken, then finish
only the current prompt's work and run its tests.
```

## Fix prompt (for errors)
```text
Follow the rules from my first message. Problem:
What I did:
What I expected:
What happened (exact error, secrets removed):
Reproduce it, explain the root cause, make the smallest correct fix, add a test that would have
caught it, run the full test suite and show the real results.
```
