# AXORA: Database Schema

MongoDB with Mongoose.

## 1. Conventions
- `_id` is an ObjectId. All collections have `createdAt` and `updatedAt` unless noted.
- Dates are UTC. The UI converts to local time.
- Mongoose: `strict: 'throw'`, `runValidators: true` on updates, `autoIndex: false` in production.
- `ref → x` is a reference. MongoDB does not enforce it; services must.
- Fields marked **R** are required.

### Shared enums (`backend/src/shared`)
| Enum | Values |
|---|---|
| userType | `student`, `developer`, `freelancer` |
| experienceLevel | `beginner` (1), `intermediate` (2), `advanced` (3) |
| preferredExperience | `any`, `beginner`, `intermediate`, `advanced` |
| availability | `available`, `unavailable` |
| domain (also interests) | `web`, `mobile`, `ai_ml`, `data`, `cybersecurity`, `cloud_devops`, `blockchain`, `iot`, `game`, `design`, `open_source`, `other` |
| goal | `academic_project`, `hackathon`, `side_project`, `startup`, `freelance`, `learning` |
| projectStatus | `open`, `in_progress`, `completed`, `cancelled` |
| memberStatus | `requested`, `invited`, `active`, `rejected`, `declined`, `withdrawn`, `left`, `removed`, `cancelled` |
| taskStatus | `todo`, `in_progress`, `review`, `done` |

## 2. Relationships
```mermaid
erDiagram
  USERS ||--o| PROFILES : has
  USERS ||--o{ PROJECTS : owns
  USERS ||--o{ PROJECTMEMBERS : participates
  PROJECTS ||--o{ PROJECTMEMBERS : has
  PROJECTS ||--o{ TASKS : has
  PROJECTS ||--o{ MESSAGES : has
  PROJECTS ||--o{ REVIEWS : has
  USERS ||--o{ REVIEWS : receives
  SKILLS }o--o{ PROFILES : tagged
  SKILLS }o--o{ PROJECTS : requires
  USERS ||--o{ SESSIONS : has
  USERS ||--o{ NOTIFICATIONS : gets
```

## 3. Core collections

### 3.1 `users` (account and security only)
| Field | Type | Rules |
|---|---|---|
| name | String | **R**, 2-80 |
| email | String | **R**, lowercase, trimmed, ≤254, unique |
| passwordHash | String | Argon2id, `select: false`; absent for Google-only accounts and after deletion |
| googleId | String | Google `sub`; `select: false`; removed on deletion |
| emailVerifiedAt | Date | null until verified |
| role | String | `user` (default) or `admin`; never writable through the API |
| accountStatus | String | `active`, `suspended`, `deleted` |
| suspendedReason | String | admin only |
| failedLoginCount | Number | default 0 |
| lockedUntil | Date | temporary lock |
| lastActiveAt | Date | updated at most every 15 min |
| accessVersion | Number | default 0; concurrency guard for accept, block, suspend and delete |
| deletedAt | Date | |

Indexes: `{email:1}` unique; `{googleId:1}` unique with `partialFilterExpression: {googleId: {$exists: true}}` (never store null or empty); `{accountStatus:1, createdAt:-1}`.

### 3.2 `profiles` (one per user)
| Field | Type | Rules |
|---|---|---|
| userId | ObjectId ref → users | **R**, unique |
| headline | String | ≤120 |
| bio | String | ≤1000 |
| userType | enum | |
| skillIds | [ObjectId ref → skills] | ≤30, unique |
| interests | [domain] | ≤8, unique |
| experienceLevel | enum | |
| goals | [goal] | ≤6 |
| availability | enum | default `available` |
| hoursPerWeek | Number | integer 1-80 |
| links | {github, linkedin, portfolio} | `https` only, ≤200 each |
| isDiscoverable | Boolean | default true |
| isComplete | Boolean | server computed |
| matchEligible | Boolean | server computed |
| lastActiveAt | Date | copy of the account value, used for ordering |
| ratingSum | Number | default 0, server only |
| ratingCount | Number | default 0, server only |

