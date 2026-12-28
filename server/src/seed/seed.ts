import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { connectDB, disconnectDB } from '../config/db.js';
import {
  User,
  Address,
  Store,
  StoreEmployee,
  DeliveryZone,
  Category,
  Brand,
  Product,
  Inventory,
  InventoryBatch,
  Coupon,
  Order,
  Payment,
  Review,
  Recipe,
  Wallet,
  WalletTransaction,
  Notification,
  PlatformConfig,
  AuditLog,
  Delivery,
} from '../models/index.js';
import { slugify } from '../utils/helpers.js';

// Never hardcode credentials in source control; set SEED_DEMO_PASSWORD in local server/.env or let seed generate a random password.
const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD || `GD-${crypto.randomBytes(9).toString('base64url')}`;

const CATEGORIES = [
  { name: 'Fruits & Vegetables', slug: 'fruits-vegetables', icon: '🥬', color: '#E3F5E1', sortOrder: 1 },
  { name: 'Dairy, Bread & Eggs', slug: 'dairy-bread-eggs', icon: '🥛', color: '#E6F0FF', sortOrder: 2 },
  { name: 'Atta, Rice & Dal', slug: 'atta-rice-dal', icon: '🌾', color: '#FEF5DC', sortOrder: 3 },
  { name: 'Oils, Ghee & Masala', slug: 'oils-ghee-masala', icon: '🫒', color: '#FFF0D6', sortOrder: 4 },
  { name: 'Breakfast & Instant', slug: 'breakfast-instant', icon: '🥣', color: '#FCE7F3', sortOrder: 5 },
  { name: 'Snacks & Munchies', slug: 'snacks-munchies', icon: '🥨', color: '#FFE8E6', sortOrder: 6 },
  { name: 'Beverages & Juices', slug: 'beverages-juices', icon: '🧃', color: '#E1F7E8', sortOrder: 7 },
  { name: 'Tea, Coffee & Health', slug: 'tea-coffee-health', icon: '☕', color: '#F3ECE4', sortOrder: 8 },
  { name: 'Chocolates & Sweets', slug: 'chocolates-sweets', icon: '🍫', color: '#F5E6EC', sortOrder: 9 },
  { name: 'Bakery & Biscuits', slug: 'bakery-biscuits', icon: '🍪', color: '#FFF3E0', sortOrder: 10 },
  { name: 'Dry Fruits & Nuts', slug: 'dry-fruits-nuts', icon: '🥜', color: '#EFEBE9', sortOrder: 11 },
  { name: 'Personal Care', slug: 'personal-care', icon: '🧴', color: '#EFE8FF', sortOrder: 12 },
  { name: 'Cleaning & Laundry', slug: 'cleaning-laundry', icon: '🧼', color: '#E0F7FA', sortOrder: 13 },
  { name: 'Household Essentials', slug: 'household-essentials', icon: '🧻', color: '#ECEFF1', sortOrder: 14 },
];

const BRAND_NAMES = [
  'GrocDash Fresh',
  'Amul',
  'Aashirvaad',
  'Tata Sampann',
  'Fortune',
  'Mother Dairy',
  'Harvest Gold',
  'Britannia',
  'Nestle',
  'MTR',
  'MDH',
  'Haldiram',
  'Lays',
  'Paper Boat',
  'Bru',
  'Tata Tea',
  'Quaker',
  'Epigamia',
  'Pintola',
  'Organic India',
  'Surf Excel',
  'Vim',
  'Dove',
  'Colgate',
  'Harpic',
];

// [name, categorySlug, brand, unitLabel, mrpRs, sellRs, tags, extras]
type ProductSeed = [
  string,
  string,
  string,
  string,
  number,
  number,
  string[],
  { featured?: boolean; trending?: boolean; bestseller?: boolean; has3D?: boolean; model?: any; repl?: number; dietary?: string[]; desc?: string; tax?: number }?
];

