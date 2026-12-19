"""Unit tests for Secret Santa Lambda handlers and DynamoDB repository."""

from __future__ import annotations

import json
from pathlib import Path
import sys
from types import SimpleNamespace
from unittest.mock import MagicMock

from matching.handler import (
    MatchingRepository,
    generateAssignments,
    getMyAssignment,
    handleDropout,
    runDraw,
)

EVENTS_DIR = Path(__file__).resolve().parents[3] / "events"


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

    def update_group_members(
        self,
        group_id: str,
        members: list[str],
        restricted_pairs: list[list[str]],
    ) -> None:
        if group_id in self.groups:
            self.groups[group_id]["members"] = list(members)
            self.groups[group_id]["restrictedPairs"] = [
                list(pair) for pair in restricted_pairs
            ]

    def get_assignments(self, group_id: str) -> dict[str, str]:
        return dict(self.assignments.get(group_id, {}))

    def get_assignment_for_member(self, group_id: str, member_id: str) -> str | None:
        return self.assignments.get(group_id, {}).get(member_id)


def _cognito_rest_event(
    sub: str | None,
    group_id: str | None = None,
    body: dict | None = None,
) -> dict:
    event: dict = {"requestContext": {"authorizer": {"claims": {}}}}
    if sub is not None:
        event["requestContext"]["authorizer"]["claims"]["sub"] = sub
    if group_id is not None:
        event["pathParameters"] = {"groupId": group_id}
    if body is not None:
        event["body"] = json.dumps(body)
    return event


def _cognito_http_v2_event(sub: str, group_id: str) -> dict:
    return {
        "requestContext": {"authorizer": {"jwt": {"claims": {"sub": sub}}}},
        "pathParameters": {"groupId": group_id},
    }


