"""Unit and property tests for Secret Santa pure matching logic."""

from __future__ import annotations

import random
import pytest

from matching.matching import (
    InsufficientMembersError,
    NoValidAssignmentError,
    compute_assignments,
    handle_dropout,
)


def assert_valid_assignments(
    assignments: dict[str, str],
    members: list[str],
    restricted_pairs: list[tuple[str, str]] | None = None,
) -> None:
    """Assert all Secret Santa invariants hold for an assignment mapping."""
    restricted = set()
    for a, b in restricted_pairs or []:
        restricted.add((a, b))
        restricted.add((b, a))

    assert set(assignments.keys()) == set(members)
    assert len(assignments) == len(members)

    # Everyone receives from exactly one member
    recipients = list(assignments.values())
    assert len(recipients) == len(members)
    assert set(recipients) == set(members)

    # No self-assignment, no restricted pair
    for giver, recipient in assignments.items():
        assert giver != recipient, f"Self-assignment detected for {giver}"
        assert (giver, recipient) not in restricted, (
            f"Restricted pair violated: {giver} -> {recipient}"
        )

    # For n > 2, no mutual swaps (2-cycles)
    if len(members) > 2:
        for giver, recipient in assignments.items():
            assert assignments[recipient] != giver, (
                f"Mutual swap detected between {giver} and {recipient}"
            )


class TestComputeAssignments:
    def test_n_equals_2_valid_mutual_swap(self) -> None:
        members = ["alice", "bob"]
        result = compute_assignments(members, [], rng=random.Random(1))
        assert result == {"alice": "bob", "bob": "alice"}
        assert_valid_assignments(result, members)

    def test_n_equals_2_restricted_is_impossible(self) -> None:
        with pytest.raises(NoValidAssignmentError):
            compute_assignments(["alice", "bob"], [("alice", "bob")], rng=random.Random(1))

    def test_n_equals_3_valid_cycle(self) -> None:
        members = ["alice", "bob", "carol"]
        result = compute_assignments(members, [], rng=random.Random(7))
        assert_valid_assignments(result, members)

    def test_n_equals_10_valid(self) -> None:
        members = [f"m{i}" for i in range(10)]
        result = compute_assignments(members, [], rng=random.Random(42))
        assert_valid_assignments(result, members)

    def test_restricted_couples_bidirectional(self) -> None:
        members = [f"m{i}" for i in range(10)]
        couples = [("m0", "m1"), ("m2", "m3"), ("m4", "m5"), ("m6", "m7"), ("m8", "m9")]
        result = compute_assignments(members, couples, rng=random.Random(123))
        assert_valid_assignments(result, members, couples)

    def test_impossible_cases(self) -> None:
        # Fewer than 2 members
        with pytest.raises(NoValidAssignmentError):
            compute_assignments([], [])
        with pytest.raises(NoValidAssignmentError):
            compute_assignments(["solo"], [])

        # n=3 with any bidirectional restricted pair is impossible
        with pytest.raises(NoValidAssignmentError):
            compute_assignments(["a", "b", "c"], [("a", "b")], rng=random.Random(0))

        # One member restricted from all others
        with pytest.raises(NoValidAssignmentError):
            compute_assignments(
                ["a", "b", "c", "d"],
                [("a", "b"), ("a", "c"), ("a", "d")],
                rng=random.Random(0),
            )

    def test_100_random_seeds_validity(self) -> None:
        members = [f"user_{i}" for i in range(10)]
        couples = [("user_0", "user_1"), ("user_2", "user_3"), ("user_4", "user_5")]
        observed_outcomes = set()

        for seed in range(100):
            assignments = compute_assignments(members, couples, rng=random.Random(seed))
            assert_valid_assignments(assignments, members, couples)
            observed_outcomes.add(tuple(sorted(assignments.items())))

        assert len(observed_outcomes) > 1

    def test_deterministic_with_same_seed(self) -> None:
        members = [f"p{i}" for i in range(8)]
        restricted = [("p0", "p1"), ("p2", "p3")]
        first = compute_assignments(members, restricted, rng=random.Random(99))
        second = compute_assignments(members, restricted, rng=random.Random(99))
        assert first == second

    def test_duplicate_members_raises_value_error(self) -> None:
        with pytest.raises(ValueError):
            compute_assignments(["a", "a", "b"], [])


