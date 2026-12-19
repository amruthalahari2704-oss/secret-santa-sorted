# Local Development with DynamoDB Local & SAM

This guide runs the Secret Santa matching Lambdas locally against **DynamoDB Local** (`amazon/dynamodb-local` on port `8000`, no LocalStack).

Run all commands from the repo root in PowerShell.

## 1. Start DynamoDB Local

```powershell
docker run -d --name dynamodb-local -p 8000:8000 amazon/dynamodb-local -jar DynamoDBLocal.jar -sharedDb
```

`-sharedDb` makes all credentials and regions share the same local database file instead of isolating tables by access key/region.

(If the container already exists from a previous session, start it with `docker start dynamodb-local`.)

## 2. Create the table

Creates `SecretSantaTable` (`PK` HASH `S`, `SK` RANGE `S`, provisioned 5 RCU / 5 WCU). Safe to re-run; skips if it already exists.

```powershell
.\.venv\Scripts\python.exe scripts\create_table.py
```

## 3. Seed sample group data

Inserts `PK=GROUP#group-123`, `SK=META` matching `events/*.json` (`organizerId`: `user-organizer`, `members`: `["user-organizer", "user-1", "user-2", "user-3"]`, `restrictedPairs`: `[["user-1", "user-2"]]`, `status`: `"OPEN"`). Safe to re-run; skips if it already exists.

```powershell
.\.venv\Scripts\python.exe scripts\seed_data.py
```

> **Note:** The restricted pair includes `user-2` (who drops out in `events\handle_dropout.json`), so the 3 remaining members can still form a valid cycle without hitting `422 NoValidAssignmentError`.

## 4. Why `host.docker.internal:8000` for `sam local invoke`?

`sam local invoke` runs each Lambda inside its own ephemeral Docker container. Inside that container, `localhost` refers to the **Lambda container itself**, not your Windows host machine where DynamoDB Local is published on port `8000`.

Setting `DYNAMODB_ENDPOINT` to `http://host.docker.internal:8000` in [env.local.json](../env.local.json) lets the Lambda container reach port `8000` on the Docker host, which forwards to the `dynamodb-local` container. The Python helper scripts run directly on your host machine, so they use `http://localhost:8000`.

> `env.local.json` only contains dummy credentials (`local`/`local`) for DynamoDB Local and is safe to commit.

## 5. Invoke each Lambda handler locally

Run in this order so the draw exists before checking assignments or triggering a dropout:

```powershell
# 1. Non-organizer cannot run draw -> 403
sam local invoke RunDrawFunction --event events\run_draw_forbidden.json --env-vars env.local.json

# 2. Organizer runs draw -> 200 (running again returns 409)
sam local invoke RunDrawFunction --event events\run_draw.json --env-vars env.local.json

# 3. Outsider cannot view assignment -> 403
sam local invoke GetMyAssignmentFunction --event events\get_my_assignment_forbidden.json --env-vars env.local.json

# 4. Group member views their own assignment -> 200
sam local invoke GetMyAssignmentFunction --event events\get_my_assignment.json --env-vars env.local.json

# 5. Third-party member cannot drop another member -> 403
sam local invoke HandleDropoutFunction --event events\handle_dropout_forbidden.json --env-vars env.local.json

# 6. Member drops themselves out -> 200
sam local invoke HandleDropoutFunction --event events\handle_dropout.json --env-vars env.local.json
```

## 6. Reset or stop DynamoDB Local

To start from a clean slate (for example, to re-run `run_draw.json`):

```powershell
docker rm -f dynamodb-local
docker run -d --name dynamodb-local -p 8000:8000 amazon/dynamodb-local -jar DynamoDBLocal.jar -sharedDb
.\.venv\Scripts\python.exe scripts\create_table.py
.\.venv\Scripts\python.exe scripts\seed_data.py
```

To stop and remove the container when finished:

```powershell
docker rm -f dynamodb-local
```
