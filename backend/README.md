# Backend Team

Technology: AWS Lambda

Responsibilities:
- Create Secret Santa groups
- Join exchange groups
- Generate random assignments
- Validate restricted pairs
- Handle participant dropouts
- Retrieve private assignments

---

# Secret Santa, Sorted — AWS Amplify Gen 2 Backend

Modular AWS Amplify Gen 2 backend for **Secret Santa, Sorted**, built with Amazon Cognito, Amazon DynamoDB, AWS Lambda, and Amazon API Gateway.

---

## Folder Structure

```text
backend/
├── amplify/
│   ├── auth/
│   │   └── resource.ts                  # Cognito email-based signup, login, logout
│   ├── data/
│   │   └── resource.ts                  # DynamoDB models: Exchange, Participant, Wishlist, Restriction, Assignment
│   ├── functions/
│   │   ├── shared/
│   │   │   ├── types.ts                 # Shared domain models, DTOs, and Matcher contract
│   │   │   ├── auth.ts                  # Verified Cognito JWT claims extractor
│   │   │   ├── http.ts                  # API Gateway JSON/CORS/Error helpers
│   │   │   ├── repository.ts            # Persistence interface (DynamoDB / In-Memory)
│   │   │   ├── dynamoRepository.ts      # AWS SDK v3 DynamoDB DocumentClient implementation
│   │   │   ├── matcherClient.ts         # AWS Lambda invocation adapter for Member 3's matcher
│   │   │   └── service.ts               # Core business & security logic
│   │   ├── api/
│   │   │   ├── resource.ts              # Amplify function definition for API handler
│   │   │   └── handler.ts               # API Gateway proxy router
│   │   └── matcher-placeholder/
│   │       ├── resource.ts              # Amplify function definition for Member 3's matcher
│   │       └── handler.ts               # Clean placeholder contract (no competing algorithm)
│   └── backend.ts                       # Wires Auth, DynamoDB tables, API Gateway + Cognito Authorizer, Lambdas
├── src/
│   ├── amplifyConfig.ts                 # Frontend Amplify configuration helper
│   ├── auth/
│   │   └── authService.ts               # Reusable Cognito signup, confirm, login, logout, token helpers
│   └── api/
│       └── secretSantaApi.ts            # Reusable API client for Member 1's React frontend
├── tests/
│   ├── inMemoryRepository.ts            # In-memory store for local zero-cost testing
│   ├── localServer.ts                   # Local HTTP dev server simulating API Gateway + Cognito claims
│   └── local-api.test.ts                # End-to-end local unit & security tests
├── amplify_outputs.template.json        # Shape reference for generated amplify_outputs.json
├── package.json
├── README.md
└── tsconfig.json
```

---

## Installation & Setup

```bash
cd backend
npm install
```

---

## Local Testing (Zero AWS Resources Required)

Run TypeScript type-checking and the local test suite:

```bash
npm run typecheck
npm test
```

You can also start the local API server for frontend integration testing:

```bash
npm run dev:local
```

When calling the local server from Postman/curl/React, pass mock Cognito headers:
- `x-mock-user-id: user-alice`
- `x-mock-user-email: alice@example.com`
- `x-mock-user-name: Alice`

Example local `curl` test:

```bash
curl -X POST http://localhost:4000/exchanges \
  -H "Content-Type: application/json" \
  -H "x-mock-user-id: user-alice" \
  -H "x-mock-user-email: alice@example.com" \
  -H "x-mock-user-name: Alice" \
  -d '{"name":"Hackathon Santa","budget":25}'
```

---

## API Endpoints

All endpoints require a valid Cognito JWT (`Authorization: Bearer <idToken>`) enforced by API Gateway's `CognitoUserPoolsAuthorizer`.