class TestHandlersNoLeakAndAuth:
    def test_run_draw_organizer_succeeds_without_leaking_assignments(self) -> None:
        repo = InMemoryMatchingRepo()
        members = ["sub-org", "sub-bob", "sub-carol", "sub-dave"]
        repo.groups["g1"] = {
            "groupId": "g1",
            "organizerId": "sub-org",
            "members": members,
            "restrictedPairs": [["sub-org", "sub-bob"]],
        }

        event = _cognito_rest_event("sub-org", body={"groupId": "g1"})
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
        assert saved["sub-org"] != "sub-bob"
        assert saved["sub-bob"] != "sub-org"

    def test_run_draw_requires_cognito_sub(self) -> None:
        repo = InMemoryMatchingRepo()
        repo.groups["g1"] = {
            "groupId": "g1",
            "organizerId": "sub-org",
            "members": ["sub-org", "sub-bob"],
        }
        resp = runDraw(_cognito_rest_event(None, body={"groupId": "g1"}), None, repo=repo)
        assert resp["statusCode"] == 401

    def test_run_draw_rejects_non_organizer_even_if_body_has_organizer_user_id(self) -> None:
        repo = InMemoryMatchingRepo()
        repo.groups["g1"] = {
            "groupId": "g1",
            "organizerId": "sub-org",
            "members": ["sub-org", "sub-bob", "sub-carol"],
        }
        # Spoofed userId in body must be ignored; Cognito sub controls auth
        event = _cognito_rest_event(
            "sub-bob",
            body={"groupId": "g1", "userId": "sub-org"},
        )
        resp = runDraw(event, None, repo=repo)
        assert resp["statusCode"] == 403
        assert repo.get_assignments("g1") == {}

    def test_run_draw_rejects_if_draw_already_exists(self) -> None:
        repo = InMemoryMatchingRepo()
        repo.groups["g1"] = {
            "groupId": "g1",
            "organizerId": "sub-org",
            "status": "DRAWN",
            "members": ["sub-org", "sub-bob", "sub-carol"],
        }
        repo.assignments["g1"] = {
            "sub-org": "sub-bob",
            "sub-bob": "sub-carol",
            "sub-carol": "sub-org",
        }
        resp = runDraw(_cognito_rest_event("sub-org", body={"groupId": "g1"}), None, repo=repo)
        assert resp["statusCode"] == 409
        assert "assignments" not in json.loads(resp["body"])

    def test_run_draw_impossible_returns_422_without_leak(self) -> None:
        repo = InMemoryMatchingRepo()
        repo.groups["g-imp"] = {
            "groupId": "g-imp",
            "organizerId": "sub-1",
            "members": ["sub-1", "sub-2", "sub-3"],
            "restrictedPairs": [["sub-1", "sub-2"]],
        }

        resp = runDraw(
            _cognito_rest_event("sub-1", body={"groupId": "g-imp"}),
            None,
            repo=repo,
        )
        assert resp["statusCode"] == 422
        body = json.loads(resp["body"])
        assert "assignments" not in body
        assert "error" in body

    def test_handle_dropout_organizer_succeeds_without_leaking_assignments(self) -> None:
        repo = InMemoryMatchingRepo()
        repo.groups["g2"] = {
            "groupId": "g2",
            "organizerId": "sub-a",
            "members": ["sub-a", "sub-b", "sub-c", "sub-d"],
            "restrictedPairs": [],
        }
        repo.assignments["g2"] = {
            "sub-a": "sub-b",
            "sub-b": "sub-c",
            "sub-c": "sub-d",
            "sub-d": "sub-a",
        }

        event = _cognito_rest_event("sub-a", body={"groupId": "g2", "dropoutId": "sub-b"})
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

    def test_handle_dropout_allows_dropping_member_self(self) -> None:
        repo = InMemoryMatchingRepo()
        repo.groups["g2"] = {
            "groupId": "g2",
            "organizerId": "sub-a",
            "members": ["sub-a", "sub-b", "sub-c", "sub-d"],
            "restrictedPairs": [],
        }
        repo.assignments["g2"] = {
            "sub-a": "sub-b",
            "sub-b": "sub-c",
            "sub-c": "sub-d",
            "sub-d": "sub-a",
        }

        event = _cognito_rest_event("sub-b", body={"groupId": "g2", "dropoutId": "sub-b"})
        resp = handleDropout(event, None, repo=repo)
        assert resp["statusCode"] == 200
        assert "assignments" not in json.loads(resp["body"])
        assert repo.get_assignments("g2") == {
            "sub-a": "sub-c",
            "sub-c": "sub-d",
            "sub-d": "sub-a",
        }

    def test_handle_dropout_rejects_other_member_with_403(self) -> None:
        repo = InMemoryMatchingRepo()
        repo.groups["g2"] = {
            "groupId": "g2",
            "organizerId": "sub-a",
            "members": ["sub-a", "sub-b", "sub-c", "sub-d"],
            "restrictedPairs": [],
        }
        initial = {
            "sub-a": "sub-b",
            "sub-b": "sub-c",
            "sub-c": "sub-d",
            "sub-d": "sub-a",
        }
        repo.assignments["g2"] = dict(initial)

        # Spoofed userId in body must be ignored; Cognito sub is sub-c
        event = _cognito_rest_event(
            "sub-c",
            body={"groupId": "g2", "dropoutId": "sub-b", "userId": "sub-a"},
        )
        resp = handleDropout(event, None, repo=repo)
        assert resp["statusCode"] == 403
        assert repo.get_assignments("g2") == initial

    def test_handle_dropout_fewer_than_2_remaining_returns_400(self) -> None:
        repo = InMemoryMatchingRepo()
        repo.groups["g-small"] = {
            "groupId": "g-small",
            "organizerId": "sub-a",
            "members": ["sub-a", "sub-b"],
            "restrictedPairs": [],
        }
        repo.assignments["g-small"] = {"sub-a": "sub-b", "sub-b": "sub-a"}

        event = _cognito_rest_event("sub-a", body={"groupId": "g-small", "dropoutId": "sub-b"})
        resp = handleDropout(event, None, repo=repo)
        assert resp["statusCode"] == 400
        assert "assignments" not in json.loads(resp["body"])

    def test_handle_dropout_removes_member_and_restricted_pairs_and_rejects_second_dropout(
        self,
    ) -> None:
        repo = InMemoryMatchingRepo()
        repo.groups["g2"] = {
            "groupId": "g2",
            "organizerId": "sub-a",
            "members": ["sub-a", "sub-b", "sub-c", "sub-d", "sub-e"],
            "restrictedPairs": [["sub-b", "sub-c"], ["sub-a", "sub-d"]],
        }
        repo.assignments["g2"] = {
            "sub-a": "sub-b",
            "sub-b": "sub-d",
            "sub-d": "sub-c",
            "sub-c": "sub-e",
            "sub-e": "sub-a",
        }

        event = _cognito_rest_event("sub-a", body={"groupId": "g2", "dropoutId": "sub-b"})
        first_resp = handleDropout(event, None, repo=repo)
        assert first_resp["statusCode"] == 200

        updated_group = repo.get_group("g2")
        assert updated_group is not None
        assert updated_group["members"] == ["sub-a", "sub-c", "sub-d", "sub-e"]
        assert "sub-b" not in updated_group["members"]
        assert updated_group["restrictedPairs"] == [["sub-a", "sub-d"]]

        assignments_after_first = repo.get_assignments("g2")
        second_resp = handleDropout(event, None, repo=repo)
        assert second_resp["statusCode"] == 400
        assert "error" in json.loads(second_resp["body"])
        assert "assignments" not in json.loads(second_resp["body"])
        assert repo.get_assignments("g2") == assignments_after_first
        assert repo.get_group("g2")["members"] == ["sub-a", "sub-c", "sub-d", "sub-e"]

    def test_get_my_assignment_returns_only_caller_assignment(self) -> None:
        repo = InMemoryMatchingRepo()
        repo.groups["g3"] = {
            "groupId": "g3",
            "organizerId": "sub-1",
            "members": ["sub-1", "sub-2", "sub-3"],
        }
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
        repo.groups["g3"] = {
            "groupId": "g3",
            "organizerId": "sub-1",
            "members": ["sub-1", "sub-2"],
        }
        repo.assignments["g3"] = {"sub-1": "sub-2", "sub-2": "sub-1"}

        resp = getMyAssignment(_cognito_rest_event(None, "g3"), None, repo=repo)
        assert resp["statusCode"] == 401
        assert "recipientId" not in json.loads(resp["body"])

    def test_get_my_assignment_rejects_non_member_with_403(self) -> None:
        repo = InMemoryMatchingRepo()
        repo.groups["g3"] = {
            "groupId": "g3",
            "organizerId": "sub-1",
            "members": ["sub-1", "sub-2"],
        }
        repo.assignments["g3"] = {"sub-1": "sub-2", "sub-2": "sub-1"}

        resp = getMyAssignment(_cognito_rest_event("sub-stranger", "g3"), None, repo=repo)
        assert resp["statusCode"] == 403
        assert "recipientId" not in json.loads(resp["body"])

    def test_get_my_assignment_returns_404_when_member_has_no_assignment_yet(self) -> None:
        repo = InMemoryMatchingRepo()
        repo.groups["g3"] = {
            "groupId": "g3",
            "organizerId": "sub-1",
            "members": ["sub-1", "sub-2"],
        }

        resp = getMyAssignment(_cognito_rest_event("sub-2", "g3"), None, repo=repo)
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

        mock_table.update_item.reset_mock()
        repo.update_group_members("g1", ["u1", "u3"], [["u1", "u3"]])
        mock_table.update_item.assert_called_once_with(
            Key={"PK": "GROUP#g1", "SK": "META"},
            UpdateExpression=(
                "SET #members = :members, #restrictedPairs = :restrictedPairs"
            ),
            ExpressionAttributeNames={
                "#members": "members",
                "#restrictedPairs": "restrictedPairs",
            },
            ExpressionAttributeValues={
                ":members": ["u1", "u3"],
                ":restrictedPairs": [["u1", "u3"]],
            },
        )

    def test_repository_uses_dynamodb_endpoint_only_when_set(self, monkeypatch) -> None:
        mock_resource = MagicMock()
        fake_boto3 = SimpleNamespace(resource=mock_resource)
        monkeypatch.setitem(sys.modules, "boto3", fake_boto3)

        monkeypatch.delenv("DYNAMODB_ENDPOINT", raising=False)
        repo_aws = MatchingRepository(table_name="TestTable")
        repo_aws._get_table()
        mock_resource.assert_called_once_with("dynamodb")

        mock_resource.reset_mock()
        monkeypatch.setenv("DYNAMODB_ENDPOINT", "http://localhost:8000")
        repo_local = MatchingRepository(table_name="TestTable")
        repo_local._get_table()
        mock_resource.assert_called_once_with(
            "dynamodb", endpoint_url="http://localhost:8000"
        )


