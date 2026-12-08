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
  // Combos & Platters
  {
    id: 'combo-bun-parotta-chettinad',
    name: 'Madurai Bun Parotta & Chettinad Chicken Combo',
    nameTa: 'பன் பரோட்டா & செட்டிநாடு சிக்கன் காம்போ',
    nameMl: 'ബൺ പൊറോട്ട & ചെട്ടിനാട് ചിക്കൻ കോംബോ',
    category: 'Combos & Platters',
    diet: 'non-veg',
    spiceLevel: 'spicy',
    isChefSpecial: true,
    isCombo: true,
    priceInr: 440,
    prepTimeMin: 18,
    allergens: ['gluten', 'dairy'],
    comboItems: ['Madurai Bun Parotta (2 pcs)', 'Chicken Chettinad Masala', 'Madurai Nannari Lemon Sarbath'],
    pairings: ['Chilled Elaneer Payasam', 'Madras Chicken 65 (Boneless)'],
    tags: ['combo', 'platter', 'dinner', 'lunch', 'madurai', 'chettinad', 'value', 'popular', 'couple'],
    description: '2 flaky Madurai Bun Parottas paired with Chicken Chettinad Masala and a cooling Nannari Sarbath.',
  },
  {
    id: 'combo-chennai-tiffin',
    name: 'Chennai Ghee Roast Tiffin Combo',
    nameTa: 'சென்னை நெய் ரோஸ்ட் டிபன் காம்போ',
    nameMl: 'ചെന്നൈ നെയ്യ് റോസ്റ്റ് ടിഫിൻ കോംബോ',
    category: 'Combos & Platters',
    diet: 'veg',
    spiceLevel: 'mild',
    isChefSpecial: true,
    isCombo: true,
    priceInr: 290,
    prepTimeMin: 12,
    allergens: ['dairy'],
    comboItems: ['Madurai Ghee Roast Dosa', 'Crispy Medhu Vada (2 pcs)', 'Kumbakonam Degree Filter Coffee'],
    pairings: ['Pongal with Ghee Cashew', 'Chilled Elaneer Payasam'],
    tags: ['combo', 'breakfast', 'tiffin', 'dinner', 'veg', 'mild', 'classic', 'quick', 'light'],
    description: 'Crisp Madurai Ghee Roast Dosa with 2 golden Medhu Vadas, 3 chutneys, sambar, and hot Filter Coffee.',
  },
  {
    id: 'combo-kochi-coastal',
    name: 'Kochi Appam & Malabar Fish Curry Combo',
    nameTa: 'பாலாப்பம் & மலபார் மீன் குழம்பு காம்போ',
    nameMl: 'പാലപ്പം & മലബാർ ഫിഷ് കറി കോംബോ',
    category: 'Combos & Platters',
    diet: 'non-veg',
    spiceLevel: 'medium',
    isChefSpecial: true,
    isCombo: true,
    priceInr: 490,
    prepTimeMin: 16,
    allergens: ['fish', 'dairy', 'nuts'],
    comboItems: ['Palappam (3 pcs)', 'Kochi Malabar Fish Curry', 'Chilled Elaneer Payasam'],
    pairings: ['Nethili Masala Fry', 'Spiced Buttermilk (Neer Mor)'],
    tags: ['combo', 'kerala', 'coastal', 'fish', 'seafood', 'dinner', 'lunch', 'signature'],
    description: '3 lacy Palappams with coconut-tamarind Malabar Fish Curry and Chilled Elaneer Payasam.',
  },
  {
    id: 'combo-family-biryani-feast',
    name: 'Family Chettinad Biryani Feast (Serves 3-4)',
    nameTa: 'குடும்ப செட்டிநாடு பிரியாணி விருந்து',
    nameMl: 'ഫാമിലി ചെട്ടിനാട് ബിരിയാണി ഫീസ്റ്റ്',
    category: 'Combos & Platters',
    diet: 'non-veg',
    spiceLevel: 'medium',
    isChefSpecial: true,
    isCombo: true,
    priceInr: 1290,
    prepTimeMin: 22,
    allergens: ['dairy', 'nuts'],
    comboItems: [
      'Ambur Mutton Dum Biryani (2)',
      'Madras Chicken 65 (Boneless)',
      'Chilled Elaneer Payasam (2)',
      'Madurai Nannari Lemon Sarbath (2)',
    ],
    pairings: ['Karaikudi Mutton Sukka', 'Madurai Special Jigarthanda'],
    tags: ['combo', 'family', 'group', 'biryani', 'feast', 'platter', 'celebration', 'dinner', 'lunch'],
    description: 'Complete family feast: 2 Ambur Mutton Biryanis, Chicken 65, 2 Elaneer Payasams, and 2 Nannari Sarbaths.',
  },
  {
    id: 'combo-royal-veg-platter',
    name: 'Royal Veg Family Platter (Serves 3-4)',
    nameTa: 'ராயல் வெஜ் குடும்ப பிளாட்டர்',
    nameMl: 'റോയൽ വെജ് ഫാമിലി പ്ലാറ്റർ',
    category: 'Combos & Platters',
    diet: 'veg',
    spiceLevel: 'mild',
    isChefSpecial: true,
    isCombo: true,
    priceInr: 1050,
    prepTimeMin: 18,
    allergens: ['dairy', 'gluten', 'nuts'],
    comboItems: [
      'Kaima Rice Paneer Biryani',
      'Madurai Bun Parotta (2 pcs)',
      'Paneer Butter Masala',
      'Crispy Gobi 65',
      'Chilled Elaneer Payasam (2)',
    ],
    pairings: ['Fresh Lime Mint Cooler', 'Kumbakonam Degree Filter Coffee'],
    tags: ['combo', 'family', 'group', 'veg', 'platter', 'feast', 'celebration', 'kids', 'mild'],
    description: 'Veg sharing platter with Paneer Biryani, Bun Parotta, Paneer Butter Masala, Crispy Gobi 65, and 2 Payasams.',
  },
  {
    id: 'combo-kerala-light-dinner',
    name: 'Light Kerala Dinner & Payasam Combo',
    nameTa: 'லைட் கேரளா டின்னர் & பாயாசம் காம்போ',
    nameMl: 'ലൈറ്റ് കേരള ഡിന്നർ & പായസം കോംബോ',
    category: 'Combos & Platters',
    diet: 'veg',
    spiceLevel: 'mild',
    isChefSpecial: false,
    isCombo: true,
    priceInr: 340,
    prepTimeMin: 12,
    allergens: ['dairy', 'nuts'],
    comboItems: ['Palappam with Veg Stew', 'Idiyappam with Coconut Kurma', 'Chilled Elaneer Payasam'],
    pairings: ['Kumbakonam Degree Filter Coffee', 'Spiced Buttermilk (Neer Mor)'],
    tags: ['combo', 'light', 'dinner', 'kerala', 'veg', 'mild', 'kids', 'healthy', 'comfort'],
    description: 'Gentle coconut-rich Kerala dinner combining Palappam Veg Stew, Idiyappam Kurma, and Elaneer Payasam.',
  },

  // Starters
  {
    id: 'dish-mutton-sukka',
    name: 'Karaikudi Mutton Sukka',
    nameTa: 'காரைக்குடி மட்டன் சுக்கா',
    nameMl: 'കാരക്കുടി മട്ടൻ ചുക്ക',
    category: 'Starters',
    diet: 'non-veg',
    spiceLevel: 'spicy',
    isChefSpecial: true,
    priceInr: 360,
    prepTimeMin: 16,
    allergens: [],
    pairings: ['Madurai Bun Parotta (2 pcs)', 'Palappam with Veg Stew', 'Madurai Nannari Lemon Sarbath'],
    tags: ['starter', 'dry', 'spicy', 'pepper', 'meat', 'mutton', 'chettinad'],
    description: 'Slow-roasted boneless mutton tossed with crushed black pepper, shallots, and curry leaves.',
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
    priceInr: 280,
    prepTimeMin: 14,
    allergens: [],
    pairings: ['Ambur Mutton Dum Biryani', 'Madurai Bun Parotta (2 pcs)', 'Fresh Lime Mint Cooler'],
    tags: ['starter', 'crispy', 'snack', 'popular', 'chicken', 'kids'],
    description: 'Crisp ginger-garlic marinated boneless chicken bites finished with green chillies and curry leaves.',
  },
  {
    id: 'dish-nethili-fry',
    name: 'Rameswaram Nethili Masala Fry',
    nameTa: 'நெத்திலி மசாலா வறுவல்',
    nameMl: 'നെത്തോലി മസാല ഫ്രൈ',
    category: 'Starters',
    diet: 'non-veg',
    spiceLevel: 'spicy',
    isChefSpecial: true,
    priceInr: 290,
    prepTimeMin: 14,
    allergens: ['fish'],
    pairings: ['Kochi Malabar Fish Curry', 'Soft Kal Dosa (2 pcs) with Vada Curry', 'Spiced Buttermilk (Neer Mor)'],
    tags: ['starter', 'crispy', 'fish', 'seafood', 'coastal', 'spicy', 'crunchy'],
    description: 'Crispy coastal anchovies marinated in turmeric, red chilli, and crushed garlic.',
  },
  {
    id: 'dish-kozhi-milagu',
    name: 'Kozhi Milagu Varuval (Pepper Chicken)',
    nameTa: 'கோழி மிளகு வறுவல்',
    nameMl: 'കോഴി കുരുമുളക് വരട്ടിയത്',
    category: 'Starters',
    diet: 'non-veg',
    spiceLevel: 'spicy',
    isChefSpecial: false,
    priceInr: 295,
    prepTimeMin: 15,
    allergens: [],
    pairings: ['Malabar Nool Parotta (2 pcs)', 'Palappam with Veg Stew', 'Madurai Nannari Lemon Sarbath'],
    tags: ['starter', 'chicken', 'pepper', 'dry', 'spicy', 'chettinad'],
    description: 'Pan-roasted chicken morsels glazed in freshly pounded Tellicherry pepper and fennel.',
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
    priceInr: 250,
    prepTimeMin: 12,
    allergens: ['dairy'],
    pairings: ['Madurai Bun Parotta (2 pcs)', 'Palappam with Veg Stew', 'Fresh Lime Mint Cooler'],
    tags: ['starter', 'crispy', 'veg', 'pepper', 'protein', 'paneer'],
    description: 'Soft malai paneer pan-tossed with Tellicherry black pepper, garlic, and curry leaves.',
  },
  {
    id: 'dish-mushroom-pepper',
    name: 'Ghee Pepper Mushroom Roast',
    nameTa: 'நெய் மிளகு காளான் ரோஸ்ட்',
    nameMl: 'നെയ്യ് കുരുമുളക് മഷ്റൂം റോസ്റ്റ്',
    category: 'Starters',
    diet: 'veg',
    spiceLevel: 'medium',
    isChefSpecial: true,
    priceInr: 240,
    prepTimeMin: 12,
    allergens: ['dairy'],
    pairings: ['Malabar Nool Parotta (2 pcs)', 'Soft Kal Dosa (2 pcs) with Vada Curry'],
    tags: ['starter', 'veg', 'mushroom', 'pepper', 'ghee', 'roast', 'chettinad'],
    description: 'Button mushrooms seared in cow ghee with shallots, black pepper, and aromatic curry leaves.',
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
    priceInr: 210,
    prepTimeMin: 12,
    allergens: [],
    pairings: ['Kaima Rice Paneer Biryani', 'Fresh Lime Mint Cooler'],
    tags: ['starter', 'crispy', 'snack', 'kids', 'crunchy', 'veg'],
    description: 'Golden-fried cauliflower florets tossed with South Indian spices and fried curry leaves.',
  },
  {
    id: 'dish-medhu-vada',
    name: 'Crispy Medhu Vada (2 pcs)',
    nameTa: 'மெது வடை',
    nameMl: 'ഉഴുന്നുവട',
    category: 'Starters',
    diet: 'veg',
    spiceLevel: 'mild',
    isChefSpecial: false,
    priceInr: 110,
    prepTimeMin: 8,
    allergens: [],
    pairings: ['Madurai Ghee Roast Dosa', 'Kumbakonam Degree Filter Coffee'],
    tags: ['starter', 'snack', 'breakfast', 'tiffin', 'crispy', 'mild', 'kids', 'classic'],
    description: 'Fluffy golden urad-dal lentil doughnuts served crisp with coconut chutney and sambar.',
  },

  // Mains
  {
    id: 'dish-ghee-roast',
    name: 'Madurai Ghee Roast Dosa',
    nameTa: 'மதுரை நெய் ரோஸ்ட் தோசை',
    nameMl: 'മധുര നെയ്യ് റോസ്റ്റ് ദോശ',
    category: 'Mains',
    diet: 'veg',
    spiceLevel: 'mild',
    isChefSpecial: true,
    priceInr: 170,
    prepTimeMin: 10,
    allergens: ['dairy'],
    pairings: ['Crispy Medhu Vada (2 pcs)', 'Kumbakonam Degree Filter Coffee'],
    tags: ['crispy', 'dosa', 'breakfast', 'dinner', 'light', 'kids', 'classic', 'comfort'],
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
    priceInr: 190,
    prepTimeMin: 12,
    allergens: [],
    pairings: ['Chilled Elaneer Payasam', 'Milagu Paneer Roast'],
    tags: ['light', 'dinner', 'coconut', 'kids', 'healthy', 'comfort', 'kerala', 'appam'],
    description: 'Lacy fermented rice hoppers served with creamy coconut-milk vegetable stew.',
  },
  {
    id: 'dish-kal-dosa',
    name: 'Soft Kal Dosa (2 pcs) with Vada Curry',
    nameTa: 'கல் தோசை & வடகறி',
    nameMl: 'കൽ ദോശ & വട കറി',
    category: 'Mains',
    diet: 'veg',
    spiceLevel: 'medium',
    isChefSpecial: false,
    priceInr: 185,
    prepTimeMin: 11,
    allergens: [],
    pairings: ['Kumbakonam Degree Filter Coffee', 'Madurai Nannari Lemon Sarbath'],
    tags: ['dosa', 'soft', 'dinner', 'tiffin', 'chennai', 'comfort', 'veg'],
    description: 'Spongy tawa-griddled dosas served with aromatic Chennai-style spiced lentil vada curry.',
  },
  {
    id: 'dish-idiyappam-kurma',
    name: 'Idiyappam with Coconut Kurma',
    nameTa: 'இடியாப்பம் & தேங்காய் குருமா',
    nameMl: 'ഇടിയപ്പം & തേങ്ങാക്കുറുമ',
    category: 'Mains',
    diet: 'veg',
    spiceLevel: 'mild',
    isChefSpecial: false,
    priceInr: 175,
    prepTimeMin: 10,
    allergens: ['nuts'],
    pairings: ['Chilled Elaneer Payasam', 'Spiced Buttermilk (Neer Mor)'],
    tags: ['light', 'steamed', 'dinner', 'breakfast', 'kids', 'healthy', 'mild', 'kerala'],
    description: 'Delicate steamed rice string hoppers paired with mildly spiced cashew-coconut vegetable kurma.',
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
    priceInr: 310,
    prepTimeMin: 18,
    allergens: [],
    pairings: ['Madurai Bun Parotta (2 pcs)', 'Soft Kal Dosa (2 pcs) with Vada Curry', 'Madurai Nannari Lemon Sarbath'],
    tags: ['spicy', 'curry', 'chicken', 'dinner', 'lunch', 'chettinad', 'rich'],
    description: 'Roasted black pepper, kalpasi, and fennel chicken curry in authentic Karaikudi style.',
  },
  {
    id: 'dish-malabar-fish',
    name: 'Kochi Malabar Fish Curry',
    nameTa: 'கொச்சி மலபார் மீன் குழம்பு',
    nameMl: 'കൊച്ചി മലബാർ ഫിഷ് കറി',
    category: 'Mains',
    diet: 'non-veg',
    spiceLevel: 'medium',
    isChefSpecial: true,
    priceInr: 340,
    prepTimeMin: 16,
    allergens: ['fish'],
    pairings: ['Palappam with Veg Stew', 'Malabar Nool Parotta (2 pcs)', 'Rameswaram Nethili Masala Fry'],
    tags: ['fish', 'seafood', 'curry', 'kerala', 'coastal', 'coconut', 'lunch', 'dinner'],
    description: 'Fresh seer fish simmered in creamy coconut milk, kudampuli, ginger, and curry leaf gravy.',
  },
  {
    id: 'dish-kongu-mutton',
    name: 'Kongu Mutton Chukka Kuzhambu',
    nameTa: 'கொங்கு மட்டன் குழம்பு',
    nameMl: 'കൊങ്കു മട്ടൻ കറി',
    category: 'Mains',
    diet: 'non-veg',
    spiceLevel: 'spicy',
    isChefSpecial: false,
    priceInr: 380,
    prepTimeMin: 20,
    allergens: [],
    pairings: ['Madurai Bun Parotta (2 pcs)', 'Malabar Nool Parotta (2 pcs)'],
    tags: ['mutton', 'curry', 'spicy', 'dinner', 'lunch', 'traditional'],
    description: 'Slow-braised bone-in mutton curry finished with freshly roasted Kongunadu spices and small onions.',
  },
  {
    id: 'dish-paneer-butter',
    name: 'Paneer Butter Masala',
    nameTa: 'பன்னீர் பட்டர் மசாலா',
    nameMl: 'പനീർ ബട്ടർ മസാല',
    category: 'Mains',
    diet: 'veg',
    spiceLevel: 'mild',
    isChefSpecial: false,
    priceInr: 260,
    prepTimeMin: 14,
    allergens: ['dairy', 'nuts'],
    pairings: ['Madurai Bun Parotta (2 pcs)', 'Malabar Nool Parotta (2 pcs)', 'Fresh Lime Mint Cooler'],
    tags: ['paneer', 'curry', 'mild', 'kids', 'veg', 'creamy', 'popular', 'dinner'],
    description: 'Cubes of soft paneer simmered in silky tomato-butter cashew gravy with kasuri methi.',
  },

  // Breads & Rice
  {
    id: 'dish-mutton-biryani',
    name: 'Ambur Mutton Dum Biryani',
    nameTa: 'ஆம்பூர் மட்டன் தம் பிரியாணி',
    nameMl: 'ആമ്പൂർ മട്ടൻ ദം ബിരിയാണി',
    category: 'Breads & Rice',
    diet: 'non-veg',
    spiceLevel: 'medium',
    isChefSpecial: true,
    priceInr: 390,
    prepTimeMin: 20,
    allergens: ['dairy'],
    pairings: ['Madras Chicken 65 (Boneless)', 'Madurai Nannari Lemon Sarbath', 'Chilled Elaneer Payasam'],
    tags: ['biryani', 'rice', 'mutton', 'lunch', 'dinner', 'filling', 'popular', 'celebration'],
    description: 'Fragrant seeraga samba rice slow-cooked on dum with tender mutton, served with brinjal pachadi and raita.',
  },
  {
    id: 'dish-dindigul-chicken-biryani',
    name: 'Dindigul Seeraga Samba Chicken Biryani',
    nameTa: 'திண்டுக்கல் சீரக சம்பா சிக்கன் பிரியாணி',
    nameMl: 'ദിണ്ടിഗൽ സീരകസമ്പ ചിക്കൻ ബിരിയാണി',
    category: 'Breads & Rice',
    diet: 'non-veg',
    spiceLevel: 'medium',
    isChefSpecial: true,
    priceInr: 320,
    prepTimeMin: 18,
    allergens: ['dairy'],
    pairings: ['Madras Chicken 65 (Boneless)', 'Spiced Buttermilk (Neer Mor)', 'Madurai Special Jigarthanda'],
    tags: ['biryani', 'rice', 'chicken', 'lunch', 'dinner', 'popular', 'filling'],
    description: 'Short-grain seeraga samba rice cooked with peppery Dindigul masala, mint, and succulent chicken.',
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
    priceInr: 270,
    prepTimeMin: 16,
    allergens: ['dairy', 'nuts'],
    pairings: ['Crispy Gobi 65', 'Fresh Lime Mint Cooler'],
    tags: ['biryani', 'rice', 'lunch', 'dinner', 'veg', 'filling'],
    description: 'Aromatic seeraga samba rice layered with seared paneer cubes, cashews, and mint.',
  },
  {
    id: 'dish-kothu-parotta',
    name: 'Madurai Chicken Kothu Parotta',
    nameTa: 'மதுரை சிக்கன் கொத்து பரோட்டா',
    nameMl: 'മധുര ചിക്കൻ കൊത്തു പൊറോട്ട',
    category: 'Breads & Rice',
    diet: 'non-veg',
    spiceLevel: 'spicy',
    isChefSpecial: true,
    priceInr: 280,
    prepTimeMin: 14,
    allergens: ['gluten', 'egg'],
    pairings: ['Madurai Nannari Lemon Sarbath', 'Madurai Special Jigarthanda'],
    tags: ['parotta', 'kothu', 'street-food', 'spicy', 'dinner', 'chicken', 'madurai', 'filling'],
    description: 'Minced flaky parotta sizzled on iron griddle with shredded chicken, egg, curry leaves, and spicy salna.',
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
    priceInr: 120,
    prepTimeMin: 10,
    allergens: ['gluten', 'dairy'],
    pairings: ['Chicken Chettinad Masala', 'Milagu Paneer Roast', 'Karaikudi Mutton Sukka'],
    tags: ['parotta', 'bread', 'flaky', 'dinner', 'madurai'],
    description: 'Soft, multi-layered flaky Madurai bun parottas served with rich salna.',
  },
  {
    id: 'dish-nool-parotta',
    name: 'Malabar Nool Parotta (2 pcs)',
    nameTa: 'மலபார் நூல் பரோட்டா',
    nameMl: 'മലബാർ നൂൽ പൊറോട്ട',
    category: 'Breads & Rice',
    diet: 'veg',
    spiceLevel: 'mild',
    isChefSpecial: false,
    priceInr: 130,
    prepTimeMin: 11,
    allergens: ['gluten'],
    pairings: ['Kochi Malabar Fish Curry', 'Kozhi Milagu Varuval (Pepper Chicken)', 'Ghee Pepper Mushroom Roast'],
    tags: ['parotta', 'bread', 'flaky', 'kerala', 'dinner', 'veg'],
    description: 'Delicately spun thread-layered Malabar parottas, crisp outside and pillowy inside.',
  },
  {
    id: 'dish-ponni-rice-dal',
    name: 'Steamed Ponni Rice & Ghee Dal Tadka',
    nameTa: 'பொன்னி சாதம் & நெய் பருப்பு',
    nameMl: 'പൊന്നി ചോറും പരിപ്പും',
    category: 'Breads & Rice',
    diet: 'veg',
    spiceLevel: 'mild',
    isChefSpecial: false,
    priceInr: 165,
    prepTimeMin: 10,
    allergens: ['dairy'],
    pairings: ['Spiced Buttermilk (Neer Mor)', 'Crispy Gobi 65'],
    tags: ['rice', 'comfort', 'light', 'kids', 'mild', 'healthy', 'lunch', 'dinner'],
    description: 'Warm steamed Ponni rice topped with comforting cumin-garlic ghee dal tadka and papad.',
  },

  // Desserts
  {
    id: 'dish-elaneer-payasam',
    name: 'Chilled Elaneer Payasam',
    nameTa: 'இளநீர் பாயாசம்',
    nameMl: 'ഇളനീർ പായസം',
    category: 'Desserts',
    diet: 'veg',
    spiceLevel: 'mild',
    isChefSpecial: true,
    priceInr: 160,
    prepTimeMin: 5,
    allergens: ['dairy', 'nuts'],
    pairings: ['Ambur Mutton Dum Biryani', 'Chicken Chettinad Masala', 'Palappam with Veg Stew'],
    tags: ['sweet', 'dessert', 'cold', 'coconut', 'refreshing', 'kids'],
    description: 'Velvety chilled tender-coconut kheer topped with roasted cashews and cardamom.',
  },
  {
    id: 'dish-jigarthanda',
    name: 'Madurai Special Jigarthanda',
    nameTa: 'மதுரை ஸ்பெஷல் ஜிகர்தண்டா',
    nameMl: 'മധുര സ്പെഷ്യൽ ജിഗർതണ്ട',
    category: 'Desserts',
    diet: 'veg',
    spiceLevel: 'mild',
    isChefSpecial: true,
    priceInr: 150,
    prepTimeMin: 5,
    allergens: ['dairy', 'nuts'],
    pairings: ['Madurai Chicken Kothu Parotta', 'Dindigul Seeraga Samba Chicken Biryani'],
    tags: ['sweet', 'dessert', 'cold', 'cooling', 'madurai', 'popular', 'kids'],
    description: 'Chilled almond-gum, sarsaparilla, thickened milk, and house-churned basundi ice cream.',
  },
  {
    id: 'dish-palada-payasam',
    name: 'Warm Caramel Palada Payasam',
    nameTa: 'கேரள பாலடை பாயாசம்',
    nameMl: 'പാലട പ്രഥമൻ',
    category: 'Desserts',
    diet: 'veg',
    spiceLevel: 'mild',
    isChefSpecial: false,
    priceInr: 165,
    prepTimeMin: 6,
    allergens: ['dairy', 'nuts'],
    pairings: ['Palappam with Veg Stew', 'Idiyappam with Coconut Kurma'],
    tags: ['sweet', 'dessert', 'warm', 'kerala', 'classic', 'festive'],
    description: 'Slow-simmered pink Kerala rice-ada pudding infused with caramelized milk and cardamom.',
  },

  // Beverages
  {
    id: 'dish-filter-coffee',
    name: 'Kumbakonam Degree Filter Coffee',
    nameTa: 'கும்பகோணம் டிகிரி பில்டர் காபி',
    nameMl: 'കുംഭകോണം ഫിൽറ്റർ കോഫി',
    category: 'Beverages',
    diet: 'veg',
    spiceLevel: 'mild',
    isChefSpecial: true,
    priceInr: 75,
    prepTimeMin: 4,
    allergens: ['dairy'],
    pairings: ['Madurai Ghee Roast Dosa', 'Crispy Medhu Vada (2 pcs)'],
    tags: ['drink', 'coffee', 'hot', 'classic', 'beverage', 'breakfast'],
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
    priceInr: 85,
    prepTimeMin: 4,
    allergens: [],
    pairings: ['Chicken Chettinad Masala', 'Karaikudi Mutton Sukka', 'Ambur Mutton Dum Biryani'],
    tags: ['drink', 'cold', 'cooling', 'refreshing', 'beverage', 'spicy-pairing'],
    description: 'Cooling herbal sarsaparilla root cooler with fresh lemon and sabja seeds.',
  },
  {
    id: 'dish-lime-mint-cooler',
    name: 'Fresh Lime Mint Cooler',
    nameTa: 'பிரெஷ் லைம் மின்ட் கூலர்',
    nameMl: 'ഫ്രഷ് ലൈം മിന്റ് കൂളർ',
    category: 'Beverages',
    diet: 'veg',
    spiceLevel: 'mild',
    isChefSpecial: false,
    priceInr: 90,
    prepTimeMin: 4,
    allergens: [],
    pairings: ['Kaima Rice Paneer Biryani', 'Crispy Gobi 65', 'Milagu Paneer Roast'],
    tags: ['drink', 'cold', 'cooling', 'refreshing', 'mint', 'lemon', 'beverage'],
    description: 'Zesty hand-pressed lime muddled with garden mint leaves over crushed ice.',
  },
  {
    id: 'dish-neer-mor',
    name: 'Spiced Buttermilk (Neer Mor)',
    nameTa: 'தாளித்த நீர்மோர்',
    nameMl: 'സംഭാരം (നീർമോർ)',
    category: 'Beverages',
    diet: 'veg',
    spiceLevel: 'mild',
    isChefSpecial: false,
    priceInr: 70,
    prepTimeMin: 3,
    allergens: ['dairy'],
    pairings: ['Dindigul Seeraga Samba Chicken Biryani', 'Steamed Ponni Rice & Ghee Dal Tadka'],
    tags: ['drink', 'cold', 'cooling', 'healthy', 'digestive', 'beverage'],
    description: 'Chilled churned buttermilk tempered with crushed ginger, curry leaves, green chilli, and asafoetida.',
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
  const wantsCombo = /combo|platter|feast/.test(q);
  const pool = wantsCombo
    ? MENU_ITEMS
    : [...MENU_ITEMS.filter((d) => !d.isCombo), ...MENU_ITEMS.filter((d) => d.isCombo)];

  return (
    pool.find((d) => d.id.toLowerCase() === q) ||
    pool.find((d) => d.name.toLowerCase() === q) ||
    pool.find((d) => d.name.toLowerCase().includes(q)) ||
    pool.find((d) => q.includes(d.name.toLowerCase())) ||
    pool.find((d) => d.nameTa.includes(raw) || d.nameMl.includes(raw)) ||
    pool.find((d) => d.tags.some((t) => q.includes(t))) ||
    null
  );
}

