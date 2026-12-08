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

test('getMenu filters by diet, category, combos, and specials', async () => {
  const all = await getMenu();
  assert.ok(all.count >= 25);

  const veg = await getMenu({ diet: 'veg' });
  assert.ok(veg.items.every((i) => i.diet === 'veg'));

  const starters = await getMenu({ category: 'Starters' });
  assert.ok(starters.items.every((i) => i.category === 'Starters'));

  const combos = await getMenu({ category: 'Combos' });
  assert.ok(combos.count >= 5);
  assert.ok(combos.items.every((i) => i.isCombo === true));

  const specials = await getMenu({ specialsOnly: true });
  assert.ok(specials.count >= 10);
  assert.ok(specials.items.every((i) => i.isChefSpecial === true));
});

test('recommendDishes respects diet, spice, allergens, combos, specials, and pairings', async () => {
  const vegMild = await recommendDishes({
    diet: 'vegetarian',
    spicePreference: 'less spicy',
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

  const familyRec = await recommendDishes({
    diet: 'veg',
    groupSize: 'family',
    moodOrCraving: 'family dinner platter',
  });
  assert.ok(familyRec.recommendedCombos.length >= 1);
  assert.ok(familyRec.recommendedCombos.every((c) => c.diet === 'veg' && c.isCombo));
  assert.ok(familyRec.recommendations.some((r) => r.name.includes('Royal Veg Family Platter')));

  const specialsRec = await recommendDishes({ specialsOnly: true });
  assert.ok(specialsRec.chefSpecials.length >= 3);
  assert.ok(specialsRec.recommendations.every((r) => r.isChefSpecial));

  const allergyRec = await recommendDishes({
    avoidAllergens: ['cashews', 'milk', 'seafood'],
  });
  assert.ok(allergyRec.excludedAllergens.includes('nuts'));
  assert.ok(allergyRec.excludedAllergens.includes('dairy'));
  assert.ok(allergyRec.excludedAllergens.includes('fish'));
  assert.ok(allergyRec.recommendations.length > 0);
  assert.ok(
    allergyRec.recommendations.every(
      (r) =>
        !r.allergens.includes('nuts') &&
        !r.allergens.includes('dairy') &&
        !r.allergens.includes('fish')
    )
  );
});

test('placeOrder supports ordering combo platters directly', async () => {
  const comboOrder = await placeOrder({
    tableNumber: '6',
    guestName: 'Anand',
    items: [{ dishQuery: 'Chennai Ghee Roast Tiffin Combo', quantity: 1 }],
    language: 'en',
  });
  assert.equal(comboOrder.success, true);
  assert.equal(comboOrder.order.items[0].dishId, 'combo-chennai-tiffin');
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