class TestSampleEvents:
    def test_sample_events_happy_paths_403_and_no_leakage(self) -> None:
        repo = InMemoryMatchingRepo()
        members = ["user-organizer", "user-1", "user-2", "user-3", "user-4"]
        repo.groups["group-123"] = {
            "groupId": "group-123",
            "organizerId": "user-organizer",
            "members": members,
            "restrictedPairs": [["user-organizer", "user-1"]],
        }

        run_draw_forbidden = json.loads((EVENTS_DIR / "run_draw_forbidden.json").read_text())
        resp_forbidden_draw = runDraw(run_draw_forbidden, None, repo=repo)
        assert resp_forbidden_draw["statusCode"] == 403

        run_draw_ok = json.loads((EVENTS_DIR / "run_draw.json").read_text())
        resp_draw = runDraw(run_draw_ok, None, repo=repo)
        assert resp_draw["statusCode"] == 200
        assert "assignments" not in json.loads(resp_draw["body"])
        for member in members:
            assert member not in resp_draw["body"]

        dropout_forbidden = json.loads((EVENTS_DIR / "handle_dropout_forbidden.json").read_text())
        resp_forbidden_dropout = handleDropout(dropout_forbidden, None, repo=repo)
        assert resp_forbidden_dropout["statusCode"] == 403

        dropout_ok = json.loads((EVENTS_DIR / "handle_dropout.json").read_text())
        resp_dropout = handleDropout(dropout_ok, None, repo=repo)
        assert resp_dropout["statusCode"] == 200
        assert "assignments" not in json.loads(resp_dropout["body"])
        for active_member in ["user-organizer", "user-1", "user-3", "user-4"]:
            assert active_member not in resp_dropout["body"]

        get_forbidden = json.loads((EVENTS_DIR / "get_my_assignment_forbidden.json").read_text())
        resp_forbidden_get = getMyAssignment(get_forbidden, None, repo=repo)
        assert resp_forbidden_get["statusCode"] == 403
        assert "recipientId" not in json.loads(resp_forbidden_get["body"])

        get_ok = json.loads((EVENTS_DIR / "get_my_assignment.json").read_text())
        resp_get = getMyAssignment(get_ok, None, repo=repo)
        assert resp_get["statusCode"] == 200
        get_body = json.loads(resp_get["body"])
        assert get_body["giverId"] == "user-1"
        assert get_body["recipientId"] == repo.get_assignment_for_member("group-123", "user-1")


