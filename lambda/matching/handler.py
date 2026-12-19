"""AWS Lambda handlers and DynamoDB repository for Secret Santa matching."""

from __future__ import annotations

from collections.abc import Mapping
import json
import os
from typing import Any

from matching.matching import (
    InsufficientMembersError,
    NoValidAssignmentError,
    compute_assignments,
    handle_dropout,
)


class MatchingRepository:
    """Thin DynamoDB repository encapsulating Secret Santa persistence."""

    def __init__(
        self,
        table: Any = None,
        table_name: str | None = None,
        endpoint_url: str | None = None,
    ) -> None:
        self._table = table
        self._table_name = table_name or os.environ.get("TABLE_NAME", "SecretSantaTable")
        self._endpoint_url = (
            endpoint_url if endpoint_url is not None else os.environ.get("DYNAMODB_ENDPOINT")
        )

    def _get_table(self) -> Any:
        if self._table is None:
            import boto3  # Lazy import so local tests run without boto3 installed

            endpoint = (self._endpoint_url or "").strip()
            resource_kwargs: dict[str, Any] = {"endpoint_url": endpoint} if endpoint else {}
            self._table = boto3.resource("dynamodb", **resource_kwargs).Table(
                self._table_name
            )
        return self._table

    @staticmethod
    def _group_pk(group_id: str) -> str:
        return f"GROUP#{group_id}"

    @staticmethod
    def _assignment_sk(member_id: str) -> str:
        return f"ASSIGNMENT#{member_id}"

    def get_group(self, group_id: str) -> dict[str, Any] | None:
        """Fetch group metadata, members, and restricted pairs."""
        response = self._get_table().get_item(
            Key={"PK": self._group_pk(group_id), "SK": "META"}
        )
        return response.get("Item")

    def save_assignments(self, group_id: str, assignments: Mapping[str, str]) -> None:
        """Persist per-member assignments and remove stale entries after dropouts."""
        table = self._get_table()
        pk = self._group_pk(group_id)

        existing = self.get_assignments(group_id)
        for stale_member in set(existing.keys()) - set(assignments.keys()):
            table.delete_item(
                Key={"PK": pk, "SK": self._assignment_sk(stale_member)}
            )

        for giver_id, recipient_id in assignments.items():
            table.put_item(
                Item={
                    "PK": pk,
                    "SK": self._assignment_sk(giver_id),
                    "groupId": group_id,
                    "giverId": giver_id,
                    "recipientId": recipient_id,
                }
            )

        table.update_item(
            Key={"PK": pk, "SK": "META"},
            UpdateExpression="SET #status = :status",
            ExpressionAttributeNames={"#status": "status"},
            ExpressionAttributeValues={":status": "DRAWN"},
        )

    def update_group_members(
        self,
        group_id: str,
        members: list[str],
        restricted_pairs: list[list[str]],
    ) -> None:
        """Persist updated members and restrictedPairs on the group META item."""
        self._get_table().update_item(
            Key={"PK": self._group_pk(group_id), "SK": "META"},
            UpdateExpression=(
                "SET #members = :members, #restrictedPairs = :restrictedPairs"
            ),
            ExpressionAttributeNames={
                "#members": "members",
                "#restrictedPairs": "restrictedPairs",
            },
            ExpressionAttributeValues={
                ":members": members,
                ":restrictedPairs": restricted_pairs,
            },
        )

    def get_assignments(self, group_id: str) -> dict[str, str]:
        """Fetch all current giver -> recipient assignments for a group."""
        response = self._get_table().query(
            KeyConditionExpression="PK = :pk AND begins_with(SK, :prefix)",
            ExpressionAttributeValues={
                ":pk": self._group_pk(group_id),
                ":prefix": "ASSIGNMENT#",
            },
        )
        items = response.get("Items", [])
        if not isinstance(items, list):
            return {}
        return {item["giverId"]: item["recipientId"] for item in items}

    def get_assignment_for_member(self, group_id: str, member_id: str) -> str | None:
        """Fetch only the specified member's assigned recipient."""
        response = self._get_table().get_item(
            Key={"PK": self._group_pk(group_id), "SK": self._assignment_sk(member_id)}
        )
        item = response.get("Item")
        if not item:
            return None
        return item.get("recipientId")


def _response(status_code: int, payload: dict[str, Any]) -> dict[str, Any]:
    return {
        "statusCode": status_code,
        "headers": {"Content-Type": "application/json"},
        "body": json.dumps(payload),
    }


def _parse_body(event: Mapping[str, Any]) -> dict[str, Any]:
    raw_body = event.get("body")
    if raw_body is None or raw_body == "":
        return {}
    if isinstance(raw_body, dict):
        return dict(raw_body)
    if isinstance(raw_body, str):
        parsed = json.loads(raw_body)
        if not isinstance(parsed, dict):
            raise ValueError("Request body must be a JSON object.")
        return parsed
    raise ValueError("Unsupported request body format.")