| Method | Path | Description | Authorization |
| :--- | :--- | :--- | :--- |
| `POST` | `/exchanges` | Create exchange & add organizer as participant | Authenticated user |
| `POST` | `/exchanges/join` | Join an `OPEN` exchange via `joinCode` | Authenticated user |
| `GET` | `/exchanges` | List exchanges the caller participates in | Authenticated user |
| `GET` | `/exchanges/{exchangeId}` | Get exchange summary, caller's own wishlist & own restrictions | Active/member participant |
| `POST` | `/wishlist` | Create/update caller's private wishlist (`{ exchangeId, gifts }`) | Active participant |
| `POST` | `/restrictions` | Add restriction (`{ exchangeId, forbiddenRecipientId }`) | Active participant (`OPEN` exchange) |
| `POST` | `/draw` | Trigger draw via Member 3's Lambda (never returns assignments) | Organizer only |
| `GET` | `/my-assignment?exchangeId=...` | Retrieve only the caller's assigned recipient + recipient's wishlist | Active participant (`DRAWN` exchange) |
| `POST` | `/dropout` | Mark participant dropped out; if `DRAWN`, triggers `REDRAW_AFTER_DROPOUT` | Self or Organizer |

---

## Beginner-Friendly Local API Testing Guide (`http://localhost:4000`)

Make sure the local server is running in one terminal:

```powershell
cd backend
npm run dev:local
```

Open a **second PowerShell terminal** to run the test commands below.

### 1. Required Request Headers

In AWS production, API Gateway validates a real Cognito JWT (`Authorization: Bearer <idToken>`).  
In the local server (`http://localhost:4000`), you can simulate any Cognito user with these mock headers:

| Header | Required | Example | Purpose |
| :--- | :--- | :--- | :--- |
| `Content-Type` | Yes (for `POST`) | `application/json` | Tells the server the body is JSON |
| `x-mock-user-id` | Yes | `user-alice` | Simulates Cognito `sub` (unique user ID) |
| `x-mock-user-email` | Optional | `alice@example.com` | Simulates Cognito `email` (defaults to `<id>@local.test`) |
| `x-mock-user-name` | Optional | `Alice` | Simulates Cognito display name |

Set reusable PowerShell header variables for **Alice (Organizer)**, **Bob (Participant)**, **Carol (Participant)**, and **Eve (Outsider)**:

```powershell
$aliceHeaders = @{
  "x-mock-user-id"    = "user-alice"
  "x-mock-user-email" = "alice@example.com"
  "x-mock-user-name"  = "Alice"
}

$bobHeaders = @{
  "x-mock-user-id"    = "user-bob"
  "x-mock-user-email" = "bob@example.com"
  "x-mock-user-name"  = "Bob"
}

$carolHeaders = @{
  "x-mock-user-id"    = "user-carol"
  "x-mock-user-email" = "carol@example.com"
  "x-mock-user-name"  = "Carol"
}

$eveHeaders = @{
  "x-mock-user-id"    = "user-eve"
  "x-mock-user-email" = "eve@example.com"
  "x-mock-user-name"  = "Eve"
}
```

> **Tip for testing error responses in Windows PowerShell:** `Invoke-RestMethod` throws an exception on `4xx`/`5xx` status codes. Wrap error-test commands in a `try / catch` block to read the JSON error returned by the server:
> ```powershell
> try {
>   # your Invoke-RestMethod command here
> } catch {
>   $status = [int]$_.Exception.Response.StatusCode
>   $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
>   Write-Host "HTTP $status -> $($reader.ReadToEnd())"
> }
> ```

---

### 2. Endpoint-by-Endpoint Guide & PowerShell Examples

#### A. `POST /exchanges` — Create an Exchange (Alice)
- **Headers:** `$aliceHeaders` + `Content-Type: application/json`
- **Example Request Body:**
  ```json
  {
    "name": "Winter Friends 2026",
    "budget": 30,
    "organizerName": "Alice"
  }
  ```