`isComplete` = ≥3 skills, ≥1 interest, experience and hours set.
`matchEligible` = verified AND account active AND complete AND discoverable AND available. Recompute it in one service function whenever any input changes.
`reputationScore` is derived: `(17.5 + ratingSum) / (5 + ratingCount)`, or null when count is 0.

Indexes: `{userId:1}` unique; `{matchEligible:1, skillIds:1}`; `{matchEligible:1, interests:1, lastActiveAt:-1}`.

> Synopsis Appendix A keeps these fields in `users`. They are split so a public query cannot accidentally return `passwordHash`.

### 3.3 `skills`
| Field | Type | Rules |
|---|---|---|
| name | String | **R**, display name, e.g. `JavaScript` |
| slug | String | **R**, unique, e.g. `javascript` |
| aliases | [String] | normalised, e.g. `js` |
| category | String | optional |
| isActive | Boolean | default true |

Indexes: `{slug:1}` unique; `{aliases:1}` unique multikey with `partialFilterExpression: {"aliases.0": {$exists: true}}`, so skills with an empty array do not collide. The service must also stop one alias matching another skill's slug, and reject duplicates within one array.

Normalise: trim, lowercase, collapse spaces, then look up slug or alias. Keep `+`, `#` and `.` meaningful (`c`, `cpp`, `csharp` are separate). Users choose from the catalogue; missing skills are requested through a report with target type `skill_request`. Seed about 150 skills.

### 3.4 `projects`
| Field | Type | Rules |
|---|---|---|
| ownerId | ObjectId ref → users | **R** |
| title | String | **R**, 5-100 |
| description | String | **R**, 30-3000 |
| domain | enum | **R** |
| requiredSkillIds | [ObjectId] | **R**, 1-15, unique |
| preferredExperience | enum | default `any` |
| hoursPerWeek | Number | **R**, 1-80 |
| teamSize | Number | **R**, 2-10, includes owner, never below memberCount |
| memberCount | Number | default 1, server only |
| isRecruiting | Boolean | default true |
| status | projectStatus | default `open` |
| membersAtCompletion | [ObjectId] | set once |
| completedAt, cancelledAt | Date | |
| isHidden | Boolean | moderation |

Indexes: `{status:1, domain:1, createdAt:-1}`; `{requiredSkillIds:1, status:1}`; `{ownerId:1, createdAt:-1}`; text index on `{title, description}`.

Capacity update (inside the accept transaction):
```js
Project.updateOne(
  { _id, status: { $in: ['open', 'in_progress'] }, isHidden: false,
    $expr: { $lt: ['$memberCount', '$teamSize'] } },
  { $inc: { memberCount: 1 } }, { session });
// modifiedCount 0: abort with PROJECT_FULL or PROJECT_CLOSED
```
`isRecruiting=false` blocks new requests and invites. Existing ones can still be accepted.

### 3.5 `projectMembers`
One document per user and project. It covers requests, invitations and membership.

| Field | Type | Rules |
|---|---|---|
| projectId, userId | ObjectId | **R** |
| role | String | `owner` or `member` |
| joinStatus | memberStatus | **R** |
| source | String | `owner`, `request`, `invite` |
| message | String | ≤500 |
| matchSnapshot | Object | `{score, version, engine}` at invite time, computed by the server |
| requestedAt, respondedAt, joinedAt, endedAt | Date | |
| rejectedAt, removedAt | Date | restrictions; cleared **only** when the user becomes active |
| history | [{status, at, byUserId}] | capped at the latest 20 |
| assignmentVersion | Number | default 0; concurrency guard for task assignment |

Indexes: `{projectId:1, userId:1}` **unique**; `{userId:1, joinStatus:1}`; `{projectId:1, joinStatus:1, createdAt:-1}`.

