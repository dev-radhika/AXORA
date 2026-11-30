# AXORA: User Flows and Screens

Behaviour only. Visual design is in `design.md`.

## 1. End-to-end journey
```mermaid
flowchart LR
  A[Register] --> B[Verify email] --> C[Build profile] --> D{Goal}
  D -->|Has idea| E[Create project] --> F[View matches] --> G[Invite]
  D -->|Wants to join| H[Browse or recommended] --> I[Send request]
  G --> J[Team formed]
  I --> J
  J --> K[Tasks and chat] --> L[Complete project] --> M[Peer reviews] --> N[Reputation]
```

## 2. Screen map
| Route | Screen | Access |
|---|---|---|
| `/` | Landing | Public |
| `/register`, `/login` | Auth | Public |
| `/check-email`, `/verify-email` | Verification | Public |
| `/auth/callback`, `/auth/google/complete` | Google sign-in | Public |
| `/forgot-password`, `/reset-password` | Recovery | Public |
| `/terms`, `/privacy`, `/contact` | Legal and grievance contact | Public |
| `/onboarding` | Profile wizard | Auth |
| `/dashboard` | Home | User |
| `/profile/edit` | Edit profile | Auth |
| `/users/:id` | Public profile | User |
| `/projects` | Browse | User |
| `/projects/new`, `/projects/:id/edit` | Project form | User / Owner |
| `/projects/:id` | Project detail | User |
| `/projects/:id/matches` | Recommendations | Owner |
| `/projects/:id/requests` | Requests and invites | Owner |
| `/projects/:id/board` | Kanban | Member |
| `/projects/:id/chat` | Chat | Member |
| `/projects/:id/reviews` | Reviews | Member at completion |
| `/me/projects`, `/me/requests` | My work | User |
| `/notifications` | Notifications | Auth |
| `/settings` | Password, visibility, blocks, export, delete | Auth |
| `/admin/reports`, `/admin/users`, `/admin/skills`, `/admin/audit` | Moderation | Admin |
| `*` | Not found | Any |

Navigation: Dashboard, Explore, My Projects, Requests, notification bell, profile menu. On small screens use a bottom bar or drawer.

## 3. Onboarding
```mermaid
flowchart TD
  R[Register: name, email, password, 18+, accept terms] --> V{Valid?}
  V -->|No| R
  V -->|Email in use| L[Offer login or reset]
  V -->|Yes| C[Check your email]
  C --> K{Open link}
  K -->|Expired| X[Resend link] --> C
  K -->|Valid| G[Log in] --> W1[1. About you: headline, type, bio]
  W1 --> W2[2. Skills: at least 3]
  W2 --> W3[3. Interests and goals]
  W3 --> W4[4. Experience, availability, hours, links]
  W4 --> P[5. Visibility and finish] --> H[Dashboard]
```
- Wizard progress is saved at each step. Users may leave and continue later.
- Unverified users can edit their profile but see a verification banner on other pages.
- If a skill is missing, offer **Request this skill**.
- Incomplete profiles show what is missing and why it matters.

### Continue with Google
```mermaid
flowchart TD
  A[Continue with Google] --> B[Google consent] --> C{Result}
  C -->|Returning user| D[Dashboard or onboarding]
  C -->|New user| E[Confirm 18+ and accept terms] --> F[Account created] --> G[Onboarding]
  C -->|Email already registered| H[Login page explains next step]
  C -->|Cancelled or failed| I[Login page with message]
```
Settings shows **Connect Google** or **Disconnect Google**. A Google-only user sees **Set a password** (sends a reset email) before changing password, exporting data, deleting the account or disconnecting.

## 4. Session
- On app load, call refresh once. Success restores the session; failure shows public pages.
- On `TOKEN_EXPIRED`, refresh once and retry the request.
- If refresh fails, go to login and return to the previous page afterwards (internal paths only).
- Suspended users see a clear message and the contact route.
- If policy versions changed, ask for acceptance before continuing, with options to export or delete the account.

## 5. Password reset
Forgot password → always "If an account exists, we sent a link" → open link → set new password → all sessions end → log in. Expired or used link → request another.

