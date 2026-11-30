# AXORA: Architecture

## 1. Overview
A modular monolith API with one stateless Python matching service.

```mermaid
flowchart LR
  U[Browser: React SPA] -->|HTTPS REST| A[Node + Express API]
  U <-->|WebSocket: Socket.IO| A
  A --> DB[(MongoDB Atlas)]
  A -->|private HTTP + API key| M[Flask Matcher]
  A -->|HTTPS| E[Email API]
  A --> S[Logs and error monitoring]
```

Rules:
- Only the API reads or writes the database.
- The browser never calls the matcher.
- The matcher receives no names, emails or credentials, and stores nothing.
- Every authorisation check happens on the server. Hidden buttons are not security.

## 2. Repository layout
```
Axora/
  frontend/
    src/
      app/          router, providers, layouts
      features/     auth, profile, projects, matching, team, tasks, chat,
                    reviews, notifications, settings, admin
      components/   shared UI
      lib/          api client, socket, utilities
      constants/    enums matching backend/src/shared
      styles/       design tokens (design.md)
    package.json    .env.example
  backend/
    src/
      config/       env validation
      modules/      auth, users, profiles, skills, projects, matching, team,
                    tasks, chat, reviews, notifications, safety, admin
      middleware/   auth, verified, validate, projectAccess, rateLimit, errors
      realtime/     socket server
      lib/          mailer, matcherClient, logger, transaction
      shared/       enums
      app.js  server.js
    scripts/        seed, indexes, createAdmin, cleanup
    tests/
    matcher/        Python Flask service: app/, tests/, requirements.txt, Dockerfile, .env.example
    package.json    .env.example
  docs/             these documents
  .github/workflows/
  docker-compose.yml
  package.json      npm workspaces: frontend, backend
  README.md  .gitignore
```

The backend is a modular MVC-style structure. Each module uses `*.routes.js` (HTTP paths), `*.controller.js` (request and response), `*.service.js` (business rules), `*.model.js` (Mongoose) and `*.schema.js` (validation). Routes and controllers contain no business rules. A module changes another module's data only through its service. The React app is the view. Frontend and backend do not import from each other; a test checks that their enums match.

The matcher sits inside `backend/` but remains a separate Python process.

## 3. Request pipeline
`request ID → helmet → CORS → body limit (100 kb) → rate limit → authenticate → account status → verified check → validate → resource permission → service → response / error handler`

Account status is read from the database on each authenticated request, so suspension takes effect immediately.

## 4. Authentication
| Item | Design |
|---|---|
| Access token | Signed JWT, 15 min, with user ID and session family ID (`sid`), held in browser memory, sent as `Authorization: Bearer` |
| Revocation | HTTP requests, socket connection and `chat:send` check that `sid` still has a live session (not revoked, not expired). Logout, password reset or change, suspension and reuse detection therefore take effect immediately |
| Refresh token | Random 256-bit value in `axora_rt` cookie: HttpOnly, Secure, SameSite=Strict, Path=`/api/v1/auth` |
| Storage | Only SHA-256 hashes of refresh, verify and reset tokens |
| Rotation | Each refresh issues a new token. Reusing a rotated token revokes the whole family |
| CSRF | Refresh and logout require an allowed `Origin` and `X-Requested-With: axora`. Other writes use the bearer token |
| Multi-tab | Client allows one refresh at a time (Web Locks API) to avoid false reuse detection |
| Passwords | Argon2id. Follow current OWASP parameters |
| Email links | Token goes in the URL fragment; the page sends it by POST. This keeps it out of server logs, and mail scanners cannot consume it |

