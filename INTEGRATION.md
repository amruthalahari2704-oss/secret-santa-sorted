# Secret Santa, Sorted — Integration Contract

This document defines the final contract between the **Amplify Gen 2 API backend** (`backend/`) and the **Python 3.12 matching Lambda** (`lambda/matching/`), deployed via SAM ([template.yaml](template.yaml)).

## Architecture

```text
Frontend (React + Vite)
   │  Cognito JWT (Authorization: Bearer <idToken>)
   ▼
API Gateway (CognitoUserPoolsAuthorizer)
   ▼
Amplify API Lambda (backend/amplify/functions/api/handler.ts)
   ├── Reads/writes 5 DynamoDB tables (Exchange, Participant, Wishlist, Restriction, Assignment)
   └── Direct lambda:InvokeFunction (RequestResponse)
          ▼
       GenerateAssignmentsFunction (matching.handler.generateAssignments)
       (pure, stateless: no API Gateway event, no DynamoDB policy, no DB env vars)
```

---

## Matcher Lambda Contract

Handler: `matching.handler.generateAssignments` (`GenerateAssignmentsFunction` in [template.yaml](template.yaml)).

### Input (`MatcherInvokeRequest`)

Matches `backend/amplify/functions/shared/types.ts`:

```json
{
  "exchangeId": "uuid",
  "mode": "INITIAL_DRAW",
  "participants": [
    { "participantId": "p-1", "name": "Alice" },
    { "participantId": "p-2", "name": "Bob" }
  ],
  "restrictions": [
    { "giverId": "p-1", "forbiddenRecipientId": "p-2" }
  ]
}
```

For `REDRAW_AFTER_DROPOUT`:

```json
{
  "exchangeId": "uuid",
  "mode": "REDRAW_AFTER_DROPOUT",
  "participants": [
    { "participantId": "p-1", "name": "Alice" },
    { "participantId": "p-3", "name": "Carol" },
    { "participantId": "p-4", "name": "Dave" }
  ],
  "restrictions": [
    { "giverId": "p-1", "forbiddenRecipientId": "p-3" }
  ],
  "droppedOutParticipantId": "p-2",
  "existingAssignments": [
    { "giverId": "p-1", "recipientId": "p-2" },
    { "giverId": "p-2", "recipientId": "p-4" },
    { "giverId": "p-4", "recipientId": "p-3" },
    { "giverId": "p-3", "recipientId": "p-1" }
  ]
}
```

Validation rules enforced by `generateAssignments`:
- `exchangeId` must be a non-empty string.
- `mode` must be `INITIAL_DRAW` or `REDRAW_AFTER_DROPOUT`.
- `participants` must contain at least 2 entries with unique, non-empty `participantId` strings.
- Restrictions referencing unknown participant IDs are ignored (and self-restrictions are ignored because self-matching is always forbidden).
- `REDRAW_AFTER_DROPOUT` requires `droppedOutParticipantId` and a non-empty `existingAssignments` list of unique `giverId`/`recipientId` pairs consistent with the active participants and dropped member. The dropped member is excluded from both givers and recipients even if still present in `participants`.

### Success Output (`MatcherInvokeResponse`)

Returned directly as a JSON object (no `statusCode`/`body` wrapper):

```json
{
  "exchangeId": "uuid",
  "assignments": [
    { "giverId": "p-1", "recipientId": "p-4" },
    { "giverId": "p-4", "recipientId": "p-3" },
    { "giverId": "p-3", "recipientId": "p-1" }
  ],
  "metadata": {
    "algorithmVersion": "1.0.0",
    "preservedCount": 2
  }
}
```

- `metadata.preservedCount` is included on `REDRAW_AFTER_DROPOUT` and reports how many active `(giverId, recipientId)` edges were unchanged from `existingAssignments`.
- All IDs in matcher requests and responses are Member 2's **`participantId` UUIDs** (not Cognito `sub` values).

### Error Output

`generateAssignments` never raises an uncaught exception (so `LambdaMatcherClient` does not collapse errors into a generic `502 FunctionError`). All errors are returned as:

```json
{
  "statusCode": 422,
  "headers": { "Content-Type": "application/json" },
  "body": "{\"error\":{\"code\":\"NO_VALID_ASSIGNMENT\",\"message\":\"No valid Secret Santa assignment exists for the given constraints.\"}}"
}
```

| `statusCode` | `error.code` | Cause |
| --- | --- | --- |
| `400` | `INVALID_MATCHER_INPUT` | Malformed payload, missing/invalid fields, duplicate IDs, or inconsistent `existingAssignments` |
| `400` | `INSUFFICIENT_PARTICIPANTS` | Fewer than 2 active participants (initial draw or post-dropout) |
| `422` | `NO_VALID_ASSIGNMENT` | No valid assignment satisfies the constraints |
| `500` | `MATCHER_INTERNAL_ERROR` | Unexpected internal error |

