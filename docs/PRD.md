# AXORA: Product Requirements Document (PRD)

| Field | Value |
|---|---|
| Product | AXORA: AI Teammate Matching and Collaboration Platform |
| Version | 1.0 (28 Nov 2026) |
| Source | Project synopsis, B.Tech CSE, session 2026-27 |
| Team | Sandhya Chahar (Team Lead, AI), Radhika Agrawal (Backend), Shivani Upadhyay (UI/UX) |
| Goal | A production web app that real users can safely use |

Related: `acceptance_criteria.md`, `.env.example.md`, `README.md`, `techstack.md`, `architecture.md`, `database_schema.md`, `api_documentation.md`, `user_flow.md`, `task.md`. Visual design is in `design.md`.

**Order of authority:** this PRD defines behaviour, `database_schema.md` defines data, `api_documentation.md` defines the contract. Fix any conflict in the documents before writing code.

---

## 1. Problem
Students, freelancers and developers find teammates manually across social networks, chat groups, coding platforms and freelance portals. This causes:
1. No smart matching.
2. Fragmented discovery of opportunities.
3. Collaboration spread across separate tools.
4. Capable people staying hidden because of skill mismatch.

The synopsis also mentions *personality* mismatch. **v1 does not collect or match personality data.** Do not claim that it does.

## 2. Product vision
One workflow: **profile → discover or recommend → form team → collaborate → review → reputation.**

AXORA uses explainable NLP-assisted ranking (skill overlap, TF-IDF similarity and structured factors). It does not claim advanced AI. It complements GitHub, LinkedIn, Upwork and Unstop.

## 3. Users and roles

| Persona | Need |
|---|---|
| Student | Teammates for academic projects and hackathons |
| Developer | Side projects and collaborators |
| Freelancer | People with complementary skills |
| Admin (the AXORA team) | Handle reports, suspend abuse, maintain the skill list |

| Permission role | Scope |
|---|---|
| Visitor | Landing, legal pages, register, login |
| User | Profile, browse, create, request to join |
| Project member | That project's tasks, chat and reviews |
| Project owner | Edit project, manage requests, invites and members |
| Admin | Moderation only. No routine access to private chats |

"Student", "developer" and "freelancer" are profile labels, not permission levels.

## 4. Scope

### 4.1 v1 (must ship)
- Authentication, email verification, password reset
- Structured profiles
- Project create, edit, browse, filter
- Teammate recommendations with score breakdown
- Recommended projects for a user
- Join requests and owner invitations
- Kanban task board
- Real-time project chat with history
- Peer reviews and reputation
- In-app notifications
- Report, block, admin moderation
- Privacy policy, terms, consent record, data export, account deletion
- Responsive web UI

### 4.2 Out of scope for v1
Video meetings, live document editing, mobile apps, payments or gigs, file uploads, direct messages, BERT or embeddings, learned weights, skill verification, badges, personality matching, social logins other than Google.

## 5. Functional requirements
Priority: **P0** blocks launch; **P1** ships in v1 but can follow the closed beta.

### 5.1 Authentication
| ID | Requirement | Priority | Acceptance criteria |
|---|---|---|---|
| AUTH-1 | Register with name, email, password | P0 | Password 10-128 chars; user confirms age 18+ and accepts terms |
| AUTH-2 | Verify email | P0 | Single-use link, 24 h expiry; unverified users can only edit their profile and are never recommended |
| AUTH-3 | Login and logout | P0 | Generic failure message; rate limited |
| AUTH-4 | Persistent session | P0 | Rotating refresh token; reuse of an old token revokes that session family |
| AUTH-5 | Password reset | P0 | Single-use link, 30 min expiry; response never reveals whether an email exists; all sessions revoked |
| AUTH-6 | Change password, log out everywhere | P1 | Current password required to change |
| AUTH-7 | Continue with Google (OAuth 2.0 + OpenID Connect) | P0 | Server-side code flow with PKCE; new users confirm 18+ and accept terms before an account exists; no silent linking to an existing verified account |

### 5.2 Profile
| ID | Requirement | Priority | Acceptance criteria |
|---|---|---|---|
| PRO-1 | Headline, bio, user type, skills, interests, experience, goals, availability, hours per week, links | P0 | Saved values persist |
| PRO-2 | Normalised skills | P0 | "JS", "js " and "JavaScript" become one skill |
| PRO-3 | Completeness gate | P0 | Recommendable only with ≥3 skills, ≥1 interest, experience, hours per week |
| PRO-4 | Visibility control | P0 | User can leave recommendations at any time |
| PRO-5 | Public profile | P0 | Never shows email or security data |

