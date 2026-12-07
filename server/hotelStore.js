import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOCAL_DATA_DIR = path.resolve(__dirname, '..', 'data');
const KV_HOTEL_KEY = 'kuraldesk:hotel_db:v1';

function getHotelDbPath() {
  if (process.env.HOTEL_DB_PATH) return process.env.HOTEL_DB_PATH;
  if (process.env.VERCEL === '1') {
    return path.join(os.tmpdir(), 'hotel-db.json');
  }
  return path.join(LOCAL_DATA_DIR, 'hotel-db.json');
}

function getKvConfig() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url, token } : null;
}

export const MENU_ITEMS = [
  {
    id: 'dish-ghee-roast',
    name: 'Madurai Ghee Roast Dosa',
    nameTa: 'மதுரை நெய் ரோஸ்ட் தோசை',
    nameMl: 'മധുര നെയ്യ് റോസ്റ്റ് ദോശ',
    category: 'Mains',
    diet: 'veg',
    spiceLevel: 'mild',
    isChefSpecial: true,
    prepTimeMin: 10,
    allergens: ['dairy'],
    pairings: ['Medhu Vada', 'Madras Filter Coffee'],
    tags: ['crispy', 'breakfast', 'dinner', 'light', 'kids', 'classic', 'comfort'],
    description: 'Golden crisp dosa roasted in pure cow ghee with 3 chutneys and sambar.',
  },
  {
    id: 'dish-appam-stew',
    name: 'Palappam with Veg Stew',
    nameTa: 'பாலாப்பம் & வெஜ் ஸ்டூ',
    nameMl: 'പാലപ്പം & വെജ് സ്റ്റ്യൂ',
    category: 'Mains',
    diet: 'veg',
    spiceLevel: 'mild',
    isChefSpecial: true,
    prepTimeMin: 12,
    allergens: [],
    pairings: ['Elaneer Payasam', 'Pepper Paneer Fry'],
    tags: ['light', 'dinner', 'coconut', 'kids', 'healthy', 'comfort', 'kerala'],
    description: 'Lacy fermented rice hoppers served with creamy coconut-milk vegetable stew.',
  },
  {
    id: 'dish-chettinad-chicken',
    name: 'Chicken Chettinad Masala',
    nameTa: 'சிக்கன் செட்டிநாடு மசாலா',
    nameMl: 'ചിക്കൻ ചെട്ടിനാട് മസാല',
    category: 'Mains',
    diet: 'non-veg',
    spiceLevel: 'spicy',
    isChefSpecial: true,
    prepTimeMin: 18,
    allergens: [],
    pairings: ['Madurai Bun Parotta', 'Kal Dosa', 'Nannari Sarbath'],
    tags: ['spicy', 'curry', 'dinner', 'lunch', 'chettinad', 'rich'],
    description: 'Roasted black pepper, kalpasi, and fennel chicken curry in authentic Karaikudi style.',
  },
  {
    id: 'dish-mutton-biryani',
    name: 'Ambur Mutton Dum Biryani',
    nameTa: 'ஆம்பூர் மட்டன் தம் பிரியாணி',
    nameMl: 'ആമ്പൂർ മട്ടൻ ദം ബിരിയാണി',
    category: 'Breads & Rice',
    diet: 'non-veg',
    spiceLevel: 'medium',
    isChefSpecial: true,
    prepTimeMin: 20,
    allergens: ['dairy'],
    pairings: ['Chicken 65', 'Nannari Sarbath'],
    tags: ['biryani', 'rice', 'lunch', 'dinner', 'filling', 'popular', 'celebration'],
    description: 'Fragrant seeraga samba rice slow-cooked on dum with tender mutton, served with brinjal pachadi and raita.',
  },
  {
    id: 'dish-veg-pulao',
    name: 'Kaima Rice Paneer Biryani',
    nameTa: 'பன்னீர் பிரியாணி',
    nameMl: 'പനീർ ബിരിയാണി',
    category: 'Breads & Rice',
    diet: 'veg',
    spiceLevel: 'medium',
    isChefSpecial: false,
    prepTimeMin: 16,
    allergens: ['dairy', 'nuts'],
    pairings: ['Gobi 65', 'Fresh Lime Mint Cooler'],
    tags: ['biryani', 'rice', 'lunch', 'dinner', 'veg', 'filling'],
    description: 'Aromatic seeraga samba rice layered with seared paneer cubes, cashews, and mint.',
  },
  {
    id: 'dish-bun-parotta',
    name: 'Madurai Bun Parotta (2 pcs)',
    nameTa: 'மதுரை பன் பரோட்டா',
    nameMl: 'മധുര ബൺ പൊറോട്ട',
    category: 'Breads & Rice',
    diet: 'veg',
    spiceLevel: 'mild',
    isChefSpecial: true,
    prepTimeMin: 10,
    allergens: ['gluten', 'dairy'],
    pairings: ['Chicken Chettinad Masala', 'Paneer Pepper Fry', 'Mutton Sukka'],
    tags: ['parotta', 'bread', 'flaky', 'dinner', 'madurai'],
    description: 'Soft, multi-layered flaky Madurai bun parottas served with rich salna.',
  },
  {
    id: 'dish-mutton-sukka',
    name: 'Karaikudi Mutton Sukka',
    nameTa: 'காரைக்குடி மட்டன் சுக்கா',
    nameMl: 'കാരക്കുടി മട്ടൻ ചുക്ക',
    category: 'Starters',
    diet: 'non-veg',
    spiceLevel: 'spicy',
    isChefSpecial: true,
    prepTimeMin: 16,
    allergens: [],
    pairings: ['Madurai Bun Parotta', 'Palappam with Veg Stew'],
    tags: ['starter', 'dry', 'spicy', 'pepper', 'meat', 'chettinad'],
    description: 'Slow-roasted boneless mutton tossed with crushed black pepper, shallots, and curry leaves.',
  },
  {
    id: 'dish-paneer-pepper',
    name: 'Milagu Paneer Roast',
    nameTa: 'மிளகு பன்னீர் ரோஸ்ட்',
    nameMl: 'കുരുമുളക് പനീർ റോസ്റ്റ്',
    category: 'Starters',
    diet: 'veg',
    spiceLevel: 'medium',
    isChefSpecial: false,
    prepTimeMin: 12,
    allergens: ['dairy'],
    pairings: ['Madurai Bun Parotta', 'Palappam with Veg Stew'],
    tags: ['starter', 'crispy', 'veg', 'pepper', 'protein'],
    description: 'Soft malai paneer pan-tossed with Tellicherry black pepper, garlic, and curry leaves.',
  },
  {
    id: 'dish-gobi-65',
    name: 'Crispy Gobi 65',
    nameTa: 'கிரிஸ்பி கோபி 65',
    nameMl: 'ക്രിസ്പി ഗോബി 65',
    category: 'Starters',
    diet: 'veg',
    spiceLevel: 'medium',
    isChefSpecial: false,
    prepTimeMin: 12,
    allergens: [],
    pairings: ['Kaima Rice Paneer Biryani', 'Fresh Lime Mint Cooler'],
    tags: ['starter', 'crispy', 'snack', 'kids', 'crunchy'],
    description: 'Golden-fried cauliflower florets tossed with South Indian spices and fried curry leaves.',
  },
  {
    id: 'dish-chicken-65',
    name: 'Madras Chicken 65 (Boneless)',
    nameTa: 'மெட்ராஸ் சிக்கன் 65',
    nameMl: 'മദ്രാസ് ചിക്കൻ 65',
    category: 'Starters',
    diet: 'non-veg',
    spiceLevel: 'medium',
    isChefSpecial: true,
    prepTimeMin: 14,
    allergens: [],
    pairings: ['Ambur Mutton Dum Biryani', 'Madurai Bun Parotta'],
    tags: ['starter', 'crispy', 'snack', 'popular', 'chicken'],
    description: 'Crisp ginger-garlic marinated boneless chicken bites finished with green chillies.',
  },
  {
    id: 'dish-elaneer-payasam',
    name: 'Chilled Elaneer Payasam',
    nameTa: 'இளநீர் பாயாசம்',
    nameMl: 'ഇളനീർ പായസം',
    category: 'Desserts',
    diet: 'veg',
    spiceLevel: 'mild',
    isChefSpecial: true,
    prepTimeMin: 5,
    allergens: ['dairy', 'nuts'],
    pairings: ['Ambur Mutton Dum Biryani', 'Chicken Chettinad Masala'],
    tags: ['sweet', 'dessert', 'cold', 'coconut', 'refreshing', 'kids'],
    description: 'Velvety chilled tender-coconut kheer topped with roasted cashews and cardamom.',
  },
  {
    id: 'dish-filter-coffee',
    name: 'Kumbakonam Degree Filter Coffee',
    nameTa: 'கும்பகோணம் டிகிரி பில்டர் காபி',
    nameMl: 'കുംഭകോണം ഫിൽറ്റർ കോഫി',
    category: 'Beverages',
    diet: 'veg',
    spiceLevel: 'mild',
    isChefSpecial: true,
    prepTimeMin: 4,
    allergens: ['dairy'],
    pairings: ['Madurai Ghee Roast Dosa'],
    tags: ['drink', 'coffee', 'hot', 'classic', 'beverage'],
    description: 'Traditional brass-dabara frothy chicory-blend filter coffee with farm milk.',
  },
  {
    id: 'dish-nannari-sarbath',
    name: 'Madurai Nannari Lemon Sarbath',
    nameTa: 'மதுரை நன்னாரி சர்பத்',
    nameMl: 'നന്നാരി സർബത്ത്',
    category: 'Beverages',
    diet: 'veg',
    spiceLevel: 'mild',
    isChefSpecial: false,
    prepTimeMin: 4,
    allergens: [],
    pairings: ['Chicken Chettinad Masala', 'Karaikudi Mutton Sukka'],
    tags: ['drink', 'cold', 'cooling', 'refreshing', 'beverage', 'spicy-pairing'],
    description: 'Cooling herbal sarsaparilla root cooler with fresh lemon and sabja seeds.',
  },
];