**State rules**
| From | To | Who |
|---|---|---|
| none | requested | user |
| none | invited | owner |
| requested | active / rejected | owner |
| requested | withdrawn | user |
| invited | active / declined | user |
| invited | withdrawn | owner |
| active | left | member (not owner) |
| active | removed | owner |
| withdrawn, left, declined, cancelled | requested or invited | user or owner |
| rejected | requested after 7 days; invited any time | user or owner |
| removed | invited only | owner |
| requested, invited | cancelled | system (project closed, account deleted or suspended, or either side blocks the other) |

**Restrictions on every new request, whatever the current status:** if `removedAt` is set, only an invite is allowed (`INVITE_REQUIRED`). If `rejectedAt` is under 7 days old, refuse (`REQUEST_COOLDOWN`). A later decline, withdrawal or cancellation does not clear them.

**Accept transaction:** recheck that the owner and joining user are both active and not blocked in either direction. Write to both user documents (for example, increment an `accessVersion` field) so a simultaneous suspension, deletion or block conflicts. Block creation does the same.

Change state with a filter on the expected current status, so two simultaneous actions cannot both succeed.

### 3.6 `tasks`
| Field | Type | Rules |
|---|---|---|
| projectId | ObjectId | **R** |
| title | String | **R**, 1-150 |
| description | String | ≤2000 |
| status | taskStatus | default `todo` |
| position | Number | order within a column |
| assigneeId | ObjectId | null or active member |
| createdBy | ObjectId | **R** |
| deadline | Date | optional |
| completedAt | Date | set on entering `done`, cleared on leaving |
| version | Number | default 1, incremented on every change |

Indexes: `{projectId:1, status:1, position:1}`; `{assigneeId:1, status:1}`.

Positions use gaps of 1000. A move takes the midpoint; when the gap falls below 0.001, renumber the column in a transaction. Updates filter on `{_id, version}`. Limit: 500 tasks per project.

### 3.7 `messages`
| Field | Type | Rules |
|---|---|---|
| projectId, senderId | ObjectId | **R** |
| seq | Number | **R**, per project, increasing |
| text | String | 1-2000; required only while `deletedAt` is null (conditional validator); removed on sender delete |
| clientMessageId | String (UUID) | **R** |
| deletedAt | Date | sender delete |
| isHidden | Boolean | moderation |
| createdAt | Date | server time |

Indexes: `{projectId:1, seq:1}` unique; `{projectId:1, senderId:1, clientMessageId:1}` unique.

### 3.8 `chatCounters`
`{_id: projectId, lastSeq: Number}`. Incremented with `findOneAndUpdate` (`$inc`, upsert) in the message transaction. Kept separate so chat does not conflict with project edits.

### 3.9 `reviews`
| Field | Type | Rules |
|---|---|---|
| projectId, reviewerId, revieweeId | ObjectId | **R** |
| rating | Number | **R**, integer 1-5 |
| comment | String | ≤500 |
| isHidden | Boolean | moderation |

Indexes: `{projectId:1, reviewerId:1, revieweeId:1}` unique; `{revieweeId:1, createdAt:-1}`.

Checks: reviewer ≠ reviewee; both in `membersAtCompletion`; project completed ≤30 days ago; reviewee not deleted. Hiding subtracts the rating once; unhiding adds it once, both guarded by the current `isHidden` value.

## 4. Supporting collections