### Continue with Google
```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API
  participant G as Google
  B->>A: GET /auth/google/start
  A-->>B: redirect + encrypted state cookie
  B->>G: consent (state, nonce, PKCE challenge)
  G-->>B: redirect with code
  B->>A: GET /auth/google/callback
  A->>G: exchange code with client secret and PKCE verifier
  G-->>A: ID token
  A-->>B: session cookie, or sign-up completion, or error
```
- Use `google-auth-library`. Scopes: `openid email profile` only. Do not store Google access or refresh tokens.
- Check `state`, `nonce`, and the ID token signature, issuer, audience and expiry. Require `email_verified`.
- Identify users by Google `sub`, never by email alone.
- The `axora_oauth` cookie is encrypted, HttpOnly, Secure, **SameSite=Lax**, Path `/api/v1/auth/google`, 10 minutes, single use. Lax is needed for Google's redirect back.
- A new user's verified Google details are kept in an encrypted `axora_signup` cookie with the same settings until they confirm 18+ and accept the policies.
- Redirect only to fixed paths on `APP_ORIGIN`. Never put tokens in a URL.
- The client secret stays on the server.

## 5. Authorisation matrix
| Action | Visitor | User | Member | Owner | Admin |
|---|---|---|---|---|---|
| Register, login | ✓ | | | | |
| Browse projects, public profiles | | ✓ | ✓ | ✓ | ✓ |
| Send join request | | ✓ | | | |
| Tasks and chat | | | ✓ | ✓ | |
| Recommendations, requests, invites, edit project | | | | ✓ | |
| Remove member | | | | ✓ | |
| Review teammate (after completion) | | | ✓ | ✓ | |
| Moderate | | | | | ✓ |

"Member" and "Owner" are per project. A resource the caller must not know about returns 404; a known resource with a forbidden action returns 403. Task and message routes load the record, then check membership of **that record's** project.

## 6. Matching flow
```mermaid
sequenceDiagram
  participant O as Owner
  participant A as API
  participant D as MongoDB
  participant M as Matcher
  O->>A: GET /projects/{id}/recommendations
  A->>D: check ownership, load project
  A->>D: eligible candidate pool (max 500)
  A->>M: POST /v1/rank/candidates
  alt matcher responds within 5 s
    M-->>A: scores and breakdown
  else error or timeout
    A->>A: basic ranking in Node
  end
  A->>D: load public fields for top 20
  A-->>O: results with engine = nlp or basic
```

**Candidate pool**
1. Apply eligibility in the database query (PRD MAT-2).
2. Take users sharing a required skill, ordered by overlap count then last activity, up to 500.
3. If space remains, add users whose interests include the domain, by last activity.

So v1 does not scan every profile for text-only matches. State this limitation in the report.

**Preprocessing**
- Skills are stored as catalogue slugs. Aliases are resolved when saved.
- Project text: title, description, required skill names.
- Candidate text: headline, bio, skill names, interests, goals. Name and email are never included.
- Lowercase, normalise whitespace, English stop words, word 1-2 grams, sublinear TF.
- Use a token pattern or pre-substitution that preserves `C`, `C++`, `C#`, `.NET` and `Node.js`. The default scikit-learn tokenizer breaks these.

**Scoring** follows PRD §5.4. The vectoriser is fitted per request on the anchor plus the pool, so text scores are relative to that request. Do not compare them across requests. Empty text gives a text score of 0.

**Fallback:** `basic = (0.45·skill + 0.15·interest + 0.10·experience + 0.10·availability) / 0.80`, requiring `skill > 0`.

**Fairness note:** structured identity fields are excluded, but users can type identifying details into their bio. Test for this and say so in the report.

**Recommended projects** use the same factors with the user as the anchor and recruiting projects as items.

## 7. Realtime design
- Socket authenticates with the access token in the handshake.
- The server disconnects sockets at token expiry; the client refreshes and reconnects.
- `chat:join` checks active membership before joining room `project:{id}`.
- Every `chat:send` checks membership and account status again.
- On remove, leave, suspension or logout-all, the server immediately evicts the affected sockets.
- A message is saved **before** broadcast. The sender gets an acknowledgement.
- `clientMessageId` makes retries safe.
- Each project assigns an increasing `seq` inside the same transaction as the insert. After reconnect, the client requests `afterSeq`.
- Each user also joins room `user:{id}` for notifications.
- Task events tell clients to refetch or patch; REST stays the source of truth.

