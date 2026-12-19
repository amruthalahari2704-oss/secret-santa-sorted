# Secret Santa, Sorted — AWS Deployment Checklist & Verification Guide

> **Safety notice:** No AWS resources have been created or deployed yet. Review the cost section, free-tier limits, and environment variables below before running any deployment command.

---

## 1. Exact AWS Resources Required

| # | AWS Service | Resource Name / Purpose | Provisioned By | Region |
| --- | --- | --- | --- | --- |
| 1 | **Amazon Cognito** | User Pool (email sign-up, verification, password policy, JWT issuance) + App Client | Amplify Gen 2 (`backend/amplify/auth/resource.ts`) | `ap-south-1` |
| 2 | **Amazon DynamoDB** | **6 tables + 12 GSIs**: `Exchange`, `Participant`, `Wishlist`, `Restriction`, `Assignment`, `Notification` (AppSync access restricted to `apiFunction` only) | Amplify Gen 2 (`backend/amplify/data/resource.ts`) | `ap-south-1` |
| 3 | **Amazon API Gateway** | REST API `SecretSantaApi` (`prod` stage) + `CognitoUserPoolsAuthorizer` + strict CORS allow-list (`GET`, `POST`, `PATCH`, `DELETE`, `OPTIONS`) | Amplify Gen 2 CDK (`backend/amplify/backend.ts`) | `ap-south-1` |
| 4 | **AWS Lambda (TypeScript)** | `secret-santa-api` (Node.js runtime, 30s timeout) — auth check, CRUD, conditional draw lock, dropout rollback, least-privilege IAM (zero `dynamodb:Scan`) | Amplify Gen 2 (`backend/amplify/functions/api/`) | `ap-south-1` |
| 5 | **AWS Lambda (Python 3.12)** | `GenerateAssignmentsFunction` (256 MB, 10s timeout) — pure stateless matcher, **zero DynamoDB permissions, zero DB env vars, no API Gateway route, zero PII/assignment logging** | Option A: SAM (`template.yaml`) **or** Option B: Amplify CDK `SecretSantaMatcherStack` | `ap-south-1` |
| 6 | **AWS Amplify Hosting** | Hosts built React + Vite frontend (`frontend/dist`) over HTTPS using [amplify.yml](../amplify.yml) | AWS Amplify Console | `ap-south-1` |
| 7 | **AWS IAM** | Execution role for `secret-santa-api` (exact per-table DynamoDB actions + single-ARN `lambda:InvokeFunction`) and basic CloudWatch Logs role for `GenerateAssignmentsFunction` | Amplify Gen 2 / SAM | Global |
| 8 | **Amazon CloudWatch Logs** | Lambda runtime logs (application performs zero logging of assignments or participant IDs) | Automatic with Lambda | `ap-south-1` |

> **Optional legacy SAM resources in `template.yaml`:** `SecretSantaTable`, `RunDrawFunction`, `HandleDropoutFunction`, and `GetMyAssignmentFunction` exist solely for standalone DynamoDB Local / SAM local testing. They are **not** used by the Amplify Gen 2 backend.

---

## 2. Amplify Gen 2 & SAM Deployment Compatibility

Both deployment paths are verified compatible with zero code changes:

| Aspect | Option A: SAM External Matcher *(Recommended for teams)* | Option B: Self-Contained Amplify Gen 2 Bundle |
| --- | --- | --- |
| Matcher deployment | `sam build` + `sam deploy` using [template.yaml](../template.yaml) | `backend/amplify/backend.ts` creates `SecretSantaMatcherStack` |
| Env var trigger | Set `MATCHER_FUNCTION_ARN` (and optionally `MATCHER_FUNCTION_NAME`) | Leave `MATCHER_FUNCTION_ARN` unset |
| Python source used | `lambda/matching/` (Python 3.12) | **Exact same** `lambda/matching/` (excludes `tests/`, `__pycache__/`, `.pyc`) |
| IAM permission | Strict `lambda:InvokeFunction` on single ARN | `generateAssignmentsFn.grantInvoke(apiLambda)` |
| DB isolation | Zero DynamoDB policy & zero DB env vars | Zero DynamoDB policy & zero DB env vars |
| Note for Option A | Deploy SAM stack **first**, copy outputs, then run `npx ampx sandbox` | Single deployment command (no separate SAM stack needed) |

**Region consistency check (all unified to `ap-south-1`):**
- `backend/amplify_outputs.template.json`: `ap-south-1` *(unified from mixed `us-east-1` / `ap-south-1`)*
- `frontend/.env.example`: `VITE_AWS_REGION=ap-south-1`
- `env.local.json`: `AWS_DEFAULT_REGION=ap-south-1`
- **Important:** Deploy Cognito, DynamoDB, API Gateway, TypeScript Lambda, and Python Matcher in the **same AWS region** (`ap-south-1` Mumbai recommended for lowest latency in India) to avoid cross-region invocation errors and data-transfer charges.

