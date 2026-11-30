# AXORA: API Documentation

Version 1 contract.

| Environment | Base URL |
|---|---|
| Local | `http://localhost:4000/api/v1` |
| Production | `https://api.<domain>/api/v1` |

## 1. Conventions
- JSON only (`Content-Type: application/json`). Body limit 100 kb. Unknown fields are rejected.
- IDs are 24-character hex strings. Dates are ISO 8601 UTC.
- Auth header: `Authorization: Bearer <accessToken>`.

**Access labels**
| Label | Meaning |
|---|---|
| Public | No token |
| Auth | Logged in, email may be unverified |
| User | Logged in and verified |
| Member | Active member of the project (includes owner) |
| Owner | Project owner |
| Admin | Admin role |

**Success**
```json
{ "data": {}, "meta": {} }
```
**Error**
```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Check the highlighted fields.",
             "details": [{ "field": "title", "issue": "Too short" }], "requestId": "req_abc" } }
```

| Status | Codes |
|---|---|
| 400 | `VALIDATION_ERROR`, `INVALID_TOKEN` |
| 401 | `UNAUTHENTICATED`, `INVALID_CREDENTIALS`, `TOKEN_EXPIRED` |
| 403 | `FORBIDDEN`, `EMAIL_NOT_VERIFIED`, `ACCOUNT_SUSPENDED`, `CONSENT_REQUIRED` |
| 404 | `NOT_FOUND` |
| 409 | `CONFLICT`, `REQUEST_COOLDOWN`, `INVITE_REQUIRED`, `EMAIL_IN_USE`, `ALREADY_EXISTS`, `PROJECT_FULL`, `PROJECT_CLOSED`, `INVALID_TRANSITION`, `STALE_VERSION`, `OWNS_ACTIVE_PROJECT`, `PASSWORD_NOT_SET` |
| 422 | `PROFILE_INCOMPLETE`, `NOT_ELIGIBLE` |
| 429 | `RATE_LIMITED` (with `Retry-After`) |
| 500 / 503 | `INTERNAL_ERROR`, `SERVICE_UNAVAILABLE` |

**Pagination:** lists use `?page=1&limit=20` (max 50) and return `meta: {page, limit, total}`. Chat and notifications use cursors.

**Rate limits (starting values)**
| Action | Limit |
|---|---|
| Login (failed attempts only) | 10 per 15 min per IP + email; 100 per 15 min per IP; 5 consecutive failures lock the account temporarily |
| Register | 100 per hour per IP (a college may share one) |
| Resend verification, forgot password | 3 per hour per email |
| Recommendations | 20 per minute per user |
| Join requests and invites | 30 per day per user |
| Chat messages | 20 per 10 s per user |
| Reports | 10 per day per user |
| Everything else | 120 per minute per user |

**Email budget:** with a daily provider cap (`MAIL_DAILY_LIMIT`), stop registration and verification emails at 70% so the rest stays available for password resets. Registration still succeeds and tells the user to resend later.

`EMAIL_IN_USE` on registration is required by synopsis test T02 and does reveal that an account exists. Rate limiting reduces abuse.

## 2. Auth

### POST `/auth/register` (Public)
```json
{ "name": "Asha Verma", "email": "asha@example.com", "password": "a-long-passphrase",
  "ageConfirmed": true, "termsVersion": "1.0", "privacyVersion": "1.0" }
```
`201` → `{ "data": { "userId": "...", "message": "Check your email to verify." } }`
Errors: `VALIDATION_ERROR`, `EMAIL_IN_USE`.

### POST `/auth/login` (Public)
`{ "email", "password" }` → `200`, sets `axora_rt` cookie:
```json
{ "data": { "accessToken": "...", "expiresIn": 900,
  "user": { "id": "...", "name": "Asha Verma", "emailVerified": true, "role": "user" } } }
```
Errors: `INVALID_CREDENTIALS` (also used for locked and unknown accounts), `ACCOUNT_SUSPENDED` (only after a correct password).

