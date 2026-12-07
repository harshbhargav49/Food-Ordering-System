// Database layer: uses Node's built-in SQLite (no native build needed).
const { DatabaseSync } = require('node:sqlite');
const bcrypt = require('bcryptjs');
const path = require('path');

const db = new DatabaseSync(path.join(__dirname, 'food.db'));
db.exec('PRAGMA foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT,
  password TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'customer',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS menu_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  description TEXT,
  price REAL NOT NULL,
  category_id INTEGER NOT NULL REFERENCES categories(id),
  image TEXT,
  veg INTEGER NOT NULL DEFAULT 1,
  rating REAL NOT NULL DEFAULT 4.2,
  available INTEGER NOT NULL DEFAULT 1,
  popular INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS coupons (
  code TEXT PRIMARY KEY,
  percent INTEGER NOT NULL,
  min_order REAL NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'Placed',
  subtotal REAL NOT NULL,
  discount REAL NOT NULL DEFAULT 0,
  delivery_fee REAL NOT NULL DEFAULT 0,
  tax REAL NOT NULL DEFAULT 0,
  total REAL NOT NULL,
  coupon TEXT,
  address TEXT NOT NULL,
  phone TEXT NOT NULL,
  payment TEXT NOT NULL DEFAULT 'COD',
  note TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  item_id INTEGER,
  name TEXT NOT NULL,
  price REAL NOT NULL,
  qty INTEGER NOT NULL
);
`);

const U = (id) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=700&q=75`;

function seed() {
  const hasUsers = db.prepare('SELECT COUNT(*) c FROM users').get().c;
  if (hasUsers) return;

  const addUser = db.prepare('INSERT INTO users (name,email,phone,password,role) VALUES (?,?,?,?,?)');
  addUser.run('Admin', 'admin@food.com', '9999999999', bcrypt.hashSync('admin123', 10), 'admin');
  addUser.run('Demo Customer', 'demo@food.com', '9876543210', bcrypt.hashSync('demo123', 10), 'customer');

  const cats = ['Pizza', 'Burgers', 'Indian', 'Pasta & Noodles', 'Snacks', 'Desserts', 'Drinks'];
  const addCat = db.prepare('INSERT INTO categories (name) VALUES (?)');
  cats.forEach((c) => addCat.run(c));
  const cid = (n) => db.prepare('SELECT id FROM categories WHERE name=?').get(n).id;

  // name, description, price, category, image, veg, rating, popular
  const items = [
    ['Margherita Pizza', 'Hand-tossed base, San Marzano tomato sauce, fresh mozzarella and basil.', 299, 'Pizza', 'photo-1513104890138-7c749659a591', 1, 4.6, 1],
    ['Farmhouse Pizza', 'Loaded with capsicum, onion, mushroom, sweet corn and olives.', 379, 'Pizza', 'photo-1565299624946-b28f40a0ae38', 1, 4.4, 0],
    ['Pepperoni Feast', 'Double pepperoni, mozzarella and a hint of chilli oil.', 449, 'Pizza', 'photo-1628840042765-356cda07504e', 0, 4.7, 1],
    ['Classic Cheeseburger', 'Juicy grilled patty, cheddar, lettuce, pickles and house sauce.', 219, 'Burgers', 'photo-1568901346375-23c9450c58cd', 0, 4.5, 1],
    ['Crispy Veg Burger', 'Crunchy veggie patty with tangy mayo and fresh greens.', 179, 'Burgers', 'photo-1550547660-d9450f859349', 1, 4.2, 0],
    ['Hyderabadi Chicken Biryani', 'Slow-cooked basmati rice layered with spiced chicken, served with raita.', 329, 'Indian', 'photo-1563379091339-03b21ab4a4f8', 0, 4.8, 1],
    ['Paneer Butter Masala', 'Soft paneer cubes in a rich, creamy tomato gravy. Pairs with naan.', 289, 'Indian', 'photo-1631452180519-c014fe946bc7', 1, 4.5, 1],
    ['Masala Dosa', 'Crisp rice crepe filled with spiced potato, sambar and chutneys.', 149, 'Indian', 'photo-1668236543090-82eba5ee5976', 1, 4.4, 0],
    ['Creamy Alfredo Pasta', 'Penne tossed in a silky parmesan cream sauce with garlic.', 269, 'Pasta & Noodles', 'photo-1621996346565-e3dbc646d9a9', 1, 4.3, 0],
    ['Hakka Noodles', 'Wok-tossed noodles with crunchy vegetables and soy.', 199, 'Pasta & Noodles', 'photo-1569718212165-3a8278d5f624', 1, 4.1, 0],
    ['Peri Peri Fries', 'Golden fries dusted with fiery peri peri seasoning.', 129, 'Snacks', 'photo-1573080496219-bb080dd4f877', 1, 4.3, 1],
    ['Steamed Veg Momos', 'Eight soft dumplings with a spicy red chutney.', 139, 'Snacks', 'photo-1625220194771-7ebdea0b70b9', 1, 4.2, 0],
    ['Punjabi Samosa (2 pcs)', 'Flaky pastry stuffed with spiced potato and peas.', 59, 'Snacks', 'photo-1601050690597-df0568f70950', 1, 4.4, 0],
    ['Chocolate Lava Cake', 'Warm cake with a molten dark chocolate centre.', 149, 'Desserts', 'photo-1624353365286-3f8d62daad51', 1, 4.7, 1],
    ['Vanilla Bean Ice Cream', 'Two scoops of real vanilla bean ice cream.', 99, 'Desserts', 'photo-1563805042-7684c019e1cb', 1, 4.3, 0],
    ['Cold Coffee', 'Chilled blended coffee topped with whipped cream.', 119, 'Drinks', 'photo-1461023058943-07fcbe16d735', 1, 4.4, 0],
    ['Fresh Lime Soda', 'Sweet, salted or mixed: fizzy and refreshing.', 69, 'Drinks', 'photo-1621263764928-df1444c5e859', 1, 4.0, 0],
  ];
  const addItem = db.prepare(
    'INSERT INTO menu_items (name,description,price,category_id,image,veg,rating,popular) VALUES (?,?,?,?,?,?,?,?)'
  );
  items.forEach((i) => addItem.run(i[0], i[1], i[2], cid(i[3]), U(i[4]), i[5], i[6], i[7]));

  const addCoupon = db.prepare('INSERT INTO coupons (code,percent,min_order) VALUES (?,?,?)');
  addCoupon.run('WELCOME10', 10, 200);
  addCoupon.run('FEAST20', 20, 800);
  addCoupon.run('SAVE15', 15, 400);

  // A few sample orders so the admin dashboard is not empty
  const addOrder = db.prepare(
    `INSERT INTO orders (user_id,status,subtotal,discount,delivery_fee,tax,total,address,phone,payment,created_at)
     VALUES (2,?,?,?,?,?,?,?,?,?,datetime('now', ?))`
  );
  const addOI = db.prepare('INSERT INTO order_items (order_id,item_id,name,price,qty) VALUES (?,?,?,?,?)');
  const samples = [
    ['Delivered', [[1, 'Margherita Pizza', 299, 2]], '-2 days'],
    ['Delivered', [[6, 'Hyderabadi Chicken Biryani', 329, 1], [16, 'Fresh Lime Soda', 69, 2]], '-1 days'],
    ['Preparing', [[4, 'Classic Cheeseburger', 219, 2], [11, 'Peri Peri Fries', 129, 1]], '-1 hours'],
  ];
  samples.forEach(([status, lines, when]) => {
    const sub = lines.reduce((s, l) => s + l[2] * l[3], 0);
    const fee = sub >= 500 ? 0 : 40;
    const tax = Math.round(sub * 0.05 * 100) / 100;
    const r = addOrder.run(status, sub, 0, fee, tax, sub + fee + tax, '12 MG Road, Pune', '9876543210', 'COD', when);
    lines.forEach((l) => addOI.run(r.lastInsertRowid, l[0], l[1], l[2], l[3]));
  });
}
seed();

module.exports = db;
