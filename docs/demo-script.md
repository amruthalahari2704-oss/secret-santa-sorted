# Secret Santa, Sorted — 3-Minute Hackathon Demo Script

**Event:** AWS Winter Hacks 2026 (`WeMakeDevs × AWS`)  
**Total Runtime:** ~3:00 (tight, rehearsed, zero filler)  
**Core Story:** Running a cross-city Christmas gift exchange is easy — *the hard part* is enforcing off-limits pairs, stopping concurrent double-draws, handling a last-minute dropout **without leaking anyone else's match**, and proving every user only ever sees their own recipient.

---

## Pre-Demo Prep (Before Recording)
- Keep two tabs ready (or switch cleanly between Organizer **Ananya** and Participant **Sara**).
- Have `docs/aws-architecture.md` Mermaid diagram open in one tab (for the 25-second AWS architecture moment).
- Have terminal showing `npm --prefix backend test` (`15 passed, 0 failed`) ready if demonstrating test evidence.
- **Note:** Clearly state whether the recorded flow is running against live AWS (post-deployment) or Local Mock Mode — never blur the two!

---

## Timed Script

### 0:00 – 0:25 | Hook & Problem Statement
- **Screen:** Landing page (`/`).
- **Say:**
  > "Every December, friend groups across different cities try to run Secret Santa on spreadsheets or random websites — and two things always go wrong: someone draws their own partner or sibling, and the moment one person drops out late, the organizer has to peek at the whole list and spoil the surprise for everyone.
  > **Secret Santa, Sorted** solves that cleanly on AWS: private wishlists, hard pairing restrictions, atomic draws, and dropout rematching that *never* leaks assignments."

### 0:25 – 0:50 | AWS Architecture ("Why AWS?")
- **Screen:** Architecture diagram in `README.md` / `docs/aws-architecture.md`.
- **Say:**
  > "Our frontend runs on **AWS Amplify Hosting**, authenticating users via **Amazon Cognito**. Every request passes through **Amazon API Gateway** with a Cognito JWT authorizer to our **TypeScript API Lambda**, which stores data across **6 least-privilege DynamoDB tables** — Exchange, Participant, Wishlist, Restriction, Assignment, and Notification — with zero `dynamodb:Scan` permissions.
  > When it's time to match, the API Lambda invokes an isolated, stateless **Python 3.12 matching Lambda** (`GenerateAssignmentsFunction`) that has **zero database access, zero API Gateway exposure, and zero logging of names or pairings**."

### 0:50 – 1:30 | Organizer Setup: Budget, Restrictions & Private Notifications
- **Screen:** Login → Organizer Dashboard (`XMAS26` or live Cognito exchange) → **Organizer Panel**.
- **Action:**
  1. Point to the clear auth-mode badge (Amazon Cognito or Local Mock Mode).
  2. Update the INR gift budget in **Exchange Name & Budget Settings** (`PATCH /exchanges/{exchangeId}`).
  3. Show **Private Notifications** panel updating with a `BUDGET_UPDATED` notice.
  4. Show **Restricted Pairs** (e.g., siblings/household exclusion) — add or remove one.
- **Say:**
  > "Organizers configure the exchange title, INR budget, and household exclusions before the draw. Changing the budget triggers a conditional DynamoDB update so it can't race with the draw, and sends private notifications to every active participant — never leaking who drew whom."

### 1:30 – 2:05 | Atomic Draw & Zero-Spoiler Secret Reveal
- **Screen:** Click **Generate Secret Santa** → switch to a participant → **My Wishlist** → **Reveal**.
- **Action:**
  1. Click **Generate Secret Santa** — notice the response shows only a summary status (`DRAWN`), never the pairings.
  2. Show **My Wishlist** (private gift ideas with INR estimate).
  3. Open **Reveal**, click **Reveal My Secret Santa**, and unwrap the single assigned recipient + their wishlist.
- **Say:**
  > "To eliminate concurrent double-draw races, the backend executes a conditional DynamoDB transition `OPEN → DRAWN` *before* writing assignments. Even two simultaneous clicks return `200` and `409`. And on the Reveal page, `GET /my-assignment` derives identity solely from the verified Cognito `sub` claim — you literally cannot query another person's match."

### 2:05 – 2:40 | The Hard Part: Late Dropout & Safe Rollback
- **Screen:** Organizer Panel → show **Remove Dropout** confirmation modal (and optionally show terminal with `15 passed, 0 failed` tests).
- **Say:**
  > "Now here's the hard part from the hackathon brief: what if someone drops out *after* names are drawn? Our Python matcher recomputes valid assignments with bidirectional restriction checks and no mutual 2-cycles for groups of 3 or more — preserving as many existing matches as possible.
  > Crucially, our backend validates the matcher result **before** marking the participant dropped out. If constraints make a redraw impossible and the matcher returns `422 NO_VALID_ASSIGNMENT`, the participant stays active and the previous draw stays completely intact."

### 2:40 – 3:00 | Verification & Wrap-Up
- **Screen:** Back to Dashboard / Notifications or test output (`15/15` backend tests, `34/34` static IAM/infra checks).
- **Say:**
  > "We backed this with automated unit tests covering `401`/`403` auth isolation, wishlist privacy, concurrent draw prevention, dropout rollback, strict CORS without wildcards, and private notification ownership. That's **Secret Santa, Sorted** — festive, fair, and privacy-first on AWS. Thank you!"
