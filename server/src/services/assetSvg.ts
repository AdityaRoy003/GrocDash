/** Generates crisp, cohesive SVG product illustrations with zero external dependencies. */
const CATEGORY_PALETTES: Array<[string[], string, string, string]> = [
  [['milk', 'curd', 'paneer', 'cheese', 'butter', 'ghee', 'yogurt', 'lassi', 'cream', 'buttermilk'], '#EFF6FF', '#DBEAFE', '#1D4ED8'],
  [['apple', 'banana', 'mango', 'orange', 'grape', 'strawberry', 'papaya', 'pomegranate', 'kiwi', 'watermelon', 'guava', 'avocado', 'berries', 'pear'], '#FFF7ED', '#FFEDD5', '#C2410C'],
  [['tomato', 'potato', 'onion', 'carrot', 'spinach', 'broccoli', 'capsicum', 'cucumber', 'cauliflower', 'garlic', 'ginger', 'coriander', 'lemon', 'chilli', 'beans', 'peas', 'beetroot', 'mushroom'], '#ECFDF5', '#D1FAE5', '#047857'],
  [['atta', 'rice', 'dal', 'flour', 'basmati', 'wheat', 'poha', 'sooji', 'besan', 'ragi', 'chana', 'rajma', 'moong', 'toor', 'masoor', 'urad', 'sugar', 'salt', 'jaggery'], '#FEF9E7', '#FDE68A', '#92400E'],
  [['oil', 'olive', 'mustard', 'sunflower', 'turmeric', 'chilli', 'masala', 'cumin', 'pepper', 'coriander-powder', 'cardamom'], '#FFFBEB', '#FEF3C7', '#B45309'],
  [['bread', 'bun', 'roti', 'pav', 'egg', 'oats', 'muesli', 'cornflakes', 'honey', 'jam', 'peanut', 'biscuit', 'rusk', 'croissant'], '#FDF2F8', '#FCE7F3', '#BE185D'],
  [['chips', 'nachos', 'namkeen', 'bhujia', 'popcorn', 'makhana', 'chocolate', 'cookie', 'wafer', 'cake', 'noodle', 'pasta', 'sauce', 'ketchup'], '#FFF1F2', '#FFE4E6', '#BE123C'],
  [['tea', 'chai', 'coffee', 'juice', 'cola', 'soda', 'water', 'coconut', 'energy', 'drink', 'shake', 'syrup'], '#F0FDF4', '#DCFCE7', '#15803D'],
  [['shampoo', 'soap', 'toothpaste', 'face', 'lotion', 'deodorant', 'serum', 'cream', 'hair', 'body', 'brush', 'sanitary', 'razor'], '#F5F3FF', '#EDE9FE', '#6D28D9'],
  [['detergent', 'dishwash', 'cleaner', 'floor', 'toilet', 'tissue', 'foil', 'garbage', 'sponge', 'freshener', 'mosquito'], '#ECFEFF', '#CFFAFE', '#0E7490'],
];