const PRODUCTS: ProductSeed[] = [
  // Fruits & Vegetables (16)
  ['Fresh Shimla Apples', 'fruits-vegetables', 'GrocDash Fresh', '4 pcs (500 g)', 140, 118, ['fruit', 'apple', 'fresh', 'daily-essential'], { bestseller: true, has3D: true, model: 'apple', repl: 7, dietary: ['veg', 'vegan'] }],
  ['Robusta Bananas', 'fruits-vegetables', 'GrocDash Fresh', '6 pcs (~750 g)', 58, 44, ['fruit', 'banana', 'breakfast', 'daily-essential'], { bestseller: true, trending: true, repl: 4, dietary: ['veg', 'vegan'] }],
  ['Imported Hass Avocado', 'fruits-vegetables', 'GrocDash Fresh', '1 pc (180 g)', 160, 129, ['fruit', 'avocado', 'healthy', 'trending'], { featured: true, trending: true, has3D: true, model: 'avocado', repl: 7, dietary: ['veg', 'vegan', 'keto'] }],
  ['Alphonso Mangoes', 'fruits-vegetables', 'GrocDash Fresh', '2 pcs (~500 g)', 290, 249, ['fruit', 'mango', 'seasonal'], { featured: true, repl: 7, dietary: ['veg', 'vegan'] }],
  ['Nagpur Oranges', 'fruits-vegetables', 'GrocDash Fresh', '1 kg', 120, 96, ['fruit', 'orange', 'vitamin-c'], { repl: 7, dietary: ['veg', 'vegan'] }],
  ['Fresh Pomegranate', 'fruits-vegetables', 'GrocDash Fresh', '2 pcs (~450 g)', 145, 119, ['fruit', 'pomegranate', 'healthy'], { repl: 7, dietary: ['veg', 'vegan'] }],
  ['Hybrid Tomatoes', 'fruits-vegetables', 'GrocDash Fresh', '1 kg', 48, 36, ['vegetable', 'tomato', 'daily-essential'], { bestseller: true, repl: 4, dietary: ['veg', 'vegan'] }],
  ['Agra Potatoes', 'fruits-vegetables', 'GrocDash Fresh', '1 kg', 42, 32, ['vegetable', 'potato', 'daily-essential'], { bestseller: true, repl: 7, dietary: ['veg', 'vegan'] }],
  ['Red Onions', 'fruits-vegetables', 'GrocDash Fresh', '1 kg', 54, 42, ['vegetable', 'onion', 'daily-essential'], { bestseller: true, repl: 7, dietary: ['veg', 'vegan'] }],
  ['Fresh Palak (Spinach)', 'fruits-vegetables', 'GrocDash Fresh', '250 g bunch', 35, 25, ['vegetable', 'spinach', 'leafy', 'healthy'], { repl: 3, dietary: ['veg', 'vegan'] }],
  ['Ooty Carrots', 'fruits-vegetables', 'GrocDash Fresh', '500 g', 48, 38, ['vegetable', 'carrot', 'healthy'], { repl: 6, dietary: ['veg', 'vegan'] }],
  ['Green Broccoli', 'fruits-vegetables', 'GrocDash Fresh', '250 g', 75, 59, ['vegetable', 'broccoli', 'healthy', 'trending'], { trending: true, repl: 5, dietary: ['veg', 'vegan', 'keto'] }],
  ['Fresh Coriander Bunch', 'fruits-vegetables', 'GrocDash Fresh', '100 g', 20, 14, ['vegetable', 'coriander', 'herb'], { repl: 3, dietary: ['veg', 'vegan'] }],
  ['Green Capsicum', 'fruits-vegetables', 'GrocDash Fresh', '500 g', 55, 44, ['vegetable', 'capsicum', 'pepper'], { repl: 5, dietary: ['veg', 'vegan'] }],
  ['Fresh Ginger', 'fruits-vegetables', 'GrocDash Fresh', '250 g', 65, 52, ['vegetable', 'ginger', 'chai'], { repl: 10, dietary: ['veg', 'vegan'] }],
  ['Desi Garlic', 'fruits-vegetables', 'GrocDash Fresh', '250 g', 78, 64, ['vegetable', 'garlic', 'daily-essential'], { repl: 14, dietary: ['veg', 'vegan'] }],
  ['Farm Fresh Lemons', 'fruits-vegetables', 'GrocDash Fresh', '6 pcs', 36, 28, ['vegetable', 'lemon', 'daily-essential'], { repl: 7, dietary: ['veg', 'vegan'] }],
  ['Button Mushrooms', 'fruits-vegetables', 'GrocDash Fresh', '200 g pack', 68, 55, ['vegetable', 'mushroom', 'protein'], { repl: 4, dietary: ['veg', 'vegan'] }],

  // Dairy, Bread & Eggs (12)
  ['Amul Taaza Toned Milk', 'dairy-bread-eggs', 'Amul', '1 L Tetra', 76, 72, ['milk', 'dairy', 'daily-essential', 'breakfast'], { bestseller: true, featured: true, has3D: true, model: 'milk', repl: 2, dietary: ['veg'] }],
  ['Amul Gold Full Cream Milk', 'dairy-bread-eggs', 'Amul', '500 ml', 35, 34, ['milk', 'dairy', 'daily-essential'], { bestseller: true, repl: 2, dietary: ['veg'] }],
  ['Mother Dairy Classic Curd', 'dairy-bread-eggs', 'Mother Dairy', '400 g cup', 45, 40, ['curd', 'dairy', 'daily-essential'], { bestseller: true, repl: 3, dietary: ['veg'] }],
  ['Epigamia Greek Yogurt', 'dairy-bread-eggs', 'Epigamia', '400 g', 190, 159, ['yogurt', 'curd', 'protein', 'breakfast', 'healthy'], { trending: true, repl: 5, dietary: ['veg', 'high-protein'] }],
  ['Amul Fresh Malai Paneer', 'dairy-bread-eggs', 'Amul', '200 g', 95, 88, ['paneer', 'dairy', 'protein', 'daily-essential'], { bestseller: true, repl: 5, dietary: ['veg', 'high-protein'] }],
  ['Amul Pasteurised Butter', 'dairy-bread-eggs', 'Amul', '100 g', 60, 58, ['butter', 'dairy', 'breakfast'], { bestseller: true, repl: 10, dietary: ['veg'] }],
  ['Amul Cheese Slices', 'dairy-bread-eggs', 'Amul', '200 g (10 slices)', 145, 132, ['cheese', 'dairy', 'snack'], { repl: 14, dietary: ['veg'] }],
  ['Harvest Gold Brown Bread', 'dairy-bread-eggs', 'Harvest Gold', '400 g', 55, 49, ['bread', 'breakfast', 'daily-essential'], { bestseller: true, repl: 4, dietary: ['veg'] }],
  ['Britannia Milk Bread', 'dairy-bread-eggs', 'Britannia', '400 g', 50, 45, ['bread', 'breakfast'], { repl: 4, dietary: ['veg'] }],
  ['Farm Fresh White Eggs', 'dairy-bread-eggs', 'GrocDash Fresh', '6 pcs', 60, 51, ['egg', 'eggs', 'protein', 'breakfast', 'daily-essential'], { bestseller: true, repl: 6, dietary: ['eggetarian', 'high-protein'] }],
  ['Free Range Brown Eggs', 'dairy-bread-eggs', 'GrocDash Fresh', '12 pcs', 165, 139, ['egg', 'eggs', 'protein', 'healthy'], { trending: true, repl: 7, dietary: ['eggetarian', 'high-protein'] }],
  ['Amul Masti Spiced Buttermilk', 'dairy-bread-eggs', 'Amul', '200 ml', 18, 16, ['buttermilk', 'dairy', 'drink'], { repl: 4, dietary: ['veg'] }],

  // Atta, Rice & Dal (12)
  ['Aashirvaad Shudh Chakki Atta', 'atta-rice-dal', 'Aashirvaad', '5 kg', 285, 249, ['atta', 'flour', 'wheat', 'staple', 'daily-essential'], { bestseller: true, featured: true, repl: 25, dietary: ['veg', 'vegan'] }],
  ['Aashirvaad Multigrain Atta', 'atta-rice-dal', 'Aashirvaad', '5 kg', 360, 319, ['atta', 'multigrain', 'healthy', 'staple'], { trending: true, repl: 25, dietary: ['veg', 'vegan'] }],
  ['Fortune Everyday Basmati Rice', 'atta-rice-dal', 'Fortune', '5 kg', 540, 469, ['rice', 'basmati', 'staple', 'daily-essential'], { bestseller: true, repl: 30, dietary: ['veg', 'vegan', 'gluten-free'] }],
  ['Tata Sampann Toor Dal', 'atta-rice-dal', 'Tata Sampann', '1 kg', 195, 168, ['dal', 'toor', 'protein', 'staple', 'daily-essential'], { bestseller: true, repl: 20, dietary: ['veg', 'vegan', 'gluten-free'] }],
  ['Tata Sampann Yellow Moong Dal', 'atta-rice-dal', 'Tata Sampann', '1 kg', 180, 154, ['dal', 'moong', 'protein', 'staple'], { repl: 20, dietary: ['veg', 'vegan', 'gluten-free'] }],
  ['Tata Sampann Chana Dal', 'atta-rice-dal', 'Tata Sampann', '1 kg', 135, 115, ['dal', 'chana', 'staple'], { repl: 25, dietary: ['veg', 'vegan'] }],
  ['Organic Rajma Chitra', 'atta-rice-dal', 'Organic India', '500 g', 120, 99, ['rajma', 'dal', 'protein', 'organic'], { repl: 20, dietary: ['veg', 'vegan', 'gluten-free'] }],
  ['Kabuli Chana', 'atta-rice-dal', 'Tata Sampann', '500 g', 110, 92, ['chana', 'dal', 'protein'], { repl: 20, dietary: ['veg', 'vegan'] }],
  ['Fortune Thick Poha', 'atta-rice-dal', 'Fortune', '500 g', 48, 39, ['poha', 'breakfast', 'staple'], { repl: 14, dietary: ['veg', 'vegan'] }],
  ['Sooji / Rava', 'atta-rice-dal', 'Fortune', '500 g', 42, 35, ['sooji', 'rava', 'staple'], { repl: 20, dietary: ['veg', 'vegan'] }],
  ['Tata Sampann Besan', 'atta-rice-dal', 'Tata Sampann', '500 g', 78, 66, ['besan', 'flour', 'staple'], { repl: 20, dietary: ['veg', 'vegan', 'gluten-free'] }],
  ['Crystal Iodised Salt', 'atta-rice-dal', 'Tata Sampann', '1 kg', 30, 27, ['salt', 'staple', 'daily-essential'], { repl: 45, dietary: ['veg', 'vegan'] }],

  // Oils, Ghee & Masala (10)
  ['Fortune Sunlite Sunflower Oil', 'oils-ghee-masala', 'Fortune', '1 L pouch', 165, 139, ['oil', 'sunflower', 'cooking', 'staple'], { bestseller: true, repl: 20, dietary: ['veg', 'vegan'] }],
  ['Fortune Kachi Ghani Mustard Oil', 'oils-ghee-masala', 'Fortune', '1 L bottle', 190, 162, ['oil', 'mustard', 'cooking'], { repl: 25, dietary: ['veg', 'vegan'] }],
  ['Amul Pure Cow Ghee', 'oils-ghee-masala', 'Amul', '500 ml jar', 355, 329, ['ghee', 'dairy', 'cooking', 'staple'], { bestseller: true, repl: 30, dietary: ['veg'] }],
  ['Tata Sampann Turmeric Powder', 'oils-ghee-masala', 'Tata Sampann', '200 g', 78, 66, ['turmeric', 'masala', 'spice'], { repl: 40, dietary: ['veg', 'vegan'] }],
  ['Tata Sampann Red Chilli Powder', 'oils-ghee-masala', 'Tata Sampann', '200 g', 110, 94, ['chilli', 'masala', 'spice'], { repl: 40, dietary: ['veg', 'vegan'] }],
  ['MDH Garam Masala', 'oils-ghee-masala', 'MDH', '100 g', 96, 84, ['masala', 'garam-masala', 'spice'], { repl: 45, dietary: ['veg', 'vegan'] }],
  ['MDH Kitchen King Masala', 'oils-ghee-masala', 'MDH', '100 g', 92, 79, ['masala', 'spice', 'curry'], { repl: 45, dietary: ['veg', 'vegan'] }],
  ['Cumin Seeds (Jeera)', 'oils-ghee-masala', 'Tata Sampann', '100 g', 95, 79, ['cumin', 'jeera', 'spice'], { repl: 45, dietary: ['veg', 'vegan'] }],
  ['Whole Coriander Seeds', 'oils-ghee-masala', 'Tata Sampann', '200 g', 68, 56, ['coriander', 'spice'], { repl: 45, dietary: ['veg', 'vegan'] }],
  ['Organic Raw Sugar', 'oils-ghee-masala', 'Organic India', '1 kg', 120, 99, ['sugar', 'staple', 'daily-essential'], { repl: 30, dietary: ['veg', 'vegan'] }],

  // Breakfast & Instant (8)
  ['Quaker Rolled Oats', 'breakfast-instant', 'Quaker', '1 kg', 210, 174, ['oats', 'breakfast', 'healthy', 'fiber'], { bestseller: true, trending: true, repl: 20, dietary: ['veg', 'vegan'] }],
  ['Pintola Crunchy Peanut Butter', 'breakfast-instant', 'Pintola', '350 g', 185, 149, ['peanut', 'butter', 'protein', 'breakfast', 'healthy'], { trending: true, repl: 21, dietary: ['veg', 'vegan', 'high-protein'] }],
  ['Organic Wildflower Honey', 'breakfast-instant', 'Organic India', '250 g', 235, 198, ['honey', 'breakfast', 'healthy'], { repl: 30, dietary: ['veg'] }],
  ['Nestle Maggi 2-Min Noodles', 'breakfast-instant', 'Nestle', '4-pack (280 g)', 60, 56, ['noodles', 'instant', 'snack'], { bestseller: true, repl: 10, dietary: ['veg'], tax: 12 }],
  ['MTR Rava Idli Mix', 'breakfast-instant', 'MTR', '500 g', 135, 112, ['idli', 'breakfast', 'instant'], { repl: 14, dietary: ['veg'], tax: 5 }],
  ['MTR Masala Dosa Mix', 'breakfast-instant', 'MTR', '500 g', 145, 122, ['dosa', 'breakfast', 'instant'], { repl: 14, dietary: ['veg'], tax: 5 }],
  ['Berry Crunch Muesli', 'breakfast-instant', 'Quaker', '500 g', 340, 279, ['muesli', 'breakfast', 'healthy'], { repl: 20, dietary: ['veg'], tax: 12 }],
  ['Tomato Ketchup Classic', 'breakfast-instant', 'Nestle', '500 g', 130, 108, ['ketchup', 'sauce', 'condiment'], { repl: 30, dietary: ['veg'], tax: 12 }],

  // Snacks & Munchies (9)
  ['Lays Classic Salted Chips', 'snacks-munchies', 'Lays', '90 g', 50, 44, ['chips', 'snack', 'party'], { bestseller: true, has3D: true, model: 'chips', repl: 7, dietary: ['veg'], tax: 12 }],
  ['Lays Magic Masala Chips', 'snacks-munchies', 'Lays', '90 g', 50, 44, ['chips', 'snack', 'spicy', 'party'], { trending: true, repl: 7, dietary: ['veg'], tax: 12 }],
  ['Haldiram Aloo Bhujia', 'snacks-munchies', 'Haldiram', '400 g', 110, 96, ['namkeen', 'bhujia', 'snack', 'chai'], { bestseller: true, repl: 14, dietary: ['veg'], tax: 12 }],
  ['Haldiram Moong Dal Snack', 'snacks-munchies', 'Haldiram', '200 g', 62, 54, ['namkeen', 'snack', 'dal'], { repl: 14, dietary: ['veg'], tax: 12 }],
  ['Peri Peri Roasted Makhana', 'snacks-munchies', 'GrocDash Fresh', '90 g', 160, 129, ['makhana', 'healthy', 'snack', 'trending'], { trending: true, repl: 10, dietary: ['veg', 'gluten-free'], tax: 12 }],
  ['Salted Classic Popcorn', 'snacks-munchies', 'Haldiram', '100 g', 45, 38, ['popcorn', 'movie', 'snack'], { repl: 14, dietary: ['veg'], tax: 12 }],
  ['Nachos Cheese Crunch', 'snacks-munchies', 'Lays', '150 g', 95, 79, ['nachos', 'party', 'snack'], { repl: 14, dietary: ['veg'], tax: 12 }],
  ['Haldiram Khatta Meetha', 'snacks-munchies', 'Haldiram', '400 g', 105, 89, ['namkeen', 'snack'], { repl: 14, dietary: ['veg'], tax: 12 }],
  ['Baked Ragi Chips', 'snacks-munchies', 'GrocDash Fresh', '100 g', 90, 74, ['chips', 'healthy', 'snack'], { repl: 10, dietary: ['veg'], tax: 12 }],

  // Beverages & Juices (8)
  ['Paper Boat Aamras Mango Juice', 'beverages-juices', 'Paper Boat', '1 L Tetra', 140, 118, ['juice', 'mango', 'beverage', 'drink'], { featured: true, has3D: true, model: 'juice', repl: 10, dietary: ['veg', 'vegan'], tax: 12 }],
  ['Paper Boat Alphonso Aam', 'beverages-juices', 'Paper Boat', '250 ml', 35, 29, ['juice', 'mango', 'drink'], { repl: 7, dietary: ['veg', 'vegan'], tax: 12 }],
  ['Fresh Tender Coconut Water', 'beverages-juices', 'Paper Boat', '1 L', 135, 114, ['coconut', 'water', 'healthy', 'drink'], { trending: true, repl: 7, dietary: ['veg', 'vegan'], tax: 12 }],
  ['Cold Pressed Orange Juice', 'beverages-juices', 'GrocDash Fresh', '500 ml', 125, 99, ['juice', 'orange', 'healthy', 'breakfast'], { repl: 5, dietary: ['veg', 'vegan'], tax: 12 }],
  ['Sparkling Lime Soda', 'beverages-juices', 'Paper Boat', '600 ml', 45, 38, ['soda', 'cola', 'party', 'drink'], { repl: 10, dietary: ['veg', 'vegan'], tax: 12 }],
  ['Classic Cold Coffee Can', 'beverages-juices', 'Nestle', '240 ml', 65, 55, ['coffee', 'cold-coffee', 'drink', 'trending'], { trending: true, repl: 7, dietary: ['veg'], tax: 12 }],
  ['Jaljeera Refresh Drink', 'beverages-juices', 'Paper Boat', '250 ml', 35, 28, ['drink', 'beverage', 'refresh'], { repl: 10, dietary: ['veg', 'vegan'], tax: 12 }],
  ['Pomegranate Delight Juice', 'beverages-juices', 'Paper Boat', '1 L', 150, 126, ['juice', 'pomegranate', 'drink'], { repl: 10, dietary: ['veg', 'vegan'], tax: 12 }],

  // Tea, Coffee & Health (6)
  ['Tata Tea Gold Assam Leaf', 'tea-coffee-health', 'Tata Tea', '500 g', 310, 269, ['tea', 'chai', 'daily-essential', 'beverage'], { bestseller: true, repl: 30, dietary: ['veg', 'vegan'], tax: 5 }],
  ['Bru Gold Instant Coffee', 'tea-coffee-health', 'Bru', '100 g jar', 265, 229, ['coffee', 'breakfast', 'beverage'], { featured: true, has3D: true, model: 'coffee', repl: 30, dietary: ['veg', 'vegan'], tax: 18 }],
  ['Organic India Tulsi Green Tea', 'tea-coffee-health', 'Organic India', '25 tea bags', 195, 164, ['tea', 'green-tea', 'healthy', 'organic'], { trending: true, repl: 25, dietary: ['veg', 'vegan'], tax: 5 }],
  ['Darjeeling First Flush Tea', 'tea-coffee-health', 'Tata Tea', '250 g', 280, 238, ['tea', 'chai', 'premium'], { repl: 30, dietary: ['veg', 'vegan'], tax: 5 }],
  ['South Indian Filter Coffee', 'tea-coffee-health', 'Bru', '200 g', 155, 132, ['coffee', 'filter', 'beverage'], { repl: 25, dietary: ['veg', 'vegan'], tax: 5 }],
  ['Masala Chai Spice Blend', 'tea-coffee-health', 'Organic India', '100 g', 160, 134, ['chai', 'tea', 'masala'], { repl: 35, dietary: ['veg', 'vegan'], tax: 5 }],

  // Chocolates & Sweets (6)
  ['Dark Chocolate 70% Bar', 'chocolates-sweets', 'Amul', '150 g', 150, 129, ['chocolate', 'dark', 'sweet'], { trending: true, repl: 14, dietary: ['veg'], tax: 18 }],
  ['Nestle KitKat Share Pack', 'chocolates-sweets', 'Nestle', '128 g', 95, 82, ['chocolate', 'wafer', 'snack'], { repl: 14, dietary: ['veg'], tax: 18 }],
  ['Amul Milk Chocolate Bar', 'chocolates-sweets', 'Amul', '150 g', 120, 108, ['chocolate', 'sweet'], { repl: 14, dietary: ['veg'], tax: 18 }],
  ['Haldiram Gulab Jamun Tin', 'chocolates-sweets', 'Haldiram', '500 g', 145, 124, ['sweet', 'dessert', 'festive'], { repl: 30, dietary: ['veg'], tax: 12 }],
  ['Haldiram Soan Papdi Box', 'chocolates-sweets', 'Haldiram', '250 g', 90, 76, ['sweet', 'festive'], { repl: 30, dietary: ['veg'], tax: 12 }],
  ['Cocoa Rich Drinking Chocolate', 'chocolates-sweets', 'Nestle', '200 g', 180, 154, ['chocolate', 'cocoa', 'drink'], { repl: 30, dietary: ['veg'], tax: 18 }],

  // Bakery & Biscuits (6)
  ['Britannia Good Day Butter', 'bakery-biscuits', 'Britannia', '200 g', 45, 38, ['biscuit', 'cookie', 'chai', 'snack'], { bestseller: true, repl: 10, dietary: ['veg'], tax: 18 }],
  ['Britannia Marie Gold', 'bakery-biscuits', 'Britannia', '250 g', 40, 35, ['biscuit', 'chai', 'daily-essential'], { repl: 10, dietary: ['veg'], tax: 18 }],
  ['Britannia Digestive High Fibre', 'bakery-biscuits', 'Britannia', '400 g', 95, 79, ['biscuit', 'healthy', 'fiber'], { repl: 14, dietary: ['veg'], tax: 18 }],
  ['Harvest Gold Burger Buns', 'bakery-biscuits', 'Harvest Gold', '4 pcs', 45, 39, ['bun', 'bread', 'bakery'], { repl: 5, dietary: ['veg'], tax: 5 }],
  ['Crisp Elaichi Rusk', 'bakery-biscuits', 'Britannia', '273 g', 55, 48, ['rusk', 'chai', 'breakfast'], { repl: 14, dietary: ['veg'], tax: 18 }],
  ['Butter Croissant Pack', 'bakery-biscuits', 'Britannia', '2 pcs', 80, 68, ['croissant', 'bakery', 'breakfast'], { repl: 5, dietary: ['veg'], tax: 18 }],

  // Dry Fruits & Nuts (5)
  ['California Raw Almonds', 'dry-fruits-nuts', 'GrocDash Fresh', '250 g', 275, 229, ['almond', 'nuts', 'healthy', 'breakfast'], { bestseller: true, repl: 25, dietary: ['veg', 'vegan', 'gluten-free'], tax: 5 }],
  ['Whole W320 Cashews', 'dry-fruits-nuts', 'GrocDash Fresh', '250 g', 295, 249, ['cashew', 'nuts', 'healthy'], { repl: 25, dietary: ['veg', 'vegan', 'gluten-free'], tax: 5 }],
  ['Kashmir Walnuts Kernels', 'dry-fruits-nuts', 'GrocDash Fresh', '200 g', 310, 259, ['walnut', 'nuts', 'healthy'], { repl: 30, dietary: ['veg', 'vegan'], tax: 5 }],
  ['Green Seedless Raisins', 'dry-fruits-nuts', 'GrocDash Fresh', '250 g', 110, 89, ['raisin', 'nuts', 'sweet'], { repl: 30, dietary: ['veg', 'vegan'], tax: 5 }],
  ['Roasted Salted Pistachios', 'dry-fruits-nuts', 'GrocDash Fresh', '200 g', 340, 289, ['nuts', 'snack', 'party'], { repl: 20, dietary: ['veg', 'vegan'], tax: 5 }],

  // Personal Care (6)
  ['Dove Cream Beauty Soap', 'personal-care', 'Dove', '3 x 100 g', 195, 169, ['soap', 'bath', 'daily-essential'], { bestseller: true, repl: 30, tax: 18 }],
  ['Dove Intense Repair Shampoo', 'personal-care', 'Dove', '340 ml', 350, 294, ['shampoo', 'hair', 'personal-care'], { repl: 45, tax: 18 }],
  ['Colgate Strong Teeth Paste', 'personal-care', 'Colgate', '200 g', 135, 114, ['toothpaste', 'oral', 'daily-essential'], { bestseller: true, repl: 30, tax: 18 }],
  ['Colgate Soft Toothbrush Pack', 'personal-care', 'Colgate', '4 pcs', 120, 99, ['brush', 'toothbrush', 'oral'], { repl: 60, tax: 18 }],
  ['Dove Deep Moisture Body Wash', 'personal-care', 'Dove', '250 ml', 240, 199, ['body', 'wash', 'personal-care'], { repl: 35, tax: 18 }],
  ['Gentle Aloe Face Wash', 'personal-care', 'Dove', '100 ml', 180, 149, ['face', 'wash', 'skincare'], { repl: 35, tax: 18 }],

  // Cleaning & Laundry (5)
  ['Surf Excel Matic Front Load', 'cleaning-laundry', 'Surf Excel', '1 kg', 270, 234, ['detergent', 'laundry', 'cleaning', 'daily-essential'], { bestseller: true, repl: 30, tax: 18 }],
  ['Surf Excel Quick Wash Bar', 'cleaning-laundry', 'Surf Excel', '250 g', 42, 36, ['detergent', 'soap', 'laundry'], { repl: 20, tax: 18 }],
  ['Vim Lemon Dishwash Gel', 'cleaning-laundry', 'Vim', '500 ml', 125, 106, ['dishwash', 'cleaning', 'kitchen', 'daily-essential'], { bestseller: true, repl: 25, tax: 18 }],
  ['Harpic Power Plus Cleaner', 'cleaning-laundry', 'Harpic', '500 ml', 110, 94, ['toilet', 'cleaner', 'cleaning'], { repl: 30, tax: 18 }],
  ['Citrus Floor Cleaner Liquid', 'cleaning-laundry', 'Harpic', '1 L', 195, 159, ['floor', 'cleaner', 'cleaning'], { repl: 30, tax: 18 }],

  // Household Essentials (5)
  ['Soft Facial Tissue Box', 'household-essentials', 'GrocDash Fresh', '200 pulls', 95, 76, ['tissue', 'household', 'daily-essential'], { repl: 25, tax: 12 }],
  ['Kitchen Roll Paper Towels', 'household-essentials', 'GrocDash Fresh', '2 rolls', 120, 98, ['tissue', 'towel', 'kitchen'], { repl: 25, tax: 12 }],
  ['Aluminium Foil Food Wrap', 'household-essentials', 'GrocDash Fresh', '9 metres', 135, 109, ['foil', 'kitchen', 'household'], { repl: 35, tax: 18 }],
  ['Biodegradable Garbage Bags', 'household-essentials', 'GrocDash Fresh', '30 bags (M)', 99, 79, ['garbage', 'bags', 'household'], { repl: 25, tax: 18 }],
  ['Scrub Sponge Dish Pack', 'household-essentials', 'Vim', '3 pcs', 65, 52, ['sponge', 'kitchen', 'cleaning'], { repl: 30, tax: 18 }],
];