export function normalizeTableLabel(input) {
  const raw = String(input || '').trim();
  if (!raw) return 'Table 1';
  if (/^\d+$/.test(raw)) return `Table ${raw}`;
  return raw.slice(0, 32);
}

export async function getMenu({ category, diet, specialsOnly } = {}) {
  let items = MENU_ITEMS;
  if (specialsOnly || String(category || '').trim().toLowerCase() === 'specials') {
    items = items.filter((i) => i.isChefSpecial);
  } else if (category && category.toLowerCase() !== 'all') {
    const c = category.trim().toLowerCase();
    items = items.filter((i) => i.category.toLowerCase().includes(c));
  }
  if (diet && diet.toLowerCase() !== 'any' && diet.toLowerCase() !== 'all') {
    const d = diet.trim().toLowerCase();
    items = items.filter((i) => i.diet === d);
  }
  return { count: items.length, items };
}

function normalizeSpicePref(spicePreference) {
  const raw = String(spicePreference || 'any').trim().toLowerCase();
  if (['less', 'low', 'no spice', 'not spicy', 'light', 'mild'].some((k) => raw.includes(k))) {
    return 'mild';
  }
  if (['hot', 'extra spicy', 'high', 'spicy'].some((k) => raw.includes(k))) {
    return 'spicy';
  }
  if (['medium', 'moderate', 'balanced'].some((k) => raw.includes(k))) {
    return 'medium';
  }
  return 'any';
}