### 5.3 Projects
| ID | Requirement | Priority | Acceptance criteria |
|---|---|---|---|
| PRJ-1 | Create with title, description, domain, 1-15 required skills, team size, hours per week, preferred experience | P0 | Appears in feed immediately |
| PRJ-2 | Browse, search, filter, paginate | P0 | Filter by domain, skill, status |
| PRJ-3 | Owner edits and controls recruiting | P0 | Non-owners get 403 |
| PRJ-4 | Lifecycle `open → in_progress → completed`; either active state → `cancelled` | P0 | Invalid transitions rejected |
| PRJ-5 | Recommended projects | P1 | Ranked, excluding the user's own and joined projects |

### 5.4 Matching
| ID | Requirement | Priority | Acceptance criteria |
|---|---|---|---|
| MAT-1 | Ranked candidates, visible to the project owner only | P0 | Top 20, descending score |
| MAT-2 | Eligibility filter | P0 | Excludes owner, existing members, unavailable, hidden, unverified, incomplete, suspended, deleted and blocked users |
| MAT-3 | Explanation | P0 | Shows matched skills, missing skills and each factor score |
| MAT-4 | Graceful failure | P0 | If the matching service fails, show basic ranking labelled as such |
| MAT-5 | Fairness | P0 | Name, email, gender, college and reputation are not ranking inputs |

**Scoring, version `v1`** (every factor is 0 to 1):

```
final = 0.45*skill + 0.20*text + 0.15*interest + 0.10*experience + 0.10*availability
```

| Factor | Definition |
|---|---|
| skill | matched required skills / total required skills |
| text | TF-IDF cosine similarity between project text and candidate text |
| interest | 1 if the project domain is in the user's interests, else 0 |
| experience | 1 if preference is `any`; otherwise max(0, 1 − 0.5 × level gap), where gap is the absolute difference in levels |
| availability | min(1, candidate hours / project hours) |

A candidate must have `skill > 0` or `text ≥ 0.05`. The 0.05 threshold is a starting value to tune. Ties sort by skill, then user ID. The UI shows `round(final × 100)` as a "match score", not a probability of success.

> **Change from synopsis §7.1 (needs guide approval).** The synopsis calculates `textScore` but leaves it out of the final formula (0.60 skill, 0.20 interest, 0.10 experience, 0.10 availability). This contradicts the TF-IDF method in §§3-5. It also excludes unavailable users and then scores availability as 1/0, so every ranked user gets the same value. `v1` includes text similarity and grades availability by hours.

### 5.5 Team formation
| ID | Requirement | Priority | Acceptance criteria |
|---|---|---|---|
| TEAM-1 | Send and withdraw join request | P0 | One active relationship per user and project |
| TEAM-2 | Owner accepts or rejects | P0 | Team size can never be exceeded, even with simultaneous accepts |
| TEAM-3 | Owner invites a recommended user; user accepts or declines | P0 | Nobody is added without consent |
| TEAM-4 | Leave or remove member | P0 | Access, including live chat, ends immediately; open tasks become unassigned |

### 5.6 Tasks and chat
| ID | Requirement | Priority | Acceptance criteria |
|---|---|---|---|
| TSK-1 | Create, edit, assign, set deadline, delete | P0 | Assignee must be a current member; delete limited to the owner, or the creator while still an active member |
| TSK-2 | Columns To Do, In Progress, Review, Done | P0 | Position persists; stale edits are rejected |
| CHT-1 | Real-time project chat | P0 | Members only; max 2000 characters |
| CHT-2 | History and reconnect recovery | P0 | No duplicates; missed messages load after reconnect |
| NTF-1 | In-app notifications | P0 | Requests, invites, decisions, assignments, reviews |

### 5.7 Reviews and reputation
| ID | Requirement | Priority | Acceptance criteria |
|---|---|---|---|
| REP-1 | Rate teammates 1-5 with optional comment | P0 | Only after completion, between people who were members at completion, within 30 days |
| REP-2 | Integrity | P0 | No self-review; one per reviewer, reviewee and project; no editing in v1 |
| REP-3 | Score | P0 | `(5 × 3.5 + sum of ratings) / (5 + count)`; show "New" when count is 0 |

A project needs at least two members at completion to unlock reviews. Reputation does not affect ranking in v1.

### 5.8 Safety, admin and privacy
| ID | Requirement | Priority |
|---|---|---|
| SAF-1 | Report a user, project, message or review | P0 |
| SAF-2 | Block a user: removes both from each other's teammate and project recommendations, cancels pending requests and invites between them, and prevents new ones. Existing shared projects are unchanged; leave or remove to separate | P0 |
| ADM-1 | Admin reviews reports, suspends users, hides content, with audit log | P0 |
| ADM-2 | Admin maintains skills and aliases | P1 |
| PRV-1 | Versioned terms and privacy consent | P0 |
| PRV-2 | Account deletion with anonymisation; owners must first complete or cancel active projects | P0 |
| PRV-3 | Personal data export | P1 |