**Scaling limit:** v1 runs one API instance. Before adding another, add the Socket.IO Redis adapter, sticky sessions where needed, and a shared rate-limit store.

## 8. Consistency rules (use transactions)
| Operation | Must happen together |
|---|---|
| Create project | project + owner membership |
| Edit team size | one conditional update with `memberCount: {$lte: newTeamSize}`, otherwise `CONFLICT` |
| Assign task | write to the assignee's active membership (increment `assignmentVersion`) + task update; a read alone does not conflict with removal |
| Cancel project | status + cancel pending requests and invites + notifications |
| Block or suspend | `accessVersion` increment + cancel related pending rows |
| Accept request or invite | capacity check and `memberCount` increment + membership status + notification |
| Leave or remove | membership + `memberCount` + unassign open tasks |
| Complete project | status + `membersAtCompletion` + cancel pending requests and invites |
| Submit or hide review | review + reviewee `ratingSum` and `ratingCount` |
| Send chat message | `seq` increment + insert |
| Delete account | see `database_schema.md` §5 |

Use `session.withTransaction()` and make callbacks safe to retry. Send emails and socket events only after commit.

## 9. Errors and resilience
- One error format (see API documentation). No stack traces in production.
- Matcher: 5 s timeout, one retry on connection failure only if time remains, then fallback.
- Email failure does not roll back registration; the user can resend.
- Handle `SIGTERM`: stop accepting traffic, close sockets, close the database.
- `/health` checks the process; `/ready` checks the database. A matcher outage does not make the API unready.

## 10. Security checklist
| Threat | Control |
|---|---|
| Credential stuffing | IP and account rate limits, generic errors |
| NoSQL injection | Zod types, reject objects where strings are expected. Apply `sanitizeFilter` per query to filters built from user input; if enabled globally, wrap server operators such as `$in` and `$expr` in `mongoose.trusted()` and test the capacity update |
| Mass assignment | Explicit allowed fields; never spread request bodies into models |
| IDOR | Resource-level permission tests |
| XSS | React escaping, no raw HTML, Content Security Policy, only `https` profile links |
| ReDoS | Escape search input, length limits |
| Token theft | Short access token, rotation, revocation |
| Spam | Limits on invites, requests, messages, reports and emails |
| Secret leakage | Platform secrets, log redaction, secret scanning |
| Review abuse | Eligibility, uniqueness, moderation |

## 11. Environments and delivery
| Environment | Purpose |
|---|---|
| local | Docker Compose, seeded synthetic data |
| staging | Release testing, separate database and secrets |
| production | Real users |

Pipeline: pull request → lint, tests, build, audit → review → merge to `main` → deploy staging → smoke test → manual promotion to production. Protect `main`.

Migrations are versioned scripts. Create indexes through a deploy script, with `autoIndex` disabled in production.

## 12. Observability and recovery
- Log request ID, route, status, duration and user ID. Never log passwords, tokens, cookies or chat text.
- Alert on downtime, 5xx rate, matcher fallback rate, email failures and database storage.
- Back up daily to an encrypted location outside the cluster, using managed snapshots, `mongodump` or both. Rehearse a restore before launch.
- After a restore, re-apply account deletions made since the backup. Keep a minimal deletion ledger outside the restored database.
- Write a short incident runbook: owner, rollback, secret rotation, user and authority notification.

## 13. Key decisions
| Decision | Reason | Cost |
|---|---|---|
| Modular monolith | Three-person team | Scales as one unit |
| Separate matcher | Synopsis requirement; Python NLP tools | Extra deployment |
| Matcher is stateless | Smaller data exposure, easy tests | Sends candidate text on each request |
| TF-IDF | Explainable, no training data | Limited semantic understanding |
| REST for writes, sockets for push | Simple permissions and recovery | Some refetching |
