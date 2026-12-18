"""Unit tests for Secret Santa Lambda handlers and DynamoDB repository."""

from __future__ import annotations

import json
from unittest.mock import MagicMock

from matching.handler import MatchingRepository, getMyAssignment, handleDropout, runDraw


class InMemoryMatchingRepo:
    """In-memory mock of MatchingRepository for handler tests."""

    def __init__(self) -> None:
        self.groups: dict[str, dict] = {}
        self.assignments: dict[str, dict[str, str]] = {}

    def get_group(self, group_id: str) -> dict | None:
        return self.groups.get(group_id)

    def save_assignments(self, group_id: str, assignments: dict[str, str]) -> None:
        self.assignments[group_id] = dict(assignments)
        if group_id in self.groups:
            self.groups[group_id]["status"] = "DRAWN"

    def get_assignments(self, group_id: str) -> dict[str, str]:
        return dict(self.assignments.get(group_id, {}))

    def get_assignment_for_member(self, group_id: str, member_id: str) -> str | None:
        return self.assignments.get(group_id, {}).get(member_id)


def _cognito_rest_event(sub: str | None, group_id: str | None) -> dict:
    event: dict = {"requestContext": {"authorizer": {"claims": {}}}}
    if sub is not None:
        event["requestContext"]["authorizer"]["claims"]["sub"] = sub
    if group_id is not None:
        event["pathParameters"] = {"groupId": group_id}
    return event


def _cognito_http_v2_event(sub: str, group_id: str) -> dict:
    return {
        "requestContext": {"authorizer": {"jwt": {"claims": {"sub": sub}}}},
        "pathParameters": {"groupId": group_id},
    }


