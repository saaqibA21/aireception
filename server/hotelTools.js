import { Type } from '@google/genai';
import {
  getMenu,
  getTableOrder,
  modifyOrCancelOrder,
  placeOrder,
  recommendDishes,
} from './hotelStore.js';

export const HOTEL_TOOL_DECLARATIONS = [
  {
    name: 'get_menu',
    description:
      'Fetch the menu for Anbu Chettinad Kitchen & Hotel, optionally filtered by category (including Combos & Platters or Specials) or diet (veg/non-veg).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: {
          type: Type.STRING,
          description:
            'Optional category filter: Combos & Platters, Specials, Starters, Mains, Breads & Rice, Desserts, Beverages, or all.',
        },
        diet: {
          type: Type.STRING,
          description: 'Optional diet filter: veg, non-veg, or any.',
        },
      },
    },
  },
  {
    name: 'recommend_dishes',
    description:
      'Recommend signature dishes, chef specials, value combos, and pairings based on dietary preference, spice level, craving, group size, allergens, or an existing dish.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        diet: {
          type: Type.STRING,
          description: 'Dietary preference: veg, non-veg, or any.',
        },
        spicePreference: {
          type: Type.STRING,
          description: 'Spice level: mild, medium, spicy, or any.',
        },
        moodOrCraving: {
          type: Type.STRING,
          description:
            'What the guest is in the mood for, e.g. "light dinner", "crispy starter", "biryani", "family combo", "coastal fish", "chef special", "kids friendly", "sweet", "cooling drink".',
        },
        pairingFor: {
          type: Type.STRING,
          description: 'Optional dish name to find great side/drink pairings for.',
        },
        groupSize: {
          type: Type.STRING,
          description: 'Optional dining size like "solo", "couple", or "family" to prioritize platters/combos.',
        },
        specialsOnly: {
          type: Type.BOOLEAN,
          description: 'Set true when the guest specifically asks for today\'s specials or chef signatures.',
        },
        avoidAllergens: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Optional allergens to avoid, e.g. ["dairy", "nuts", "gluten", "fish"].',
        },
      },
    },
  },
  {
    name: 'place_order',
    description:
      'Place a confirmed food & beverage order for a table or room after confirming the dishes and quantities with the guest.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        tableNumber: {
          type: Type.STRING,
          description: 'Table number or Room Service label, e.g. "Table 4" or "Room 202".',
        },
        guestName: {
          type: Type.STRING,
          description: 'Optional guest name.',
        },
        items: {
          type: Type.ARRAY,
          description: 'List of dishes ordered.',
          items: {
            type: Type.OBJECT,
            properties: {
              dishQuery: {
                type: Type.STRING,
                description: 'Dish name or ID from the menu.',
              },
              quantity: {
                type: Type.INTEGER,
                description: 'Quantity ordered (defaults to 1).',
              },
              spiceNote: {
                type: Type.STRING,
                description: 'Optional customization like "less spicy", "no onions", "less sugar".',
              },
            },
            required: ['dishQuery'],
          },
        },
        language: {
          type: Type.STRING,
          description: 'Preferred language code: ta, en, or ml.',
        },
      },
      required: ['tableNumber', 'items'],
    },
  },
  {
    name: 'get_table_order',
    description: 'Check active orders for a table number or look up an order by ID (e.g. ORD-201).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        tableNumber: {
          type: Type.STRING,
          description: 'Table label, e.g. "Table 2".',
        },
        orderId: {
          type: Type.STRING,
          description: 'Order ID, e.g. "ORD-201".',
        },
      },
    },
  },
  {
    name: 'modify_or_cancel_order',
    description: 'Add more dishes to an existing order or cancel an active order.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        orderId: {
          type: Type.STRING,
          description: 'Existing order ID (e.g. ORD-201).',
        },
        action: {
          type: Type.STRING,
          description: '"add_items" or "cancel".',
        },
        items: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              dishQuery: { type: Type.STRING },
              quantity: { type: Type.INTEGER },
              spiceNote: { type: Type.STRING },
            },
          },
        },
      },
      required: ['orderId', 'action'],
    },
  },
];

export async function executeHotelTool(name, args = {}) {
  switch (name) {
    case 'get_menu':
      return await getMenu({ category: args.category, diet: args.diet });
    case 'recommend_dishes':
      return await recommendDishes({
        diet: args.diet,
        spicePreference: args.spicePreference,
        moodOrCraving: args.moodOrCraving,
        pairingFor: args.pairingFor,
        groupSize: args.groupSize,
        specialsOnly: args.specialsOnly,
        avoidAllergens: args.avoidAllergens,
      });
    case 'place_order':
      return await placeOrder({
        tableNumber: args.tableNumber,
        guestName: args.guestName,
        items: args.items,
        language: args.language,
      });
    case 'get_table_order':
      return await getTableOrder({
        tableNumber: args.tableNumber,
        orderId: args.orderId,
      });
    case 'modify_or_cancel_order':
      return await modifyOrCancelOrder({
        orderId: args.orderId,
        action: args.action,
        items: args.items,
      });
    default:
      return { success: false, error: `Unknown hotel waiter tool: ${name}` };
  }
}
