# AXORA: Acceptance Criteria

This document turns each requirement in `PRD.md` into checks that pass or fail. If it conflicts with the PRD, database schema or API documentation, fix the documents before writing code.

## How to use
- A requirement is **done** only when all its boxes pass, along with the global criteria below and the definition of done in `task.md`.
- **P0** blocks launch. **P1** ships in v1 but can follow the closed beta.
- IDs have the form `AC-<requirement>.<number>`. Use them in test names, for example `AC-TEAM-2.2 last seat cannot be taken twice`.
- `T01`-`T11` are the synopsis test cases.
- Tick a box only after testing it. Record failures as issues.

## 0. Global criteria (every feature)
- [ ] **AC-G.1** A protected request without a valid token returns 401. *(T10)*
- [ ] **AC-G.2** An unverified user calling a "User" route gets 403 `EMAIL_NOT_VERIFIED`.
- [ ] **AC-G.3** A suspended user's existing token and socket stop working at once.
- [ ] **AC-G.4** A logged-in user without permission gets 403, or 404 where the resource must stay hidden. Nothing changes in the database. *(T10)*
- [ ] **AC-G.5** Invalid input or an unknown field returns 400 `VALIDATION_ERROR` with a `requestId`.
- [ ] **AC-G.6** No response or log contains a password, password hash, token or cookie. Logs contain no chat text.
- [ ] **AC-G.7** Exceeding a limit in the API documentation returns 429 with `Retry-After`.
- [ ] **AC-G.8** Every data screen handles loading, empty, error and offline states.
- [ ] **AC-G.9** Every flow works by keyboard and at 360 px width.

## 1. Authentication

### AUTH-1: Register (P0)
- [ ] **AC-AUTH-1.1** Given valid name, email, password, age confirmation and current policy versions, when the visitor registers, then the response is 201, an unverified account and a consent record exist, and a verification email is requested. *(T01)*
- [ ] **AC-AUTH-1.2** Passwords of 10 and 128 characters are accepted. Passwords of 9 and 129 are rejected.
- [ ] **AC-AUTH-1.3** Registration without the 18+ confirmation or policy acceptance is rejected and creates no account.
- [ ] **AC-AUTH-1.4** An existing email, in any letter case or with surrounding spaces, returns 409 `EMAIL_IN_USE`. *(T02)*
- [ ] **AC-AUTH-1.5** Sending `role` or `emailVerifiedAt` is rejected.

### AUTH-2: Verify email (P0)
- [ ] **AC-AUTH-2.1** A valid link used within 24 hours verifies the account.
- [ ] **AC-AUTH-2.2** A used, expired or altered token returns 400 `INVALID_TOKEN`.
- [ ] **AC-AUTH-2.3** Resend returns 202 whether or not the email exists.
- [ ] **AC-AUTH-2.4** An unverified user can edit their profile, cannot create or join projects, and never appears in recommendations.
- [ ] **AC-AUTH-2.5** If the email provider fails, or the registration email budget is used up, the account is still created and the user can resend later.

### AUTH-3: Login and logout (P0)
- [ ] **AC-AUTH-3.1** Correct credentials return an access token and set the refresh cookie with HttpOnly, SameSite=Strict, the auth path and, in production, Secure. *(T01)*
- [ ] **AC-AUTH-3.2** Wrong password, unknown email and locked account return the same 401 `INVALID_CREDENTIALS` response. *(T02)*
- [ ] **AC-AUTH-3.3** Five consecutive failures lock the account temporarily. Successful logins do not count towards the failed-login limits.
- [ ] **AC-AUTH-3.4** After logout, both the refresh token and that session's access token are refused.
- [ ] **AC-AUTH-3.5** A suspended user sees `ACCOUNT_SUSPENDED` only after entering the correct password.