class TestHandleDropout:
    def test_middle_dropout_preserves_other_assignments(self) -> None:
        assignments = {"A": "B", "B": "C", "C": "D", "D": "A"}
        updated = handle_dropout(assignments, "B", [])
        assert updated == {"A": "C", "C": "D", "D": "A"}
        assert_valid_assignments(updated, ["A", "C", "D"])

    def test_dropout_from_3_to_2_members(self) -> None:
        assignments = {"A": "B", "B": "C", "C": "A"}
        updated = handle_dropout(assignments, "B", [])
        assert updated == {"A": "C", "C": "A"}
        assert_valid_assignments(updated, ["A", "C"])

    def test_dropout_leaving_fewer_than_2_members_raises(self) -> None:
        assignments = {"A": "B", "B": "A"}
        with pytest.raises(InsufficientMembersError):
            handle_dropout(assignments, "B", [])

    def test_dropout_unknown_member_raises(self) -> None:
        assignments = {"A": "B", "B": "C", "C": "A"}
        with pytest.raises(ValueError):
            handle_dropout(assignments, "Z", [])

    def test_dropout_causing_restricted_edge_fixes_with_minimal_swaps(self) -> None:
        # Direct splice gives A -> C, which is restricted.
        # Swapping A and E yields A -> F and E -> C (1 swap, only A and E change).
        assignments = {
            "A": "B",
            "B": "C",
            "C": "D",
            "D": "E",
            "E": "F",
            "F": "G",
            "G": "A",
        }
        restricted = [("A", "C")]
        updated = handle_dropout(assignments, "B", restricted)

        remaining = ["A", "C", "D", "E", "F", "G"]
        assert_valid_assignments(updated, remaining, restricted)

        spliced = {"A": "C", "C": "D", "D": "E", "E": "F", "F": "G", "G": "A"}
        changed = [m for m in remaining if updated[m] != spliced[m]]
        assert len(changed) == 2

    def test_dropout_creating_two_cycle_fixes_with_minimal_swaps(self) -> None:
        # Two disjoint 3-cycles: (A->B->C->A) and (D->E->F->D).
        # Dropping B creates A->C, C->A (a 2-cycle among 5 remaining members).
        assignments = {"A": "B", "B": "C", "C": "A", "D": "E", "E": "F", "F": "D"}
        updated = handle_dropout(assignments, "B", [])

        remaining = ["A", "C", "D", "E", "F"]
        assert_valid_assignments(updated, remaining)

        spliced = {"A": "C", "C": "A", "D": "E", "E": "F", "F": "D"}
        changed = [m for m in remaining if updated[m] != spliced[m]]
        assert len(changed) == 2

    def test_dropout_needing_multiple_swaps_preserves_unaffected(self) -> None:
        # Spliced: A->C, C->D, D->E, E->A. With (A, C) restricted, no 1-swap works;
        # minimal 2-swap fix gives A->D->C->E->A, keeping E->A untouched.
        assignments = {"A": "B", "B": "C", "C": "D", "D": "E", "E": "A"}
        restricted = [("A", "C")]
        updated = handle_dropout(assignments, "B", restricted)

        remaining = ["A", "C", "D", "E"]
        assert_valid_assignments(updated, remaining, restricted)
        assert updated["E"] == "A"

    def test_impossible_after_dropout_raises(self) -> None:
        # Valid 4-cycle avoiding (A, C), but dropping B leaves 3 members [A, C, D]
        # where bidirectional (A, C) restriction makes any 3-member draw impossible.
        assignments = {"A": "B", "B": "C", "C": "D", "D": "A"}
        restricted = [("A", "C")]
        with pytest.raises(NoValidAssignmentError):
            handle_dropout(assignments, "B", restricted)