## 6. Non-functional requirements
Targets are goals to measure, not current results.

| Area | Target |
|---|---|
| API latency | p95 < 500 ms for normal requests, warm, 100 concurrent users |
| Matching | p95 < 2 s for up to 500 candidates, warm |
| Chat delivery | p95 < 1 s |
| Availability | 99% monthly during public launch (requires always-on hosting) |
| Security | OWASP-guided authentication, HTTPS, hashed passwords, rate limits, server-side authorisation |
| Recovery | Daily backup (RPO 24 h), restore within 4 h, restore tested before launch |
| Accessibility | WCAG 2.1 AA for core flows |
| Devices | From 360 px width; latest two versions of Chrome, Edge, Firefox, Safari |
| Testing | ≥80% line coverage on auth, permissions, membership and matching |

## 7. Legal and trust
- v1 is **18+ only**. India's DPDP framework requires verifiable parental consent for processing data of under-18s, which v1 does not implement.
- Most substantive DPDP Rules obligations start in **May 2027** (sources give 13 or 14 May), close to launch. Build for them now.
- Publish a privacy policy, terms and a grievance contact.
- Have a qualified person review legal text, retention periods and breach procedure. This document is not legal advice.

## 8. Success measures (proposed beta targets)
| Metric | Target |
|---|---|
| Beta users | 50 |
| Registered users who complete a profile | ≥60% |
| Projects with a second member within 7 days | ≥40% |
| Recommended invites accepted | ≥25% |
| Teams creating ≥3 tasks | ≥50% |
| Precision@5 on a hand-labelled test set | ≥0.70, compared with skill-overlap-only baseline |
| Open critical or high defects at launch | 0 |

For the final report, publish measured results only. Label synthetic test data clearly.

## 9. Release criteria
- All P0 requirements pass.
- Synopsis tests T01-T11 pass (see `task.md`).
- Permission tests pass for every protected endpoint.
- Backup restore rehearsed.
- Legal pages live; admin can act on a report.
- Production runs on non-sleeping instances with a custom domain.

## 10. Risks
| Risk | Mitigation |
|---|---|
| Cold start: few users | Onboard one college cohort first; useful empty states |
| Inconsistent skill names | Skill catalogue and aliases |
| Self-declared skills | Label as self-declared; reviews and links give context |
| Fake or retaliatory reviews | Eligibility rules, reporting, admin hide |
| Scope growth | Freeze section 4.1 |
| No dedicated frontend developer in synopsis roles | Shivani leads React; Sandhya and Radhika share screens |
| Free hosting limits | Use free tiers for development; budget for launch |

## 11. Open decisions
| # | Decision | Default used in these documents |
|---|---|---|
| 1 | Matching weights | Section 5.4 `v1` |
| 2 | Launch audience | 18+, one college cohort first |
| 3 | Launch date (the synopsis gives none) | Assumed: public launch by 18 Apr 2027 |
| 4 | Domain and hosting budget | One custom domain; paid compute for launch |
| 5 | Visual design | `design.md`: light theme, pure grey, red only for errors and destructive actions |

## 12. Changes from the synopsis (for guide approval)
| Synopsis | v1 | Why |
|---|---|---|
| Final score omits text similarity (0.60/0.20/0.10/0.10) | 0.45/0.20/0.15/0.10/0.10 including TF-IDF | §5.4 |
| Availability scored 1 or 0 | Graded by hours per week | §5.4 |
| `roleExperienceFit()` | Experience-level gap; role is not scored | Synopsis does not define role fit |
| No relevance cut-off or pool limit | `skill > 0` or `text ≥ 0.05`; pool of up to 500, so not every text-only match is considered | Relevance and performance |
| Flask normalises skills | API normalises them against a catalogue when saved; Flask preprocesses text | One consistent skill list |
| Personality mismatch in the problem statement | Not collected or matched | No defined, fair method |
| Recommendations: any authenticated user | Project owner only | Candidate privacy |
| Routes marked "Authenticated" | Most also require a verified email | Abuse prevention |
| `users` holds profile fields | Split into `users` and `profiles` | Prevents data leaks |
| `/api/...` paths | `/api/v1/...`; see API documentation §15 | Versioning |
| No age limit | 18+ only | §7 |
| Email and password login | Also Continue with Google | Team decision, 29 Nov 2026 |
| Not mentioned | Email verification, invitations, notifications, reporting, blocking, admin, privacy controls | Needed for real users |