### AUTH-4: Persistent session (P0)
- [ ] **AC-AUTH-4.1** Reloading the page keeps a valid user logged in.
- [ ] **AC-AUTH-4.2** Each refresh issues a new refresh token.
- [ ] **AC-AUTH-4.3** Reusing a rotated token revokes the whole session family, including its access tokens.
- [ ] **AC-AUTH-4.4** Two open tabs refreshing together do not log the user out.
- [ ] **AC-AUTH-4.5** Refresh or logout from a disallowed origin, or without `X-Requested-With: axora`, is refused.

### AUTH-5: Password reset (P0)
- [ ] **AC-AUTH-5.1** Forgot password returns the same 202 response for known and unknown emails.
- [ ] **AC-AUTH-5.2** A reset link works once, within 30 minutes. Otherwise it returns `INVALID_TOKEN`.
- [ ] **AC-AUTH-5.3** After reset, the old password fails and every earlier session and access token is refused.

### AUTH-6: Change password and log out everywhere (P1)
- [ ] **AC-AUTH-6.1** A wrong current password changes nothing.
- [ ] **AC-AUTH-6.2** A successful change revokes all other sessions and keeps the current one.
- [ ] **AC-AUTH-6.3** Log out everywhere revokes all sessions and disconnects their sockets.

### AUTH-7: Continue with Google (P0)
- [ ] **AC-AUTH-7.1** A new Google user has no account until confirming 18+ and accepting policies; then a verified account and consent record exist.
- [ ] **AC-AUTH-7.2** A returning Google user logs in to the same account, identified by Google `sub`.
- [ ] **AC-AUTH-7.3** A missing or wrong state, nonce, PKCE verifier, audience or expired token creates no session.
- [ ] **AC-AUTH-7.4** An existing verified email account is never linked or entered silently.
- [ ] **AC-AUTH-7.5** An attacker's earlier unverified password account gives the attacker no access after the real owner signs in with Google or resets the password.
- [ ] **AC-AUTH-7.6** No token or client secret appears in a URL, frontend bundle or log.
- [ ] **AC-AUTH-7.7** Cancelling shows a clear message. Suspended users get no session.
- [ ] **AC-AUTH-7.8** Linking needs the password and a valid session. A Google account cannot link to two users.
- [ ] **AC-AUTH-7.9** A Google-only user gets `PASSWORD_NOT_SET` where a password is required, and can set one.
- [ ] **AC-AUTH-7.10** After account deletion, the same Google account can sign up again with none of the old data.

## 2. Profile

### PRO-1: Structured profile (P0)
- [ ] **AC-PRO-1.1** All profile fields persist after saving, reloading and logging in again. *(T03)*
- [ ] **AC-PRO-1.2** Values outside the schema limits are rejected, including more than 30 skills, 81 weekly hours and non-`https` links.
- [ ] **AC-PRO-1.3** `ratingSum`, `ratingCount`, `isComplete` and `matchEligible` cannot be set by the client.

### PRO-2: Normalised skills (P0)
- [ ] **AC-PRO-2.1** Searching "JS", "js " or "JavaScript" leads to the same catalogue skill.
- [ ] **AC-PRO-2.2** `C`, `C++` and `C#` remain three different skills.
- [ ] **AC-PRO-2.3** Duplicate or unknown skill IDs are rejected.
- [ ] **AC-PRO-2.4** Running the seed script twice creates no duplicates, including for skills with no aliases.
- [ ] **AC-PRO-2.5** A logged-in user, verified or not, can request a missing skill.

### PRO-3: Completeness gate (P0)
- [ ] **AC-PRO-3.1** A profile with at least 3 skills, 1 interest, experience level and weekly hours is complete.
- [ ] **AC-PRO-3.2** Removing any one of these makes it incomplete, lists it in `missingFields` and removes the user from recommendations.
- [ ] **AC-PRO-3.3** An incomplete user sending a join request gets 422 `PROFILE_INCOMPLETE`.

### PRO-4: Visibility (P0)
- [ ] **AC-PRO-4.1** Turning off discoverability, or setting availability to unavailable, excludes the user from the next recommendation request.
- [ ] **AC-PRO-4.2** Turning both back on restores eligibility if all other conditions are met.