class TestGenerateAssignmentsContract:
    """Tests for the pure Lambda matching contract used by LambdaMatcherClient."""

    @staticmethod
    def _parse_like_matcher_client(payload: dict) -> dict:
        """Mirror backend/amplify/functions/shared/matcherClient.ts response parsing."""
        if "statusCode" in payload and "body" in payload:
            body = json.loads(payload["body"])
            if payload["statusCode"] >= 400:
                err = body.get("error") or {}
                raise RuntimeError(
                    f"{payload['statusCode']}:{err.get('code', 'MATCHER_ERROR')}:{err.get('message', '')}"
                )
            return body
        return payload

    def test_initial_draw_matches_types_ts_contract(self, capsys, caplog) -> None:
        request = {
            "exchangeId": "ex-11111111-2222-3333-4444-555555555555",
            "mode": "INITIAL_DRAW",
            "participants": [
                {"participantId": "p-alice", "name": "Alice SecretName"},
                {"participantId": "p-bob", "name": "Bob SecretName"},
                {"participantId": "p-carol", "name": "Carol SecretName"},
                {"participantId": "p-dave", "name": "Dave SecretName"},
            ],
            "restrictions": [
                {"giverId": "p-alice", "forbiddenRecipientId": "p-bob"},
            ],
        }

        raw_response = generateAssignments(request, None)
        # Direct MatcherInvokeResponse (not wrapped in statusCode/body)
        assert "statusCode" not in raw_response
        parsed = self._parse_like_matcher_client(raw_response)

        assert parsed["exchangeId"] == request["exchangeId"]
        assert parsed["metadata"]["algorithmVersion"] == "1.0.0"

        pairs = parsed["assignments"]
        expected_ids = {"p-alice", "p-bob", "p-carol", "p-dave"}
        assert len(pairs) == 4
        assert {p["giverId"] for p in pairs} == expected_ids
        assert {p["recipientId"] for p in pairs} == expected_ids

        assignment_map = {p["giverId"]: p["recipientId"] for p in pairs}
        for giver, recipient in assignment_map.items():
            assert giver != recipient
            assert assignment_map[recipient] != giver  # no 2-cycles for n > 2
        assert assignment_map["p-alice"] != "p-bob"
        assert assignment_map["p-bob"] != "p-alice"

        captured = capsys.readouterr()
        assert captured.out == ""
        assert captured.err == ""
        assert caplog.text == ""

    def test_redraw_after_dropout_excludes_member_and_reports_preserved_count(
        self, capsys, caplog
    ) -> None:
        request = {
            "exchangeId": "ex-dropout-1",
            "mode": "REDRAW_AFTER_DROPOUT",
            # Matches Member 2 service.ts: participants excludes the dropped member
            "participants": [
                {"participantId": "p-1", "name": "One"},
                {"participantId": "p-3", "name": "Three"},
                {"participantId": "p-4", "name": "Four"},
                {"participantId": "p-5", "name": "Five"},
            ],
            "restrictions": [
                {"giverId": "p-1", "forbiddenRecipientId": "p-3"},
            ],
            "droppedOutParticipantId": "p-2",
            "existingAssignments": [
                {"giverId": "p-1", "recipientId": "p-2"},
                {"giverId": "p-2", "recipientId": "p-4"},
                {"giverId": "p-4", "recipientId": "p-3"},
                {"giverId": "p-3", "recipientId": "p-5"},
                {"giverId": "p-5", "recipientId": "p-1"},
            ],
        }

        raw_response = generateAssignments(request, None)
        assert "statusCode" not in raw_response
        parsed = self._parse_like_matcher_client(raw_response)

        assert parsed["exchangeId"] == "ex-dropout-1"
        pairs = parsed["assignments"]
        remaining_ids = {"p-1", "p-3", "p-4", "p-5"}
        assert len(pairs) == 4
        assert {p["giverId"] for p in pairs} == remaining_ids
        assert {p["recipientId"] for p in pairs} == remaining_ids
        assert "p-2" not in {p["giverId"] for p in pairs}
        assert "p-2" not in {p["recipientId"] for p in pairs}

        # Only p-1 -> p-2 changed to p-1 -> p-4; the other 3 edges stayed the same
        assignment_map = {p["giverId"]: p["recipientId"] for p in pairs}
        assert assignment_map == {
            "p-1": "p-4",
            "p-4": "p-3",
            "p-3": "p-5",
            "p-5": "p-1",
        }
        assert parsed["metadata"]["algorithmVersion"] == "1.0.0"
        assert parsed["metadata"]["preservedCount"] == 3

        captured = capsys.readouterr()
        assert captured.out == ""
        assert captured.err == ""
        assert caplog.text == ""

    def test_redraw_excludes_dropped_member_even_if_present_in_participants(self) -> None:
        request = {
            "exchangeId": "ex-dropout-2",
            "mode": "REDRAW_AFTER_DROPOUT",
            "participants": [
                {"participantId": "p-1", "name": "One"},
                {"participantId": "p-2", "name": "Two"},
                {"participantId": "p-3", "name": "Three"},
                {"participantId": "p-4", "name": "Four"},
            ],
            "restrictions": [
                {"giverId": "p-1", "forbiddenRecipientId": "p-2"},
            ],
            "droppedOutParticipantId": "p-2",
            "existingAssignments": [
                {"giverId": "p-1", "recipientId": "p-3"},
                {"giverId": "p-3", "recipientId": "p-2"},
                {"giverId": "p-2", "recipientId": "p-4"},
                {"giverId": "p-4", "recipientId": "p-1"},
            ],
        }

        parsed = self._parse_like_matcher_client(generateAssignments(request, None))
        givers = {p["giverId"] for p in parsed["assignments"]}
        recipients = {p["recipientId"] for p in parsed["assignments"]}
        assert givers == {"p-1", "p-3", "p-4"}
        assert recipients == {"p-1", "p-3", "p-4"}
        assert parsed["metadata"]["preservedCount"] == 2

    def test_unknown_restriction_ids_are_ignored(self) -> None:
        request = {
            "exchangeId": "ex-unknown-res",
            "mode": "INITIAL_DRAW",
            "participants": [
                {"participantId": "p-1", "name": "One"},
                {"participantId": "p-2", "name": "Two"},
                {"participantId": "p-3", "name": "Three"},
            ],
            "restrictions": [
                {"giverId": "p-1", "forbiddenRecipientId": "p-ghost"},
                {"giverId": "p-missing", "forbiddenRecipientId": "p-2"},
            ],
        }

        parsed = self._parse_like_matcher_client(generateAssignments(request, None))
        assert len(parsed["assignments"]) == 3

    def test_validation_errors_return_wrapped_400_without_raising(self) -> None:
        base_participants = [
            {"participantId": "p-1", "name": "One"},
            {"participantId": "p-2", "name": "Two"},
        ]
        invalid_cases = [
            "not-a-dict",
            {"mode": "INITIAL_DRAW", "participants": base_participants, "restrictions": []},
            {"exchangeId": "ex-1", "mode": "BAD_MODE", "participants": base_participants, "restrictions": []},
            {"exchangeId": "ex-1", "mode": "INITIAL_DRAW", "participants": [{"participantId": "p-1", "name": "One"}], "restrictions": []},
            {"exchangeId": "ex-1", "mode": "INITIAL_DRAW", "participants": [{"participantId": "", "name": "Empty"}, {"participantId": "p-2", "name": "Two"}], "restrictions": []},
            {"exchangeId": "ex-1", "mode": "INITIAL_DRAW", "participants": [{"participantId": "p-1", "name": "Dup"}, {"participantId": "p-1", "name": "Dup"}], "restrictions": []},
            {"exchangeId": "ex-1", "mode": "REDRAW_AFTER_DROPOUT", "participants": base_participants, "restrictions": []},
            {
                "exchangeId": "ex-1",
                "mode": "REDRAW_AFTER_DROPOUT",
                "participants": base_participants,
                "restrictions": [],
                "droppedOutParticipantId": "p-3",
            },
            {
                "exchangeId": "ex-1",
                "mode": "REDRAW_AFTER_DROPOUT",
                "participants": base_participants,
                "restrictions": [],
                "droppedOutParticipantId": "p-3",
                "existingAssignments": [
                    {"giverId": "p-1", "recipientId": "p-2"},
                    {"giverId": "p-2", "recipientId": "p-1"},
                ],
            },
        ]

        for case in invalid_cases:
            resp = generateAssignments(case, None)  # type: ignore[arg-type]
            assert resp["statusCode"] == 400
            body = json.loads(resp["body"])
            assert "code" in body["error"]
            assert "message" in body["error"]

    def test_infeasible_constraints_return_wrapped_422_without_leaking_ids(self) -> None:
        request = {
            "exchangeId": "ex-infeasible",
            "mode": "INITIAL_DRAW",
            "participants": [
                {"participantId": "p-secret-alice", "name": "Alice"},
                {"participantId": "p-secret-bob", "name": "Bob"},
                {"participantId": "p-secret-carol", "name": "Carol"},
            ],
            "restrictions": [
                {"giverId": "p-secret-alice", "forbiddenRecipientId": "p-secret-bob"},
            ],
        }

        resp = generateAssignments(request, None)
        assert resp["statusCode"] == 422
        body = json.loads(resp["body"])
        assert body["error"]["code"] == "NO_VALID_ASSIGNMENT"
        assert "p-secret-alice" not in resp["body"]
        assert "p-secret-bob" not in resp["body"]
        assert "Alice" not in resp["body"]
        assert "Bob" not in resp["body"]

    def test_unexpected_exception_returns_wrapped_500_without_raising_or_leaking(
        self, monkeypatch, capsys, caplog
    ) -> None:
        def boom(*args, **kwargs):
            raise RuntimeError("sensitive p-secret-alice internal failure")

        monkeypatch.setattr("matching.handler.compute_assignments", boom)
        request = {
            "exchangeId": "ex-boom",
            "mode": "INITIAL_DRAW",
            "participants": [
                {"participantId": "p-secret-alice", "name": "Alice"},
                {"participantId": "p-secret-bob", "name": "Bob"},
            ],
            "restrictions": [],
        }

        resp = generateAssignments(request, None)
        assert resp["statusCode"] == 500
        body = json.loads(resp["body"])
        assert body["error"]["code"] == "MATCHER_INTERNAL_ERROR"
        assert "p-secret-alice" not in resp["body"]
        assert "Alice" not in resp["body"]
        assert "sensitive" not in resp["body"]

        captured = capsys.readouterr()
        assert captured.out == ""
        assert captured.err == ""
        assert caplog.text == ""
