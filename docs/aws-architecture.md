# Secret Santa, Sorted — AWS Architecture & Lambda Integration Guide

This document describes the Phase 3 AWS infrastructure configuration, the TypeScript ↔ Python 3.12 matching Lambda integration contract, the least-privilege IAM policy matrix across all 6 DynamoDB models, and step-by-step Windows PowerShell commands for local validation and later deployment.

> **Status:** Configuration is ready locally. **No AWS resources have been deployed yet.**

---

## 1. Architecture Overview

```mermaid
flowchart LR
    U["User Browser"] --> AMP["AWS Amplify Hosting\n(React + Vite)"]
    AMP -->|"Sign-up / Sign-in / JWT"| COG["Amazon Cognito\nUser Pool"]
    AMP -->|"HTTPS + Bearer idToken"| APIGW["Amazon API Gateway\nREST API (/prod)\nCognitoUserPoolsAuthorizer"]
    APIGW --> API["AWS Lambda (TypeScript)\nsecret-santa-api"]

    API -->|"GetItem / PutItem / UpdateItem / Query"| T1[("DynamoDB: Exchange")]
    API -->|"GetItem / PutItem / UpdateItem / Query"| T2[("DynamoDB: Participant")]
    API -->|"PutItem / Query"| T3[("DynamoDB: Wishlist")]
    API -->|"GetItem / PutItem / DeleteItem / Query"| T4[("DynamoDB: Restriction")]
    API -->|"PutItem / DeleteItem / BatchWriteItem / Query"| T5[("DynamoDB: Assignment")]
    API -->|"GetItem / PutItem / UpdateItem / Query"| T6[("DynamoDB: Notification")]

    API -->|"lambda:InvokeFunction\n(RequestResponse, JSON)"| MATCH["AWS Lambda (Python 3.12)\nGenerateAssignmentsFunction\n(Stateless — No DB, No API GW)"]
```

### Privacy & Security Guarantees
1. **Verified Identity:** Every API Gateway route uses `AuthorizationType.COGNITO`. The API Lambda derives `userId` exclusively from `event.requestContext.authorizer.claims.sub` and ignores any browser-supplied user ID.
2. **Stateless Matcher Isolation:** `GenerateAssignmentsFunction` (`lambda/matching/handler.py`) has **no** DynamoDB permissions, **no** database environment variables, **no** API Gateway trigger, and performs **zero** logging of participant names, participant IDs, or assignments.
3. **No Full Assignment Leakage:**
   - `POST /draw` and `POST /dropout` never return assignment pairs.
   - `GET /my-assignment?exchangeId=...` queries only the authenticated caller's `giverId` via `assignmentsByGiverId` and returns only their single recipient plus that recipient's wishlist.
   - `Notification` records never contain recipient IDs, giver IDs, or pairings.
4. **Concurrency & Rollback Safety:**
   - `drawExchange` atomically transitions `Exchange.status` from `OPEN` to `DRAWN` with a conditional DynamoDB update (`attribute_exists(exchangeId) AND #status = :expectedStatus`) **before** persisting assignments, preventing duplicate concurrent draws.
   - `handleDropout` validates the matcher result **before** marking the participant `DROPPED_OUT`, keeping existing assignments and participant status intact if matching returns `422`.
5. **No Wildcard CORS:** Both API Gateway and Lambda responses enforce `ALLOWED_ORIGINS` (filtering out `*`) and echo only matching origins with `Vary: Origin`.

---

## 2. How TypeScript API Lambda Communicates with Python 3.12 Matcher

- **Caller:** `LambdaMatcherClient` (`backend/amplify/functions/shared/matcherClient.ts`) using AWS SDK v3 `@aws-sdk/client-lambda` (`InvokeCommand`, `InvocationType: 'RequestResponse'`).
- **Callee:** `matching.handler.generateAssignments` (`lambda/matching/handler.py`).
- **Identifiers:** All IDs sent to and returned from the matcher are random UUID `participantId` values — Cognito `sub` IDs and user emails are never passed to the matcher.
- **Validation (Defense-in-Depth):**
  1. `LambdaMatcherClient` verifies that the response is valid JSON, checks `exchangeId === input.exchangeId`, confirms `assignments` is an array, translates wrapped `{ statusCode, body }` errors into typed `HttpError`s, and suppresses raw unhandled runtime stack details on `FunctionError`.
  2. `validateMatcherAssignments` (`backend/amplify/functions/shared/service.ts`) independently verifies:
     - exact count matches active participants
     - every active participant gives once and receives once
     - zero self-assignments
     - zero restriction violations
     - zero duplicates

### Request Shapes
- `mode: "INITIAL_DRAW"`: `{ exchangeId, mode, participants: [{ participantId, name }], restrictions: [{ giverId, forbiddenRecipientId }] }`
- `mode: "REDRAW_AFTER_DROPOUT"`: adds `droppedOutParticipantId` and `existingAssignments: [{ giverId, recipientId }]` (including the dropped member so edge preservation works).

### Response & Error Shapes
- **Success:** Direct JSON `{ exchangeId, assignments: [{ giverId, recipientId }], metadata: { algorithmVersion, preservedCount? } }`.
- **Handled Error:** `{ statusCode, headers, body: "{\"error\":{\"code\":\"...\",\"message\":\"...\"}}" }` (`400 INVALID_MATCHER_INPUT`, `400 INSUFFICIENT_PARTICIPANTS`, `422 NO_VALID_ASSIGNMENT`, `500 MATCHER_INTERNAL_ERROR`).