function createInitialHotelDb() {
  return {
    nextSequence: 204,
    orders: [
      {
        id: 'ORD-201',
        tableNumber: 'Table 2',
        guestName: 'Meenakshi',
        items: [
          {
            dishId: 'dish-ghee-roast',
            dishName: 'Madurai Ghee Roast Dosa',
            quantity: 2,
            spiceNote: 'Extra chutney',
          },
          {
            dishId: 'dish-filter-coffee',
            dishName: 'Kumbakonam Degree Filter Coffee',
            quantity: 2,
            spiceNote: 'Less sugar',
          },
        ],
        status: 'preparing',
        estimatedMinutes: 10,
        language: 'ta',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'ORD-202',
        tableNumber: 'Table 5',
        guestName: 'Rahul Menon',
        items: [
          {
            dishId: 'dish-appam-stew',
            dishName: 'Palappam with Veg Stew',
            quantity: 2,
            spiceNote: 'Mild',
          },
          {
            dishId: 'dish-elaneer-payasam',
            dishName: 'Chilled Elaneer Payasam',
            quantity: 1,
            spiceNote: '',
          },
        ],
        status: 'preparing',
        estimatedMinutes: 12,
        language: 'ml',
        createdAt: new Date().toISOString(),
      },
    ],
  };
}

