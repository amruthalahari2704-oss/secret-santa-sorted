# 🎅 Secret Santa, Sorted — AWS Winter Hacks 2026

A secure, cross-city Christmas gift exchange platform built with **React + Vite**, **AWS Amplify Gen 2**, **Amazon Cognito**, **Amazon API Gateway**, **AWS Lambda (TypeScript + Python 3.12)**, **Amazon DynamoDB**, and **AWS SAM**.

---

## Problem Statement

Coordinating a Christmas gift exchange for friends across different cities usually breaks down in three ways:
1. **Manual peeking spoils the surprise** — spreadsheets or organizer scripts expose the entire pairing list.
2. **Off-limits pairs are hard to enforce** — siblings, partners, or roommates end up drawing each other.
3. **Late dropouts wreck the draw** — when one friend cancels after matches are sent, fixing the cycle safely without revealing everyone else's assignment is error-prone.

## Solution

**Secret Santa, Sorted** keeps every assignment strictly private from creation through last-minute dropouts:
- **Zero-spoiler matching:** An isolated, stateless Python 3.12 matcher Lambda enforces no self-draws, bidirectional exclusions, and no mutual 2-cycles (for groups of 3+), with **zero database access and zero logging of names/IDs/assignments**.
- **Atomic concurrency protection:** DynamoDB conditional updates (`#status = :open`) prevent concurrent double-draws and lock settings once drawn.
- **Safe dropout rollback:** A participant is only marked `DROPPED_OUT` *after* the matcher returns and validates a valid replacement cycle — if constraints fail (`422`), existing assignments remain untouched.
- **Strict identity & privacy:** API Gateway verifies Amazon Cognito JWTs; backend authorization derives user identity strictly from the verified `sub` claim and ignores browser-supplied user IDs.

---

## AWS Services Used

| AWS Service | Role in Secret Santa, Sorted |
| --- | --- |
| **AWS Amplify Hosting** | Hosts the React + Vite frontend over HTTPS ([amplify.yml](amplify.yml)) |
| **Amazon Cognito** | Email sign-up, verification, sign-in, and JWT token issuance |
| **Amazon API Gateway** | REST API (`SecretSantaApi`) with `CognitoUserPoolsAuthorizer` and strict CORS allow-list |
| **AWS Lambda (TypeScript)** | API business logic (`secret-santa-api`), authorization, conditional writes, notifications |
| **AWS Lambda (Python 3.12)** | Pure stateless matcher (`GenerateAssignmentsFunction`), zero DB access, zero PII logging |
| **Amazon DynamoDB** | 6 tables (`Exchange`, `Participant`, `Wishlist`, `Restriction`, `Assignment`, `Notification`) + 12 GSIs with least-privilege IAM (no `dynamodb:Scan`) |
| **AWS SAM** | Reproducible deployment & local testing template ([template.yaml](template.yaml)) |

---

## Architecture Diagram

```mermaid
flowchart LR
    U["User Browser"] --> AMP["AWS Amplify Hosting\n(React + Vite)"]
    AMP -->|"Sign-up / Sign-in / JWT"| COG["Amazon Cognito\nUser Pool"]
    AMP -->|"HTTPS + Bearer idToken"| APIGW["Amazon API Gateway\nREST API (/prod)\nCognitoUserPoolsAuthorizer"]
    APIGW --> API["AWS Lambda (TypeScript)\nsecret-santa-api"]

    API -->|"Least-Privilege IAM"| DB[("Amazon DynamoDB\n6 Tables / 12 GSIs\nNo Scan")]
    API -->|"lambda:InvokeFunction\n(RequestResponse)"| MATCH["AWS Lambda (Python 3.12)\nGenerateAssignmentsFunction\nStateless — No DB, No Logs"]
```

Detailed IAM matrix & deployment modes: [docs/aws-architecture.md](docs/aws-architecture.md).

---

## Key Features

- Create a Secret Santa exchange with title, INR budget, date, and unique invite code
- Join an exchange across cities using the shareable invite code
- Organizer **Exchange Name & Budget Settings** (`PATCH /exchanges/{exchangeId}`, locked post-draw)
- Private gift wishlists (`GET` & `POST /wishlist`) visible only to your assigned Secret Santa
- Pairing restrictions (`POST /restrictions`, `DELETE /restrictions/{restrictionId}`)
- Atomic draw generation (`POST /draw`) with duplicate/concurrent draw prevention (`409`)
- Single-recipient **Reveal** page (`GET /my-assignment`) with animated gift box unwrap
- Safe late dropout handling (`POST /dropout`) with `422` rollback protection
- Private per-user **Notifications** (`GET /notifications`, `POST /notifications/{id}/read`) with zero assignment leakage
- Dual auth mode: **Amazon Cognito (AWS)** and clearly labelled **Local Mock Mode (No AWS)** for instant offline demos

