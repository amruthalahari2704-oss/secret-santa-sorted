import { generateSecretSantaPairs } from './matchingService';
import { pushLocalNotifications } from './notificationService';

const EXCHANGES_STORAGE_KEY = 'sss_exchanges_v1';
const ASSIGNMENTS_STORAGE_KEY = 'sss_private_assignments_v1';

function generateId(prefix = 'id') {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

function generateExchangeCode() {
  const prefixes = ['SANTA', 'MERRY', 'NORTH', 'HOLLY', 'FROST', 'JINGLE'];
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const prefix = prefixes[Math.floor(Math.random() * prefixes.length)];
  let suffix = '';
  for (let i = 0; i < 4; i += 1) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix}-${suffix}`;
}

function readExchangesMap() {
  try {
    const raw = localStorage.getItem(EXCHANGES_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeExchangesMap(map) {
  localStorage.setItem(EXCHANGES_STORAGE_KEY, JSON.stringify(map));
}

function readAssignmentsMap() {
  try {
    const raw = localStorage.getItem(ASSIGNMENTS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeAssignmentsMap(map) {
  localStorage.setItem(ASSIGNMENTS_STORAGE_KEY, JSON.stringify(map));
}

export function seedDemoExchangesIfEmpty() {
  const existing = readExchangesMap();
  if (Object.keys(existing).length > 0) return;

  const nowIso = new Date().toISOString();

  const xmasParticipants = [
    {
      id: 'p_ananya',
      name: 'Ananya Sharma',
      email: 'ananya@example.com',
      role: 'organizer',
      city: 'Bengaluru',
      status: 'joined',
      joinedAt: nowIso,
    },
    {
      id: 'p_rohan',
      name: 'Rohan Verma',
      email: 'rohan@example.com',
      role: 'participant',
      city: 'Mumbai',
      status: 'joined',
      joinedAt: nowIso,
    },
    {
      id: 'p_meera',
      name: 'Meera Nair',
      email: 'meera@example.com',
      role: 'participant',
      city: 'Kochi',
      status: 'joined',
      joinedAt: nowIso,
    },
    {
      id: 'p_kabir',
      name: 'Kabir Mehta',
      email: 'kabir@example.com',
      role: 'participant',
      city: 'Delhi',
      status: 'joined',
      joinedAt: nowIso,
    },
    {
      id: 'p_diya',
      name: 'Diya Kulkarni',
      email: 'diya@example.com',
      role: 'participant',
      city: 'Pune',
      status: 'joined',
      joinedAt: nowIso,
    },
  ];

  const demoExchanges = {
    XMAS26: {
      code: 'XMAS26',
      name: 'College Squad Cross-City Santa',
      description: 'Shipping gifts across Bengaluru, Mumbai, Delhi, Kochi & Pune before Dec 24!',
      budget: 1500,
      exchangeDate: '2026-12-25',
      organizerId: 'p_ananya',
      organizerName: 'Ananya Sharma',
      organizerEmail: 'ananya@example.com',
      status: 'open',
      createdAt: nowIso,
      assignedAt: null,
      generationCount: 0,
      participants: xmasParticipants,
      restrictions: [
        {
          id: 'res_demo_1',
          participantAId: 'p_ananya',
          participantBId: 'p_rohan',
          reason: 'Siblings / same household',
          createdAt: nowIso,
        },
      ],
    },
    DEMO26: {
      code: 'DEMO26',
      name: 'Winter Warmth Gift Circle',
      description: 'Already drawn exchange so you can preview the Secret Santa Reveal immediately.',
      budget: 2000,
      exchangeDate: '2026-12-25',
      organizerId: 'p_priya',
      organizerName: 'Priya Menon',
      organizerEmail: 'priya@example.com',
      status: 'assigned',
      createdAt: nowIso,
      assignedAt: nowIso,
      generationCount: 1,
      participants: [
        {
          id: 'p_priya',
          name: 'Priya Menon',
          email: 'priya@example.com',
          role: 'organizer',
          city: 'Chennai',
          status: 'joined',
          joinedAt: nowIso,
        },
        {
          id: 'p_arjun',
          name: 'Arjun Kapoor',
          email: 'arjun@example.com',
          role: 'participant',
          city: 'Hyderabad',
          status: 'joined',
          joinedAt: nowIso,
        },
        {
          id: 'p_sara',
          name: 'Sara Fernandes',
          email: 'sara@example.com',
          role: 'participant',
          city: 'Goa',
          status: 'joined',
          joinedAt: nowIso,
        },
        {
          id: 'p_vikram',
          name: 'Vikram Joshi',
          email: 'vikram@example.com',
          role: 'participant',
          city: 'Jaipur',
          status: 'joined',
          joinedAt: nowIso,
        },
      ],
      restrictions: [],
    },
  };

  writeExchangesMap(demoExchanges);

  // Private assignments store (never returned wholesale to the frontend UI)
  writeAssignmentsMap({
    DEMO26: {
      p_priya: 'p_sara',
      p_sara: 'p_arjun',
      p_arjun: 'p_vikram',
      p_vikram: 'p_priya',
    },
  });
}

export function normalizeCode(code = '') {
  return code.trim().toUpperCase();
}

export function getExchangeLocal(code) {
  seedDemoExchangesIfEmpty();
  const normalized = normalizeCode(code);
  const exchanges = readExchangesMap();
  return exchanges[normalized] || null;
}

export function createExchangeLocal({
  name,
  organizerName,
  organizerEmail,
  budget,
  exchangeDate,
  description = '',
}) {
  seedDemoExchangesIfEmpty();
  const exchanges = readExchangesMap();

  let code = generateExchangeCode();
  while (exchanges[code]) {
    code = generateExchangeCode();
  }

  const organizerId = generateId('part');
  const nowIso = new Date().toISOString();

  const exchange = {
    code,
    name: name.trim(),
    description: description.trim(),
    budget: Number(budget),
    exchangeDate,
    organizerId,
    organizerName: organizerName.trim(),
    organizerEmail: organizerEmail.trim().toLowerCase(),
    status: 'open',
    createdAt: nowIso,
    assignedAt: null,
    generationCount: 0,
    participants: [
      {
        id: organizerId,
        name: organizerName.trim(),
        email: organizerEmail.trim().toLowerCase(),
        role: 'organizer',
        status: 'joined',
        joinedAt: nowIso,
      },
    ],
    restrictions: [],
  };

  exchanges[code] = exchange;
  writeExchangesMap(exchanges);

  return {
    exchange,
    participant: exchange.participants[0],
  };
}

export function joinExchangeLocal({ name, email, code }) {
  seedDemoExchangesIfEmpty();
  const exchanges = readExchangesMap();
  const normalizedCode = normalizeCode(code);
  const exchange = exchanges[normalizedCode];

  if (!exchange) {
    throw new Error(`No exchange found with code "${normalizedCode}". Double-check the invitation code.`);
  }

  const normalizedEmail = email.trim().toLowerCase();
  const duplicate = exchange.participants.find(
    (p) => p.email.toLowerCase() === normalizedEmail
  );

  if (duplicate) {
    throw new Error(
      `An account with ${normalizedEmail} has already joined "${exchange.name}". Use Login to access your dashboard.`
    );
  }

  if (exchange.status === 'assigned') {
    throw new Error(
      `Names for "${exchange.name}" have already been drawn. Ask the organizer to reopen or rematch if needed.`
    );
  }

  const participant = {
    id: generateId('part'),
    name: name.trim(),
    email: normalizedEmail,
    role: 'participant',
    status: 'joined',
    joinedAt: new Date().toISOString(),
  };

  exchange.participants.push(participant);
  exchanges[normalizedCode] = exchange;
  writeExchangesMap(exchanges);

  pushLocalNotifications([exchange.organizerId], {
    exchangeId: exchange.code,
    type: 'EXCHANGE_JOINED',
    title: 'New participant joined',
    message: `${participant.name} joined "${exchange.name}".`,
  });

  return {
    exchange,
    participant,
  };
}

export function updateExchangeLocal(code, { name, budget }) {
  const exchanges = readExchangesMap();
  const normalizedCode = normalizeCode(code);
  const exchange = exchanges[normalizedCode];

  if (!exchange) throw new Error('Exchange not found.');
  if (exchange.status === 'assigned') {
    throw new Error('Exchange name and budget can only be updated before the draw.');
  }

  const prevBudget = exchange.budget;
  const prevName = exchange.name;

  if (name !== undefined) {
    const trimmed = String(name).trim();
    if (!trimmed || trimmed.length > 100) {
      throw new Error('Exchange name must be between 1 and 100 characters.');
    }
    exchange.name = trimmed;
  }

  if (budget !== undefined) {
    const num = Number(budget);
    if (!Number.isFinite(num) || num <= 0) {
      throw new Error('Budget must be a positive number.');
    }
    exchange.budget = Math.round(num * 100) / 100;
  }

  exchange.updatedAt = new Date().toISOString();
  exchanges[normalizedCode] = exchange;
  writeExchangesMap(exchanges);

  const memberIds = exchange.participants.map((p) => p.id);
  if (budget !== undefined && exchange.budget !== prevBudget) {
    pushLocalNotifications(memberIds, {
      exchangeId: exchange.code,
      type: 'BUDGET_UPDATED',
      title: 'Exchange budget updated',
      message: `The gift budget for "${exchange.name}" is now INR ${exchange.budget}.`,
    });
  } else if (name !== undefined && exchange.name !== prevName) {
    pushLocalNotifications(memberIds, {
      exchangeId: exchange.code,
      type: 'EXCHANGE_UPDATED',
      title: 'Exchange details updated',
      message: `Your exchange has been renamed to "${exchange.name}".`,
    });
  }

  return { exchange };
}

export function addRestrictionLocal(code, { participantAId, participantBId, reason = '' }) {
  const exchanges = readExchangesMap();
  const normalizedCode = normalizeCode(code);
  const exchange = exchanges[normalizedCode];

  if (!exchange) throw new Error('Exchange not found.');
  if (participantAId === participantBId) {
    throw new Error('Please choose two different participants.');
  }

  const exists = exchange.restrictions.some(
    (r) =>
      (r.participantAId === participantAId && r.participantBId === participantBId) ||
      (r.participantAId === participantBId && r.participantBId === participantAId)
  );

  if (exists) {
    throw new Error('This restricted pair already exists.');
  }

  const restriction = {
    id: generateId('res'),
    participantAId,
    participantBId,
    reason: reason.trim(),
    createdAt: new Date().toISOString(),
  };

  exchange.restrictions.push(restriction);
  exchanges[normalizedCode] = exchange;
  writeExchangesMap(exchanges);

  return exchange;
}

export function removeRestrictionLocal(code, restrictionId) {
  const exchanges = readExchangesMap();
  const normalizedCode = normalizeCode(code);
  const exchange = exchanges[normalizedCode];

  if (!exchange) throw new Error('Exchange not found.');

  exchange.restrictions = exchange.restrictions.filter((r) => r.id !== restrictionId);
  exchanges[normalizedCode] = exchange;
  writeExchangesMap(exchanges);

  return exchange;
}

export function removeParticipantLocal(code, participantId) {
  const exchanges = readExchangesMap();
  const normalizedCode = normalizeCode(code);
  const exchange = exchanges[normalizedCode];

  if (!exchange) throw new Error('Exchange not found.');
  if (participantId === exchange.organizerId) {
    throw new Error('The exchange organizer cannot be removed.');
  }

  const wasAssigned = exchange.status === 'assigned';

  exchange.participants = exchange.participants.filter((p) => p.id !== participantId);
  exchange.restrictions = exchange.restrictions.filter(
    (r) => r.participantAId !== participantId && r.participantBId !== participantId
  );

  // If assignments were already generated, invalidate old pairings so stale/broken matches aren't served
  if (wasAssigned) {
    const assignmentsMap = readAssignmentsMap();
    delete assignmentsMap[normalizedCode];
    writeAssignmentsMap(assignmentsMap);
    exchange.status = 'open';
    exchange.assignedAt = null;
  }

  exchanges[normalizedCode] = exchange;
  writeExchangesMap(exchanges);

  pushLocalNotifications(
    exchange.participants.map((p) => p.id),
    {
      exchangeId: exchange.code,
      type: 'PARTICIPANT_DROPPED_OUT',
      title: wasAssigned ? 'Draw reopened after dropout' : 'Participant removed',
      message: wasAssigned
        ? `A participant left "${exchange.name}" and previous pairings were cleared until the organizer runs a new draw.`
        : `A participant left "${exchange.name}".`,
    }
  );

  return exchange;
}

export function generateAssignmentsLocal(code) {
  const exchanges = readExchangesMap();
  const normalizedCode = normalizeCode(code);
  const exchange = exchanges[normalizedCode];

  if (!exchange) throw new Error('Exchange not found.');

  const result = generateSecretSantaPairs(exchange.participants, exchange.restrictions);
  if (!result.success) {
    throw new Error(result.error);
  }

  const assignmentsMap = readAssignmentsMap();
  assignmentsMap[normalizedCode] = result.assignments;
  writeAssignmentsMap(assignmentsMap);

  const nowIso = new Date().toISOString();
  exchange.status = 'assigned';
  exchange.assignedAt = nowIso;
  exchange.generationCount = (exchange.generationCount || 0) + 1;
  exchanges[normalizedCode] = exchange;
  writeExchangesMap(exchanges);

  pushLocalNotifications(
    exchange.participants.map((p) => p.id),
    {
      exchangeId: exchange.code,
      type: 'DRAW_COMPLETED',
      title: 'Your Secret Santa match is ready!',
      message: `The draw for "${exchange.name}" is complete. Open your private reveal page to view your assigned recipient.`,
    }
  );

  // Never expose full assignment map to callers — return only summary metadata
  return {
    success: true,
    status: exchange.status,
    assignedAt: exchange.assignedAt,
    generationCount: exchange.generationCount,
    participantCount: exchange.participants.length,
    exchange,
  };
}

export function getMyAssignmentLocal(code, participantId) {
  const exchange = getExchangeLocal(code);
  if (!exchange) {
    throw new Error('Exchange not found.');
  }

  if (exchange.status !== 'assigned') {
    return {
      ready: false,
      exchangeName: exchange.name,
      budget: exchange.budget,
      exchangeDate: exchange.exchangeDate,
    };
  }

  const assignmentsMap = readAssignmentsMap();
  const exchangeAssignments = assignmentsMap[exchange.code] || {};
  const recipientId = exchangeAssignments[participantId];

  if (!recipientId) {
    throw new Error('Your assignment could not be found. Please ask the organizer to check the draw.');
  }

  const recipient = exchange.participants.find((p) => p.id === recipientId);
  if (!recipient) {
    throw new Error('Assigned recipient is no longer in this exchange. Organizer rematch required.');
  }

  return {
    ready: true,
    exchangeCode: exchange.code,
    exchangeName: exchange.name,
    budget: exchange.budget,
    exchangeDate: exchange.exchangeDate,
    assignedAt: exchange.assignedAt,
    recipient: {
      id: recipient.id,
      name: recipient.name,
      city: recipient.city || null,
    },
  };
}