### Other auth routes
| Method and path | Access | Body | Result |
|---|---|---|---|
| POST `/auth/verify-email` | Public | `{token}` | 200; token is single use |
| POST `/auth/resend-verification` | Public | `{email}` | Always 202 |
| POST `/auth/refresh` | Cookie | none | New access token and rotated cookie |
| POST `/auth/logout` | Cookie | none | 204 |
| POST `/auth/logout-all` | Auth | none | 204 |
| POST `/auth/forgot-password` | Public | `{email}` | Always 202 |
| POST `/auth/reset-password` | Public | `{token, password}` | 200; revokes sessions |
| POST `/auth/change-password` | Auth | `{currentPassword, newPassword}` | 200; revokes other sessions |

`refresh` and `logout` require an allowed `Origin` and the header `X-Requested-With: axora`.

### Continue with Google
| Method and path | Access | Result |
|---|---|---|
| GET `/auth/google/start` | Public | 302 to Google; sets the OAuth cookie |
| GET `/auth/google/callback` | Public | Always a 302 to `APP_ORIGIN` (see below) |
| GET `/auth/google/pending` | Sign-up cookie | `{name, email}` |
| POST `/auth/google/complete` | Sign-up cookie | `{ageConfirmed, termsVersion, privacyVersion}`; 201, same body and refresh cookie as login |
| POST `/auth/google/link/start` | Auth | `{password}`; returns `{url}` and sets the OAuth cookie |
| DELETE `/auth/google/link` | Auth | `{password}`; 204 |

`complete`, `link/start` and `unlink` require an allowed `Origin` and `X-Requested-With: axora`.

**Callback outcomes**
| Case | Redirect |
|---|---|
| Known `googleId`, active | Set refresh cookie → `/auth/callback` (the page calls `/auth/refresh`) |
| Known `googleId`, suspended | `/login?error=suspended` |
| No account with this email | `/auth/google/complete` |
| Email has a verified account | `/login?error=account_exists`: log in with password, then connect Google in Settings |
| Email has an unverified account and Google is authoritative (`@gmail.com`, or verified email with `hd`) | Delete the unverified account and its data → `/auth/google/complete` |
| Email has another unverified account | `/login?error=account_exists`: use Forgot password |
| Google email not verified | `/login?error=google_email_unverified` |
| User cancels | `/login?error=google_cancelled` |
| Bad state, nonce, code or token | `/login?error=google_failed` |
| Linking: success | `/settings?google=linked`; requires the starting session to still be valid |
| Linking: Google account already used | `/settings?error=google_in_use` |

A Google sign-up is verified at creation and records consent. If the pending sign-up has expired, `pending` and `complete` return `INVALID_TOKEN`.

**Google-only accounts** have no password. Password login returns `INVALID_CREDENTIALS`. They set a password through Forgot password. Change password, delete, export and unlink return 409 `PASSWORD_NOT_SET` until then. Unlinking is never allowed to leave an account without a login method.

**Reset on an unverified account** proves email ownership: mark it verified and clear any profile data entered before verification.

Rate limit for `start` and `callback`: 100 per 15 minutes per IP.

## 3. Current user

| Method and path | Access | Purpose |
|---|---|---|
| GET `/me` | Auth | Account, completeness, `consentRequired`, `hasPassword`, `googleLinked` |
| PATCH `/me` | Auth | `{name}` |
| GET `/me/profile` | Auth | Own profile |
| PUT `/me/profile` | Auth | Replace editable profile fields |
| GET `/me/projects?relation=owned\|member` | User | My projects |
| GET `/me/requests?type=request\|invite&status=` | User | My requests and invitations |
| POST `/me/consents` | Auth | `{termsVersion, privacyVersion}` |
| GET `/me/export` | Auth | JSON download of own data; requires `X-Current-Password`; 3 per day |
| DELETE `/me` | Auth | `{password}`; 204 or `OWNS_ACTIVE_PROJECT` |
| GET `/me/blocks` | User | Blocked users |