class TestHandlersNoLeakAndAuth:
    def test_run_draw_does_not_leak_assignments(self) -> None:
        repo = InMemoryMatchingRepo()
        members = ["sub-alice", "sub-bob", "sub-carol", "sub-dave"]
        repo.groups["g1"] = {
            "groupId": "g1",
            "members": members,
            "restrictedPairs": [["sub-alice", "sub-bob"]],
        }

        event = {"body": json.dumps({"groupId": "g1"})}
        resp = runDraw(event, None, repo=repo)

        assert resp["statusCode"] == 200
        body = json.loads(resp["body"])
        assert body["groupId"] == "g1"
        assert body["status"] == "DRAWN"
        assert body["memberCount"] == 4

        # Ensure assignments are NOT in response body
        assert "assignments" not in body
        raw_body = resp["body"]
        for member in members:
            assert member not in raw_body

        # Ensure assignments were persisted in repository
        saved = repo.get_assignments("g1")
        assert set(saved.keys()) == set(members)
        assert set(saved.values()) == set(members)
        assert saved["sub-alice"] != "sub-bob"
        assert saved["sub-bob"] != "sub-alice"

    def test_run_draw_impossible_returns_422_without_leak(self) -> None:
        repo = InMemoryMatchingRepo()
        repo.groups["g-imp"] = {
            "groupId": "g-imp",
            "members": ["sub-1", "sub-2", "sub-3"],
            "restrictedPairs": [["sub-1", "sub-2"]],
        }

        resp = runDraw({"body": json.dumps({"groupId": "g-imp"})}, None, repo=repo)
        assert resp["statusCode"] == 422
        body = json.loads(resp["body"])
        assert "assignments" not in body
        assert "error" in body

    def test_handle_dropout_updates_without_leaking_assignments(self) -> None:
        repo = InMemoryMatchingRepo()
        repo.groups["g2"] = {
            "groupId": "g2",
            "members": ["sub-a", "sub-b", "sub-c", "sub-d"],
            "restrictedPairs": [],
        }
        repo.assignments["g2"] = {
            "sub-a": "sub-b",
            "sub-b": "sub-c",
            "sub-c": "sub-d",
            "sub-d": "sub-a",
        }

        event = {"body": json.dumps({"groupId": "g2", "dropoutId": "sub-b"})}
        resp = handleDropout(event, None, repo=repo)

        assert resp["statusCode"] == 200
        body = json.loads(resp["body"])
        assert body["groupId"] == "g2"
        assert body["dropoutId"] == "sub-b"
        assert body["remainingCount"] == 3
        assert "assignments" not in body
        assert "sub-a" not in resp["body"]
        assert "sub-c" not in resp["body"]
        assert "sub-d" not in resp["body"]

        updated = repo.get_assignments("g2")
        assert updated == {"sub-a": "sub-c", "sub-c": "sub-d", "sub-d": "sub-a"}

    def test_handle_dropout_fewer_than_2_remaining_returns_400(self) -> None:
        repo = InMemoryMatchingRepo()
        repo.groups["g-small"] = {
            "groupId": "g-small",
            "members": ["sub-a", "sub-b"],
            "restrictedPairs": [],
        }
        repo.assignments["g-small"] = {"sub-a": "sub-b", "sub-b": "sub-a"}

        event = {"body": json.dumps({"groupId": "g-small", "dropoutId": "sub-b"})}
        resp = handleDropout(event, None, repo=repo)
        assert resp["statusCode"] == 400
        assert "assignments" not in json.loads(resp["body"])

    def test_get_my_assignment_returns_only_caller_assignment(self) -> None:
        repo = InMemoryMatchingRepo()
        repo.assignments["g3"] = {
            "sub-1": "sub-2",
            "sub-2": "sub-3",
            "sub-3": "sub-1",
        }

        # REST API claims format
        resp = getMyAssignment(_cognito_rest_event("sub-2", "g3"), None, repo=repo)
        assert resp["statusCode"] == 200
        body = json.loads(resp["body"])
        assert body == {"groupId": "g3", "giverId": "sub-2", "recipientId": "sub-3"}
        assert "sub-1" not in resp["body"]

        # HTTP API v2 JWT claims format
        resp_v2 = getMyAssignment(_cognito_http_v2_event("sub-1", "g3"), None, repo=repo)
        assert resp_v2["statusCode"] == 200
        assert json.loads(resp_v2["body"]) == {
            "groupId": "g3",
            "giverId": "sub-1",
            "recipientId": "sub-2",
        }

    def test_get_my_assignment_requires_cognito_sub(self) -> None:
        repo = InMemoryMatchingRepo()
        repo.assignments["g3"] = {"sub-1": "sub-2", "sub-2": "sub-1"}

        resp = getMyAssignment(_cognito_rest_event(None, "g3"), None, repo=repo)
        assert resp["statusCode"] == 401
        assert "recipientId" not in json.loads(resp["body"])

    def test_get_my_assignment_not_found_for_non_member(self) -> None:
        repo = InMemoryMatchingRepo()
        repo.assignments["g3"] = {"sub-1": "sub-2", "sub-2": "sub-1"}

        resp = getMyAssignment(_cognito_rest_event("sub-stranger", "g3"), None, repo=repo)
        assert resp["statusCode"] == 404


class TestMatchingRepositoryWithMockTable:
    def test_repository_reads_and_writes_dynamodb_table(self) -> None:
        mock_table = MagicMock()
        mock_table.get_item.return_value = {
            "Item": {
                "PK": "GROUP#g1",
                "SK": "META",
                "groupId": "g1",
                "members": ["u1", "u2", "u3"],
                "restrictedPairs": [["u1", "u2"]],
            }
        }
        repo = MatchingRepository(table=mock_table)

        group = repo.get_group("g1")
        assert group is not None
        assert group["members"] == ["u1", "u2", "u3"]
        mock_table.get_item.assert_called_once_with(Key={"PK": "GROUP#g1", "SK": "META"})

        mock_table.query.return_value = {
            "Items": [
                {"giverId": "u1", "recipientId": "u3"},
                {"giverId": "u3", "recipientId": "u2"},
                {"giverId": "u2", "recipientId": "u1"},
            ]
        }
        repo.save_assignments("g1", {"u1": "u3", "u3": "u1"})
        mock_table.delete_item.assert_called_once_with(
            Key={"PK": "GROUP#g1", "SK": "ASSIGNMENT#u2"}
        )

        mock_table.get_item.return_value = {
            "Item": {"PK": "GROUP#g1", "SK": "ASSIGNMENT#u1", "recipientId": "u3"}
        }
        assert repo.get_assignment_for_member("g1", "u1") == "u3"
        assert repo.get_assignments("g1") == {"u1": "u3", "u3": "u2", "u2": "u1"}
