# AXORA: Tech Stack

Version information was checked by web search on 28 Nov 2026. At setup, install the latest stable patch of each major version, commit lockfiles, and check the official release pages again.

## 1. Core stack (as in the synopsis)

| Layer | Choice | Version line |
|---|---|---|
| Frontend | React | 19 |
| Backend | Node.js + Express | Node 24 LTS, Express 5 |
| Database | MongoDB Atlas + Mongoose | Mongoose 9 (needs Node 20.19+) |
| Matching service | Python + Flask + scikit-learn | Python 3.12, Flask 3.1, scikit-learn 1.9 |
| Realtime | Socket.IO | 4 |

**Node version:** Node 24 is the conservative choice. Node 26 was scheduled to become LTS in October 2026 and is an option if every dependency supports it. Pick one and pin it in `.nvmrc`, `engines`, CI and the Dockerfile.

## 2. Additions needed for production

### Frontend
| Need | Choice | Reason |
|---|---|---|
| Build tool | Vite 8 | Fast, standard |
| Language | JavaScript (ES modules) + JSDoc | Matches synopsis; Zod validates at boundaries |
| Routing | React Router 8 | Protected routes |
| Server state | TanStack Query | Caching, retries, optimistic updates |
| Local state | React Context | Auth and socket only; no Redux |
| Forms | React Hook Form + Zod | Shared validation rules |
| Styling | Tailwind CSS with CSS variable tokens | Tokens are defined in `design.md` |
| Font and icons | IBM Plex Sans (self-hosted), Lucide | See `design.md` |
| Accessible primitives | Radix UI | Dialogs, menus, focus handling |
| Drag and drop | dnd-kit | Kanban with keyboard support |
| HTTP | `fetch` wrapper | One place for token refresh and errors |

### Backend
| Need | Choice |
|---|---|
| Validation | Zod (reject unknown fields) |
| Password hashing | Argon2id (`argon2`) |
| Tokens | `jose` for access JWTs and encrypted OAuth cookies; random opaque refresh tokens |
| Google sign-in | `google-auth-library`: OAuth 2.0 code flow with PKCE and OpenID Connect |
| Security headers | `helmet`, strict CORS allow-list |
| Rate limiting | `express-rate-limit` (in-memory while there is one instance) |
| Logging | `pino`, JSON with request ID and redaction |
| Email | Resend **HTTP API** behind a `mailer` adapter |
| API docs | OpenAPI 3.1 generated or maintained beside `api_documentation.md` |

### Matching service
`gunicorn`, `pydantic` (request validation), `scikit-learn`, `pytest`. It is stateless and has no database access.

### Quality and operations
| Need | Choice |
|---|---|
| Unit and API tests | Vitest, Supertest, `mongodb-memory-server` in replica-set mode |
| Frontend tests | Vitest, React Testing Library |
| End to end | Playwright |
| Python | pytest, Ruff |
| Lint and format | ESLint, Prettier |
| Load test | k6 |
| API exploration | Postman collection (synopsis §8) |
| CI | GitHub Actions |
| Dependency safety | Dependabot, `npm audit`, `pip-audit`, secret scanning |
| Errors | Sentry (scrub personal data) |
| Uptime | An external monitor on `/api/v1/ready` |
| Local dev | Docker Compose: MongoDB single-node replica set + matcher |

A replica set is required locally because the app uses transactions.

## 3. Hosting

| Component | Development / demo | Public launch |
|---|---|---|
| Frontend | Render static site (free) | Same, with custom domain |
| API | Render free web service | Render **paid** web service, 1 instance |
| Matcher | Render free web service, protected by shared key | Render **paid private service** |
| Database | Atlas Free cluster | Atlas Flex or higher |
| Email | Resend free | Resend free, upgrade as volume grows |
| Domain | Local | One registered domain: `app.<domain>` and `api.<domain>` |

### Limits that affect the design
- **Render says not to use free instances for production.** A free web service sleeps after 15 idle minutes, takes about a minute to wake, may restart at any time, and shares 750 instance hours per workspace per month. Source: <https://render.com/docs/free>
- Render free web services **block SMTP ports 25, 465 and 587**, so use an email HTTP API.
- Free web services cannot receive private network traffic, so a free matcher must be public and authenticated.
- **Atlas Free** has 0.5 GB storage and 100 operations per second. Source: <https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/>
- MongoDB pages disagree on whether free clusters have backups. Check your console, and do not rely on it for real user data without a tested restore.
- **Resend free** allows 100 emails per day and 3,000 per month. Source: <https://resend.com/pricing>. Verification emails on a college onboarding day can hit the daily cap: onboard in batches or upgrade for that month.
- Sending to real users needs a verified sending domain (set SPF, DKIM and DMARC).

**Why a custom domain:** `app.<domain>` and `api.<domain>` are same-site, so the `SameSite=Strict` refresh cookie works. Two default `onrender.com` subdomains are treated as different sites. For a demo without a domain, proxy `/api` through the static site and test WebSocket connectivity separately.

## 4. Deliberately not in v1
| Not used | Add when |
|---|---|
| Redis | A second API instance is needed (Socket.IO adapter, shared rate limits) |
| Job queue | Email or matching needs durable retries |
| BERT or embeddings | TF-IDF baseline is measured and insufficient |
| Microservices beyond the matcher | No current need |
| Kubernetes | No current need |
| Object storage | File uploads or avatars are added |
| Next.js | The app sits behind login and does not need server rendering |

## 5. Environment variables
`.env.example.md` is the single reference for all variables, secret generation and startup rules.

Commit `.env.example` files only. Use different secrets and databases for development and production. The app must refuse to start when a required variable is missing.