Log redaction must cover `X-Current-Password`.

### PUT `/me/profile`
```json
{ "headline": "Frontend developer", "bio": "I build accessible web apps.",
  "userType": "student", "skillIds": ["...", "...", "..."], "interests": ["web", "ai_ml"],
  "experienceLevel": "intermediate", "goals": ["hackathon"],
  "availability": "available", "hoursPerWeek": 10,
  "links": { "github": "https://github.com/example" }, "isDiscoverable": true }
```
Response adds read-only `isComplete`, `matchEligible`, `missingFields`, `reputation: {score, count}`.

## 4. Skills, users and safety

| Method and path | Access | Purpose |
|---|---|---|
| GET `/skills?q=jav&limit=10` | Auth | Search names and aliases |
| GET `/meta` | Public | Enums and current policy versions |
| GET `/users/:userId` | User | Public profile; never email |
| GET `/users/:userId/reviews` | User | Visible reviews, paginated |
| PUT `/users/:userId/block` | User | 204 |
| DELETE `/users/:userId/block` | User | 204 |
| POST `/reports` | User (`skill_request`: Auth) | `{targetType, targetId, reason, details}`; `targetId` omitted for `skill_request`. Caller must be able to see the target. 201 |

## 5. Projects

### POST `/projects` (User)
```json
{ "title": "Campus event finder", "description": "A web app that lists and recommends college events to students.",
  "domain": "web", "requiredSkillIds": ["...", "..."], "preferredExperience": "any",
  "hoursPerWeek": 8, "teamSize": 4 }
```
`201` → the project.

| Method and path | Access | Notes |
|---|---|---|
| GET `/projects` | User | Query: `q`, `domain`, `skillId` (repeatable), `status` (default `open,in_progress`), `recruiting`, `sort=newest\|oldest` |
| GET `/projects/recommended` | User | Needs a complete profile, else `PROFILE_INCOMPLETE`; top 20 |
| GET `/projects/:projectId` | User | Includes `viewer: {relation, membershipId, canRequestAt, inviteRequired}` |
| PATCH `/projects/:projectId` | Owner | Any create field plus `isRecruiting`; only while `open` or `in_progress` |
| POST `/projects/:projectId/status` | Owner | `{status}`; follows PRD PRJ-4 |

`sort` values and filters are allow-listed. Register `/projects/recommended` before `/:projectId`.

## 6. Matching

### GET `/projects/:projectId/recommendations?limit=20` (Owner)
```json
{ "data": [ {
    "user": { "id": "...", "name": "Ravi", "headline": "Backend developer",
              "reputation": { "score": null, "count": 0 } },
    "matchScore": 83,
    "breakdown": { "skill": 1.0, "text": 0.40, "interest": 1.0, "experience": 1.0, "availability": 0.5 },
    "matchedSkills": [ { "id": "...", "name": "Node.js" } ],
    "missingSkills": [],
    "relation": "none", "membershipId": null
  } ],
  "meta": { "engine": "nlp", "scoringVersion": "v1", "poolSize": 42 } }
```
Check: 0.45 + 0.08 + 0.15 + 0.10 + 0.05 = 0.83.

`relation` (here and in `viewer`) is `owner`, `none` or a `memberStatus` value; `membershipId` is set whenever a record exists. `REQUEST_COOLDOWN` returns `canRequestAt` in `details`.

`engine` is `nlp` or `basic`; in `basic`, `breakdown.text` is null. Errors: `FORBIDDEN`, `PROJECT_CLOSED` (completed, cancelled, full or not recruiting).

## 7. Team