### PRO-5: Public profile (P0)
- [ ] **AC-PRO-5.1** The public profile contains no email, password hash, role, security fields or suspension reason.
- [ ] **AC-PRO-5.2** Deleted users and blocked pairs get 404.

## 3. Projects

### PRJ-1: Create (P0)
- [ ] **AC-PRJ-1.1** A valid project returns 201 and appears in the feed at once. *(T04)*
- [ ] **AC-PRJ-1.2** The creator becomes the owner and an active member, and `memberCount` is 1. If either write fails, neither is saved.
- [ ] **AC-PRJ-1.3** 0 or 16 required skills are rejected; 1 and 15 are accepted.
- [ ] **AC-PRJ-1.4** Team size 1 or 11 is rejected; 2 and 10 are accepted.

### PRJ-2: Browse (P0)
- [ ] **AC-PRJ-2.1** Domain, skill and status filters work alone and together.
- [ ] **AC-PRJ-2.2** Pagination returns a correct total, with a maximum limit of 50.
- [ ] **AC-PRJ-2.3** Search text with special characters causes no server error.
- [ ] **AC-PRJ-2.4** The default feed shows only `open` and `in_progress` projects and never hidden ones.

### PRJ-3: Edit and recruiting (P0)
- [ ] **AC-PRJ-3.1** The owner can edit an active project. A non-owner gets 403.
- [ ] **AC-PRJ-3.2** Team size cannot drop below the current member count, even while an accept is in progress.
- [ ] **AC-PRJ-3.3** With recruiting off, new requests and invites are refused. Existing ones can still be accepted.

### PRJ-4: Lifecycle (P0)
- [ ] **AC-PRJ-4.1** `open → in_progress → completed` succeeds.
- [ ] **AC-PRJ-4.2** `open` or `in_progress` can become `cancelled`.
- [ ] **AC-PRJ-4.3** Any other change, such as `open → completed` or reopening a closed project, returns 409 `INVALID_TRANSITION`.
- [ ] **AC-PRJ-4.4** Completing or cancelling cancels pending requests and invites, and makes the board and chat read-only.
- [ ] **AC-PRJ-4.5** Completing saves the final member list in `membersAtCompletion`.

### PRJ-5: Recommended projects (P1)
- [ ] **AC-PRJ-5.1** A complete profile receives up to 20 ranked, recruiting projects.
- [ ] **AC-PRJ-5.2** Results exclude owned and joined projects, full or hidden projects, and blocked owners.
- [ ] **AC-PRJ-5.3** An incomplete profile gets `PROFILE_INCOMPLETE`.

## 4. Matching

### MAT-1: Ranked candidates (P0)
- [ ] **AC-MAT-1.1** The owner receives at most 20 results in descending score order. Anyone else gets 403.
- [ ] **AC-MAT-1.2** With all other factors equal, a candidate matching 4 of 4 required skills ranks above one matching 1 of 4. *(T05)*
- [ ] **AC-MAT-1.3** Skill 1.0, text 0.40, interest 1, experience 1 and availability 0.5 produce a match score of 83.
- [ ] **AC-MAT-1.4** A candidate with skill 0 and text below 0.05 is not listed.
- [ ] **AC-MAT-1.5** Ties sort by skill score, then user ID, and the same input gives the same order.
- [ ] **AC-MAT-1.6** The experience factor uses the absolute level difference: same level 1, one level apart 0.5, two apart 0, and preference `any` 1.
- [ ] **AC-MAT-1.7** Availability is 0.5 for 4 candidate hours on an 8-hour project, and never exceeds 1.
- [ ] **AC-MAT-1.8** Empty candidate text gives a text score of 0 without an error.
- [ ] **AC-MAT-1.9** A completed, cancelled, full or non-recruiting project returns `PROJECT_CLOSED`.

### MAT-2: Eligibility (P0)
- [ ] **AC-MAT-2.1** The owner, active members and unavailable users never appear. *(T06)*
- [ ] **AC-MAT-2.2** Hidden, unverified, incomplete, suspended and deleted users never appear.
- [ ] **AC-MAT-2.3** A block in either direction removes the pair from each other's teammate and project recommendations.