def _extract_group_id(event: Mapping[str, Any], body: Mapping[str, Any]) -> str | None:
    path_params = event.get("pathParameters") or {}
    group_id = path_params.get("groupId") or body.get("groupId")
    if isinstance(group_id, str) and group_id.strip():
        return group_id.strip()
    return None


def _extract_cognito_sub(event: Mapping[str, Any]) -> str | None:
    authorizer = event.get("requestContext", {}).get("authorizer", {})
    sub = (
        authorizer.get("claims", {}).get("sub")
        or authorizer.get("jwt", {}).get("claims", {}).get("sub")
    )
    if isinstance(sub, str) and sub.strip():
        return sub.strip()
    return None


def _extract_organizer_id(group: Mapping[str, Any]) -> str | None:
    organizer = group.get("organizerId") or group.get("organizerSub")
    if isinstance(organizer, str) and organizer.strip():
        return organizer.strip()
    return None


def _resolve_repo(repo: Any | None) -> Any:
    return repo if repo is not None else MatchingRepository()


def _matcher_error(status_code: int, code: str, message: str) -> dict[str, Any]:
    """Return an API-style wrapped error shape understood by LambdaMatcherClient."""
    return {
        "statusCode": status_code,
        "headers": {"Content-Type": "application/json"},
        "body": json.dumps({"error": {"code": code, "message": message}}),
    }


MATCHER_ALGORITHM_VERSION = "1.0.0"
_VALID_MATCHER_MODES = frozenset({"INITIAL_DRAW", "REDRAW_AFTER_DROPOUT"})


def _parse_non_empty_string(value: Any) -> str | None:
    if isinstance(value, str):
        stripped = value.strip()
        if stripped:
            return stripped
    return None


def _parse_matcher_participants(raw_participants: Any) -> list[str] | None:
    if not isinstance(raw_participants, list):
        return None
    participant_ids: list[str] = []
    seen: set[str] = set()
    for entry in raw_participants:
        if not isinstance(entry, Mapping):
            return None
        participant_id = _parse_non_empty_string(entry.get("participantId"))
        if not participant_id or participant_id in seen:
            return None
        seen.add(participant_id)
        participant_ids.append(participant_id)
    return participant_ids


def _parse_matcher_restrictions(
    raw_restrictions: Any,
    known_ids: set[str],
) -> list[tuple[str, str]] | None:
    if raw_restrictions is None:
        return []
    if not isinstance(raw_restrictions, list):
        return None
    restricted_pairs: list[tuple[str, str]] = []
    for entry in raw_restrictions:
        if not isinstance(entry, Mapping):
            return None
        giver_id = _parse_non_empty_string(entry.get("giverId"))
        forbidden_id = _parse_non_empty_string(entry.get("forbiddenRecipientId"))
        if not giver_id or not forbidden_id:
            return None
        if giver_id not in known_ids or forbidden_id not in known_ids:
            continue
        if giver_id == forbidden_id:
            continue
        restricted_pairs.append((giver_id, forbidden_id))
    return restricted_pairs


def _parse_existing_assignments(raw_assignments: Any) -> dict[str, str] | None:
    if not isinstance(raw_assignments, list) or not raw_assignments:
        return None
    assignment_map: dict[str, str] = {}
    recipients_seen: set[str] = set()
    for entry in raw_assignments:
        if not isinstance(entry, Mapping):
            return None
        giver_id = _parse_non_empty_string(entry.get("giverId"))
        recipient_id = _parse_non_empty_string(entry.get("recipientId"))
        if not giver_id or not recipient_id:
            return None
        if giver_id in assignment_map or recipient_id in recipients_seen:
            return None
        assignment_map[giver_id] = recipient_id
        recipients_seen.add(recipient_id)
    return assignment_map