const RECIPES = [
  {
    title: 'Aloo Tamatar Sabzi',
    slug: 'aloo-tamatar-sabzi',
    description: 'Comforting North Indian homestyle potato and tomato curry ready in 25 minutes.',
    cuisine: 'North Indian',
    prepTimeMinutes: 25,
    servings: 4,
    difficulty: 'Easy',
    dietaryTag: 'Vegetarian',
    image: '/api/v1/assets/product/tomato-potato-curry.svg?label=Aloo+Tamatar',
    ingredients: [
      { name: 'Agra Potatoes', keyword: 'potato', quantityLabel: '500 g', required: true },
      { name: 'Hybrid Tomatoes', keyword: 'tomato', quantityLabel: '400 g', required: true },
      { name: 'Red Onions', keyword: 'onion', quantityLabel: '2 medium', required: true },
      { name: 'Fresh Ginger', keyword: 'ginger', quantityLabel: '1 inch piece', required: false },
      { name: 'Turmeric Powder', keyword: 'turmeric', quantityLabel: '1 tsp', required: true },
      { name: 'Red Chilli Powder', keyword: 'chilli', quantityLabel: '1 tsp', required: true },
      { name: 'Fresh Coriander', keyword: 'coriander', quantityLabel: '1 small bunch', required: false },
    ],
    steps: [
      'Boil or cube potatoes and chop tomatoes and onions finely.',
      'Heat oil, crackle cumin seeds, sauté onion and ginger till golden.',
      'Add turmeric, chilli powder and tomatoes; cook until soft.',
      'Add potatoes, water and salt; simmer 10 minutes and garnish with coriander.',
    ],
  },
  {
    title: 'Paneer Butter Masala',
    slug: 'paneer-butter-masala',
    description: 'Rich, creamy restaurant-style paneer curry with fresh tomatoes, butter and garam masala.',
    cuisine: 'North Indian',
    prepTimeMinutes: 30,
    servings: 4,
    difficulty: 'Medium',
    dietaryTag: 'Vegetarian',
    image: '/api/v1/assets/product/paneer-butter-masala.svg?label=Paneer+Masala',
    ingredients: [
      { name: 'Malai Paneer', keyword: 'paneer', quantityLabel: '200 g', required: true },
      { name: 'Tomatoes', keyword: 'tomato', quantityLabel: '4 medium', required: true },
      { name: 'Butter', keyword: 'butter', quantityLabel: '2 tbsp', required: true },
      { name: 'Cashews', keyword: 'cashew', quantityLabel: '12 pcs', required: false },
      { name: 'Garam Masala', keyword: 'garam-masala', quantityLabel: '1 tsp', required: true },
      { name: 'Onions', keyword: 'onion', quantityLabel: '2 medium', required: true },
    ],
    steps: [
      'Sauté onions, tomatoes and cashews in butter; blend into a smooth gravy.',
      'Simmer gravy with spices and a splash of water for 8 minutes.',
      'Fold in soft paneer cubes, finish with butter and serve warm.',
    ],
  },
  {
    title: 'High-Protein Morning Oats Bowl',
    slug: 'protein-morning-oats-bowl',
    description: 'Creamy rolled oats topped with banana, peanut butter, honey and crunchy almonds.',
    cuisine: 'Healthy Breakfast',
    prepTimeMinutes: 10,
    servings: 2,
    difficulty: 'Easy',
    dietaryTag: 'High-Protein',
    image: '/api/v1/assets/product/oats-breakfast-bowl.svg?label=Oats+Bowl',
    ingredients: [
      { name: 'Rolled Oats', keyword: 'oats', quantityLabel: '100 g', required: true },
      { name: 'Toned Milk', keyword: 'milk', quantityLabel: '300 ml', required: true },
      { name: 'Banana', keyword: 'banana', quantityLabel: '1 sliced', required: true },
      { name: 'Peanut Butter', keyword: 'peanut', quantityLabel: '2 tbsp', required: true },
      { name: 'Raw Honey', keyword: 'honey', quantityLabel: '1 tbsp', required: false },
      { name: 'Almonds', keyword: 'almond', quantityLabel: '10 pcs', required: false },
    ],
    steps: [
      'Simmer oats in milk for 5 minutes until creamy.',
      'Top with sliced banana, peanut butter, honey and crushed almonds.',
    ],
  },
  {
    title: 'Dal Tadka & Jeera Rice',
    slug: 'dal-tadka-jeera-rice',
    description: 'Classic Indian comfort combo with yellow toor dal, desi ghee tadka and fragrant basmati.',
    cuisine: 'Indian Comfort',
    prepTimeMinutes: 35,
    servings: 4,
    difficulty: 'Easy',
    dietaryTag: 'Vegetarian',
    image: '/api/v1/assets/product/dal-rice-combo.svg?label=Dal+Tadka',
    ingredients: [
      { name: 'Toor Dal', keyword: 'toor', quantityLabel: '1 cup', required: true },
      { name: 'Basmati Rice', keyword: 'basmati', quantityLabel: '1.5 cups', required: true },
      { name: 'Cow Ghee', keyword: 'ghee', quantityLabel: '2 tbsp', required: true },
      { name: 'Cumin Seeds', keyword: 'cumin', quantityLabel: '1.5 tsp', required: true },
      { name: 'Garlic', keyword: 'garlic', quantityLabel: '5 cloves', required: true },
      { name: 'Tomatoes', keyword: 'tomato', quantityLabel: '2 medium', required: true },
    ],
    steps: [
      'Pressure cook rinsed toor dal with turmeric and salt.',
      'Cook basmati rice separately with ghee and jeera.',
      'Temper garlic, cumin and tomatoes in hot ghee and pour over dal.',
    ],
  },
];

