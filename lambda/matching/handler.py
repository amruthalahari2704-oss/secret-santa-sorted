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