- **PowerShell Command:**
  ```powershell
  $createRes = Invoke-RestMethod `
    -Uri "http://localhost:4000/exchanges" `
    -Method Post `
    -Headers $aliceHeaders `
    -ContentType "application/json" `
    -Body '{"name":"Winter Friends 2026","budget":30,"organizerName":"Alice"}'

  $exchangeId = $createRes.exchange.exchangeId
  $joinCode   = $createRes.exchange.joinCode
  $alicePid   = $createRes.participant.participantId
  $createRes | ConvertTo-Json -Depth 5
  ```
- **Expected Success (`201 Created`):**
  ```json
  {
    "exchange": {
      "exchangeId": "uuid",
      "name": "Winter Friends 2026",
      "budget": 30,
      "organizerId": "user-alice",
      "joinCode": "ABC123",
      "status": "OPEN",
      "createdAt": "...",
      "updatedAt": "..."
    },
    "participant": {
      "participantId": "uuid",
      "exchangeId": "uuid",
      "userId": "user-alice",
      "name": "Alice",
      "email": "alice@example.com",
      "status": "ACTIVE",
      "joinedAt": "..."
    }
  }
  ```
- **Common Errors:**
  - `401 UNAUTHORIZED` — Missing `x-mock-user-id` / Cognito token.
  - `400 INVALID_EXCHANGE_NAME` or `400 INVALID_BUDGET` — Empty name or budget `<= 0`.

---

#### B. `POST /exchanges/join` — Join an Exchange (Bob & Carol)
- **Headers:** `$bobHeaders` (or `$carolHeaders`) + `Content-Type: application/json`
- **Example Request Body:**
  ```json
  {
    "joinCode": "ABC123",
    "name": "Bob"
  }
  ```
- **PowerShell Commands:**
  ```powershell
  $bobJoin = Invoke-RestMethod `
    -Uri "http://localhost:4000/exchanges/join" `
    -Method Post `
    -Headers $bobHeaders `
    -ContentType "application/json" `
    -Body (@{ joinCode = $joinCode; name = "Bob" } | ConvertTo-Json)

  $bobPid = $bobJoin.participant.participantId

  $carolJoin = Invoke-RestMethod `
    -Uri "http://localhost:4000/exchanges/join" `
    -Method Post `
    -Headers $carolHeaders `
    -ContentType "application/json" `
    -Body (@{ joinCode = $joinCode; name = "Carol" } | ConvertTo-Json)

  $carolPid = $carolJoin.participant.participantId
  ```
- **Expected Success (`201 Created`, or `200 OK` with `"alreadyJoined": true` on repeat calls):**
  ```json
  {
    "exchange": { "exchangeId": "uuid", "name": "Winter Friends 2026", "status": "OPEN" },
    "participant": { "participantId": "uuid", "name": "Bob", "status": "ACTIVE" },
    "alreadyJoined": false
  }
  ```
- **Common Errors:**
  - `404 EXCHANGE_NOT_FOUND` — Wrong `joinCode`.
  - `409 EXCHANGE_NOT_OPEN` — Trying to join after the draw has happened.

---

#### C. `GET /exchanges` — List My Exchanges
- **Headers:** `$bobHeaders`
- **PowerShell Command:**
  ```powershell
  Invoke-RestMethod -Uri "http://localhost:4000/exchanges" -Method Get -Headers $bobHeaders | ConvertTo-Json -Depth 5
  ```
- **Expected Success (`200 OK`):**
  ```json
  {
    "exchanges": [
      {
        "exchange": { "exchangeId": "uuid", "name": "Winter Friends 2026", "budget": 30, "status": "OPEN" },
        "participant": { "participantId": "uuid", "name": "Bob", "status": "ACTIVE" },
        "isOrganizer": false
      }
    ]
  }
  ```

---

#### D. `GET /exchanges/{exchangeId}` — View Exchange Details (Scoped)
- **Headers:** `$aliceHeaders` (or `$bobHeaders`)
- **PowerShell Command:**
  ```powershell
  Invoke-RestMethod `
    -Uri "http://localhost:4000/exchanges/$exchangeId" `
    -Method Get `
    -Headers $aliceHeaders | ConvertTo-Json -Depth 5
  ```