---

## API Reference (All Protected by Cognito JWT)

| Method & Route | Purpose | Auth / Authorization |
| --- | --- | --- |
| `POST /exchanges` | Create exchange | Authenticated user (becomes organizer) |
| `GET /exchanges` | List caller's exchanges | Authenticated user |
| `POST /exchanges/join` | Join exchange by `joinCode` | Authenticated user (`OPEN` only) |
| `GET /exchanges/{exchangeId}` | Exchange details (caller's own wishlist & restrictions only, never assignments) | Exchange member |
| `PATCH /exchanges/{exchangeId}` | Update name & budget (notifies members) | Organizer only (`OPEN` only) |
| `POST /wishlist` | Save caller's private wishlist | Active member |
| `GET /wishlist?exchangeId=...` | Retrieve caller's own wishlist | Active member |
| `POST /restrictions` | Add pairing restriction | Active member (`OPEN` only) |
| `DELETE /restrictions/{restrictionId}` | Delete pairing restriction | Giver or Organizer (`OPEN` only) |
| `POST /draw` | Atomically run Secret Santa draw (no pairings returned) | Organizer only (`OPEN` only) |
| `GET /my-assignment?exchangeId=...` | Return **only** caller's assigned recipient + their wishlist | Active member (`DRAWN` only) |
| `POST /dropout` | Handle dropout & redraw safely (rolls back on `422`) | Self or Organizer |
| `GET /notifications` | List caller's private notifications | Authenticated user (own only) |
| `POST /notifications/{notificationId}/read` | Mark notification read | Notification owner only |

---

## Local Quick Start (No AWS Account Required)

### Prerequisites
- Node.js 22+ & npm (verified on Node v24.17.0)
- Optional for Python tests & AWS deployment: Python 3.12, AWS CLI v2, AWS SAM CLI

### 1. Run Frontend in Local Mock Mode
```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` and click **Login** to try the clearly labelled **Local Mock Mode** demo accounts:
- **Organizer (`XMAS26`)**: `ananya@example.com`
- **Participant (`DEMO26`)**: `sara@example.com`

### 2. Run Backend Typecheck & Automated Tests
```powershell
cd backend
npm install
npm run typecheck
npm test
```

### 3. Run Python Matcher Tests *(requires Python 3.12)*
```powershell
python -m venv .venv
.\.venv\Scripts\pip install -r requirements-dev.txt
.\.venv\Scripts\pytest lambda\matching\tests
```

---

## Deployment

See the full, beginner-friendly Windows PowerShell guide, environment variables, cost/free-tier breakdown, and live verification checklist in **[docs/aws-deployment-checklist.md](docs/aws-deployment-checklist.md)**.

### Environment Variables Overview
- **Backend** ([backend/.env.example](backend/.env.example)): `ALLOWED_ORIGINS`, optional `MATCHER_FUNCTION_ARN` & `MATCHER_FUNCTION_NAME` (for external SAM matcher stack).
- **Frontend** ([frontend/.env.example](frontend/.env.example)): `VITE_USE_MOCK_API`, `VITE_API_BASE_URL`, `VITE_AWS_REGION`, `VITE_COGNITO_USER_POOL_ID`, `VITE_COGNITO_USER_POOL_CLIENT_ID`. *(Never place AWS secret keys in frontend code.)*

---

## Verification Status (Local — Pre-AWS Deployment)

- Backend TypeScript typecheck (`tsc --noEmit`): **PASSED**
- Backend `node:test` suite: **15 passed, 0 failed**
- Static SAM / DynamoDB / IAM / Privacy validation: **34 passed, 0 failed**
- Frontend production build (`vite build`): **PASSED**
- Local mock mode end-to-end smoke test: **7 / 7 flows PASSED**
- Live AWS deployment & `pytest`: **Pending** (tools/deployment awaiting approval — no billable AWS resources created yet)

---

## Hackathon Submission Docs

- **AWS Architecture & IAM Matrix:** [docs/aws-architecture.md](docs/aws-architecture.md)
- **AWS Deployment Checklist & Cost Guide:** [docs/aws-deployment-checklist.md](docs/aws-deployment-checklist.md)
- **3-Minute Demo Script:** [docs/demo-script.md](docs/demo-script.md)
- **Backend ↔ Matcher Contract:** [INTEGRATION.md](INTEGRATION.md)
- **Local DynamoDB + SAM Guide:** [docs/local-dev.md](docs/local-dev.md)

## Screenshots

*(Add screenshots after final live AWS deployment: Landing Page, Cognito Login, Group Dashboard + Notifications, Wishlist, Organizer Budget & Restrictions, and Secret Reveal.)*