function normalizeAllergenList(rawAllergens = []) {
  const list = Array.isArray(rawAllergens) ? rawAllergens : [rawAllergens];
  const mapped = new Set();
  for (const entry of list) {
    const tokens = String(entry || '')
      .toLowerCase()
      .split(/[,/|]+|\band\b/)
      .map((s) => s.trim())
      .filter(Boolean);
    for (const t of tokens) {
      if (['dairy', 'milk', 'lactose', 'ghee', 'butter', 'paneer', 'cream', 'curd'].some((k) => t.includes(k))) {
        mapped.add('dairy');
      } else if (['nut', 'nuts', 'cashew', 'peanut', 'almond', 'pistachio'].some((k) => t.includes(k))) {
        mapped.add('nuts');
      } else if (['gluten', 'wheat', 'maida', 'flour'].some((k) => t.includes(k))) {
        mapped.add('gluten');
      } else if (['fish', 'seafood', 'anchovy', 'prawn', 'shellfish'].some((k) => t.includes(k))) {
        mapped.add('fish');
      } else if (t.includes('egg')) {
        mapped.add('egg');
      } else {
        mapped.add(t);
      }
    }
  }
  return mapped;
}

function formatRecommendationItem(item, reasons = []) {
  const allergens = Array.isArray(item.allergens) ? item.allergens : [];
  return {
    id: item.id,
    name: item.name,
    nameTa: item.nameTa,
    nameMl: item.nameMl,
    category: item.category,
    diet: item.diet,
    spiceLevel: item.spiceLevel,
    priceInr: item.priceInr,
    prepTimeMin: item.prepTimeMin,
    allergens,
    allergenFree: allergens.length === 0,
    isChefSpecial: Boolean(item.isChefSpecial),
    isCombo: Boolean(item.isCombo),
    comboItems: item.comboItems || undefined,
    pairings: item.pairings,
    description: item.description,
    whyRecommended: reasons.join(' · ') || 'Guest favorite',
  };
}