- **Expected Success (`200 OK`):** Returns exchange metadata, `isOrganizer`, `currentParticipant`, participant names/statuses (no other users' emails), and **only** the caller's own `myWishlist` and `myRestrictions`. Never returns assignments.
- **Common Errors:**
  - `403 NOT_A_PARTICIPANT` — Returned if a non-member (e.g. `$eveHeaders`) requests this exchange.
  - `404 EXCHANGE_NOT_FOUND` — Invalid `exchangeId`.

---

#### E. `POST /wishlist` — Save or Update My Wishlist
- **Headers:** `$carolHeaders` + `Content-Type: application/json`
- **Example Request Body:**
  ```json
  {
    "exchangeId": "<exchangeId>",
    "gifts": [
      "Pour-over coffee kettle",
      { "title": "Cozy wool socks", "estimatedPrice": 15, "notes": "Size M" }
    ]
  }
  ```
- **PowerShell Command:**
  ```powershell
  $wishlistBody = @{
    exchangeId = $exchangeId
    gifts = @(
      "Pour-over coffee kettle",
      @{ title = "Cozy wool socks"; estimatedPrice = 15; notes = "Size M" }
    )
  } | ConvertTo-Json -Depth 4

  Invoke-RestMethod `
    -Uri "http://localhost:4000/wishlist" `
    -Method Post `
    -Headers $carolHeaders `
    -ContentType "application/json" `
    -Body $wishlistBody | ConvertTo-Json -Depth 5
  ```
- **Expected Success (`200 OK`):**
  ```json
  {
    "wishlist": {
      "wishlistId": "uuid",
      "participantId": "uuid",
      "exchangeId": "uuid",
      "gifts": ["Pour-over coffee kettle", { "title": "Cozy wool socks", "estimatedPrice": 15, "notes": "Size M" }],
      "updatedAt": "..."
    }
  }
  ```
- **Common Errors:**
  - `403 NOT_A_PARTICIPANT` — Non-member trying to save a wishlist.
  - `400 INVALID_GIFTS` / `400 INVALID_GIFT_ITEM` — Empty gift or non-array `gifts`.

---

#### F. `POST /restrictions` — Add a Draw Restriction
- **Headers:** `$aliceHeaders` + `Content-Type: application/json`
- **Example Request Body (Alice cannot draw Bob):**
  ```json
  {
    "exchangeId": "<exchangeId>",
    "forbiddenRecipientId": "<bobParticipantId>"
  }
  ```
- **PowerShell Command:**
  ```powershell
  $restrictionBody = @{
    exchangeId = $exchangeId
    forbiddenRecipientId = $bobPid
  } | ConvertTo-Json

  Invoke-RestMethod `
    -Uri "http://localhost:4000/restrictions" `
    -Method Post `
    -Headers $aliceHeaders `
    -ContentType "application/json" `
    -Body $restrictionBody | ConvertTo-Json -Depth 4
  ```
- **Expected Success (`201 Created`, or `200 OK` with `"alreadyExists": true`):**
  ```json
  {
    "restriction": {
      "restrictionId": "uuid",
      "exchangeId": "uuid",
      "giverId": "<alicePid>",
      "forbiddenRecipientId": "<bobPid>",
      "createdAt": "..."
    },
    "alreadyExists": false
  }
  ```
- **Common Errors:**
  - `400 SELF_RESTRICTION_IMPLICIT` — Trying to restrict yourself.
  - `404 TARGET_PARTICIPANT_NOT_FOUND` — `forbiddenRecipientId` is not an active member of this exchange.
  - `409 EXCHANGE_ALREADY_DRAWN` — Adding restrictions after the draw.

---

#### G. `POST /draw` — Initiate Secret Santa Draw (Organizer Only)
- **Headers:** `$aliceHeaders` + `Content-Type: application/json`
- **Example Request Body:**
  ```json
  {
    "exchangeId": "<exchangeId>"
  }
  ```
- **PowerShell Command:**
  ```powershell
  Invoke-RestMethod `
    -Uri "http://localhost:4000/draw" `
    -Method Post `
    -Headers $aliceHeaders `
    -ContentType "application/json" `
    -Body (@{ exchangeId = $exchangeId } | ConvertTo-Json) | ConvertTo-Json
  ```
- **Expected Success (`200 OK` when Member 3's matcher is connected via `LOCAL_MATCHER_URL` or implemented):**
  ```json
  {
    "message": "Secret Santa draw completed successfully.",
    "exchangeId": "uuid",
    "status": "DRAWN",
    "participantCount": 3
  }
  ```
  Notice that the response **never** contains the assignments list.
- **Expected Placeholder Response (`501 Not Implemented` in default local mode):**
  Because Member 3's matching algorithm is intentionally a placeholder right now, calling `/draw` as the organizer without `LOCAL_MATCHER_URL` returns:
  ```json
  {
    "error": {
      "code": "MATCHER_NOT_IMPLEMENTED",
      "message": "MATCHER_NOT_IMPLEMENTED: Placeholder for Member 3 matching algorithm..."
    }
  }
  ```
- **Common Errors:**
  - `403 FORBIDDEN_NOT_ORGANIZER` — Non-organizer (such as Bob) tries to call `/draw`.
  - `400 INSUFFICIENT_PARTICIPANTS` — Fewer than 2 active participants.
  - `502 INVALID_MATCHER_RESULT` — Matcher returned self-assignment, duplicate, or restricted pair.

---

#### H. `GET /my-assignment?exchangeId=...` — Get Only My Private Assignment
- **Headers:** `$aliceHeaders` (or `$bobHeaders`)
- **PowerShell Command:**
  ```powershell
  Invoke-RestMethod `
    -Uri "http://localhost:4000/my-assignment?exchangeId=$exchangeId" `
    -Method Get `
    -Headers $aliceHeaders | ConvertTo-Json -Depth 5
  ```
- **Expected Success (`200 OK` after draw is completed):**
  ```json
  {
    "exchangeId": "uuid",
    "exchangeName": "Winter Friends 2026",
    "budget": 30,
    "status": "DRAWN",
    "giver": { "participantId": "<alicePid>", "name": "Alice" },
    "recipient": { "participantId": "<carolPid>", "name": "Carol" },
    "recipientWishlist": ["Pour-over coffee kettle", { "title": "Cozy wool socks", "estimatedPrice": 15, "notes": "Size M" }]
  }
  ```
- **Common Errors:**
  - `409 DRAW_NOT_COMPLETED` — Called while exchange `status` is still `"OPEN"`.
  - `403 NOT_A_PARTICIPANT` — Outsider (Eve) tries to read an assignment.
  - `403 PARTICIPANT_DROPPED_OUT` — Dropped-out participant tries to read an assignment.

---

#### I. `POST /dropout` — Drop Out of an Exchange
- **Headers:** `$bobHeaders` (self-dropout) or `$aliceHeaders` (organizer removing a `participantId`) + `Content-Type: application/json`
- **Example Request Body (self-dropout):**
  ```json
  {
    "exchangeId": "<exchangeId>"
  }
  ```
- **Example Request Body (organizer dropping another participant):**
  ```json
  {
    "exchangeId": "<exchangeId>",
    "participantId": "<bobParticipantId>"
  }
  ```
- **PowerShell Command:**
  ```powershell
  Invoke-RestMethod `
    -Uri "http://localhost:4000/dropout" `
    -Method Post `
    -Headers $bobHeaders `
    -ContentType "application/json" `
    -Body (@{ exchangeId = $exchangeId } | ConvertTo-Json) | ConvertTo-Json
  ```
- **Expected Success (`200 OK`):**
  ```json
  {
    "message": "Participant dropped out successfully.",
    "exchangeId": "uuid",
    "droppedOutParticipantId": "<bobPid>",
    "status": "OPEN",
    "redrawn": false
  }
  ```
  (If `status` was `"DRAWN"` and 2+ active participants remain, `redrawn` is `true` and Member 3's matcher is invoked with `mode: "REDRAW_AFTER_DROPOUT"`—without returning any assignments.)
- **Common Errors:**
  - `403 FORBIDDEN_DROPOUT` — Non-organizer passes someone else's `participantId`.
  - `409 ALREADY_DROPPED_OUT` — Participant already dropped out.

---

### 3. Verifying Two-User Isolation & Assignment Privacy

1. **Test missing authentication (`401 UNAUTHORIZED`):**
   ```powershell
   try {
     Invoke-RestMethod -Uri "http://localhost:4000/exchanges" -Method Get
   } catch {
     $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
     $reader.ReadToEnd()
   }
   ```
2. **Verify Bob cannot trigger the draw (`403 FORBIDDEN_NOT_ORGANIZER`):**
   ```powershell
   try {
     Invoke-RestMethod -Uri "http://localhost:4000/draw" -Method Post -Headers $bobHeaders -ContentType "application/json" -Body (@{ exchangeId = $exchangeId } | ConvertTo-Json)
   } catch {
     $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
     $reader.ReadToEnd()
   }
   ```
3. **Verify Eve (non-participant) cannot view exchange details or assignments (`403 NOT_A_PARTICIPANT`):**
   ```powershell
   try {
     Invoke-RestMethod -Uri "http://localhost:4000/my-assignment?exchangeId=$exchangeId" -Method Get -Headers $eveHeaders
   } catch {
     $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
     $reader.ReadToEnd()
   }
   ```
4. **Verify Alice and Bob only ever see their own assignment (never each other's):**
   - Notice there is **no endpoint** that accepts another user's `participantId` on `/my-assignment`—the server always reads `userId` strictly from the verified auth headers/JWT, looks up only that caller's `participantId`, and returns only that single `Assignment`.
   - With `npm test`, the automated test suite (`tests/local-api.test.ts`) also runs a full 4-user draw + dropout redraw using a test stub matcher and asserts that Alice only receives Carol's assignment, `/draw` and `/dropout` never leak assignments, Eve gets `403`, and dropped-out Bob gets `403`.
   - Once Member 3 runs a local matcher endpoint (`LOCAL_MATCHER_URL=http://localhost:5001/match npm run dev:local`), run `GET /my-assignment?exchangeId=$exchangeId` once with `$aliceHeaders` and once with `$bobHeaders` and compare `giver.participantId` and `recipient.name`: each user receives only their own match.

---

## Member 3 Integration (Matching Lambda)

Member 2's API Lambda invokes Member 3's Lambda (`MATCHER_FUNCTION_NAME`) synchronously using `@aws-sdk/client-lambda`.

To plug in Member 3's algorithm:
1. Implement `handler` inside `amplify/functions/matcher-placeholder/handler.ts` (or update `amplify/functions/matcher-placeholder/resource.ts` to point to Member 3's file).
2. Follow the exact `MatcherInvokeRequest` -> `MatcherInvokeResponse` types in `amplify/functions/shared/types.ts`.
3. `SecretSantaService.validateMatcherAssignments` verifies the returned pairs before saving to DynamoDB (1-to-1 bijection, no self-assignments, no restricted pairs).

---

## Member 1 Integration (React Frontend)

1. Copy `src/amplifyConfig.ts`, `src/auth/authService.ts`, and `src/api/secretSantaApi.ts` (plus `amplify/functions/shared/types.ts` for TypeScript types) into the React frontend, **or** keep this package in the same workspace and import directly.
2. Install `aws-amplify` in the React app:
   ```bash
   npm install aws-amplify
   ```
3. In your React entry point (`main.tsx` / `index.tsx`):
   ```ts
   import outputs from '../amplify_outputs.json';
   import { configureSecretSantaAmplify } from './amplifyConfig';

   configureSecretSantaAmplify(outputs);
   ```
4. Use `authService.ts` (`signUpWithEmail`, `confirmEmailSignUp`, `signInWithEmail`, `signOutUser`) for authentication and `secretSantaApi` (`createExchange`, `joinExchange`, `saveWishlist`, `addRestriction`, `triggerDraw`, `getMyAssignment`, `dropout`) for API calls.

---

## AWS Deployment (When Ready)

> **Note:** Deploying creates AWS resources (Cognito User Pool, DynamoDB tables, Lambda functions, API Gateway). Ensure your AWS CLI credentials are configured (`aws configure`) before running Amplify commands.

1. Start an ephemeral personal cloud sandbox (auto-generates `amplify_outputs.json`):
   ```bash
   npx ampx sandbox
   ```
2. Or generate outputs for an existing deployed branch:
   ```bash
   npx ampx generate outputs --branch main --app-id <AMPLIFY_APP_ID>
   ```
3. For team/production deployment, connect the repository to AWS Amplify Hosting (Gen 2) so `amplify/backend.ts` deploys automatically on push.
