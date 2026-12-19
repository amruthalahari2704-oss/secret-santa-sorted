"""Pure matching and dropout algorithms for Secret Santa."""

from __future__ import annotations

from collections import deque
from collections.abc import Iterable, Mapping, Sequence
import random


class MatchingError(Exception):
    """Base exception for Secret Santa matching errors."""


class NoValidAssignmentError(MatchingError):
    """Raised when no valid Secret Santa assignment satisfies the constraints."""


class InsufficientMembersError(MatchingError, ValueError):
    """Raised when fewer than 2 members remain to form assignments."""


def _normalize_restricted(
    restricted_pairs: Iterable[tuple[str, str]],
) -> set[tuple[str, str]]:
    """Build a bidirectional set of forbidden (giver, recipient) pairs."""
    forbidden: set[tuple[str, str]] = set()
    for a, b in restricted_pairs:
        forbidden.add((a, b))
        forbidden.add((b, a))
    return forbidden


def _build_allowed_map(
    members: Sequence[str],
    forbidden: set[tuple[str, str]],
) -> dict[str, list[str]]:
    """Compute allowed recipients per member (excluding self and restricted pairs)."""
    return {
        giver: [
            recipient
            for recipient in members
            if recipient != giver and (giver, recipient) not in forbidden
        ]
        for giver in members
    }


def _violating_givers(
    assignments: Mapping[str, str],
    forbidden: set[tuple[str, str]],
) -> list[str]:
    """Return givers whose current edge violates Secret Santa rules."""
    n = len(assignments)
    violators: list[str] = []
    for giver, recipient in assignments.items():
        if giver == recipient:
            violators.append(giver)
        elif (giver, recipient) in forbidden:
            violators.append(giver)
        elif n > 2 and assignments.get(recipient) == giver:
            violators.append(giver)
    return violators


def _backtrack_assign(
    members: Sequence[str],
    allowed: Mapping[str, Sequence[str]],
    rng: random.Random | None,
) -> dict[str, str] | None:
    """Find a valid assignment using MRV + forward-checking backtracking."""
    n = len(members)
    allowed_sets = {m: set(allowed[m]) for m in members}
    current: dict[str, str] = {}
    used_recipients: set[str] = set()
    unassigned: set[str] = set(members)
    all_members_set = set(members)

    def search() -> dict[str, str] | None:
        if not unassigned:
            return dict(current)

        # Compute valid remaining recipients for each unassigned giver (forward check)
        candidates_by_giver: dict[str, list[str]] = {}
        min_count = n + 1
        mrv_givers: list[str] = []

        for giver in unassigned:
            cands = [
                r
                for r in allowed[giver]
                if r not in used_recipients and (n == 2 or current.get(r) != giver)
            ]
            if not cands:
                return None
            candidates_by_giver[giver] = cands
            if len(cands) < min_count:
                min_count = len(cands)
                mrv_givers = [giver]
            elif len(cands) == min_count:
                mrv_givers.append(giver)

        # Ensure every unused recipient still has at least one viable unassigned giver
        unused_recipients = all_members_set - used_recipients
        for recipient in unused_recipients:
            if not any(
                recipient in allowed_sets[giver]
                and (n == 2 or current.get(recipient) != giver)
                for giver in unassigned
            ):
                return None

        chosen_giver = rng.choice(mrv_givers) if rng is not None else min(mrv_givers)
        chosen_cands = list(candidates_by_giver[chosen_giver])
        if rng is not None:
            rng.shuffle(chosen_cands)

        unassigned.remove(chosen_giver)
        for recipient in chosen_cands:
            current[chosen_giver] = recipient
            used_recipients.add(recipient)

            result = search()
            if result is not None:
                return result

            used_recipients.remove(recipient)
            del current[chosen_giver]
        unassigned.add(chosen_giver)
        return None

    return search()


def compute_assignments(
    members: Sequence[str],
    restricted_pairs: Iterable[tuple[str, str]],
    rng: random.Random | None = None,
) -> dict[str, str]:
    """Compute a valid Secret Santa assignment using randomized backtracking.

    Args:
        members: Unique member IDs participating in the draw.
        restricted_pairs: Bidirectional pairs (a, b) that cannot be matched.
        rng: Optional random.Random instance for deterministic seeding.

    Returns:
        Mapping of giver_id -> recipient_id.

    Raises:
        ValueError: If duplicate member IDs are provided.
        NoValidAssignmentError: If no valid assignment exists.
    """
    member_list = list(members)
    if len(set(member_list)) != len(member_list):
        raise ValueError("Duplicate member IDs are not allowed.")
    if len(member_list) < 2:
        raise NoValidAssignmentError("At least 2 members are required for Secret Santa.")

    forbidden = _normalize_restricted(restricted_pairs)
    allowed = _build_allowed_map(member_list, forbidden)

    # Fast-fail if any giver has no outgoing option or any recipient has no incoming option
    if any(not opts for opts in allowed.values()):
        raise NoValidAssignmentError("A member has no allowed recipients.")

    incoming_counts = {m: 0 for m in member_list}
    for opts in allowed.values():
        for recipient in opts:
            incoming_counts[recipient] += 1
    if any(count == 0 for count in incoming_counts.values()):
        raise NoValidAssignmentError("A member cannot receive a gift from anyone.")

    active_rng = rng if rng is not None else random.Random()
    result = _backtrack_assign(member_list, allowed, active_rng)
    if result is None:
        raise NoValidAssignmentError(
            "No valid Secret Santa assignment exists for the given constraints."
        )
    return result