## 6. Dashboard
| Section | Empty state |
|---|---|
| Profile completeness | Hidden when complete |
| Recommended projects | "Complete your profile" or "No matches yet. Explore all projects." |
| My active projects | "Create your first project" |
| Pending requests and invites | "Nothing waiting" |
| My assigned tasks (from active projects) | "No tasks assigned" |

For "My assigned tasks", v1 loads task lists from the user's active projects.

## 7. Owner: build a team
```mermaid
flowchart TD
  A[Create project] --> B[Project page] --> C[Find teammates]
  C --> D{Matcher up?}
  D -->|Yes| E[Ranked list with breakdown]
  D -->|No| F[Basic ranking with notice]
  E --> G{Results?}
  F --> G
  G -->|None| H[Suggest broader skills or share project]
  G -->|Yes| I[Open profile] --> J[Invite with optional note] --> K{Reply}
  K -->|Accept| L[Member added]
  K -->|Decline| M[Owner notified]
```
Each result card shows name, headline, match score, matched and missing skills, a "Why this match?" panel, reputation or "New", and View profile / Invite. Button states follow the relationship: Invite, Invited, Requested you, Member, Declined.

## 8. Joiner: find and request
Explore → search and filter → project detail → **Request to join** → optional note → pending.

| Condition | What the user sees |
|---|---|
| Profile incomplete | Link to finish profile |
| Already invited | Accept / Decline |
| Request pending | Withdraw |
| Rejected under 7 days ago | Date they can ask again |
| Removed earlier | "Joining requires an invitation" |
| Full or not recruiting | Disabled button with reason |
| Member | Open board / chat |

## 9. Owner handles requests
Notification → Requests tab → view profile → Accept or Reject → requester notified. If the last seat was just filled: "Team is full", refresh. If the user withdrew meanwhile: refresh the list.

## 10. Task board
1. Four columns: To Do, In Progress, Review, Done.
2. Add task: title; optional description, assignee, deadline.
3. Drag a card, or use the card's **Move to** menu (keyboard and touch).
4. Update immediately; roll back with a message on failure.
5. If someone else changed it, show "This task changed" and load the latest.
6. Overdue tasks are marked with text and colour.
7. Completed or cancelled projects are read-only.

## 11. Chat
1. Open chat → load last 50 → join room → catch up.
2. Send: show *sending* → *sent*, or *failed* with Retry using the same `clientMessageId`.
3. Disconnected: show a banner, reconnect, load missed messages and refresh the visible ones.
4. Scrolling up loads older messages without jumping.
5. If access is removed, close the chat and explain.
6. Each message menu offers Delete (own) or Report (others).

## 12. Leave, remove, cancel
- **Leave:** confirm → access ends → open tasks unassigned → owner notified. Warn that they cannot review or be reviewed if they leave before completion.
- **Remove:** owner confirms → member notified → access ends immediately.
- **Cancel:** type the project title to confirm → pending requests cancelled → board and chat read-only → no reviews.
- **Owner** cannot leave; they must complete or cancel.

## 13. Completion and reputation
```mermaid
flowchart LR
  A[Owner marks in progress] --> B[Owner marks complete] --> C[Confirm: final team] --> D[Members notified] --> E[Rate each teammate within 30 days] --> F[Reputation updates]
```
Warn before submitting that reviews cannot be edited. With only one member, no reviews are offered.

## 14. Safety and admin
- Report: menu → reason → details → "Report received".
- Block: confirm and explain that shared projects are unchanged.
- Admin: queue → open report → review snapshot → dismiss, hide content or suspend → record a note → resolve. Each action is logged.

## 15. Account deletion
Settings → Delete account → explain what is deleted and what is anonymised → if active owned projects exist, list them with complete or cancel actions → enter password → confirm → logged out.

## 16. States required on every data screen
| State | Behaviour |
|---|---|
| Loading | Skeleton; after 5 s say the server may be waking |
| Empty | Explain and give one next action |
| Error | Plain message, Retry, request ID |
| Forbidden / not found | No private detail; link home |
| Offline | Banner; keep typed text |
| Rate limited | Say when to retry |
| Submitting | Disable double submit |

## 17. Accessibility
Visible focus, labelled fields, errors announced and linked to fields, full keyboard operation, dialog focus handling, live regions for new chat messages and toasts, contrast meeting AA, no meaning by colour alone, usable at 360 px and 200% zoom.