### MAT-3: Explanation (P0)
- [ ] **AC-MAT-3.1** Each result shows matched skills, missing skills and all five factor scores.
- [ ] **AC-MAT-3.2** The screen says "match score" and never presents it as a chance of success.

### MAT-4: Graceful failure (P0)
- [ ] **AC-MAT-4.1** If the matcher is down, errors or exceeds 5 seconds, the owner gets basic results with `engine: "basic"` and a visible notice.
- [ ] **AC-MAT-4.2** Basic results use the fallback formula, require skill above 0 and return `breakdown.text` as null.
- [ ] **AC-MAT-4.3** Requests without the correct matcher key are rejected by the matcher.

### MAT-5: Fairness (P0)
- [ ] **AC-MAT-5.1** The matcher request contains no name or email field.
- [ ] **AC-MAT-5.2** Changing only a candidate's name, email or reputation does not change their score.
- [ ] **AC-MAT-5.3** No gender or college field is collected or sent. The report states that free text may still contain such details.

## 5. Team formation

### TEAM-1: Join requests (P0)
- [ ] **AC-TEAM-1.1** An eligible user's request is saved as `requested` and the owner is notified. *(T07)*
- [ ] **AC-TEAM-1.2** A second live request, even if sent simultaneously, creates no duplicate.
- [ ] **AC-TEAM-1.3** The requester can withdraw a pending request.
- [ ] **AC-TEAM-1.4** Requests to full, closed or non-recruiting projects are refused.
- [ ] **AC-TEAM-1.5** Within 7 days of rejection, a request returns `REQUEST_COOLDOWN` with `canRequestAt`. An invite is still allowed.
- [ ] **AC-TEAM-1.6** A removed user gets `INVITE_REQUIRED`.
- [ ] **AC-TEAM-1.7** Declining or withdrawing a later invite does not clear either restriction.

### TEAM-2: Accept or reject (P0)
- [ ] **AC-TEAM-2.1** Accept makes the user active, increases `memberCount` once and notifies them.
- [ ] **AC-TEAM-2.2** Two simultaneous accepts for the last seat produce one member; the other gets `PROJECT_FULL`.
- [ ] **AC-TEAM-2.3** Only the owner can accept or reject a request.
- [ ] **AC-TEAM-2.4** Accept fails if either account is no longer active or the pair is blocked.

### TEAM-3: Invitations (P0)
- [ ] **AC-TEAM-3.1** An invitation does not add the user until they accept.
- [ ] **AC-TEAM-3.2** Only the invitee can accept or decline. The owner can withdraw.
- [ ] **AC-TEAM-3.3** Inviting an ineligible user returns `NOT_ELIGIBLE`; a blocked pair gets `NOT_FOUND`.

### TEAM-4: Leave or remove (P0)
- [ ] **AC-TEAM-4.1** After leaving or removal, task and chat requests fail and the live socket leaves the room at once.
- [ ] **AC-TEAM-4.2** The member's open tasks become unassigned and `memberCount` decreases once.
- [ ] **AC-TEAM-4.3** The owner cannot leave or be removed.
- [ ] **AC-TEAM-4.4** A former member cannot delete tasks they created.

## 6. Tasks, chat and notifications

### TSK-1: Manage tasks (P0)
- [ ] **AC-TSK-1.1** Create, update and delete persist after reload. *(T08)*
- [ ] **AC-TSK-1.2** Assigning a non-member is refused, even while that person is being removed.
- [ ] **AC-TSK-1.3** Only the owner, or the creator while still an active member, can delete a task.
- [ ] **AC-TSK-1.4** A non-member gets 403 on project task routes and 404 on a direct task ID.
- [ ] **AC-TSK-1.5** Tasks in completed or cancelled projects cannot change.