def _min_change_backtrack(
    baseline: Mapping[str, str],
    forbidden: set[tuple[str, str]],
) -> dict[str, str] | None:
    """Fallback branch-and-bound search minimizing changed givers from baseline."""
    members = sorted(baseline.keys())
    n = len(members)
    allowed = _build_allowed_map(members, forbidden)

    # Order each giver's candidates with baseline recipient first to minimize diffs
    ordered_allowed: dict[str, list[str]] = {}
    for g in members:
        opts = list(allowed[g])
        if baseline[g] in opts:
            opts.remove(baseline[g])
            opts.insert(0, baseline[g])
        ordered_allowed[g] = opts

    best_solution: dict[str, str] | None = None
    best_diff = n + 1
    current: dict[str, str] = {}
    used: set[str] = set()

    def search(idx: int, diff_so_far: int) -> None:
        nonlocal best_solution, best_diff
        if diff_so_far >= best_diff:
            return
        if idx == n:
            best_solution = dict(current)
            best_diff = diff_so_far
            return

        giver = members[idx]
        for recipient in ordered_allowed[giver]:
            if recipient in used:
                continue
            if n > 2 and current.get(recipient) == giver:
                continue
            next_diff = diff_so_far + (0 if recipient == baseline[giver] else 1)
            if next_diff >= best_diff:
                continue
            current[giver] = recipient
            used.add(recipient)
            search(idx + 1, next_diff)
            used.remove(recipient)
            del current[giver]

    search(0, 0)
    return best_solution


def handle_dropout(
    assignments: Mapping[str, str],
    dropout_id: str,
    restricted_pairs: Iterable[tuple[str, str]],
) -> dict[str, str]:
    """Remove a member who dropped out and splice or minimally swap to stay valid.

    Args:
        assignments: Existing valid giver -> recipient mapping.
        dropout_id: ID of the member leaving the draw.
        restricted_pairs: Bidirectional pairs (a, b) that cannot be matched.

    Returns:
        Updated giver -> recipient mapping without dropout_id.

    Raises:
        ValueError: If dropout_id is not present in assignments.
        InsufficientMembersError: If fewer than 2 members remain after dropout.
        NoValidAssignmentError: If no valid assignment exists for remaining members.
    """
    if dropout_id not in assignments:
        raise ValueError(f"Dropout member '{dropout_id}' not found in assignments.")

    remaining_count = len(assignments) - 1
    if remaining_count < 2:
        raise InsufficientMembersError(
            "At least 2 members must remain after a dropout."
        )

    giver_to_dropout = next(
        (g for g, r in assignments.items() if r == dropout_id),
        None,
    )
    if giver_to_dropout is None:
        raise ValueError(
            f"Invalid assignments: no member is assigned to '{dropout_id}'."
        )

    spliced = {g: r for g, r in assignments.items() if g != dropout_id}
    spliced[giver_to_dropout] = assignments[dropout_id]

    forbidden = _normalize_restricted(restricted_pairs)
    if not _violating_givers(spliced, forbidden):
        return spliced

    remaining_members = sorted(spliced.keys())
    allowed = _build_allowed_map(remaining_members, forbidden)

    # Confirm a valid solution exists before running swap search
    if _backtrack_assign(remaining_members, allowed, rng=None) is None:
        raise NoValidAssignmentError(
            "No valid Secret Santa assignment remains possible after dropout."
        )

    # BFS over 2-swaps touching violating givers finds the minimal-swap fix
    start_state = tuple(spliced[m] for m in remaining_members)
    queue: deque[dict[str, str]] = deque([spliced])
    visited: set[tuple[str, ...]] = {start_state}
    max_states = 20_000

    while queue and len(visited) < max_states:
        state = queue.popleft()
        violators = _violating_givers(state, forbidden)
        if not violators:
            return state

        seen_pairs: set[tuple[str, str]] = set()
        for u in violators:
            for v in remaining_members:
                if u == v:
                    continue
                pair = (u, v) if u < v else (v, u)
                if pair in seen_pairs:
                    continue
                seen_pairs.add(pair)

                next_state = dict(state)
                next_state[u], next_state[v] = state[v], state[u]

                if not _violating_givers(next_state, forbidden):
                    return next_state

                state_key = tuple(next_state[m] for m in remaining_members)
                if state_key not in visited:
                    visited.add(state_key)
                    queue.append(next_state)

    # Fallback for deeply constrained large groups beyond BFS cap
    fallback = _min_change_backtrack(spliced, forbidden)
    if fallback is None:
        raise NoValidAssignmentError(
            "No valid Secret Santa assignment remains possible after dropout."
        )
    return fallback