| Method and path | Access | Body | Result |
|---|---|---|---|
| POST `/projects/:projectId/join-requests` | User | `{message?}` | 201 membership (`requested`) |
| POST `/projects/:projectId/invitations` | Owner | `{userId, message?}` | 201 membership (`invited`) |
| GET `/projects/:projectId/requests?status=requested,invited` | Owner | | Paginated |
| POST `/memberships/:membershipId/accept` | Owner for `requested`; invitee for `invited` | | `active` |
| POST `/memberships/:membershipId/reject` | Owner (`requested`) | | `rejected` |
| POST `/memberships/:membershipId/decline` | Invitee (`invited`) | | `declined` |
| POST `/memberships/:membershipId/withdraw` | Requester, or owner for `invited` | | `withdrawn` |
| GET `/projects/:projectId/members` | User | | Active members |
| POST `/projects/:projectId/leave` | Member except owner | | 204 |
| DELETE `/projects/:projectId/members/:userId` | Owner | | 204 |

Rules: join requests require a complete profile; invitees must pass match eligibility (`NOT_ELIGIBLE`); an existing live relationship returns `ALREADY_EXISTS`; blocked pairs get `NOT_FOUND`. Accept rechecks blocks and both account statuses. Recommended projects exclude blocked owners. Ownership cannot be transferred in v1.

## 8. Tasks

| Method and path | Access | Purpose |
|---|---|---|
| GET `/projects/:projectId/tasks` | Member | All tasks (max 500) |
| POST `/projects/:projectId/tasks` | Member | `{title, description?, status?, assigneeId?, deadline?}` |
| PATCH `/tasks/:taskId` | Member | `{version, title?, description?, assigneeId?, deadline?}` |
| POST `/tasks/:taskId/move` | Member | `{version, status, beforeTaskId?, afterTaskId?}` |
| DELETE `/tasks/:taskId?version=3` | Owner, or a creator who is still an active member | 204 |

`beforeTaskId` is the card directly above the target position and `afterTaskId` the card directly below. Both must be in the target column. Omit both to append. A mismatched version returns `STALE_VERSION` with the current task in `details`. Tasks are read-only once the project is completed or cancelled.

## 9. Chat

| Method and path | Access | Purpose |
|---|---|---|
| GET `/projects/:projectId/messages?limit=50&beforeSeq=` | Member | Older history |
| GET `/projects/:projectId/messages?afterSeq=120` | Member | Catch up, oldest first; repeat while `meta.hasMore` |
| POST `/projects/:projectId/messages` | Member | `{text, clientMessageId}`; fallback when socket is down |
| DELETE `/messages/:messageId` | Sender who is still a member | Soft delete |

Chat is read-only once the project is completed or cancelled. Hidden and deleted messages return `text: null`.

Message:
```json
{ "id": "...", "projectId": "...", "seq": 121, "sender": { "id": "...", "name": "Ravi" },
  "text": "Pushed the API.", "clientMessageId": "uuid", "createdAt": "2027-01-10T09:00:00Z", "deleted": false }
```

## 10. Socket.IO events
Connect to the API origin with `auth: { token: accessToken }`. Allowed origins are checked. Authentication failure returns `connect_error` with `UNAUTHENTICATED`.

| Direction | Event | Payload | Acknowledgement |
|---|---|---|---|
| client → server | `chat:join` | `{projectId}` | `{ok, lastSeq}` or `{ok:false, error}` |
| client → server | `chat:leave` | `{projectId}` | `{ok}` |
| client → server | `chat:send` | `{projectId, text, clientMessageId}` | `{ok, message}` or `{ok:false, error}` |
| server → client | `chat:message` | message object | |
| server → client | `chat:updated` | message object, after delete, hide or unhide | |
| server → client | `task:changed` | `{projectId, action, taskId, task?}` | |
| server → client | `membership:revoked` | `{projectId}` | |
| server → client | `notification:new` | notification object | |

`chat:send` shares validation, permissions and rate limits with the REST route. Join the room first, then fetch `afterSeq`, and deduplicate by message ID. After a reconnect, also reload the displayed message range so deletions and moderation made while offline are applied.

