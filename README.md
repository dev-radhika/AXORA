# AXORA

**AI Teammate Matching and Collaboration Platform**

AXORA helps students, developers and freelancers find teammates, form project teams, work together and build a reputation from peer reviews.

> **Project status: planning.** The documents are ready; the application code is not yet written. The setup steps and commands below are the target for Sprint 0 (`task.md`). Update this file as they become real.

B.Tech Computer Science & Engineering major project, session 2026-27, B.S.A. College of Engineering & Technology, Mathura.

## Planned features
- Account registration with email verification and password reset
- Continue with Google
- Skill-based user profiles
- Project creation, search and filters
- Teammate and project recommendations with an explained match score
- Join requests and invitations
- Kanban task board
- Real-time project chat
- Peer reviews and reputation
- Notifications, reporting, blocking and moderation
- Data export and account deletion

Version 1 is for users aged 18 and over. Video calls, live document editing, mobile apps and payments are out of scope.

## How matching works
```
score = 0.45 skill + 0.20 text similarity + 0.15 interest
      + 0.10 experience + 0.10 availability
```
Text similarity uses TF-IDF and cosine similarity. Each result shows its factors and the matched and missing skills. If the matching service is unavailable, AXORA shows a labelled basic ranking. The score ranks candidates; it does not predict project success. These weights differ from the synopsis and need guide approval (`PRD.md` §12).

## Tech stack
| Part | Technology |
|---|---|
| Web | React, Vite, Tailwind CSS |
| API | Node.js, Express, Socket.IO |
| Database | MongoDB, Mongoose |
| Matching | Python, Flask, scikit-learn |

```
React web app  ──REST + Socket.IO──>  Express API  ──>  MongoDB
                                          │
                                          └──>  Flask matcher (private)
```

## Repository structure (planned)
```
frontend/            React app
backend/             Express API (src, scripts, tests)
backend/matcher/     Python Flask matching service
docs/                Project documents
docker-compose.yml   Local MongoDB and matcher
```

## Getting started (available after Sprint 0)

### Requirements
- Node.js 24 LTS and npm
- Python 3.12
- Docker with Docker Compose
- Git

### Setup
1. Clone the repository and open its folder.
2. Install JavaScript packages (npm workspaces):
   ```bash
   npm install
   ```
3. Create the three `.env` files using `docs/.env.example.md`. Generate your own secrets, give the API and matcher the same `MATCHER_API_KEY`, and set up the Google OAuth client (section 8 of that file).
4. Start MongoDB (as a replica set) and the matcher. Docker Compose must read the matcher's `.env`, publish port 5001 and initialise the replica set. The `MONGODB_URI` must work from the host.
   ```bash
   docker compose up -d
   ```
5. Prepare the database:
   ```bash
   npm run db:indexes
   npm run db:seed-skills
   npm run db:seed-demo      # optional; synthetic data, local only
   ```
6. Start the API and web app:
   ```bash
   npm run dev
   ```

| Service | Local address |
|---|---|
| Web | http://localhost:5173 |
| API health | http://localhost:4000/api/v1/health |
| API readiness | http://localhost:4000/api/v1/ready |
| Matcher health | http://localhost:5001/health |

With `MAIL_PROVIDER=console`, verification and reset links appear in the API terminal.

To create an admin, register and verify an account, then run:
```bash
npm run admin:create -- --email you@example.com
```

### Run the matcher without Docker
```bash
cd backend/matcher
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python -m app                    # must load .env and read PORT
```
Stop the Docker matcher first so port 5001 is free.

## Commands (to be defined in Sprint 0)
| Command | Purpose |
|---|---|
| `npm run dev` | Start web and API |
| `npm run build` | Production build |
| `npm run lint` | Lint JavaScript |
| `npm test` | Web and API tests |
| `npm run test:e2e` | Playwright tests |
| `npm run db:indexes` | Create indexes |
| `npm run db:seed-skills` | Seed the skill catalogue |
| `npm run db:seed-demo` | Seed synthetic data (never in production) |
| `npm run admin:create` | Promote a verified user |
| `npm run jobs:cleanup` | Run retention cleanup |
| `pytest` (in `backend/matcher`) | Matcher tests |

## Documentation
When setting up the repository, put these files in `docs/` and keep `README.md` at the root. The links below assume this layout.

| Document | Contents |
|---|---|
| [PRD](docs/PRD.md) | Requirements and scope |
| [Tech stack](docs/techstack.md) | Tools and hosting |
| [Architecture](docs/architecture.md) | System design and security |
| [Database schema](docs/database_schema.md) | Data model |
| [API documentation](docs/api_documentation.md) | REST and socket contract |
| [User flows](docs/user_flow.md) | Screens and journeys |
| [Acceptance criteria](docs/acceptance_criteria.md) | Pass or fail checks |
| [Task plan](docs/task.md) | Sprints and owners |
| [Environment variables](docs/.env.example.md) | Configuration template |
| [Design](docs/design.md) | Visual design, components and screen layouts |
| [Build prompts](docs/PROMPTS.md) | Five prompts for AI-assisted building |

## Development workflow
1. Pick a task from `docs/task.md`.
2. Create a branch such as `feature/T1.2-auth`.
3. Build to the PRD, schema and API contract.
4. Add tests named after acceptance criteria IDs.
5. Open a pull request. Another team member reviews it.
6. Merge only when CI passes.

Do not push directly to `main`. If behaviour changes, update the documents in the same pull request.

## Deployment
Planned: Render for the web app, API and private matcher, MongoDB Atlas for data and an email API for messages. Real users need non-sleeping paid services, a suitable database tier, a custom domain and tested backups. See `docs/techstack.md` §3 and the go-live checklist in `docs/task.md`.

### Scheduling the Daily Cleanup Job
`npm run jobs:cleanup` (`backend/scripts/cleanup.js`) is idempotent and removes unverified accounts older than 7 days, resolved/dismissed reports older than 1 year after `handledAt`, audit logs older than 1 year, and retries any unsent `DeletionOutbox` entries against `DELETION_LEDGER_URI`.

Schedule it to run once daily (e.g., `0 3 * * *` UTC) using one of:
- **Render Cron Job**: Create a Cron Job service with schedule `0 3 * * *`, command `npm run jobs:cleanup`, and the same `MONGODB_URI`, `DELETION_LEDGER_URI`, and `DELETION_LEDGER_KEY` environment variables as the API.
- **GitHub Actions**: Enable the included `.github/workflows/daily-cleanup.yml` workflow and configure `MONGODB_URI`, `DELETION_LEDGER_URI`, and `DELETION_LEDGER_KEY` in repository secrets.
- **Host crontab**: Add `0 3 * * * cd /path/to/axora && npm run jobs:cleanup >> /var/log/axora-cleanup.log 2>&1`.

## Security and privacy
- Never commit `.env` files or real user data.
- Use only synthetic data in development and demos.
- Publish a private security contact before launch. Do not report vulnerabilities in public issues.
- Legal text and retention periods need qualified review before real users join.

## Team
| Member | Role |
|---|---|
| Sandhya Chahar | Team Lead and AI Research Lead |
| Radhika Agrawal | Backend Developer |
| Shivani Upadhyay | UI/UX Designer |

Project Coordinator: Mr. Pradeep Kumar Sharma

## License
Not yet decided. Check college rules on project ownership before choosing a license or making the repository public.