export async function recommendDishes({
  diet = 'any',
  spicePreference = 'any',
  moodOrCraving = '',
  pairingFor = '',
  avoidAllergens = [],
  groupSize = '',
  specialsOnly = false,
  includeCombos = true,
} = {}) {
  const rawDiet = String(diet || 'any').trim().toLowerCase();
  const cleanDiet =
    rawDiet === 'vegetarian'
      ? 'veg'
      : rawDiet === 'nonveg' || rawDiet === 'non veg'
        ? 'non-veg'
        : rawDiet;
  const cleanSpice = normalizeSpicePref(spicePreference);
  const queryText = `${moodOrCraving} ${pairingFor} ${groupSize}`.toLowerCase();
  const queryWords = queryText.split(/[^a-z0-9]+/).filter((w) => w.length >= 2);
  const wantsCombos = /combo|platter|thali|meal|family|group|couple|share|feast/.test(queryText);
  const wantsSpecials =
    Boolean(specialsOnly) || /special|signature|best|popular|famous|chef/.test(queryText);

  const blockedAllergens = normalizeAllergenList(avoidAllergens);

  const pairingDish = pairingFor ? resolveDish(pairingFor) : null;

  const eligible = MENU_ITEMS.filter((item) => {
    if (cleanDiet !== 'any' && cleanDiet !== 'all' && item.diet !== cleanDiet) return false;
    if (specialsOnly && !item.isChefSpecial) return false;
    if (blockedAllergens.size > 0 && item.allergens.some((a) => blockedAllergens.has(a))) {
      return false;
    }
    return true;
  });

  const scoreItem = (item) => {
    let score = item.isChefSpecial ? 3 : 1;
    const reasons = [];

    if (item.isChefSpecial) reasons.push(wantsSpecials ? "Today's Chef Special" : 'Chef special');
    if (item.isCombo) {
      reasons.push('Complete meal combo');
      if (wantsCombos) score += 5;
    }

    if (cleanSpice !== 'any') {
      if (item.spiceLevel === cleanSpice) {
        score += 3;
        reasons.push(`Matches ${cleanSpice} spice preference`);
      } else if (cleanSpice === 'mild' && item.spiceLevel === 'spicy') {
        score -= 5;
      } else if (cleanSpice === 'spicy' && item.spiceLevel === 'mild') {
        score -= 2;
      }
    }

    if (pairingDish && pairingDish.pairings.includes(item.name)) {
      score += 7;
      reasons.push(`Pairs wonderfully with ${pairingDish.name}`);
    }

    if (wantsSpecials && item.isChefSpecial) {
      score += 3;
    }

    let wordHits = 0;
    for (const w of queryWords) {
      if (
        item.tags.some((t) => t.includes(w)) ||
        item.name.toLowerCase().includes(w) ||
        item.category.toLowerCase().includes(w) ||
        item.description.toLowerCase().includes(w) ||
        (item.comboItems && item.comboItems.some((c) => c.toLowerCase().includes(w)))
      ) {
        score += 2;
        wordHits += 1;
      }
    }
    if (wordHits > 0 && moodOrCraving) {
      reasons.push(`Matches "${String(moodOrCraving).trim()}"`);
    }

    return { item, score, reasons };
  };

  const scored = eligible.map(scoreItem).sort((a, b) => b.score - a.score);
  const top = scored.slice(0, 5).map(({ item, reasons }) => formatRecommendationItem(item, reasons));

  const recommendedCombos = includeCombos
    ? scored
        .filter(({ item }) => item.isCombo)
        .slice(0, 3)
        .map(({ item, reasons }) => formatRecommendationItem(item, reasons))
    : [];

  const chefSpecials = scored
    .filter(({ item }) => item.isChefSpecial && !item.isCombo)
    .slice(0, 4)
    .map(({ item, reasons }) => formatRecommendationItem(item, reasons));

  return {
    count: top.length,
    excludedAllergens: Array.from(blockedAllergens),
    recommendations: top,
    recommendedCombos,
    chefSpecials,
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