## 11. Reviews and notifications

| Method and path | Access | Purpose |
|---|---|---|
| GET `/projects/:projectId/reviews/eligible` | Member at completion | Teammates still reviewable, and deadline |
| POST `/projects/:projectId/reviews` | Member at completion | `{revieweeId, rating, comment?}` → 201 |
| GET `/notifications?cursor=&limit=20` | Auth | Returns `meta: {nextCursor, unreadCount}` |
| POST `/notifications/:id/read` | Auth | 204; own only |
| POST `/notifications/read-all` | Auth | 204 |

Review errors: `NOT_ELIGIBLE`, `ALREADY_EXISTS`.

## 12. Admin (Admin role; every write is audit logged)

| Method and path | Purpose |
|---|---|
| GET `/admin/reports?status=open` | Queue |
| GET `/admin/reports/:reportId` | Detail and evidence snapshot |
| POST `/admin/reports/:reportId/resolve` | `{status: "resolved"\|"dismissed", note}` |
| GET `/admin/users?q=&status=` | Search accounts |
| POST `/admin/users/:userId/suspend` | `{reason}`; revokes sessions and sockets |
| POST `/admin/users/:userId/unsuspend` | Restore |
| POST `/admin/content/:type/:id/hide` | `type`: `project`, `message`, `review`; `{reason}` |
| POST `/admin/content/:type/:id/unhide` | Restore |
| POST `/admin/skills` | `{name, slug, aliases}` |
| PATCH `/admin/skills/:skillId` | Edit or deactivate |
| GET `/admin/audit-logs` | Paginated |

An admin cannot suspend themselves. There is no route to browse private chats.

## 13. Health
| Path (under base URL) | Meaning |
|---|---|
| GET `/health` | Process alive |
| GET `/ready` | Database reachable; 503 otherwise |

## 14. Internal matcher API
Not public to browsers. Header `X-Matcher-Key`. Limit: 500 items, 2 MB.

### POST `/v1/rank/candidates`
```json
{ "scoringVersion": "v1", "limit": 20,
  "project": { "text": "...", "skillIds": ["a","b"], "domain": "web",
               "preferredExperience": "any", "hoursPerWeek": 8 },
  "candidates": [ { "id": "u1", "text": "...", "skillIds": ["a"], "interests": ["web"],
                    "experienceLevel": "beginner", "hoursPerWeek": 4 } ] }
```
Response:
```json
{ "scoringVersion": "v1",
  "results": [ { "id": "u1", "score": 0.605,
    "breakdown": { "skill": 0.5, "text": 0.4, "interest": 1, "experience": 1, "availability": 0.5 },
    "matchedSkillIds": ["a"], "missingSkillIds": ["b"] } ] }
```
Check: 0.225 + 0.08 + 0.15 + 0.10 + 0.05 = 0.605.

### POST `/v1/rank/projects`
Same factors, with `user` as the anchor and `projects` as items (each has `id`, `text`, `skillIds`, `domain`, `preferredExperience`, `hoursPerWeek`).

`GET /health` returns `{status, scoringVersion}`.

## 15. Mapping from synopsis §7.2

| Synopsis | v1 |
|---|---|
| POST `/api/auth/register`, `/login` | `/api/v1/auth/register`, `/login` |
| GET/PUT `/api/users/profile` | GET/PUT `/api/v1/me/profile` |
| POST/GET `/api/projects` | `/api/v1/projects` |
| POST `/api/projects/:id/join` | `/api/v1/projects/:projectId/join-requests` |
| GET `/api/matches/:projectId` (Authenticated) | `/api/v1/projects/:projectId/recommendations` (**Owner only**) |
| `/api/projects/:id/tasks` | `/api/v1/projects/:projectId/tasks`, `/api/v1/tasks/:taskId` |
| POST `/api/projects/:id/reviews` | `/api/v1/projects/:projectId/reviews` |
