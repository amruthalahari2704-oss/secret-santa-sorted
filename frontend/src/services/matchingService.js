/**
 * Matching Service (Prototype for future AWS Lambda matching function)
 *
 * Uses randomized backtracking with Minimum Remaining Values (MRV) heuristic
 * so valid pairings are found reliably while avoiding self-matches and restricted pairs.
 */

function shuffleArray(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildForbiddenMap(participantIds, restrictions) {
  const forbidden = new Map();
  for (const id of participantIds) {
    forbidden.set(id, new Set([id])); // Never draw self
  }

  for (const pair of restrictions) {
    const a = pair.participantAId;
    const b = pair.participantBId;
    if (forbidden.has(a) && forbidden.has(b)) {
      forbidden.get(a).add(b);
      forbidden.get(b).add(a);
    }
  }
  return forbidden;
}

function verifyAssignments(participantIds, assignments, forbidden) {
  const givers = Object.keys(assignments);
  if (givers.length !== participantIds.length) return false;

  const received = new Set();
  for (const giverId of participantIds) {
    const recipientId = assignments[giverId];
    if (!recipientId) return false;
    if (forbidden.get(giverId)?.has(recipientId)) return false;
    if (received.has(recipientId)) return false;
    received.add(recipientId);
  }

  return received.size === participantIds.length;
}

export function generateSecretSantaPairs(participants = [], restrictions = []) {
  if (!Array.isArray(participants) || participants.length < 2) {
    return {
      success: false,
      error: 'At least 2 participants are required to generate Secret Santa assignments.',
    };
  }

  const participantIds = participants.map((p) => p.id);
  const forbidden = buildForbiddenMap(participantIds, restrictions);

  // Quick feasibility pre-check: every participant must have at least 1 allowed recipient,
  // and every participant must have at least 1 allowed giver.
  for (const id of participantIds) {
    const allowedTargets = participantIds.filter((targetId) => !forbidden.get(id).has(targetId));
    if (allowedTargets.length === 0) {
      const person = participants.find((p) => p.id === id);
      return {
        success: false,
        error: `No valid match exists because ${person?.name || 'a participant'} is restricted from drawing everyone else.`,
      };
    }
  }

  const assigned = {};
  const usedRecipients = new Set();
  const remainingGivers = new Set(participantIds);
  let steps = 0;
  const MAX_STEPS = 50000;

  function backtrack() {
    if (remainingGivers.size === 0) {
      return true;
    }
    if (steps >= MAX_STEPS) {
      return false;
    }

    // MRV heuristic: choose the unassigned giver with the fewest valid remaining recipients
    let chosenGiver = null;
    let bestCandidates = null;

    for (const giverId of remainingGivers) {
      const candidates = participantIds.filter(
        (candidateId) =>
          !usedRecipients.has(candidateId) && !forbidden.get(giverId).has(candidateId)
      );

      if (candidates.length === 0) {
        return false; // Prune dead branch immediately
      }

      if (!bestCandidates || candidates.length < bestCandidates.length) {
        chosenGiver = giverId;
        bestCandidates = candidates;
        if (candidates.length === 1) break;
      }
    }

    const randomizedCandidates = shuffleArray(bestCandidates);
    remainingGivers.delete(chosenGiver);

    for (const recipientId of randomizedCandidates) {
      steps += 1;
      assigned[chosenGiver] = recipientId;
      usedRecipients.add(recipientId);

      if (backtrack()) {
        return true;
      }

      delete assigned[chosenGiver];
      usedRecipients.delete(recipientId);
    }

    remainingGivers.add(chosenGiver);
    return false;
  }

  const solved = backtrack();
  if (!solved || !verifyAssignments(participantIds, assigned, forbidden)) {
    return {
      success: false,
      error:
        'No valid Secret Santa matching exists with the current restricted pairs. Try removing one or more restrictions or adding another participant.',
    };
  }

  return {
    success: true,
    assignments: assigned,
  };
}