let writeQueue = Promise.resolve();

function serialize(fn) {
  const run = writeQueue.then(fn, fn);
  writeQueue = run.catch(() => {});
  return run;
}

async function readHotelDb() {
  const kv = getKvConfig();
  if (kv) {
    const res = await fetch(`${kv.url}/get/${encodeURIComponent(KV_HOTEL_KEY)}`, {
      headers: { Authorization: `Bearer ${kv.token}` },
    });
    if (res.ok) {
      const payload = await res.json();
      if (payload.result) {
        return JSON.parse(payload.result);
      }
    }
    const initial = createInitialHotelDb();
    await writeHotelDb(initial);
    return initial;
  }

  const dbPath = getHotelDbPath();
  await fs.mkdir(path.dirname(dbPath), { recursive: true });
  try {
    const raw = await fs.readFile(dbPath, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    if (err.code === 'ENOENT') {
      const initial = createInitialHotelDb();
      await writeHotelDb(initial);
      return initial;
    }
    throw err;
  }
}

async function writeHotelDb(db) {
  const kv = getKvConfig();
  if (kv) {
    await fetch(`${kv.url}/set/${encodeURIComponent(KV_HOTEL_KEY)}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${kv.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(JSON.stringify(db)),
    });
    return;
  }

  const dbPath = getHotelDbPath();
  await fs.mkdir(path.dirname(dbPath), { recursive: true });
  const tmpPath = `${dbPath}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(db, null, 2), 'utf8');
  await fs.rename(tmpPath, dbPath);
}

export function resolveDish(query) {
  if (!query) return null;
  const raw = String(query).trim();
  const q = raw.toLowerCase();
  return (
    MENU_ITEMS.find((d) => d.id.toLowerCase() === q) ||
    MENU_ITEMS.find((d) => d.name.toLowerCase() === q) ||
    MENU_ITEMS.find((d) => d.name.toLowerCase().includes(q)) ||
    MENU_ITEMS.find((d) => q.includes(d.name.toLowerCase())) ||
    MENU_ITEMS.find((d) => d.nameTa.includes(raw) || d.nameMl.includes(raw)) ||
    MENU_ITEMS.find((d) => d.tags.some((t) => q.includes(t))) ||
    null
  );
}

export function normalizeTableLabel(input) {
  const raw = String(input || '').trim();
  if (!raw) return 'Table 1';
  if (/^\d+$/.test(raw)) return `Table ${raw}`;
  return raw.slice(0, 32);
}

export async function getMenu({ category, diet } = {}) {
  let items = MENU_ITEMS;
  if (category && category.toLowerCase() !== 'all') {
    const c = category.trim().toLowerCase();
    items = items.filter((i) => i.category.toLowerCase().includes(c));
  }
  if (diet && diet.toLowerCase() !== 'any' && diet.toLowerCase() !== 'all') {
    const d = diet.trim().toLowerCase();
    items = items.filter((i) => i.diet === d);
  }
  return { count: items.length, items };
}

export async function recommendDishes({
  diet = 'any',
  spicePreference = 'any',
  moodOrCraving = '',
  pairingFor = '',
  avoidAllergens = [],
} = {}) {
  const cleanDiet = String(diet || 'any').trim().toLowerCase();
  const cleanSpice = String(spicePreference || 'any').trim().toLowerCase();
  const queryWords = `${moodOrCraving} ${pairingFor}`
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 2);
  const blockedAllergens = new Set(
    (Array.isArray(avoidAllergens) ? avoidAllergens : [avoidAllergens])
      .map((a) => String(a || '').trim().toLowerCase())
      .filter(Boolean)
  );

  const pairingDish = pairingFor ? resolveDish(pairingFor) : null;

  const scored = MENU_ITEMS.filter((item) => {
    if (cleanDiet !== 'any' && cleanDiet !== 'all' && item.diet !== cleanDiet) return false;
    if (blockedAllergens.size > 0 && item.allergens.some((a) => blockedAllergens.has(a))) {
      return false;
    }
    return true;
  }).map((item) => {
    let score = item.isChefSpecial ? 3 : 1;
    const reasons = [];

    if (item.isChefSpecial) reasons.push('Chef special');

    if (cleanSpice !== 'any') {
      if (item.spiceLevel === cleanSpice) {
        score += 3;
        reasons.push(`Matches ${cleanSpice} spice preference`);
      } else if (cleanSpice === 'mild' && item.spiceLevel === 'spicy') {
        score -= 4;
      }
    }

    if (pairingDish && pairingDish.pairings.includes(item.name)) {
      score += 6;
      reasons.push(`Pairs wonderfully with ${pairingDish.name}`);
    }

    for (const w of queryWords) {
      if (
        item.tags.some((t) => t.includes(w)) ||
        item.name.toLowerCase().includes(w) ||
        item.category.toLowerCase().includes(w) ||
        item.description.toLowerCase().includes(w)
      ) {
        score += 2;
      }
    }

    return { item, score, reasons };
  });

  scored.sort((a, b) => b.score - a.score);
  const top = scored.slice(0, 4).map(({ item, reasons }) => ({
    id: item.id,
    name: item.name,
    nameTa: item.nameTa,
    nameMl: item.nameMl,
    category: item.category,
    diet: item.diet,
    spiceLevel: item.spiceLevel,
    prepTimeMin: item.prepTimeMin,
    pairings: item.pairings,
    description: item.description,
    whyRecommended: reasons.join(' · ') || 'Guest favorite',
  }));

  return {
    count: top.length,
    recommendations: top,
  };
}

export async function getAllOrders({ tableNumber } = {}) {
  const db = await readHotelDb();
  let items = db.orders;
  if (tableNumber) {
    const t = normalizeTableLabel(tableNumber).toLowerCase();
    items = items.filter((o) => o.tableNumber.toLowerCase() === t);
  }
  return items.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getTableOrder({ tableNumber, orderId } = {}) {
  const db = await readHotelDb();
  const cleanId = orderId ? String(orderId).trim().toUpperCase() : '';
  const cleanTable = tableNumber ? normalizeTableLabel(tableNumber).toLowerCase() : '';

  const matches = db.orders.filter((o) => {
    if (cleanId && o.id.toUpperCase() === cleanId) return true;
    if (cleanTable && o.tableNumber.toLowerCase() === cleanTable && o.status !== 'cancelled') {
      return true;
    }
    return false;
  });

  return { count: matches.length, orders: matches };
}

export async function placeOrder({
  tableNumber = 'Table 1',
  guestName = 'Guest',
  items = [],
  language = 'ta',
}) {
  return serialize(async () => {
    if (!Array.isArray(items) || items.length === 0) {
      return { success: false, error: 'Please specify at least one dish to order.' };
    }

    const resolvedItems = [];
    let maxPrep = 5;

    for (const entry of items) {
      const dishQuery = entry?.dishQuery || entry?.dishName || entry?.dishId;
      const dish = resolveDish(dishQuery);
      if (!dish) {
        return {
          success: false,
          error: `Dish "${dishQuery}" not found on our menu. Call get_menu to verify exact dish names.`,
        };
      }
      const qty = Math.max(1, Math.min(20, Number(entry?.quantity || 1)));
      resolvedItems.push({
        dishId: dish.id,
        dishName: dish.name,
        quantity: qty,
        spiceNote: String(entry?.spiceNote || entry?.specialInstructions || '').trim().slice(0, 80),
      });
      if (dish.prepTimeMin > maxPrep) maxPrep = dish.prepTimeMin;
    }

    const db = await readHotelDb();
    const id = `ORD-${db.nextSequence}`;
    db.nextSequence += 1;

    const order = {
      id,
      tableNumber: normalizeTableLabel(tableNumber),
      guestName: String(guestName || 'Guest').trim().slice(0, 60) || 'Guest',
      items: resolvedItems,
      status: 'preparing',
      estimatedMinutes: maxPrep,
      language,
      createdAt: new Date().toISOString(),
    };

    db.orders.push(order);
    await writeHotelDb(db);

    return {
      success: true,
      order,
      message: `Order ${id} confirmed for ${order.tableNumber}: ${resolvedItems
        .map((i) => `${i.quantity}x ${i.dishName}`)
        .join(', ')}. Ready in about ${maxPrep} minutes.`,
    };
  });
}

export async function modifyOrCancelOrder({
  orderId,
  action = 'add_items',
  items = [],
}) {
  return serialize(async () => {
    const db = await readHotelDb();
    const cleanId = String(orderId || '').trim().toUpperCase();
    const idx = db.orders.findIndex((o) => o.id.toUpperCase() === cleanId);
    if (idx === -1) {
      return { success: false, error: `Order ${orderId} not found.` };
    }

    const order = db.orders[idx];
    if (order.status === 'cancelled' || order.status === 'served') {
      return { success: false, error: `Order ${order.id} is already ${order.status}.` };
    }

    if (action === 'cancel') {
      order.status = 'cancelled';
      order.cancelledAt = new Date().toISOString();
      await writeHotelDb(db);
      return {
        success: true,
        order,
        message: `Order ${order.id} for ${order.tableNumber} has been cancelled.`,
      };
    }

    if (!Array.isArray(items) || items.length === 0) {
      return { success: false, error: 'Provide items to add to the order.' };
    }

    for (const entry of items) {
      const dish = resolveDish(entry?.dishQuery || entry?.dishName || entry?.dishId);
      if (!dish) {
        return { success: false, error: `Dish "${entry?.dishQuery}" not found on menu.` };
      }
      const qty = Math.max(1, Math.min(20, Number(entry?.quantity || 1)));
      const existingItem = order.items.find((i) => i.dishId === dish.id);
      if (existingItem) {
        existingItem.quantity += qty;
        if (entry?.spiceNote) existingItem.spiceNote = String(entry.spiceNote).trim().slice(0, 80);
      } else {
        order.items.push({
          dishId: dish.id,
          dishName: dish.name,
          quantity: qty,
          spiceNote: String(entry?.spiceNote || '').trim().slice(0, 80),
        });
      }
      if (dish.prepTimeMin > order.estimatedMinutes) {
        order.estimatedMinutes = dish.prepTimeMin;
      }
    }

    order.updatedAt = new Date().toISOString();
    await writeHotelDb(db);

    return {
      success: true,
      order,
      message: `Updated order ${order.id} for ${order.tableNumber}.`,
    };
  });
}

export async function updateOrderStatus({ orderId, status }) {
  return serialize(async () => {
    const allowed = new Set(['preparing', 'served', 'cancelled']);
    if (!allowed.has(status)) {
      return { success: false, error: 'Invalid status.' };
    }
    const db = await readHotelDb();
    const cleanId = String(orderId || '').trim().toUpperCase();
    const idx = db.orders.findIndex((o) => o.id.toUpperCase() === cleanId);
    if (idx === -1) {
      return { success: false, error: `Order ${orderId} not found.` };
    }
    db.orders[idx].status = status;
    db.orders[idx].updatedAt = new Date().toISOString();
    await writeHotelDb(db);
    return { success: true, order: db.orders[idx] };
  });
}