async function seed() {
  await connectDB();
  console.log('[Seed] Clearing existing collections for clean demo seed...');

  await Promise.all([
    User.deleteMany({}),
    Address.deleteMany({}),
    Store.deleteMany({}),
    StoreEmployee.deleteMany({}),
    DeliveryZone.deleteMany({}),
    Category.deleteMany({}),
    Brand.deleteMany({}),
    Product.deleteMany({}),
    Inventory.deleteMany({}),
    InventoryBatch.deleteMany({}),
    Coupon.deleteMany({}),
    Order.deleteMany({}),
    Payment.deleteMany({}),
    Review.deleteMany({}),
    Recipe.deleteMany({}),
    Wallet.deleteMany({}),
    WalletTransaction.deleteMany({}),
    Notification.deleteMany({}),
    PlatformConfig.deleteMany({}),
    AuditLog.deleteMany({}),
    Delivery.deleteMany({}),
  ]);

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  // Platform Config
  await PlatformConfig.create({
    key: 'global',
    cityName: 'Bengaluru',
    defaultCommissionPercent: 8,
    defaultDeliveryFeePaise: 2500,
    freeDeliveryThresholdPaise: 39900,
    platformFeePaise: 500,
    codEnabled: true,
    maxCodOrderPaise: 300000,
    reservationExpiryMinutes: 10,
    riderBasePayoutPaise: 3500,
    riderPerKmPaise: 800,
  });

  // Delivery Zones
  await DeliveryZone.insertMany([
    {
      name: 'Indiranagar & Domlur',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincodes: ['560038', '560071', '560008'],
      center: { lat: 12.9719, lng: 77.6412 },
      radiusKm: 6,
      baseDeliveryFeePaise: 2500,
      freeDeliveryThresholdPaise: 39900,
      platformFeePaise: 500,
      surgeMultiplier: 1.0,
    },
    {
      name: 'Koramangala & HSR',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincodes: ['560034', '560095', '560102'],
      center: { lat: 12.9352, lng: 77.6245 },
      radiusKm: 7,
      baseDeliveryFeePaise: 2500,
      freeDeliveryThresholdPaise: 39900,
      platformFeePaise: 500,
      surgeMultiplier: 1.0,
    },
    {
      name: 'Whitefield Central',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincodes: ['560066', '560048', '560037'],
      center: { lat: 12.9698, lng: 77.7499 },
      radiusKm: 8,
      baseDeliveryFeePaise: 3000,
      freeDeliveryThresholdPaise: 49900,
      platformFeePaise: 500,
      surgeMultiplier: 1.0,
    },
  ]);

  // 3 Dark Stores
  const [storeIndira, storeKora, storeWhitefield] = await Store.insertMany([
    {
      name: 'GrocDash Dark Store — Indiranagar',
      slug: 'grocdash-indiranagar',
      code: 'BLR-IND-01',
      phone: '+919845001101',
      email: 'indiranagar@grocdash.in',
      address: { line1: '100 Feet Road, HAL 2nd Stage', city: 'Bengaluru', state: 'Karnataka', pincode: '560038' },
      location: { lat: 12.9719, lng: 77.6412 },
      serviceRadiusKm: 8,
      serviceablePincodes: ['560038', '560071', '560008', '560001'],
      prepTimeMinutes: 11,
      maxConcurrentOrders: 45,
      currentActiveOrders: 6,
      verificationStatus: 'VERIFIED',
      isActive: true,
      rating: 4.8,
      commissionPercent: 8,
    },
    {
      name: 'GrocDash Fresh Hub — Koramangala',
      slug: 'grocdash-koramangala',
      code: 'BLR-KOR-02',
      phone: '+919845001102',
      email: 'koramangala@grocdash.in',
      address: { line1: '80 Feet Road, 4th Block', city: 'Bengaluru', state: 'Karnataka', pincode: '560034' },
      location: { lat: 12.9352, lng: 77.6245 },
      serviceRadiusKm: 8,
      serviceablePincodes: ['560034', '560095', '560102', '560029'],
      prepTimeMinutes: 13,
      maxConcurrentOrders: 40,
      currentActiveOrders: 9,
      verificationStatus: 'VERIFIED',
      isActive: true,
      rating: 4.7,
      commissionPercent: 8,
    },
    {
      name: 'GrocDash Express — Whitefield',
      slug: 'grocdash-whitefield',
      code: 'BLR-WFD-03',
      phone: '+919845001103',
      email: 'whitefield@grocdash.in',
      address: { line1: 'ITPL Main Road, Brookefield', city: 'Bengaluru', state: 'Karnataka', pincode: '560066' },
      location: { lat: 12.9698, lng: 77.7499 },
      serviceRadiusKm: 9,
      serviceablePincodes: ['560066', '560048', '560037'],
      prepTimeMinutes: 15,
      maxConcurrentOrders: 35,
      currentActiveOrders: 4,
      verificationStatus: 'VERIFIED',
      isActive: true,
      rating: 4.6,
      commissionPercent: 9,
    },
  ]);

  // Users (every role!)
  const superAdmin = await User.create({
    name: 'Aarav Mehta',
    email: 'superadmin@grocdash.in',
    phone: '+919800000001',
    passwordHash,
    role: 'SUPER_ADMIN',
    isEmailVerified: true,
    isPhoneVerified: true,
  });

  await User.create({
    name: 'Priya Nair',
    email: 'admin@grocdash.in',
    phone: '+919800000002',
    passwordHash,
    role: 'ADMIN',
    isEmailVerified: true,
    isPhoneVerified: true,
  });

  const storeManager = await User.create({
    name: 'Rohan Kulkarni',
    email: 'store@grocdash.in',
    phone: '+919800000003',
    passwordHash,
    role: 'STORE_MANAGER',
    storeId: storeIndira._id,
    isEmailVerified: true,
    isPhoneVerified: true,
  });

  const storeStaff = await User.create({
    name: 'Meena Devi',
    email: 'staff@grocdash.in',
    phone: '+919800000004',
    passwordHash,
    role: 'STORE_STAFF',
    storeId: storeIndira._id,
    isEmailVerified: true,
  });

  await StoreEmployee.insertMany([
    { storeId: storeIndira._id, userId: storeManager._id, role: 'STORE_MANAGER', shift: 'Morning' },
    { storeId: storeIndira._id, userId: storeStaff._id, role: 'STORE_STAFF', shift: 'Morning' },
  ]);

  const rider1 = await User.create({
    name: 'Vikram Singh',
    email: 'rider@grocdash.in',
    phone: '+919800000005',
    passwordHash,
    role: 'DELIVERY_PARTNER',
    isEmailVerified: true,
    isPhoneVerified: true,
    riderProfile: {
      vehicleType: 'EV',
      vehicleNumber: 'KA-03-EV-4821',
      licenseNumber: 'KA0320220014821',
      aadhaarLast4: '7842',
      verificationStatus: 'VERIFIED',
      isOnline: true,
      currentLocation: { lat: 12.9735, lng: 77.6442, updatedAt: new Date() },
      rating: 4.9,
      totalDeliveries: 142,
      earningsPaise: 524000,
    },
  });

  await User.create({
    name: 'Karthik Reddy',
    email: 'rider2@grocdash.in',
    phone: '+919800000006',
    passwordHash,
    role: 'DELIVERY_PARTNER',
    isEmailVerified: true,
    isPhoneVerified: true,
    riderProfile: {
      vehicleType: 'SCOOTER',
      vehicleNumber: 'KA-01-HG-2290',
      licenseNumber: 'KA0120210002290',
      aadhaarLast4: '3319',
      verificationStatus: 'VERIFIED',
      isOnline: true,
      currentLocation: { lat: 12.9365, lng: 77.6285, updatedAt: new Date() },
      rating: 4.8,
      totalDeliveries: 98,
      earningsPaise: 368000,
    },
  });

  await User.create({
    name: 'Sneha Verma',
    email: 'support@grocdash.in',
    phone: '+919800000007',
    passwordHash,
    role: 'SUPPORT_AGENT',
    isEmailVerified: true,
  });

  const customer1 = await User.create({
    name: 'Ananya Sharma',
    email: 'customer@grocdash.in',
    phone: '+919800000010',
    passwordHash,
    role: 'CUSTOMER',
    isEmailVerified: true,
    isPhoneVerified: true,
    dietaryPreferences: ['vegetarian'],
  });

  const customer2 = await User.create({
    name: 'Siddharth Rao',
    email: 'customer2@grocdash.in',
    phone: '+919800000011',
    passwordHash,
    role: 'CUSTOMER',
    isEmailVerified: true,
    isPhoneVerified: true,
  });

  // Wallets
  const wallet1 = await Wallet.create({ userId: customer1._id, balancePaise: 125000 });
  await Wallet.create({ userId: customer2._id, balancePaise: 50000 });
  await WalletTransaction.create({
    walletId: wallet1._id,
    userId: customer1._id,
    type: 'CREDIT',
    category: 'CASHBACK',
    amountPaise: 25000,
    balanceAfterPaise: 125000,
    description: 'Welcome bonus cashback on GrocDash',
  });

  // Customer addresses
  const addr1 = await Address.create({
    userId: customer1._id,
    label: 'HOME',
    recipientName: 'Ananya Sharma',
    phone: '+919800000010',
    line1: 'Flat 402, Greenview Residency, 12th Main',
    landmark: 'Near Indiranagar Metro Station',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '560038',
    location: { lat: 12.9762, lng: 77.6485 },
    isDefault: true,
  });

  await Address.create({
    userId: customer1._id,
    label: 'OFFICE',
    recipientName: 'Ananya Sharma',
    phone: '+919800000010',
    line1: 'WeWork Galaxy, Residency Road',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '560001',
    location: { lat: 12.9716, lng: 77.6062 },
    isDefault: false,
  });

  await Address.create({
    userId: customer2._id,
    label: 'HOME',
    recipientName: 'Siddharth Rao',
    phone: '+919800000011',
    line1: '24, 5th Cross, Koramangala 4th Block',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '560034',
    location: { lat: 12.9372, lng: 77.6295 },
    isDefault: true,
  });

  // Categories & Brands
  const categoryDocs = await Category.insertMany(CATEGORIES);
  const catMap = new Map(categoryDocs.map((c) => [c.slug, c._id]));

  const brandDocs = await Brand.insertMany(
    BRAND_NAMES.map((name) => ({ name, slug: slugify(name), isActive: true }))
  );
  const brandMap = new Map(brandDocs.map((b) => [b.name, b._id]));

  // 100+ Products & Store-specific Inventory
  const createdProducts: any[] = [];
  const invBulk: any[] = [];
  const batchBulk: any[] = [];

  for (let idx = 0; idx < PRODUCTS.length; idx++) {
    const [name, catSlug, brandName, unitLabel, mrpRs, sellRs, tags, extras = {}] = PRODUCTS[idx];
    const slug = slugify(name);
    const skuBase = `GD-${String(idx + 1).padStart(3, '0')}`;
    const mrpPaise = mrpRs * 100;
    const sellingPricePaise = sellRs * 100;
    const imageUrl = `/api/v1/assets/product/${slug}.svg?label=${encodeURIComponent(name.slice(0, 22))}`;

    const prod = await Product.create({
      name,
      slug,
      description:
        extras.desc ||
        `Fresh, quality-checked ${name} sourced directly for your daily kitchen needs. Packed hygienically at our local GrocDash dark store.`,
      shortDescription: `${unitLabel} • ${brandName}`,
      categoryId: catMap.get(catSlug)!,
      brandId: brandMap.get(brandName)!,
      images: [imageUrl],
      tags,
      searchKeywords: [name.toLowerCase(), brandName.toLowerCase(), catSlug.replace(/-/g, ' '), ...tags],
      unitLabel,
      mrpPaise,
      sellingPricePaise,
      taxPercent: extras.tax ?? 0,
      variants: [
        { sku: `${skuBase}-A`, label: unitLabel, weightGrams: 500, mrpPaise, sellingPricePaise, isDefault: true },
        {
          sku: `${skuBase}-B`,
          label: `Pack of 2 (${unitLabel})`,
          weightGrams: 1000,
          mrpPaise: mrpPaise * 2,
          sellingPricePaise: Math.round(sellingPricePaise * 1.9),
        },
      ],
      nutrition:
        catSlug === 'dairy-bread-eggs' || catSlug === 'breakfast-instant'
          ? { Energy: '142 kcal', Protein: '6.8 g', Carbs: '18 g', Fat: '4.5 g' }
          : undefined,
      dietaryTags: extras.dietary || ['veg'],
      shelfLifeDays: catSlug === 'fruits-vegetables' ? 5 : catSlug === 'dairy-bread-eggs' ? 7 : 180,
      isFeatured: Boolean(extras.featured),
      isTrending: Boolean(extras.trending),
      isBestseller: Boolean(extras.bestseller),
      has3DModel: Boolean(extras.has3D),
      model3DType: extras.model,
      rating: Number((4.3 + ((idx * 7) % 7) * 0.1).toFixed(1)),
      reviewCount: 18 + (idx * 13) % 140,
      replenishmentDays: extras.repl ?? 10,
      isActive: true,
    });
    createdProducts.push(prod);

    // Store-specific pricing & inventory (some low stock items for dashboard alerts!)
    const stores = [
      { doc: storeIndira, priceMod: 0, stockMod: 0 },
      { doc: storeKora, priceMod: 100, stockMod: -5 },
      { doc: storeWhitefield, priceMod: 200, stockMod: -8 },
    ];
    for (const s of stores) {
      const baseStock = idx % 17 === 0 ? 4 : 28 + ((idx * 5) % 45);
      const qtyA = Math.max(2, baseStock + s.stockMod);
      const qtyB = Math.max(1, Math.floor(qtyA / 2));
      invBulk.push(
        {
          storeId: s.doc._id,
          productId: prod._id,
          variantSku: `${skuBase}-A`,
          availableQty: qtyA,
          reservedQty: 0,
          lowStockThreshold: 8,
          mrpPaise,
          sellingPricePaise: Math.min(mrpPaise, sellingPricePaise + (idx % 5 === 0 ? s.priceMod : 0)),
          isAvailable: true,
          aisle: `${String.fromCharCode(65 + (idx % 6))}${1 + (idx % 5)}`,
        },
        {
          storeId: s.doc._id,
          productId: prod._id,
          variantSku: `${skuBase}-B`,
          availableQty: qtyB,
          reservedQty: 0,
          lowStockThreshold: 4,
          mrpPaise: mrpPaise * 2,
          sellingPricePaise: Math.round(sellingPricePaise * 1.9),
          isAvailable: true,
          aisle: `${String.fromCharCode(65 + (idx % 6))}${1 + (idx % 5)}`,
        }
      );
      if (idx < 25) {
        batchBulk.push({
          storeId: s.doc._id,
          productId: prod._id,
          variantSku: `${skuBase}-A`,
          batchNumber: `B26-${skuBase}-${s.doc.code.slice(4, 7)}`,
          quantity: qtyA,
          remainingQty: qtyA,
          expiryDate: new Date(Date.now() + (idx % 4 === 0 ? 6 : 25 + idx) * 86400_000),
        });
      }
    }
  }

  await Inventory.insertMany(invBulk);
  await InventoryBatch.insertMany(batchBulk);

  // Recipes
  await Recipe.insertMany(RECIPES);

  // Coupons
  await Coupon.insertMany([
    {
      code: 'WELCOME100',
      description: 'Flat ₹100 off on your first order above ₹499',
      discountType: 'FLAT',
      discountValue: 10000,
      minOrderPaise: 49900,
      perUserLimit: 3,
      expiresAt: new Date(Date.now() + 180 * 86400_000),
    },
    {
      code: 'FRESH15',
      description: '15% off up to ₹150 on fresh groceries',
      discountType: 'PERCENT',
      discountValue: 15,
      maxDiscountPaise: 15000,
      minOrderPaise: 29900,
      perUserLimit: 5,
      expiresAt: new Date(Date.now() + 180 * 86400_000),
    },
    {
      code: 'SMART50',
      description: 'Flat ₹50 off on orders above ₹249',
      discountType: 'FLAT',
      discountValue: 5000,
      minOrderPaise: 24900,
      perUserLimit: 10,
      expiresAt: new Date(Date.now() + 180 * 86400_000),
    },
  ]);

  // Sample Orders across statuses (powers Smart Basket, Store Board, Delivery & Admin Analytics!)
  const sampleItems1 = createdProducts.slice(0, 4).map((p) => ({
    productId: p._id,
    variantSku: p.variants[0].sku,
    name: p.name,
    unitLabel: p.unitLabel,
    image: p.images[0],
    quantity: 2,
    mrpPaise: p.mrpPaise,
    unitPricePaise: p.sellingPricePaise,
    taxPercent: p.taxPercent || 0,
    lineTotalPaise: p.sellingPricePaise * 2,
    picked: true,
    status: 'ACTIVE',
  }));
  const sub1 = sampleItems1.reduce((s, i) => s + i.lineTotalPaise, 0);

  const milkProd = createdProducts.find((p) => p.slug.includes('taaza')) || createdProducts[18];
  const breadProd = createdProducts.find((p) => p.slug.includes('brown-bread')) || createdProducts[25];
  const eggProd = createdProducts.find((p) => p.slug.includes('white-eggs')) || createdProducts[27];

  const daysAgo = (n: number) => new Date(Date.now() - n * 86400_000);

  const seededOrders = [
    {
      orderNumber: 'GD261201-DEMO1',
      customerId: customer1._id,
      storeId: storeIndira._id,
      deliveryPartnerId: rider1._id,
      status: 'DELIVERED',
      paymentStatus: 'CAPTURED',
      paymentMethod: 'UPI',
      items: [
        { productId: milkProd._id, variantSku: milkProd.variants[0].sku, name: milkProd.name, unitLabel: milkProd.unitLabel, image: milkProd.images[0], quantity: 2, mrpPaise: milkProd.mrpPaise, unitPricePaise: milkProd.sellingPricePaise, taxPercent: 0, lineTotalPaise: milkProd.sellingPricePaise * 2, picked: true, status: 'ACTIVE' },
        { productId: breadProd._id, variantSku: breadProd.variants[0].sku, name: breadProd.name, unitLabel: breadProd.unitLabel, image: breadProd.images[0], quantity: 1, mrpPaise: breadProd.mrpPaise, unitPricePaise: breadProd.sellingPricePaise, taxPercent: 0, lineTotalPaise: breadProd.sellingPricePaise, picked: true, status: 'ACTIVE' },
        { productId: eggProd._id, variantSku: eggProd.variants[0].sku, name: eggProd.name, unitLabel: eggProd.unitLabel, image: eggProd.images[0], quantity: 1, mrpPaise: eggProd.mrpPaise, unitPricePaise: eggProd.sellingPricePaise, taxPercent: 0, lineTotalPaise: eggProd.sellingPricePaise, picked: true, status: 'ACTIVE' },
      ],
      address: { label: 'HOME', line1: addr1.line1, city: addr1.city, state: addr1.state, pincode: addr1.pincode, location: addr1.location },
      pricing: { mrpTotalPaise: 26700, subtotalPaise: 24400, productDiscountPaise: 2300, couponDiscountPaise: 0, deliveryFeePaise: 2500, platformFeePaise: 500, taxPaise: 0, grandTotalPaise: 27400, commissionPaise: 1952 },
      deliveryOtp: '4821',
      etaMinutes: 22,
      distanceKm: 1.8,
      statusHistory: [{ status: 'CREATED', timestamp: daysAgo(6) }, { status: 'PAYMENT_CONFIRMED', timestamp: daysAgo(6) }, { status: 'DELIVERED', timestamp: daysAgo(6) }],
      createdAt: daysAgo(6),
    },
    {
      orderNumber: 'GD261205-DEMO2',
      customerId: customer1._id,
      storeId: storeIndira._id,
      deliveryPartnerId: rider1._id,
      status: 'DELIVERED',
      paymentStatus: 'CAPTURED',
      paymentMethod: 'CARD',
      items: sampleItems1,
      address: { label: 'HOME', line1: addr1.line1, city: addr1.city, state: addr1.state, pincode: addr1.pincode, location: addr1.location },
      pricing: { mrpTotalPaise: sub1 + 8000, subtotalPaise: sub1, productDiscountPaise: 8000, couponDiscountPaise: 5000, deliveryFeePaise: 0, platformFeePaise: 500, taxPaise: 0, grandTotalPaise: sub1 - 4500, commissionPaise: Math.round(sub1 * 0.08) },
      couponCode: 'SMART50',
      deliveryOtp: '1924',
      etaMinutes: 24,
      distanceKm: 1.8,
      statusHistory: [{ status: 'CREATED', timestamp: daysAgo(2) }, { status: 'PAYMENT_CONFIRMED', timestamp: daysAgo(2) }, { status: 'DELIVERED', timestamp: daysAgo(2) }],
      createdAt: daysAgo(2),
    },
    {
      orderNumber: 'GD261224-LIVE1',
      customerId: customer2._id,
      storeId: storeIndira._id,
      status: 'PAYMENT_CONFIRMED',
      paymentStatus: 'CAPTURED',
      paymentMethod: 'UPI',
      items: sampleItems1.slice(0, 3).map((i) => ({ ...i, picked: false })),
      address: { label: 'HOME', line1: '24, 5th Cross, Koramangala', city: 'Bengaluru', state: 'Karnataka', pincode: '560034', location: { lat: 12.9372, lng: 77.6295 } },
      pricing: { mrpTotalPaise: 70000, subtotalPaise: 58200, productDiscountPaise: 11800, couponDiscountPaise: 0, deliveryFeePaise: 0, platformFeePaise: 500, taxPaise: 0, grandTotalPaise: 58700, commissionPaise: 4656 },
      deliveryOtp: '7319',
      etaMinutes: 26,
      distanceKm: 2.6,
      statusHistory: [{ status: 'CREATED', timestamp: daysAgo(0) }, { status: 'PAYMENT_CONFIRMED', timestamp: daysAgo(0), note: 'Paid via UPI' }],
      createdAt: daysAgo(0),
    },
    {
      orderNumber: 'GD261224-LIVE2',
      customerId: customer1._id,
      storeId: storeKora._id,
      status: 'DELIVERED',
      paymentStatus: 'CAPTURED',
      paymentMethod: 'RAZORPAY',
      items: [
        { productId: milkProd._id, variantSku: milkProd.variants[0].sku, name: milkProd.name, unitLabel: milkProd.unitLabel, image: milkProd.images[0], quantity: 2, mrpPaise: milkProd.mrpPaise, unitPricePaise: milkProd.sellingPricePaise, taxPercent: 0, lineTotalPaise: milkProd.sellingPricePaise * 2, picked: true, status: 'ACTIVE' },
      ],
      address: { label: 'HOME', line1: addr1.line1, city: addr1.city, state: addr1.state, pincode: addr1.pincode, location: addr1.location },
      pricing: { mrpTotalPaise: 15200, subtotalPaise: 14400, productDiscountPaise: 800, couponDiscountPaise: 0, deliveryFeePaise: 2500, platformFeePaise: 500, taxPaise: 0, grandTotalPaise: 17400, commissionPaise: 1152 },
      deliveryOtp: '5512',
      etaMinutes: 21,
      distanceKm: 2.1,
      statusHistory: [{ status: 'CREATED', timestamp: daysAgo(4) }, { status: 'DELIVERED', timestamp: daysAgo(4) }],
      createdAt: daysAgo(4),
    },
    {
      orderNumber: 'GD261224-PCK01',
      customerId: customer2._id,
      storeId: storeIndira._id,
      status: 'PACKED',
      paymentStatus: 'CAPTURED',
      paymentMethod: 'COD',
      items: sampleItems1.slice(0, 2),
      address: { label: 'HOME', line1: '18, Domlur Layout', city: 'Bengaluru', state: 'Karnataka', pincode: '560071', location: { lat: 12.9609, lng: 77.6387 } },
      pricing: { mrpTotalPaise: 39600, subtotalPaise: 32400, productDiscountPaise: 7200, couponDiscountPaise: 0, deliveryFeePaise: 2500, platformFeePaise: 500, taxPaise: 0, grandTotalPaise: 35400, commissionPaise: 2592 },
      deliveryOtp: '8420',
      etaMinutes: 23,
      distanceKm: 2.2,
      statusHistory: [
        { status: 'CREATED', timestamp: daysAgo(0) },
        { status: 'PAYMENT_CONFIRMED', timestamp: daysAgo(0) },
        { status: 'ACCEPTED', timestamp: daysAgo(0) },
        { status: 'PACKED', timestamp: daysAgo(0), note: 'Packed and ready for rider pickup' },
      ],
      createdAt: daysAgo(0),
    },
  ];

  const orderDocs = await Order.insertMany(seededOrders as any);

  // Create offered delivery for the packed order so Rider App shows an immediate actionable task!
  const packedOrder = orderDocs.find((o) => o.status === 'PACKED');
  if (packedOrder) {
    await Delivery.create({
      orderId: packedOrder._id,
      storeId: storeIndira._id,
      customerId: customer2._id,
      status: 'OFFERED',
      distanceKm: 2.2,
      payoutPaise: 5260,
      incentivePaise: 500,
    });
  }

  for (const o of orderDocs) {
    await Payment.create({
      orderId: o._id,
      customerId: o.customerId,
      method: o.paymentMethod,
      provider: o.paymentMethod === 'COD' ? 'COD' : 'DEMO_GATEWAY',
      amountPaise: o.pricing.grandTotalPaise,
      status: o.paymentStatus,
      signatureVerified: o.paymentStatus === 'CAPTURED',
    });
  }

  // Sample Reviews
  await Review.insertMany([
    { productId: createdProducts[0]._id, userId: customer1._id, userName: 'Ananya Sharma', rating: 5, title: 'Crisp & sweet!', comment: 'Fresh apples delivered chilled with zero bruising.', isVerifiedPurchase: true },
    { productId: milkProd._id, userId: customer1._id, userName: 'Ananya Sharma', rating: 5, title: 'Always fresh stock', comment: 'Long expiry date and super neatly packed.', isVerifiedPurchase: true },
    { productId: breadProd._id, userId: customer2._id, userName: 'Siddharth Rao', rating: 4, title: 'Soft brown bread', comment: 'Great quality for morning toast.', isVerifiedPurchase: true },
  ]);

  // Welcome notifications
  await Notification.insertMany([
    { userId: customer1._id, title: 'Welcome to GrocDash!', message: 'Use code WELCOME100 for ₹100 off your next order above ₹499.', type: 'PROMO', link: '/offers' },
    { userId: customer1._id, title: 'Smart Basket Ready', message: 'Milk, bread and eggs may be due for replenishment soon.', type: 'SMART_BASKET', link: '/smart-basket' },
  ]);

  await AuditLog.create({
    actorId: superAdmin._id,
    actorEmail: superAdmin.email,
    actorRole: 'SUPER_ADMIN',
    action: 'SEED_INITIALIZED',
    entity: 'Platform',
    entityId: 'global',
    metadata: { productCount: createdProducts.length, storeCount: 3, categoryCount: CATEGORIES.length },
  });

  console.log(`[Seed] Done!`);
  console.log(`  Categories: ${CATEGORIES.length}`);
  console.log(`  Brands: ${BRAND_NAMES.length}`);
  console.log(`  Products: ${createdProducts.length}`);
  console.log(`  Inventory SKUs: ${invBulk.length}`);
  console.log(`  Seeded Accounts (password set via SEED_DEMO_PASSWORD or generated below — change after login):`);
  if (!process.env.SEED_DEMO_PASSWORD) {
    console.log(`    Generated seed password: ${DEMO_PASSWORD}`);
  }
  console.log(`    SUPER_ADMIN:      superadmin@grocdash.in`);
  console.log(`    ADMIN:            admin@grocdash.in`);
  console.log(`    STORE_MANAGER:    store@grocdash.in`);
  console.log(`    STORE_STAFF:      staff@grocdash.in`);
  console.log(`    DELIVERY_PARTNER: rider@grocdash.in`);
  console.log(`    CUSTOMER:         customer@grocdash.in`);
  console.log(`    SUPPORT_AGENT:    support@grocdash.in`);

  await disconnectDB();
}

seed().catch((err) => {
  console.error('[Seed] Failed:', err);
  process.exit(1);
});