const EMOJI_MAP: Array<[RegExp, string]> = [
  [/milk|buttermilk|lassi/, '🥛'],
  [/curd|yogurt|cream/, '🥣'],
  [/paneer|cheese|butter|tofu/, '🧀'],
  [/ghee/, '🫙'],
  [/egg/, '🥚'],
  [/apple/, '🍎'],
  [/banana/, '🍌'],
  [/mango/, '🥭'],
  [/orange|citrus/, '🍊'],
  [/grape/, '🍇'],
  [/strawberr|berr/, '🍓'],
  [/avocado/, '🥑'],
  [/lemon|lime/, '🍋'],
  [/watermelon/, '🍉'],
  [/kiwi/, '🥝'],
  [/tomato/, '🍅'],
  [/potato/, '🥔'],
  [/onion/, '🧅'],
  [/carrot/, '🥕'],
  [/broccoli/, '🥦'],
  [/cucumber/, '🥒'],
  [/capsicum|pepper/, '🫑'],
  [/chilli/, '🌶️'],
  [/garlic/, '🧄'],
  [/ginger/, '🫚'],
  [/spinach|coriander|mint|methi|leaf/, '🥬'],
  [/mushroom/, '🍄'],
  [/rice|basmati/, '🍚'],
  [/atta|flour|wheat|besan|sooji|poha|ragi/, '🌾'],
  [/dal|moong|toor|masoor|chana|rajma|urad/, '🫘'],
  [/bread|pav|bun|croissant/, '🍞'],
  [/oats|muesli|cornflake/, '🥣'],
  [/honey/, '🍯'],
  [/chocolate|cocoa/, '🍫'],
  [/chips|nachos|bhujia|namkeen|makhana/, '🥨'],
  [/cookie|biscuit|rusk|wafer/, '🍪'],
  [/noodle|pasta/, '🍜'],
  [/coffee/, '☕'],
  [/tea|chai/, '🍵'],
  [/juice|mango-drink|coconut/, '🧃'],
  [/cola|soda|sparkling|drink/, '🥤'],
  [/oil|ghee/, '🫒'],
  [/masala|turmeric|spice|cumin|salt|sugar/, '🧂'],
  [/sauce|ketchup|jam|peanut/, '🫙'],
  [/soap|body|face|lotion|serum|shampoo/, '🧴'],
  [/toothpaste|brush/, '🪥'],
  [/detergent|dishwash|cleaner|floor|toilet/, '🧼'],
  [/tissue|towel|foil|garbage|sponge/, '🧻'],
  [/almond|cashew|walnut|nut|raisin/, '🥜'],
  [/ice|kulfi/, '🍨'],
];

function escapeXml(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function generateProductSvg(slug: string, customLabel?: string): string {
  const lower = slug.toLowerCase();
  let bg1 = '#F4F6F1';
  let bg2 = '#E3F2D3';
  let accent = '#123C2A';
  for (const [keys, c1, c2, acc] of CATEGORY_PALETTES) {
    if (keys.some((k) => lower.includes(k))) {
      bg1 = c1;
      bg2 = c2;
      accent = acc;
      break;
    }
  }
  let emoji = '🛍️';
  for (const [re, em] of EMOJI_MAP) {
    if (re.test(lower)) {
      emoji = em;
      break;
    }
  }
  const rawLabel = (customLabel || slug.replace(/-/g, ' ')).slice(0, 26);
  const label = rawLabel
    .split(' ')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
  const id = lower.replace(/[^a-z0-9]/g, '').slice(0, 12) || 'gd';

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400">
  <defs>
    <linearGradient id="g-${id}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${bg1}"/>
      <stop offset="100%" stop-color="${bg2}"/>
    </linearGradient>
    <radialGradient id="s-${id}" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${accent}" stop-opacity="0.14"/>
      <stop offset="100%" stop-color="${accent}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="400" height="400" rx="36" fill="url(#g-${id})"/>
  <circle cx="330" cy="70" r="68" fill="${accent}" fill-opacity="0.06"/>
  <circle cx="70" cy="340" r="85" fill="${accent}" fill-opacity="0.05"/>
  <ellipse cx="200" cy="278" rx="92" ry="22" fill="url(#s-${id})"/>
  <rect x="116" y="88" width="168" height="168" rx="48" fill="#FFFFFF" fill-opacity="0.65"/>
  <text x="200" y="206" text-anchor="middle" font-size="118" font-family="Segoe UI Emoji, Apple Color Emoji, Noto Color Emoji, sans-serif">${emoji}</text>
  <rect x="34" y="318" width="332" height="44" rx="22" fill="#FFFFFF" fill-opacity="0.88"/>
  <text x="200" y="346" text-anchor="middle" font-family="Manrope, Inter, system-ui, sans-serif" font-size="17" font-weight="700" fill="#123C2A">${escapeXml(label)}</text>
</svg>`;
}