def generateAssignments(
    event: Mapping[str, Any],
    context: Any = None,
) -> dict[str, Any]:
    """Pure, stateless matcher Lambda handler matching MatcherInvokeRequest/Response.

    No database access, no authentication logic, and no logging of names, IDs, or pairings.
    Returns a direct MatcherInvokeResponse dict on success and a wrapped
    {statusCode, body: {"error": {"code", "message"}}} payload on all errors.
    """
    try:
        if not isinstance(event, Mapping):
            return _matcher_error(
                400,
                "INVALID_MATCHER_INPUT",
                "Matcher input must be a JSON object.",
            )

        exchange_id = _parse_non_empty_string(event.get("exchangeId"))
        if not exchange_id:
            return _matcher_error(
                400,
                "INVALID_MATCHER_INPUT",
                "exchangeId must be a non-empty string.",
            )

        mode = event.get("mode")
        if mode not in _VALID_MATCHER_MODES:
            return _matcher_error(
                400,
                "INVALID_MATCHER_INPUT",
                "mode must be INITIAL_DRAW or REDRAW_AFTER_DROPOUT.",
            )

        participant_ids = _parse_matcher_participants(event.get("participants"))
        if participant_ids is None:
            return _matcher_error(
                400,
                "INVALID_MATCHER_INPUT",
                "participants must be a list of objects with unique non-empty participantId strings.",
            )

        if len(participant_ids) < 2:
            return _matcher_error(
                400,
                "INSUFFICIENT_PARTICIPANTS",
                "At least 2 participants are required to generate assignments.",
            )

        participant_id_set = set(participant_ids)
        restricted_pairs = _parse_matcher_restrictions(
            event.get("restrictions"),
            participant_id_set,
        )
        if restricted_pairs is None:
            return _matcher_error(
                400,
                "INVALID_MATCHER_INPUT",
                "restrictions must be a list of objects with non-empty giverId and forbiddenRecipientId strings.",
            )

        if mode == "INITIAL_DRAW":
            assignments = compute_assignments(participant_ids, restricted_pairs)
            return {
                "exchangeId": exchange_id,
                "assignments": [
                    {"giverId": giver_id, "recipientId": recipient_id}
                    for giver_id, recipient_id in assignments.items()
                ],
                "metadata": {
                    "algorithmVersion": MATCHER_ALGORITHM_VERSION,
                },
            }

        dropped_out_id = _parse_non_empty_string(event.get("droppedOutParticipantId"))
        if not dropped_out_id:
            return _matcher_error(
                400,
                "INVALID_MATCHER_INPUT",
                "droppedOutParticipantId is required for REDRAW_AFTER_DROPOUT.",
            )

        existing_map = _parse_existing_assignments(event.get("existingAssignments"))
        if existing_map is None:
            return _matcher_error(
                400,
                "INVALID_MATCHER_INPUT",
                "existingAssignments must be a non-empty list of unique giverId/recipientId pairs.",
            )

        active_ids = [pid for pid in participant_ids if pid != dropped_out_id]
        if len(active_ids) < 2:
            return _matcher_error(
                400,
                "INSUFFICIENT_PARTICIPANTS",
                "At least 2 active participants must remain after a dropout.",
            )

        active_id_set = set(active_ids)
        if (
            dropped_out_id not in existing_map
            or dropped_out_id not in existing_map.values()
            or set(existing_map.keys()) - {dropped_out_id} != active_id_set
            or set(existing_map.values()) - {dropped_out_id} != active_id_set
        ):
            return _matcher_error(
                400,
                "INVALID_MATCHER_INPUT",
                "existingAssignments do not match the active participants and dropped member.",
            )

        active_restricted_pairs = [
            (giver_id, forbidden_id)
            for giver_id, forbidden_id in restricted_pairs
            if giver_id in active_id_set and forbidden_id in active_id_set
        ]

        updated = handle_dropout(existing_map, dropped_out_id, active_restricted_pairs)
        preserved_count = sum(
            1 for giver_id, recipient_id in updated.items() if existing_map.get(giver_id) == recipient_id
        )

        return {
            "exchangeId": exchange_id,
            "assignments": [
                {"giverId": giver_id, "recipientId": recipient_id}
                for giver_id, recipient_id in updated.items()
            ],
            "metadata": {
                "algorithmVersion": MATCHER_ALGORITHM_VERSION,
                "preservedCount": preserved_count,
            },
        }
    except NoValidAssignmentError:
        return _matcher_error(
            422,
            "NO_VALID_ASSIGNMENT",
            "No valid Secret Santa assignment exists for the given constraints.",
        )
    except InsufficientMembersError:
        return _matcher_error(
            400,
            "INSUFFICIENT_PARTICIPANTS",
            "At least 2 active participants must remain after a dropout.",
        )
    except ValueError:
        return _matcher_error(
            400,
            "INVALID_MATCHER_INPUT",
            "Invalid input for Secret Santa matching.",
        )
    except Exception:
        return _matcher_error(
            500,
            "MATCHER_INTERNAL_ERROR",
            "An unexpected error occurred while computing assignments.",
        )