---

## 3. Verified DynamoDB Models (All 6 Tables) & Least-Privilege IAM Matrix

All models live in `backend/amplify/data/resource.ts` with schema-level authorization restricted to `apiFunction` only. **Zero `dynamodb:Scan` permissions are granted anywhere.**

| Table | Primary Key | Secondary Indexes (GSIs) | Exact IAM Actions on `secret-santa-api` |
| --- | --- | --- | --- |
| `Exchange` | `exchangeId` | `exchangesByJoinCode`, `exchangesByOrganizerId` | `GetItem`, `PutItem`, `UpdateItem`, `Query` (table + `exchangesByJoinCode`) |
| `Participant` | `participantId` | `participantsByExchangeId`, `participantsByUserId` | `GetItem`, `PutItem`, `UpdateItem`, `Query` (table + both GSIs) |
| `Wishlist` | `wishlistId` | `wishlistsByParticipantId`, `wishlistsByExchangeId` | `PutItem`, `Query` (table + `wishlistsByParticipantId`) |
| `Restriction` | `restrictionId` | `restrictionsByExchangeId`, `restrictionsByGiverId` | `GetItem`, `PutItem`, `DeleteItem`, `Query` (table + both GSIs) |
| `Assignment` | `assignmentId` | `assignmentsByExchangeId`, `assignmentsByGiverId` | `PutItem`, `DeleteItem`, `BatchWriteItem`, `Query` (table + both GSIs) |
| `Notification` | `notificationId` | `notificationsByUserId`, `notificationsByExchangeId` | `GetItem`, `PutItem`, `UpdateItem`, `Query` (table + `notificationsByUserId`) |

`GenerateAssignmentsFunction` IAM policy: **Basic CloudWatch Logs only (zero DynamoDB access).**

`secret-santa-api` matcher IAM policy: **`lambda:InvokeFunction` scoped strictly to `GenerateAssignmentsFunction`'s single ARN.**

---

## 4. Matcher Deployment Modes in `backend/amplify/backend.ts`

1. **External SAM Stack Mode (Recommended for keeping SAM + Amplify decoupled):**
   - Deploy `template.yaml` with `sam deploy --guided`.
   - Export `MATCHER_FUNCTION_ARN` (and optionally `MATCHER_FUNCTION_NAME`) from SAM stack outputs.
   - `backend/amplify/backend.ts` validates the ARN format and binds `lambda:InvokeFunction` strictly to that ARN.
2. **Self-Contained Amplify Bundle Mode (Default when `MATCHER_FUNCTION_ARN` is unset):**
   - `backend/amplify/backend.ts` creates an isolated `SecretSantaMatcherStack` deploying the exact `lambda/matching` Python 3.12 code (excluding `tests/`, `__pycache__/`, `.pyc`, `.pytest_cache/`), with zero DynamoDB access and zero API Gateway routes.

---

## 5. Installing Required Tools on Windows (PowerShell)

These tools are **not yet installed** on this workstation (verified in Phase 1):

```powershell
# 1. Python 3.12 (for running lambda/matching unit tests & SAM Python builds)
winget install --id Python.Python.3.12 -e

# 2. AWS CLI v2 (for AWS authentication & stack inspection)
winget install --id Amazon.AWSCLI -e

# 3. AWS SAM CLI (for template validation, local invoke, and deployment)
winget install --id Amazon.SAM-CLI -e
```

After installation, **open a new PowerShell window** and verify:

```powershell
python --version
aws --version
sam --version
```

---

## 6. Validation Commands (No AWS Resources Created)

```powershell
cd C:\Users\amrut\Downloads\AmruthaPassportJSP\secret-santa-sorted

# Run Python matcher unit tests (once Python 3.12 is installed)
python -m venv .venv
.\.venv\Scripts\pip install -r requirements-dev.txt
.\.venv\Scripts\pytest lambda\matching\tests

# Validate SAM template (once SAM CLI is installed)
sam validate --template template.yaml --lint

# Backend TypeScript typecheck & Node tests
npm --prefix backend run typecheck
npm --prefix backend test

# Frontend build check
npm --prefix frontend run build
```

---

## 7. Future Deployment Steps (Do NOT Run Until Ready)

1. Configure AWS credentials (`aws configure` — prefer IAM Identity Center / SSO or least-privilege IAM user; never commit keys).
2. Deploy matcher stack (Option A):
   ```powershell
   sam build --template-file template.yaml
   sam deploy --guided
   ```
3. Set environment variables (`ALLOWED_ORIGINS` = your Amplify app URL; plus `MATCHER_FUNCTION_ARN` & `MATCHER_FUNCTION_NAME` if using Option A).
4. Deploy Amplify Gen 2 backend sandbox:
   ```powershell
   cd backend
   npx ampx sandbox
   ```
5. Copy generated `amplify_outputs.json` into the frontend (Phase 4) and configure Amplify Hosting environment variables (`VITE_USE_MOCK_API=false`, `VITE_API_BASE_URL`).
6. Run live end-to-end smoke tests against real Cognito, API Gateway, Lambda, and DynamoDB.