### TSK-2: Kanban (P0)
- [ ] **AC-TSK-2.1** A card's column and position persist after reload.
- [ ] **AC-TSK-2.2** An update with an old `version` returns `STALE_VERSION` and does not overwrite the newer task.
- [ ] **AC-TSK-2.3** Cards can move through the **Move to** menu without dragging.
- [ ] **AC-TSK-2.4** If a move fails, the card returns to its confirmed place with a message.

### CHT-1: Real-time chat (P0)
- [ ] **AC-CHT-1.1** A saved message reaches connected project members and nobody else. *(T09)*
- [ ] **AC-CHT-1.2** A message of 2000 characters is accepted; empty or 2001 characters is rejected.
- [ ] **AC-CHT-1.3** A non-member cannot join the room, send or read history.
- [ ] **AC-CHT-1.4** Message HTML or script is shown as text and never runs.
- [ ] **AC-CHT-1.5** A sender who is still a member can delete their message. Everyone connected sees it removed.

### CHT-2: History and recovery (P0)
- [ ] **AC-CHT-2.1** History loads in order, and older pages load without duplicates.
- [ ] **AC-CHT-2.2** After reconnecting, all missed messages appear once, even when more than one page was missed.
- [ ] **AC-CHT-2.3** Retrying with the same `clientMessageId` saves one message.
- [ ] **AC-CHT-2.4** Deletions and moderation made while a user was offline show after reconnect.
- [ ] **AC-CHT-2.5** If the socket is unavailable, the REST send route works.

### NTF-1: Notifications (P0)
- [ ] **AC-NTF-1.1** Join requests, invitations, accept, reject and decline decisions, task assignments and reviews create a notification for the correct user.
- [ ] **AC-NTF-1.2** Leaving, removal, completion and cancellation also notify the affected users.
- [ ] **AC-NTF-1.3** The unread count updates after reading one or all.
- [ ] **AC-NTF-1.4** A user cannot read or change another user's notifications.
- [ ] **AC-NTF-1.5** Notifications missed while offline appear at the next load.

## 7. Reviews and reputation

### REP-1: Submit a review (P0)
- [ ] **AC-REP-1.1** An eligible review is stored and updates the reviewee's reputation. *(T11)*
- [ ] **AC-REP-1.2** Reviews are refused before completion, after 30 days, or if either person was not a member at completion.
- [ ] **AC-REP-1.3** Cancelled projects and one-member projects allow no reviews.
- [ ] **AC-REP-1.4** Ratings must be whole numbers from 1 to 5. Comments are limited to 500 characters.

### REP-2: Integrity (P0)
- [ ] **AC-REP-2.1** Self-review is refused.
- [ ] **AC-REP-2.2** A second review of the same person on the same project returns `ALREADY_EXISTS`, even if sent simultaneously.
- [ ] **AC-REP-2.3** No route edits a review.

### REP-3: Score (P0)
- [ ] **AC-REP-3.1** With no reviews the score is null and the screen shows "New".
- [ ] **AC-REP-3.2** One rating of 5 gives 3.75. Ratings of 5 and 4 give about 3.79.
- [ ] **AC-REP-3.3** Hiding a review removes its rating once; unhiding restores it once.

## 8. Safety, admin and privacy

### SAF-1: Report (P0)
- [ ] **AC-SAF-1.1** A user can report a user, project, message or review they can see, and an evidence snapshot is saved.
- [ ] **AC-SAF-1.2** Reporting content the user cannot see is refused.
- [ ] **AC-SAF-1.3** A duplicate open report on the same target creates no second record.

### SAF-2: Block (P0)
- [ ] **AC-SAF-2.1** Blocking cancels pending requests and invites between the two users and prevents new ones.
- [ ] **AC-SAF-2.2** Neither can view the other's public profile, and neither is recommended to the other.
- [ ] **AC-SAF-2.3** Existing shared projects keep working, and the screen explains this.
- [ ] **AC-SAF-2.4** A block made during an accept cannot leave a new membership created after the block.
- [ ] **AC-SAF-2.5** Unblocking allows new contact but does not restore cancelled requests.