---

## 3. Cost & AWS Free-Tier Assessment (Review Before Deploying!)

For hackathon judging and small friend-group testing, expected cost is **\$0.00 / month** within AWS Free Tier (or a few cents if outside free tier). Always double-check current pricing on the [AWS Pricing Page](https://aws.amazon.com/pricing/) and **set a \$1–\$5 Billing Budget alert first**.

| Service | Free-Tier / Pricing Model | Hackathon Estimate | Watch-Out |
| --- | --- | --- | --- |
| **Amazon Cognito** | Generous free tier for MAUs (Essentials tier) | \$0.00 | Delete test users after demo if desired |
| **Amazon DynamoDB** | On-demand (`PAY_PER_REQUEST`) / Free Tier covers 25 GB storage + 25 WCU/RCU equivalent (provisioned) | \$0.00 (pennies on heavy load) | 6 tables in Amplify Data stay near zero cost at low traffic |
| **Amazon API Gateway** | REST API free tier (1M calls/mo for first 12 months on new accounts) | \$0.00 | Avoid accidental infinite fetch loops in frontend |
| **AWS Lambda** | Always Free: 1M requests + 400,000 GB-seconds / month | \$0.00 | Timeouts already capped (30s API, 10s matcher) |
| **AWS Amplify Hosting** | Free tier build minutes + hosting bandwidth for first 12 months | \$0.00 | Don't leave unnecessary auto-builds firing on every scratch push |
| **CloudWatch Logs** | Always Free: 5 GB ingestion + 5 GB archive / month | \$0.00 | Default retention is Never Expire — set 7–14 days for neat hygiene |

**Zero-cost guardrail:** In **AWS Billing → Budgets**, create a **Zero spend / \$2 Monthly Budget** email alert before running `sam deploy` or `npx ampx sandbox`.

---

## 4. Pre-Deployment Environment Variables Checklist

### Backend (`backend/.env` or shell environment before `ampx sandbox` / Amplify build)
- `ALLOWED_ORIGINS` = `https://<your-amplify-app>.amplifyapp.com,http://localhost:5173` *(no trailing slash, wildcard `*` is stripped)*
- `MATCHER_FUNCTION_ARN` = *(Option A only)* Stack output `GenerateAssignmentsFunctionArn` from `template.yaml`
- `MATCHER_FUNCTION_NAME` = *(Option A only)* Stack output `GenerateAssignmentsFunctionName` from `template.yaml`

### Frontend (`frontend/.env` locally & Amplify Hosting Console → Environment Variables)
- `VITE_USE_MOCK_API` = `false`
- `VITE_API_BASE_URL` = `https://<api-id>.execute-api.ap-south-1.amazonaws.com/prod` *(no trailing slash)*
- `VITE_AWS_REGION` = `ap-south-1`
- `VITE_COGNITO_USER_POOL_ID` = `<from amplify_outputs.json auth.user_pool_id>`
- `VITE_COGNITO_USER_POOL_CLIENT_ID` = `<from amplify_outputs.json auth.user_pool_client_id>`

> **Security:** Never place `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, or any server secret in `frontend/.env` or `VITE_*` variables.

---

## 5. Beginner-Friendly Windows PowerShell Deployment Commands

> **DO NOT RUN THESE until you have reviewed costs and given explicit approval to deploy.**

### Step 0 — Install Local CLIs (one-time)
```powershell
winget install --id Python.Python.3.12 -e
winget install --id Amazon.AWSCLI -e
winget install --id Amazon.SAM-CLI -e
```
Open a **new** PowerShell window and verify:
```powershell
python --version
aws --version
sam --version
node -v
npm -v
```

### Step 1 — Run Local Validation (Free, Zero AWS Calls)
```powershell
cd C:\Users\amrut\Downloads\AmruthaPassportJSP\secret-santa-sorted

# Python matcher unit tests
python -m venv .venv
.\.venv\Scripts\pip install -r requirements-dev.txt
.\.venv\Scripts\pytest lambda\matching\tests

# SAM template lint
sam validate --template template.yaml --lint

# Backend TypeScript typecheck & unit tests
npm --prefix backend run typecheck
npm --prefix backend test

# Frontend production build
npm --prefix frontend run build
```

### Step 2 — Configure AWS CLI Credentials (Use `ap-south-1`)
```powershell
aws configure
# Default region name: ap-south-1
# Default output format: json

aws sts get-caller-identity
```

### Step 3A — Deploy Option A: External SAM Matcher Stack *(Skip if choosing Option B)*
```powershell
cd C:\Users\amrut\Downloads\AmruthaPassportJSP\secret-santa-sorted
sam build --template-file template.yaml
sam deploy --guided --region ap-south-1 --stack-name secret-santa-matcher
```
Record the stack outputs:
- `GenerateAssignmentsFunctionName`
- `GenerateAssignmentsFunctionArn`

### Step 4 — Deploy Amplify Gen 2 Backend Sandbox
```powershell
cd C:\Users\amrut\Downloads\AmruthaPassportJSP\secret-santa-sorted\backend

# Set strict CORS (update with your real Amplify URL once created)
$env:ALLOWED_ORIGINS = "http://localhost:5173"

# Option A only: uncomment and paste your SAM outputs
# $env:MATCHER_FUNCTION_ARN = "arn:aws:lambda:ap-south-1:<ACCOUNT_ID>:function:<NAME>"
# $env:MATCHER_FUNCTION_NAME = "<NAME>"

npx ampx sandbox --profile default
```
Save the generated values from `backend/amplify_outputs.json`:
- `auth.user_pool_id`
- `auth.user_pool_client_id`
- `auth.aws_region`
- `custom.API.SecretSantaApi.endpoint`

### Step 5 — Configure Frontend & Deploy on AWS Amplify Hosting
1. In **AWS Console → Amplify → Create new app → Deploy with Git**.
2. Connect repository `secret-santa-sorted` and select your branch (after committing approved changes).
3. Amplify automatically detects [amplify.yml](../amplify.yml) (`appRoot: frontend`, artifact `dist`).
4. Add the 5 `VITE_*` environment variables under **App settings → Environment variables**.
5. Deploy, copy your `https://main.<id>.amplifyapp.com` URL, and re-run Step 4 with `$env:ALLOWED_ORIGINS = "https://main.<id>.amplifyapp.com,http://localhost:5173"`.

---

## 6. Live API & Frontend Verification Checklist (After Deployment)

### A. Unauthorized Access Check (Must Fail Closed)
```powershell
$API = "https://<api-id>.execute-api.ap-south-1.amazonaws.com/prod"

# Unauthenticated GET /exchanges must return 401
curl.exe -i "$API/exchanges"

# Unauthenticated GET /my-assignment must return 401
curl.exe -i "$API/my-assignment?exchangeId=test"
```

### B. Full Authenticated End-to-End Frontend Test
1. **Register & Verify:** Open the deployed Amplify URL → Login → **Create Account** → register **4 test email accounts** (Alice, Bob, Carol, Dave) → enter email verification codes.
2. **Create & Join:** Alice creates an exchange (note `joinCode` and `exchangeId`). Bob, Carol, Dave join using `joinCode`.
3. **Budget Update (`PATCH /exchanges/{exchangeId}`):** Alice updates budget in **Organizer Panel** → confirm Bob/Carol/Dave see a `BUDGET_UPDATED` notification.
4. **Wishlist Privacy (`POST` + `GET /wishlist`):** Bob adds gift items; verify Alice/Carol cannot read Bob's wishlist via API or UI before drawing.
5. **Restrictions (`POST` + `DELETE /restrictions/{id}`):** Alice adds a restriction (`Alice ≠ Bob`), verifies it appears, tests deleting & re-adding.
6. **Draw & Duplicate Draw Prevention (`POST /draw`):** Alice runs the draw → verify response contains **no** assignments list. Verify clicking draw again (or two concurrent calls) returns `409 EXCHANGE_ALREADY_DRAWN`.
7. **Single-Recipient Reveal (`GET /my-assignment`):** Each user opens **Reveal** → verify each sees **only** their own assigned recipient + that recipient's wishlist, zero self-matches, and Alice did NOT draw Bob.
8. **Private Notifications (`GET /notifications` + `POST /notifications/{id}/read`):** Confirm each user sees `DRAW_COMPLETED` with zero recipient IDs/names, and clicking **Mark read** decrements unread count and persists across refresh.
9. **Late Dropout Handling (`POST /dropout`):** Drop out a participant via **Organizer Panel** → verify active members remain matched with valid cycle (`3` members), dropped member gets `403` on `/my-assignment`, and **no** other assignments are exposed. (With a restriction that makes 3-member redraw impossible, verify `422 NO_VALID_ASSIGNMENT` leaves the participant `ACTIVE` and previous assignments intact!)
10. **DynamoDB Persistence Check:** In **AWS Console → DynamoDB → Tables**, confirm items persisted across all 6 tables (`Exchange`, `Participant`, `Wishlist`, `Restriction`, `Assignment`, `Notification`) and refresh browser to verify state comes from AWS (not `localStorage`).

---

## 7. Teardown / Cleanup After Hackathon (Avoid Any Ongoing Charges)

```powershell
# Delete Amplify Gen 2 sandbox stack
cd C:\Users\amrut\Downloads\AmruthaPassportJSP\secret-santa-sorted\backend
npx ampx sandbox delete

# Delete external SAM matcher stack (if Option A was used)
sam delete --stack-name secret-santa-matcher --region ap-south-1
```
Also delete the Amplify Hosting app from **AWS Console → Amplify** once judging is over if you no longer need it live.