| Collection | Fields | Indexes |
|---|---|---|
| `sessions` | userId, familyId, tokenHash, userAgent, rotatedAt, revokedAt, expiresAt | `tokenHash` unique; `userId`; `familyId`; TTL on `expiresAt` |
| `authTokens` | userId, type (`verify_email`, `reset_password`), tokenHash, usedAt, expiresAt | `tokenHash` unique; `{userId,type}`; TTL on `expiresAt` |
| `consents` | userId, termsVersion, privacyVersion, ageConfirmed, acceptedAt (append only) | `{userId, acceptedAt:-1}` |
| `notifications` | userId, type, data {projectId, actorId, entityId}, readAt | `{userId, createdAt:-1}`; `{userId, readAt}`; TTL 90 days |
| `blocks` | blockerId, blockedId | `{blockerId, blockedId}` unique; `blockedId` |
| `reports` | reporterId, targetType (`user`, `project`, `message`, `review`, `skill_request`), targetId, reason, details ≤1000, snapshot, status (`open`, `resolved`, `dismissed`), resolutionNote, handledBy, handledAt | `{status, createdAt}`; unique `{reporterId, targetType, targetId}` partial on `status: open` and `targetId` present |
| `deletionOutbox` | userId, deletedAt, sentAt | `userId` unique; `sentAt` |
| `mailCounters` | `_id` = UTC date, count | `_id`; used for the email budget |
| `auditLogs` | actorId, action, targetType, targetId, meta (append only) | `{createdAt:-1}`; `{targetType, targetId}` |

`reason`: `spam`, `harassment`, `fake_profile`, `inappropriate`, `unfair_review`, `other`.
`notification.type`: `join_requested`, `request_accepted`, `request_rejected`, `invite_received`, `invite_accepted`, `invite_declined`, `member_left`, `member_removed`, `task_assigned`, `project_completed`, `project_cancelled`, `review_received`.

TTL deletion is not instant: always check `expiresAt` in code.

## 5. Data lifecycle

### Account deletion
Blocked while the user owns an `open` or `in_progress` project. In one transaction:
1. `users`: name → `Deleted user`; email → `deleted+<id>@deleted.invalid`; remove passwordHash and googleId; status `deleted`.
2. Delete profile, sessions, auth tokens, notifications and blocks.
3. In `open` or `in_progress` projects only: active memberships → `left`, adjust counts and unassign open tasks. Pending rows → `cancelled`. Clear all request messages. Completed and cancelled projects keep their team history, shown as "Deleted user".
4. Reviews received are no longer shown because the public profile and review routes return 404 for deleted users. Do not use `isHidden`, which is for moderation.
5. Keep messages and written reviews, shown as "Deleted user". Tell users this in the privacy policy.
6. Keep reports, audit logs and consent records only for the approved retention period.

Free text may still contain personal data, so anonymisation is not complete erasure. Offer a request route for removing specific content.

### Retention (proposed; needs legal review)
| Data | Retention |
|---|---|
| Unverified accounts | 7 days |
| Expired sessions and tokens | TTL |
| Notifications | 90 days |
| Security and access logs | At least 1 year pending review of DPDP Rules log retention |
| Resolved reports and audit logs | 1 year |
| Backups | 30 days, rolling |

**Cleanup job:** `scripts/cleanup.js` runs daily from a scheduler. It is idempotent and logs counts. It deletes unverified accounts older than 7 days with their profile, sessions, tokens and consents. It deletes resolved or dismissed reports 1 year after `handledAt`, and audit logs after 1 year. TTL indexes cover only sessions, tokens and notifications.

**Deletion ledger:** an append-only record `{userId, deletedAt}` stored encrypted in a separate database (`DELETION_LEDGER_URI`), **outside** the application cluster and its backups. Account deletion records a pending entry in `deletionOutbox` (`{userId, deletedAt, sentAt}`) in the same transaction; a retried job copies it to the ledger. After any restore, replay the ledger before reopening the app. Keep entries longer than the oldest backup.

## 6. Seed and migrations
- `scripts/seed-skills.js`: idempotent catalogue and aliases.
- `scripts/create-admin.js`: promotes a verified user; no public route can create an admin.
- `scripts/sync-indexes.js`: run on deploy; review index removals first.
- `scripts/seed-demo.js`: synthetic data; refuses to run in production.
- Numbered migration files; each change is backward compatible for one release.

## 7. Storage note
At 0.5 GB, a free cluster is only for development and demos. Monitor storage, especially messages, and move to a larger tier before it reaches 70%.