### ADM-1: Moderation (P0)
- [ ] **AC-ADM-1.1** A non-admin gets 403 on every admin route.
- [ ] **AC-ADM-1.2** An admin can view, resolve or dismiss reports, and hide or restore projects, messages and reviews.
- [ ] **AC-ADM-1.3** Suspension takes effect at once, removes the user from recommendations and cancels pending requests and invites.
- [ ] **AC-ADM-1.4** Every admin write creates an audit log entry.
- [ ] **AC-ADM-1.5** An admin cannot suspend themselves, and no admin route browses private chats.

### ADM-2: Skill management (P1)
- [ ] **AC-ADM-2.1** An admin can add, edit and deactivate skills.
- [ ] **AC-ADM-2.2** An alias that conflicts with another skill is refused.
- [ ] **AC-ADM-2.3** Deactivated skills cannot be newly selected, and existing records still display.

### PRV-1: Consent (P0)
- [ ] **AC-PRV-1.1** Registration records both policy versions, age confirmation and time.
- [ ] **AC-PRV-1.2** After a policy version changes, protected use returns `CONSENT_REQUIRED` until accepted. Viewing the account, accepting, exporting, deleting and logging out still work.
- [ ] **AC-PRV-1.3** Terms, privacy policy and grievance contact are readable without logging in.

### PRV-2: Account deletion (P0)
- [ ] **AC-PRV-2.1** Deletion needs the correct password.
- [ ] **AC-PRV-2.2** A user who owns an open or in-progress project gets `OWNS_ACTIVE_PROJECT`.
- [ ] **AC-PRV-2.3** After deletion, login fails, all sessions end, the profile returns 404, and the name shows as "Deleted user".
- [ ] **AC-PRV-2.4** Active-project memberships and open tasks are cleaned up. Completed project history is not rewritten.
- [ ] **AC-PRV-2.5** The same email can register again as a new account with none of the old data.
- [ ] **AC-PRV-2.6** The deletion reaches the external ledger, with retry on failure. A restore rehearsal removes the account again.

### PRV-3: Data export (P1)
- [ ] **AC-PRV-3.1** With the correct password, the user downloads their own data as JSON.
- [ ] **AC-PRV-3.2** The export contains no password hash, tokens or other users' private data.
- [ ] **AC-PRV-3.3** The fourth export in a day is refused.

## 9. Non-functional criteria
| ID | Passes when | How to check |
|---|---|---|
| AC-NFR-1 | p95 API latency < 500 ms for normal requests, warm, 100 concurrent users | k6 on production-like instances |
| AC-NFR-2 | p95 matching < 2 s for up to 500 candidates, warm | k6 with synthetic data |
| AC-NFR-3 | p95 chat delivery < 1 s | Timed socket test |
| AC-NFR-4 | Daily backups run, and a restore finishes within 4 hours | Restore rehearsal |
| AC-NFR-5 | Core flows meet WCAG 2.1 AA | Automated scan and manual keyboard and screen reader checks |
| AC-NFR-6 | Core flows work in the latest two versions of Chrome, Edge, Firefox and Safari, from 360 px | Browser test sheet |
| AC-NFR-7 | At least 80% line coverage on auth, permissions, membership and matching | CI coverage report |
| AC-NFR-8 | HTTPS, security headers and rate limits work; no open critical or high security findings | Security review |
| AC-NFR-9 | Monitoring supports the 99% monthly availability target, and alerts reach a named person | Test alert; measure after launch |

## 10. Release sign-off
- [ ] All P0 criteria pass
- [ ] T01-T11 pass
- [ ] Permission tests pass for every protected route and socket event
- [ ] Applicable non-functional criteria measured and recorded
- [ ] Restore rehearsal completed
- [ ] Legal pages reviewed by a qualified person and published
- [ ] Go-live checklist in `task.md` complete
- [ ] No open critical or high defects

| Role | Name | Date | Result |
|---|---|---|---|
| Team lead | | | |
| Backend | | | |
| UI/UX | | | |

PRD §8 success metrics are measured during beta. They are goals, not pass or fail release criteria, apart from zero open critical or high defects.