### Privacy

`generateAssignments` performs **no logging or printing** of assignments, participant names, or participant IDs, and error messages never echo participant identifiers or payloads.

---

## Matching Semantics & Small-Group Caveat

The Python algorithm in [lambda/matching/matching.py](lambda/matching/matching.py) enforces stricter rules than Member 2's `validateMatcherAssignments`:

- **Bidirectional restrictions:** A restriction `{ giverId: A, forbiddenRecipientId: B }` forbids **both** `A → B` and `B → A`.
- **No 2-cycles when `n > 2`:** Mutual pairs (`A → B` and `B → A`) are forbidden for groups of 3 or more participants. (For `n == 2`, `A → B, B → A` is allowed.)

Every assignment returned by `generateAssignments` therefore passes `validateMatcherAssignments` in `backend/amplify/functions/shared/service.ts`.

> **Small-group caveat:** With exactly **3 participants** and **1 directed restriction** (`A → B`), both possible 3-cycles (`A → B → C → A` and `A → C → B → A`) contain either `A → B` or `B → A`. Because restrictions are enforced bidirectionally, `generateAssignments` returns **`422 NO_VALID_ASSIGNMENT`** in this case even though a one-way directed solution (`A → C → B → A`) exists. The same applies after a dropout that leaves 3 active participants sharing a restriction.

---

## Deployment & Wiring

1. Deploy [template.yaml](template.yaml) with SAM.
   - `GenerateAssignmentsFunction` has **no API Gateway event**, **no DynamoDB policy**, and **no DB environment variables**.
   - Record stack outputs `GenerateAssignmentsFunctionName` and `GenerateAssignmentsFunctionArn`.
2. In the Amplify backend (`backend/amplify/backend.ts`), point `MATCHER_FUNCTION_NAME` on `apiFunction` to `GenerateAssignmentsFunctionName` and grant `lambda:InvokeFunction` on `GenerateAssignmentsFunctionArn` (instead of the `matcher-placeholder` Lambda).

---

## Data Model & Security Notes

- **Member 2's backend** stores data in 5 separate Amplify-managed DynamoDB tables (`Exchange`, `Participant`, `Wishlist`, `Restriction`, `Assignment`). `organizerId` and `Participant.userId` store Cognito `sub`; assignments and restrictions link by random UUID `participantId`.
- **Legacy SAM single-table handlers** (`runDraw`, `handleDropout`, `getMyAssignment` + `SecretSantaTable`) remain in [template.yaml](template.yaml) for local/standalone testing only. Member 2's API Lambda should invoke `GenerateAssignmentsFunction`.
- **Verified in `backend/amplify/functions/shared/service.ts`:**
  - Organizer-only draw (`403 FORBIDDEN_NOT_ORGANIZER`).
  - Active-member-only reveal (`403 NOT_A_PARTICIPANT` / `PARTICIPANT_DROPPED_OUT`).
  - No assignment leakage in draw, dropout, reveal, or exchange-detail responses.
  - Repeat-draw rejection (`409 EXCHANGE_ALREADY_DRAWN`).

---

## Teammate Follow-Ups (Not Edited in This Branch)

- **Member 1 (`frontend/`):** Align `frontend/src/services/api.js` routes, HTTP methods, payload keys, `exchangeId` vs `joinCode`, status casing, and error parsing (`data.error?.message`), and wire Cognito JWT retrieval in `frontend/src/services/authService.js`.
- **Phase 2 & 3 Completed (on `hackathon-integration`):**
  - Wired `GenerateAssignmentsFunction` in `backend/amplify/backend.ts` (replacing `matcher-placeholder`) with strict `lambda:InvokeFunction` IAM permissions and supporting both external SAM stack ARN binding and isolated CDK Python 3.12 bundling.
  - Replaced broad `grantReadWriteData` calls with least-privilege per-table DynamoDB IAM actions (zero `dynamodb:Scan`).
  - Added conditional `#status = :open` draw transition for concurrent draw safety and moved participant `DROPPED_OUT` mutation after matcher validation in `handleDropout`.
  - Added `GET /wishlist`, `DELETE /restrictions/{restrictionId}`, `PATCH /exchanges/{exchangeId}`, private `Notification` model, `GET /notifications`, and `POST /notifications/{notificationId}/read`.
  - See [docs/aws-architecture.md](docs/aws-architecture.md) for the full diagram, IAM matrix, and deployment guide.