def runDraw(
    event: Mapping[str, Any],
    context: Any = None,
    repo: Any | None = None,
) -> dict[str, Any]:
    """Lambda handler to compute and store Secret Santa assignments without leaking them."""
    caller_sub = _extract_cognito_sub(event)
    if not caller_sub:
        return _response(401, {"error": "Unauthorized: missing Cognito sub."})

    try:
        body = _parse_body(event)
    except (json.JSONDecodeError, ValueError) as exc:
        return _response(400, {"error": str(exc)})

    group_id = _extract_group_id(event, body)
    if not group_id:
        return _response(400, {"error": "groupId is required."})

    active_repo = _resolve_repo(repo)
    group = active_repo.get_group(group_id)
    if not group:
        return _response(404, {"error": "Group not found."})

    organizer_id = _extract_organizer_id(group)
    if not organizer_id or caller_sub != organizer_id:
        return _response(
            403,
            {"error": "Forbidden: only the group organizer can run the draw."},
        )

    if group.get("status") == "DRAWN" or active_repo.get_assignments(group_id):
        return _response(409, {"error": "Draw has already been run for this group."})

    members = list(group.get("members", []))
    restricted_pairs = [tuple(pair) for pair in group.get("restrictedPairs", [])]

    try:
        assignments = compute_assignments(members, restricted_pairs)
    except NoValidAssignmentError as exc:
        return _response(422, {"error": str(exc)})
    except ValueError as exc:
        return _response(400, {"error": str(exc)})

    active_repo.save_assignments(group_id, assignments)
    return _response(
        200,
        {
            "groupId": group_id,
            "status": "DRAWN",
            "memberCount": len(assignments),
        },
    )


def handleDropout(
    event: Mapping[str, Any],
    context: Any = None,
    repo: Any | None = None,
) -> dict[str, Any]:
    """Lambda handler to handle a member dropout without exposing any assignments."""
    caller_sub = _extract_cognito_sub(event)
    if not caller_sub:
        return _response(401, {"error": "Unauthorized: missing Cognito sub."})

    try:
        body = _parse_body(event)
    except (json.JSONDecodeError, ValueError) as exc:
        return _response(400, {"error": str(exc)})

    group_id = _extract_group_id(event, body)
    path_params = event.get("pathParameters") or {}
    dropout_id = path_params.get("dropoutId") or body.get("dropoutId")

    if not group_id or not isinstance(dropout_id, str) or not dropout_id.strip():
        return _response(400, {"error": "groupId and dropoutId are required."})
    dropout_id = dropout_id.strip()

    active_repo = _resolve_repo(repo)
    group = active_repo.get_group(group_id)
    if not group:
        return _response(404, {"error": "Group not found."})

    organizer_id = _extract_organizer_id(group)
    if caller_sub != organizer_id and caller_sub != dropout_id:
        return _response(
            403,
            {
                "error": (
                    "Forbidden: only the group organizer or the dropping member "
                    "can trigger a dropout."
                )
            },
        )

    current_assignments = active_repo.get_assignments(group_id)
    if not current_assignments:
        return _response(404, {"error": "Active draw not found for group."})

    restricted_pairs = [tuple(pair) for pair in group.get("restrictedPairs", [])]

    try:
        updated = handle_dropout(current_assignments, dropout_id, restricted_pairs)
    except (InsufficientMembersError, ValueError) as exc:
        return _response(400, {"error": str(exc)})
    except NoValidAssignmentError as exc:
        return _response(422, {"error": str(exc)})

    active_repo.save_assignments(group_id, updated)
    updated_members = [m for m in group.get("members", []) if m != dropout_id]
    updated_restricted_pairs = [
        list(pair)
        for pair in group.get("restrictedPairs", [])
        if dropout_id not in pair
    ]
    active_repo.update_group_members(
        group_id,
        updated_members,
        updated_restricted_pairs,
    )
    return _response(
        200,
        {
            "groupId": group_id,
            "status": "UPDATED",
            "dropoutId": dropout_id,
            "remainingCount": len(updated),
        },
    )


def getMyAssignment(
    event: Mapping[str, Any],
    context: Any = None,
    repo: Any | None = None,
) -> dict[str, Any]:
    """Lambda handler returning only the authenticated Cognito caller's assignment."""
    caller_sub = _extract_cognito_sub(event)
    if not caller_sub:
        return _response(401, {"error": "Unauthorized: missing Cognito sub."})

    try:
        body = _parse_body(event)
    except (json.JSONDecodeError, ValueError) as exc:
        return _response(400, {"error": str(exc)})

    group_id = _extract_group_id(event, body)
    if not group_id:
        return _response(400, {"error": "groupId is required."})

    active_repo = _resolve_repo(repo)
    group = active_repo.get_group(group_id)
    if not group:
        return _response(404, {"error": "Group not found."})

    if caller_sub not in group.get("members", []):
        return _response(
            403,
            {"error": "Forbidden: caller is not a member of this group."},
        )

    recipient_id = active_repo.get_assignment_for_member(group_id, caller_sub)
    if recipient_id is None:
        return _response(404, {"error": "Assignment not found."})

    return _response(
        200,
        {
            "groupId": group_id,
            "giverId": caller_sub,
            "recipientId": recipient_id,
        },
    )
