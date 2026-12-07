import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'hotel-test-'));
process.env.HOTEL_DB_PATH = path.join(tempDir, 'hotel-db.json');

const {
  getAllOrders,
  getMenu,
  modifyOrCancelOrder,
  placeOrder,
  recommendDishes,
  updateOrderStatus,
} = await import('../server/hotelStore.js');
const { HOTEL_TOOL_DECLARATIONS, executeHotelTool } = await import(
  '../server/hotelTools.js'
);

test.after(async () => {
  await fs.rm(tempDir, { recursive: true, force: true });
});

test('getMenu filters by diet and category', async () => {
  const all = await getMenu();
  assert.ok(all.count >= 10);

  const veg = await getMenu({ diet: 'veg' });
  assert.ok(veg.items.every((i) => i.diet === 'veg'));

  const starters = await getMenu({ category: 'Starters' });
  assert.ok(starters.items.every((i) => i.category === 'Starters'));
});

test('recommendDishes respects diet, spice, allergens, and pairings', async () => {
  const vegMild = await recommendDishes({
    diet: 'veg',
    spicePreference: 'mild',
    avoidAllergens: ['dairy'],
  });
  assert.ok(vegMild.count > 0);
  assert.ok(vegMild.recommendations.every((r) => r.diet === 'veg'));
  assert.ok(vegMild.recommendations.some((r) => r.name.includes('Palappam')));

  const parottaPair = await recommendDishes({ pairingFor: 'Madurai Bun Parotta' });
  assert.ok(
    parottaPair.recommendations.some((r) =>
      ['Chicken Chettinad Masala', 'Karaikudi Mutton Sukka'].includes(r.name)
    )
  );
});

test('placeOrder, modifyOrCancelOrder, and updateOrderStatus lifecycle work', async () => {
  const placed = await placeOrder({
    tableNumber: '4',
    guestName: 'Surya',
    items: [
      { dishQuery: 'Madurai Bun Parotta', quantity: 2 },
      { dishQuery: 'Chicken Chettinad', quantity: 1, spiceNote: 'Medium spice' },
    ],
    language: 'ta',
  });
  assert.equal(placed.success, true);
  assert.equal(placed.order.tableNumber, 'Table 4');
  assert.ok(placed.order.id.startsWith('ORD-'));

  const modified = await modifyOrCancelOrder({
    orderId: placed.order.id,
    action: 'add_items',
    items: [{ dishQuery: 'Elaneer Payasam', quantity: 2 }],
  });
  assert.equal(modified.success, true);
  assert.equal(modified.order.items.length, 3);

  const served = await updateOrderStatus({
    orderId: placed.order.id,
    status: 'served',
  });
  assert.equal(served.success, true);
  assert.equal(served.order.status, 'served');

  const orders = await getAllOrders({ tableNumber: 'Table 4' });
  assert.equal(orders.length, 1);
});

test('HOTEL_TOOL_DECLARATIONS and executeHotelTool cover all waiter tools', async () => {
  assert.deepEqual(
    HOTEL_TOOL_DECLARATIONS.map((t) => t.name),
    ['get_menu', 'recommend_dishes', 'place_order', 'get_table_order', 'modify_or_cancel_order']
  );

  const rec = await executeHotelTool('recommend_dishes', {
    diet: 'non-veg',
    moodOrCraving: 'biryani',
  });
  assert.ok(rec.recommendations.some((r) => r.name.includes('Biryani')));
});
