# AXORA: Design Specification

Version 1. Behaviour comes from `PRD.md`, `user_flow.md` and `api_documentation.md`; this file defines how it looks and reads.

## 1. Direction
**A quiet, clear work tool.** People come to find teammates and get work done. The design should show who fits, why, and what to do next.

| Principle | In practice |
|---|---|
| Content first | Projects, people and tasks are the visual interest. No decoration |
| Explain the match | A score always appears with its reasons |
| One main action | One filled button per card, form or dialog. A page header may have one more |
| Quiet frame | Navigation and borders stay softer than content |
| Same thing, same look | Reuse components; do not restyle per page |

References: Linear's articles on [calmer navigation and borders](https://linear.app/now/behind-the-latest-design-refresh) and [neutral colour and contrast](https://linear.app/now/how-we-redesigned-the-linear-ui), and GitHub Primer's [colour roles](https://primer.style/foundations/color/overview). We borrow principles only. Do not copy their layouts, icons or branding.

## 2. Rules against a generic "AI-made" look
**Do not use**
- Gradients, glows, frosted glass, 3D art, floating blobs or background patterns.
- Sparkle, robot, brain or magic-wand icons. No "AI" badges.
- Emoji as icons or in interface text.
- A centred hero followed by rows of three identical icon cards.
- Slogans such as "Supercharge", "Unlock", "Seamless" or "Next-generation".
- Invented numbers, testimonials, company logos or reviews.
- Cards inside cards, or a card around every block of text.
- A coloured strip down one side of cards.
- Pill-shaped buttons, oversized corners or large soft shadows.
- Entrance animations on page load or scroll.

**Do**
- Align text left. Let layout follow content: lists for people, columns for tasks.
- Use real product screens with labelled sample data.
- Design long names, empty lists and errors, not only the ideal screen.
- Write short, specific text.

## 3. Brand
- **Wordmark:** `AXORA` in IBM Plex Sans 600, letter spacing 0.02em, colour `ink`. No symbol in v1.
- **Browser icon:** white "A" on an `action` square with 4px corners (scaled for each size).
- Do not add effects, outlines or colour to the wordmark.

## 4. Colour
Light theme only. All colours are pure greys except the error reds. **No green, blue, orange, yellow, brown or purple.** The only exception is the official Google "G" logo. Set link, focus, selection and form-control colours explicitly so browser defaults do not add blue.

### 4.1 Tokens
| Token | Hex | Use |
|---|---|---|
| `page` | `#F9F9F9` | Page background |
| `surface` | `#FFFFFF` | Cards, inputs, dialogs, menus |
| `sidebar` | `#EDEDED` | Sidebar, Kanban columns |
| `selected` | `#DCDCDC` | Selected navigation item |
| `subtle` | `#E8E8E8` | Tags, hover rows, bar tracks, skeletons |
| `line` | `#D9D9D9` | Decorative borders and dividers |
| `control` | `#767676` | Borders of inputs and outlined buttons |
| `ink` | `#1F1F1F` | Main text, links, focus outline |
| `muted` | `#575757` | Secondary text, placeholders, bar fill |
| `action` | `#434343` | Main button |
| `action-hover` | `#333333` | Main button hover |
| `action-active` | `#262626` | Main button pressed |
| `on-action` | `#FFFFFF` | Text on main and danger buttons |
| `danger` | `#9F2F28` | Errors and destructive actions only |
| `danger-hover` | `#84251F` | Danger hover |
| `danger-bg` | `#F5E4E1` | Error background |
| `overlay` | `rgb(0 0 0 / 0.45)` | Behind dialogs and drawers |

### 4.2 Approved pairs
| Foreground | Background | Approx. contrast |
|---|---|---|
| `ink` | `surface` / `page` | 16.5 / 15.7 |
| `ink` | `selected` | 12.0 |
| `muted` | `surface` / `page` | 7.2 / 6.9 |
| `muted` | `sidebar` / `subtle` | 6.2 / 5.9 |
| `on-action` | `action` | 9.9 |
| `on-action` | `danger` | 7.2 |
| `danger` | `danger-bg` | 5.9 |
| `control` (border) | `surface` / `sidebar` | 4.5 / 3.9 |

Do not use `control` or `line` as text colours. `line` is too faint to be the only boundary of a control.

### 4.3 Meaning without colour
| Message | Icon (Lucide) | Style |
|---|---|---|
| Success | `circle-check` | `surface`, 1px `control` border, `ink` text |
| Information | `info` | `subtle` background, `ink` text |
| Warning | `triangle-alert` | `surface`, 2px `ink` border, bold heading |
| Error | `circle-alert` | `danger-bg`, `danger` text and border |

Every message has an icon **and** words.

## 5. Typography
**IBM Plex Sans** (400, 500, 600). Self-host the font files with `font-display: swap`. Fallback: `system-ui, sans-serif`. No second font.

| Style | Size / line height | Weight | Use |
|---|---|---|---|
| `display` | 36/44 (28/36 mobile) | 600 | Landing headline only |
| `h1` | 24/32 | 600 | Page title, one per page |
| `h2` | 18/26 | 600 | Section |
| `h3` | 16/24 | 600 | Card title |
| `body` | 15/23 | 400 | Default |
| `small` | 13/19 | 400 | Metadata, help |
| `label` | 14/20 | 500 | Field labels, buttons |
| `score` | 24/28 | 600, tabular numbers | Match score |

- Use `rem` units. Inputs are 16px on mobile to stop iOS zooming.
- Sentence case everywhere; no all-caps headings.
- Reading text is at most 70 characters wide.

## 6. Layout
**Spacing:** 4, 8, 12, 16, 24, 32, 48, 64 px only. Related items 8; card padding 16; between cards 12; between sections 32.

| Width | Layout |
|---|---|
| < 768 | One column, 16px gutters, top bar and bottom bar |
| 768-1023 | Top bar with menu drawer, 24px gutters |
| ≥ 1024 | 208px sidebar, 32px gutters |

| Content | Max width |
|---|---|
| Forms, settings, onboarding | 640px |
| Lists, project and profile pages | 880px |
| Board, admin tables | Full width, up to 1280px |

**Radius:** tags and inputs 6px, buttons 6px, cards and dialogs 8px; only avatars and unread counts are round.
**Borders:** 1px `line`.
**Shadow:** only menus, dialogs, drawers and toasts: `0 4px 16px rgb(0 0 0 / 0.12)`.
**Layers:** content 0, sticky bars 10, drawer 30, dialog 40, toast 50.

## 7. Icons and images
- **Lucide** only, 16px inline and 20px in navigation, 1.75px stroke, inherit text colour.
- Icon-only buttons need an accessible name and a tooltip.
- No profile photos in v1. **Avatar:** one or two initials, `ink` on `subtle`; sizes 24, 32, 56. Deleted users show a `user-x` icon.
- Empty states use a heading, one sentence and a button. No illustrations.

## 8. Navigation
**Desktop sidebar:** wordmark, then Dashboard, Explore, My Projects, Requests, Notifications (with unread count). Profile menu at the bottom: View profile, Edit profile, Settings, Log out. Admins also see an **Admin** group.
Selected item: `selected` fill and weight 600.

**Tablet:** the same items in a drawer.

**Mobile:** top bar has the wordmark, notification bell and profile menu (including Admin). Bottom bar has Dashboard, Explore, Projects, Requests, each with icon and label. Hide it on the chat screen and when the on-screen keyboard is open.

**Project tabs** (scroll sideways on mobile):
| Viewer | Tabs |
|---|---|
| Non-member | Overview |
| Member | Overview, Board, Chat |
| Owner | Overview, Matches, Requests, Board, Chat |

Completed projects add **Reviews** for members at completion. Selected tab: `ink`, 600, 2px underline.

## 9. Basic components

### 9.1 Buttons
| Type | Style | Use |
|---|---|---|
| Primary | `action` fill, `on-action` text | Main action |
| Secondary | `surface`, 1px `control` border, `ink` text | Other actions |
| Quiet | No border, `ink` text, `subtle` on hover | Low priority, toolbars |
| Danger | `danger` fill | Final confirmation of a destructive action |
| Danger outline | `danger` text and border | Opens a destructive confirmation |
| Link | `ink`, underlined | Navigation |

- Height 40px; touch targets at least 44 × 44px on mobile.
- Hover: primary uses `action-hover`; secondary uses `subtle`. Pressed primary uses `action-active`.
- **Disabled:** `sidebar` fill, `muted` text, 1px dashed `control` border, no hover. Show the reason as visible text nearby, not only in a tooltip.
- Loading: keep width, show spinner and verb ("Saving"), block repeat clicks.
- Labels say what happens: "Send request", not "Submit".

### 9.2 Forms
- Label above every field; placeholders never replace labels.
- Input: 40px, `surface`, 1px `control` border. Focus adds the global outline.
- Mark optional fields "(optional)".
- Help text below in `small muted`.
- Validate on blur and on submit. Errors: `danger` border, icon and text linked with `aria-describedby`. On submit, focus the first invalid field.
- Keep typed values after an error.
- Checkboxes, radios and switches use `accent-color: #434343`, with a text label. Switches show "On" or "Off".
- Password field has Show/Hide and states the 10-character minimum.

### 9.3 Skill selector
Searchable multi-select combobox. Results show the catalogue name; aliases are matched ("js" finds JavaScript). Selected skills are removable tags with a named remove button. Show the count (for example "4 of 30"; projects "3 of 15"). No result: **Request this skill**. Full keyboard support.

### 9.4 Tags and badges
| Item | Style |
|---|---|
| Skill | `subtle` fill, `ink`, 13px |
| Missing skill | After the word "Missing:", transparent with dashed `control` border |
| Unread count | Round, `action` fill, white; show "99+" above 99 |

**Status badges** (1px `line` border, icon and label):
| Status | Icon |
|---|---|
| Open | `circle` |
| In progress | `circle-dot` |
| Completed | `circle-check` |
| Cancelled | `circle-x` |
| Pending | `clock` |
| Suspended | `ban` |
| Overdue | `calendar-x`, `danger` text |

### 9.5 Cards, lists and tables
- Card: `surface`, 1px `line`, 8px radius, no shadow.
- If a card is clickable, its title is the link and the card gets a `control` border on hover. Do not nest other links inside a full-card link.
- Admin tables: left-aligned text, 44px rows, sticky header. On mobile, rows become labelled lists.
- Long lists use page controls; chat and notifications use "Load older" or cursor loading.

### 9.6 Overlays and feedback
- **Dialog:** 480px max, title states the action, Cancel before the confirm button. Trap focus, close on Escape, return focus. On mobile, full width at the bottom. For destructive actions, first focus is Cancel.
- **Menu:** `surface`, shadow, arrow-key support. Destructive items last, with icon and `danger` text.
- **Toast:** bottom right (above the bottom bar on mobile). Success disappears after 5 s and pauses on hover or focus. Errors stay until closed. Do not use a toast for form errors.
- **Banner:** top of content, for verification, offline, reconnecting, read-only and basic ranking notices.

## 10. AXORA components

### 10.1 Match card
```
┌──────────────────────────────────────────────────────────┐
│ (RS) Name                                           83   │
│      Headline · New                          match score │
│ ████████████████████████████████████████░░░░░░░░         │
│ [Node.js] [MongoDB]   No missing skills                  │
│ Why this match? ▾              [View profile] [Invite]   │
└──────────────────────────────────────────────────────────┘
```
- Score is `matchScore` from the API. **Never** add "%" or words like "chance of success".
- Bar: 5px, `muted` on `subtle`. Same colour at every score; no traffic-light grading.
- After the headline: reputation, or "New" when there are no reviews.
- Show up to 6 skills per group, then "+N more".
- Results keep the API order.
- Mobile: score stays top right; buttons go full width.

**"Why this match?"** is an expandable section:

| Factor label | Value shown | Weight |
|---|---|---|
| Required skills | "2 of 2 matched" | 45% |
| Profile text similarity | factor as 0-100 | 20% |
| Interest in this domain | "Yes" or "No" | 15% |
| Experience fit | factor as 0-100 | 10% |
| Weekly availability | factor as 0-100 | 10% |

Each row has a label, value, small bar and weight. In basic mode, text similarity reads "Not available", and the other weights are not shown as percentages of the standard formula. Add: "Basic ranking adjusts the remaining factors."

**Basic ranking banner:** "Text matching is unavailable right now. These results use basic ranking."

**Main button by `relation`**
| `relation` | Shows |
|---|---|
| `none`, `withdrawn`, `left`, `declined`, `cancelled`, `rejected`, `removed` | **Invite** (primary) |
| `invited` | "Invited" + Withdraw |
| `requested` | "Requested to join" + Accept (primary) and Reject |
| `active`, `owner` | "Member" |

Candidates who are already members are normally excluded; the last row handles stale screens. For `declined` and `rejected`, also show that status as text.

### 10.2 Project card
Title (link) and status badge; two-line description; domain; required skill tags; "2 of 4 members · 8 h/week · Any experience". Recommended projects add the match score at top right. In browse lists, there is no card button; the title opens the project.

### 10.3 Profile header
Avatar 56, name, headline, user type, experience, availability, hours, reputation, external links (marked as opening a new site). Skills are labelled **"Self-declared skills"**. The header menu has Report and Block. Never show email on a public profile.

### 10.4 Request and invitation row
Avatar, person or project name, note, date, status badge. Actions follow the viewer: **Accept** (primary) with Reject or Decline, or **Withdraw**. When a request cannot be made, show the reason and, for a cooldown, the date from `canRequestAt`.

### 10.5 Kanban
- Columns: To Do, In Progress, Review, Done, each with a count, on `sidebar` background.
- Card: title (up to 3 lines), assignee avatar and name or "Unassigned", deadline, **Move to** menu.
- Dragging: drag handle, 2px `ink` insertion line, dragged card gets the overlay shadow. Announce pick up, position and drop.
- Done titles are not struck through.
- Mobile: one column at a time with a segmented column switcher; move with the menu.
- Stale edit: "This task changed. We loaded the latest version." Keep the user's unsaved text available to copy.
- Read-only: banner, no add, move or delete controls.

### 10.6 Chat
- Left-aligned list for everyone, like a work log; **no coloured bubbles**.
- Row: avatar, name, time, message. Group consecutive messages from one sender within 5 minutes.
- Own messages show "You". Date dividers between days.
- States: "Sending", "Failed to send · Retry". Show nothing after success except the time.
- `deleted: true`: "Message deleted". `text: null` with `deleted: false`: "Message removed by a moderator".
- Composer: Enter sends, Shift+Enter adds a line on desktop. On mobile use the Send button. Show a counter from 1800 of 2000.
- Scroll to new messages only when already at the bottom; otherwise show "New messages".
- Render plain text only.

### 10.7 Reputation and reviews
- With reviews: "4.2 · 6 reviews" with one `star` icon in `ink`. This is the adjusted score (PRD REP-3), so add help text: "Adjusted score that gives less weight to a small number of reviews."
- No reviews: "New".
- Review form: radio group labelled 1 to 5 (1 = poor, 5 = excellent), optional comment, and "You can't edit a review after sending it."

### 10.8 Notification row
Type icon, one sentence, relative time (full date on hover and for screen readers). Unread: weight 600 plus a dot and hidden "Unread" text.

### 10.9 Profile completeness
Plain checklist of missing items with links, and "3 of 4 done" (skills, interests, experience, weekly hours). No percentage ring or confetti.

## 11. Screen layouts
Wireframes show order and placement, not final spacing.

### 11.1 Landing `/`
```
AXORA                                        Log in  [Create account]
Find teammates for your next project.              ← left aligned
Create a profile, see who fits your project and why,
then plan and chat in one place.
[Create account]  How matching works
┌ Real product screenshot with sample data, labelled ┐
How it works: 1 Build a profile → 2 Post or find a project → 3 Work together
How matching works: the five factors and weights, and what the score does not mean
Footer: Terms · Privacy · Contact
```
Until the app exists, leave the screenshot area out.

### 11.2 Authentication and recovery
Routes: `/register`, `/login`, `/check-email`, `/verify-email`, `/forgot-password`, `/reset-password`.
```
AXORA
┌ 400px panel ─────────────┐
│ Title                    │
│ Fields                   │
│ [Primary action, full]   │
│ Secondary link           │
└──────────────────────────┘
```
**Continue with Google** sits above the email form on Login and Register, then an "or" divider. Follow [Google's branding rules](https://developers.google.com/identity/branding-guidelines): official full-colour "G" asset, unaltered; white button, 1px `#747775` border, `#1F1F1F` text; full width, 40px. Use the official asset and recommended font where the rules require. Do not redraw or recolour the logo.

`/auth/callback` shows "Signing you in". `/auth/google/complete` shows the Google name and email, unchecked 18+ and terms checkboxes, **Create account** and Cancel.

Register includes 18+ and terms checkboxes, unchecked by default. Login errors do not say which field was wrong. Verification screens cover working, success, expired (with resend) and delayed email. Verify and reset pages act only when the user presses a button, or submits the new password.

### 11.3 Legal `/terms`, `/privacy`, `/contact`
Readable single column with last-updated date, headings and a contents list for long pages. No login needed.

### 11.4 Onboarding `/onboarding` and edit `/profile/edit`
```
Step 2 of 5 · Skills        (text, plus 5-part progress line)
Heading, one line of help
Fields
[Back]                        Save and continue later   [Continue]
```
Edit profile uses the same fields on one page, in sections, with a sticky Save bar and a warning before leaving with unsaved changes.

### 11.5 Dashboard `/dashboard`
```
Dashboard                                    [New project]
[Profile checklist, only if incomplete]
┌ Main (2/3) ───────────────┐ ┌ Side (1/3) ──────────────┐
│ Recommended projects      │ │ Pending requests/invites │
│ My active projects        │ │ My assigned tasks        │
└───────────────────────────┘ └──────────────────────────┘
```
Mobile order: checklist, requests, tasks, my projects, recommended. No statistic tiles or charts in v1.

### 11.6 Explore `/projects`
```
Explore projects                             [New project]
[Search................]  Domain ▾  Skills ▾  Status ▾  ☐ Recruiting
Sort: Newest ▾ · 24 results · Clear filters
Project cards, one column
‹ Previous   Page 1 of 2   Next ›
```
Mobile: filters open in a bottom sheet with a count of active filters. Keep filters in the URL.

### 11.7 Project form `/projects/new`, `/projects/:id/edit`
Single 640px column: title, description with counter, domain, skills, preferred experience, hours per week, team size (includes you). Edit adds the recruiting switch.

### 11.8 Project overview `/projects/:id`
```
Title   [status]                               [Main action]
Owner · domain · 2 of 4 members
Tabs
┌ Description, required skills ──┐ ┌ Team list ───────────┐
│                                │ │ Hours, experience    │
└────────────────────────────────┘ └──────────────────────┘
```
Main action follows `user_flow.md` §8. Owner lifecycle actions (Start, Complete, Cancel) sit in a menu or a clearly separate section. Cancel requires typing the project title. Members get Leave in a menu.

### 11.9 Matches `/projects/:id/matches`
Project header and tabs, one line "Ranked by match score", optional basic banner, match cards, underlined "How is the match score calculated?". Invite opens a dialog with an optional note.

### 11.10 Requests `/projects/:id/requests`, `/me/requests`
Tabs "Requests received" and "Invitations sent" for a project; "My requests" and "Invitations to me" for a user. Rows from §10.4.

### 11.11 Board `/projects/:id/board`
Header, tabs, **Add task**, four columns (minimum 240px each; scroll the board sideways if needed). A task opens in a side panel on desktop and full screen on mobile.

### 11.12 Chat `/projects/:id/chat`
Header and tabs stay at top, messages scroll, composer stays at bottom. Connection banner sits above messages.

### 11.13 Reviews `/projects/:id/reviews`
Deadline, list of teammates with **Write review** or "Reviewed". One teammate form at a time.

### 11.14 My projects `/me/projects`
Tabs "Owned" and "Joined"; project cards with status.

### 11.15 Public profile `/users/:id`
Profile header, about, skills, interests and goals, reviews.

### 11.16 Notifications `/notifications`
List with **Mark all as read**; rows open the related screen.

### 11.17 Settings `/settings`
Sections: Password and sessions; Google connection (Connect, Disconnect or Set a password); Recommendation visibility; Blocked users; Download my data; Delete account (last, separated, danger outline). Deletion explains what is removed and what is kept.

### 11.18 Admin `/admin/reports`, `/admin/users`, `/admin/skills`, `/admin/audit`
Same visual system, denser tables, an "Admin" label in the header.
| Screen | Content |
|---|---|
| Reports | Status filter, queue; detail shows the evidence snapshot, actions and a note |
| Users | Search, status badge, suspend or restore with a reason dialog |
| Skills | Search, add and edit with aliases, activate or deactivate |
| Audit | Read-only: time, admin, action, target |

### 11.19 Not found `*`
"Page not found", one sentence, link to Dashboard or Home.

### 11.20 Consent update (shown over any protected screen)
"Our terms have changed", links, **Accept and continue**, plus export, delete account and log out.

## 12. Screen states
| State | Design | Example text |
|---|---|---|
| Loading | Static `subtle` skeleton shaped like the content | After 5 s: "This is taking longer than usual. The server may be starting." |
| Empty | Heading, one sentence, one action | "No projects yet. Create your first project." |
| No filter results | Keep filters visible | "No projects match these filters. Clear filters." |
| No matches | Suggest a next step | "No matches yet. Try broader required skills." |
| Error | Error style, Retry, request ID in small text | "We couldn't load matches." |
| Not found or no access | Reveal no private detail | "This page isn't available." |
| Offline | Persistent banner; keep typed text | "You're offline. Reconnect to send." |
| Rate limited | Say when to retry | "Too many attempts. Try again in 5 minutes." |
| Submitting | Button loading state | "Sending request" |
| Session ended | Go to login | "Please log in again." |
| Suspended | Dedicated message and contact link | "Your account is suspended." |
| Access removed | Close board or chat | "You no longer have access to this project." |

## 13. Writing
- Plain English, sentence case, "you".
- Name the action: "Delete task". Confirm with the result: "Task deleted".
- Errors say what happened and what to do. No "Oops" and no blaming.
- No exclamation marks in system messages.
- Say "match score", never "compatibility guarantee" or "AI pick".
- Dates: "29 Nov 2026"; times in the user's local zone.

## 14. Motion
- 120ms for hover and press; 180ms for menus, dialogs and drawers; `ease-out`.
- Move only to explain a change. No bouncing, parallax, count-up scores or decorative loops.
- With `prefers-reduced-motion`, remove movement and show a static loading indicator with text.

## 15. Accessibility (target: WCAG 2.1 AA)
- **Focus:** `outline: 2px solid #1F1F1F; outline-offset: 2px` on `:focus-visible`. Never remove it without a replacement.
- Semantic HTML, one `h1`, ordered headings, a "Skip to content" link.
- Everything works by keyboard, including skill selection and Kanban moves.
- Announce toasts, form errors and new chat messages politely; do not announce loaded history.
- Selected states use fill, weight or underline, plus `aria-current` or `aria-selected`.
- Score bars are decorative; the number and label carry the meaning.
- Support 200% zoom and reflow at 320 CSS px. Design target is 360px. The Kanban board may scroll sideways on wide layouts only.
- Test with keyboard, a screen reader and an automated checker.

## 16. Developer handoff

### 16.1 Tokens (Tailwind CSS v4, `frontend/src/styles/tokens.css`)
Check this syntax against the installed Tailwind version.
```css
@import "tailwindcss";

@theme {
  --color-*: initial;
  --color-page: #F9F9F9;
  --color-surface: #FFFFFF;
  --color-sidebar: #EDEDED;
  --color-selected: #DCDCDC;
  --color-subtle: #E8E8E8;
  --color-line: #D9D9D9;
  --color-control: #767676;
  --color-ink: #1F1F1F;
  --color-muted: #575757;
  --color-action: #434343;
  --color-action-hover: #333333;
  --color-action-active: #262626;
  --color-on-action: #FFFFFF;
  --color-danger: #9F2F28;
  --color-danger-hover: #84251F;
  --color-danger-bg: #F5E4E1;
  --color-overlay: rgb(0 0 0 / 0.45);

  --font-sans: "IBM Plex Sans", system-ui, sans-serif;
  --radius-control: 6px;
  --radius-card: 8px;
  --shadow-overlay: 0 4px 16px rgb(0 0 0 / 0.12);
}

@layer base {
  :root { color-scheme: light; accent-color: #434343; }
  body { background: var(--color-page); color: var(--color-ink); font-family: var(--font-sans); }
  a { color: var(--color-ink); text-decoration: underline; }
  :focus-visible { outline: 2px solid var(--color-ink); outline-offset: 2px; }
  ::selection { background: #D0D0D0; color: #1F1F1F; }
  input, textarea { caret-color: var(--color-ink); }
  * { -webkit-tap-highlight-color: rgb(0 0 0 / 0.1); }
}
```
Navigation and button-style links remove the underline in their own components. Check that browser autofill does not leave coloured field backgrounds.

### 16.2 Component names
`AppShell`, `Sidebar`, `BottomNav`, `ProjectTabs`, `Button`, `Field`, `SkillSelect`, `Tag`, `StatusBadge`, `Avatar`, `Card`, `Dialog`, `Menu`, `Toast`, `Banner`, `Skeleton`, `EmptyState`, `ErrorState`, `MatchCard`, `ScoreBreakdown`, `ProjectCard`, `ProfileHeader`, `RequestRow`, `KanbanBoard`, `TaskCard`, `TaskPanel`, `MessageList`, `Composer`, `Reputation`, `ReviewForm`, `NotificationRow`, `ProfileChecklist`.

Build these in `components/` or the matching `features/` folder. Use Radix UI for dialogs, menus and tabs. Build the skill combobox on a tested accessible combobox pattern or library.

### 16.3 Build order
1. Tokens, font, base styles.
2. `Button`, `Field`, `Tag`, `Card`, `Dialog`, feedback states.
3. `AppShell` and navigation.
4. Auth and onboarding.
5. Projects and `MatchCard`.
6. Requests, board, chat, reviews, settings, admin.

### 16.4 Review checklist (every UI pull request)
- [ ] Only tokens; no new colours or one-off spacing
- [ ] No blue browser defaults on links, focus, controls or selection
- [ ] One filled main button per card, form or dialog
- [ ] Nothing from the "Do not use" list in §2
- [ ] Loading, empty, error and disabled states done
- [ ] Meaning is clear in greyscale
- [ ] Works at 360px, 768px and 1280px
- [ ] Works by keyboard with visible focus
- [ ] Long names and long text do not break the layout
- [ ] Demo data is realistic and labelled; no filler text
