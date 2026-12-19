const WISHLISTS_STORAGE_KEY = 'sss_wishlists_v1';

function readWishlistsMap() {
  try {
    const raw = localStorage.getItem(WISHLISTS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeWishlistsMap(map) {
  localStorage.setItem(WISHLISTS_STORAGE_KEY, JSON.stringify(map));
}

export function seedDemoWishlistsIfEmpty() {
  const existing = readWishlistsMap();
  if (existing && Object.keys(existing).length > 0) return;

  const nowIso = new Date().toISOString();
  const seeded = {
    'XMAS26:p_ananya': [
      {
        id: 'wish_1',
        title: 'Pour-Over Coffee Carafe & Kettle Set',
        description: 'Matte black gooseneck kettle or glass V60 carafe for morning filter coffee.',
        estimatedPrice: 1350,
        productUrl: 'https://example.com/coffee-carafe',
        updatedAt: nowIso,
      },
      {
        id: 'wish_2',
        title: 'Scented Cedarwood & Vanilla Candle',
        description: 'Cozy winter soy candle in a ceramic jar.',
        estimatedPrice: 750,
        productUrl: '',
        updatedAt: nowIso,
      },
    ],
    'XMAS26:p_rohan': [
      {
        id: 'wish_3',
        title: 'Desk Mechanical Keycap Puller & Coiled Cable',
        description: 'Dark green or warm cream USB-C coiled keyboard cable.',
        estimatedPrice: 1299,
        productUrl: 'https://example.com/coiled-cable',
        updatedAt: nowIso,
      },
    ],
    'XMAS26:p_meera': [
      {
        id: 'wish_4',
        title: 'Hardcover Cozy Mystery Novel Bundle',
        description: 'Any Richard Osman or Agatha Christie illustrated edition.',
        estimatedPrice: 1100,
        productUrl: '',
        updatedAt: nowIso,
      },
    ],
    'DEMO26:p_priya': [
      {
        id: 'wish_5',
        title: 'Artisanal Matcha Whisk & Bowl Kit',
        description: 'Bamboo chasen whisk with ceramic matcha bowl.',
        estimatedPrice: 1650,
        productUrl: 'https://example.com/matcha-kit',
        updatedAt: nowIso,
      },
    ],
    'DEMO26:p_arjun': [
      {
        id: 'wish_6',
        title: 'Insulated Travel French Press',
        description: 'Stainless steel camp mug press in forest green or black.',
        estimatedPrice: 1800,
        productUrl: '',
        updatedAt: nowIso,
      },
    ],
    'DEMO26:p_sara': [
      {
        id: 'wish_7',
        title: 'Linen Hardcover Travel Journal',
        description: 'Dot-grid 120gsm paper journal with fountain-pen friendly pages.',
        estimatedPrice: 950,
        productUrl: 'https://example.com/travel-journal',
        updatedAt: nowIso,
      },
      {
        id: 'wish_8',
        title: 'Winter Spice Hot Chocolate Tin',
        description: 'Single-origin dark chocolate drinking mix with cinnamon.',
        estimatedPrice: 650,
        productUrl: '',
        updatedAt: nowIso,
      },
    ],
    'DEMO26:p_vikram': [
      {
        id: 'wish_9',
        title: 'Compact Bluetooth Tracker Tag',
        description: 'Sleek key & luggage finder tag.',
        estimatedPrice: 1499,
        productUrl: '',
        updatedAt: nowIso,
      },
    ],
  };

  writeWishlistsMap(seeded);
}

function makeKey(exchangeCode, participantId) {
  return `${exchangeCode.trim().toUpperCase()}:${participantId}`;
}

export function getWishlistLocal(exchangeCode, participantId) {
  seedDemoWishlistsIfEmpty();
  const map = readWishlistsMap() || {};
  return map[makeKey(exchangeCode, participantId)] || [];
}

export function saveWishlistLocal(exchangeCode, participantId, items) {
  seedDemoWishlistsIfEmpty();
  const map = readWishlistsMap() || {};
  const key = makeKey(exchangeCode, participantId);
  map[key] = items;
  writeWishlistsMap(map);
  return items;
}

export function getWishlistCountsForExchange(exchangeCode) {
  seedDemoWishlistsIfEmpty();
  const map = readWishlistsMap() || {};
  const prefix = `${exchangeCode.trim().toUpperCase()}:`;
  const counts = {};

  Object.entries(map).forEach(([key, items]) => {
    if (key.startsWith(prefix)) {
      const participantId = key.slice(prefix.length);
      counts[participantId] = Array.isArray(items) ? items.length : 0;
    }
  });

  return counts;
}
