const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('path');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;
const SECRET = process.env.JWT_SECRET || 'foodie-mini-project-secret';
const STATUSES = ['Placed', 'Preparing', 'Out for delivery', 'Delivered', 'Cancelled'];

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ---------- helpers ----------
const round = (n) => Math.round(n * 100) / 100;
const sign = (u) => jwt.sign({ id: u.id, role: u.role, name: u.name }, SECRET, { expiresIn: '7d' });
const safeUser = (u) => ({ id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role });

function auth(req, res, next) {
  const h = req.headers.authorization || '';
  try {
    req.user = jwt.verify(h.replace('Bearer ', ''), SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Please log in to continue.' });
  }
}
function admin(req, res, next) {
  auth(req, res, () => {
    if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admins only.' });
    next();
  });
}

function priceOrder(lines, couponCode) {
  const sub = round(lines.reduce((s, l) => s + l.price * l.qty, 0));
  let discount = 0, couponOk = null, couponMsg = null;
  if (couponCode) {
    const c = db.prepare('SELECT * FROM coupons WHERE code=? AND active=1').get(String(couponCode).toUpperCase());
    if (!c) couponMsg = 'Invalid coupon code.';
    else if (sub < c.min_order) couponMsg = `Add items worth ₹${c.min_order} to use ${c.code}.`;
    else { discount = round((sub * c.percent) / 100); couponOk = c.code; }
  }
  const afterDiscount = sub - discount;
  const delivery = sub === 0 || afterDiscount >= 500 ? 0 : 40;
  const tax = round(afterDiscount * 0.05);
  return { subtotal: sub, discount, delivery_fee: delivery, tax, total: round(afterDiscount + delivery + tax), coupon: couponOk, couponMsg };
}

function loadLines(items) {
  const get = db.prepare('SELECT id,name,price,available FROM menu_items WHERE id=?');
  const lines = [];
  for (const it of items || []) {
    const row = get.get(Number(it.id));
    const qty = Math.max(1, Math.min(20, parseInt(it.qty, 10) || 1));
    if (!row || !row.available) throw new Error(`"${row ? row.name : 'An item'}" is no longer available.`);
    lines.push({ item_id: row.id, name: row.name, price: row.price, qty });
  }
  return lines;
}

// ---------- auth ----------
app.post('/api/register', (req, res) => {
  const { name, email, phone, password } = req.body || {};
  if (!name || !email || !password) return res.status(400).json({ error: 'Name, email and password are required.' });
  if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: 'Enter a valid email address.' });
  if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  if (db.prepare('SELECT id FROM users WHERE email=?').get(email.toLowerCase()))
    return res.status(409).json({ error: 'An account with this email already exists.' });
  const r = db.prepare('INSERT INTO users (name,email,phone,password) VALUES (?,?,?,?)')
    .run(name.trim(), email.toLowerCase(), phone || '', bcrypt.hashSync(password, 10));
  const u = db.prepare('SELECT * FROM users WHERE id=?').get(r.lastInsertRowid);
  res.json({ token: sign(u), user: safeUser(u) });
});

app.post('/api/login', (req, res) => {
  const { email, password } = req.body || {};
  const u = db.prepare('SELECT * FROM users WHERE email=?').get(String(email || '').toLowerCase());
  if (!u || !bcrypt.compareSync(password || '', u.password))
    return res.status(401).json({ error: 'Incorrect email or password.' });
  res.json({ token: sign(u), user: safeUser(u) });
});

app.get('/api/me', auth, (req, res) => {
  const u = db.prepare('SELECT * FROM users WHERE id=?').get(req.user.id);
  if (!u) return res.status(401).json({ error: 'Account not found.' });
  res.json(safeUser(u));
});

// ---------- menu ----------
app.get('/api/categories', (req, res) => {
  res.json(db.prepare('SELECT id,name FROM categories ORDER BY id').all());
});

app.get('/api/menu', (req, res) => {
  const { category, q, veg, sort } = req.query;
  let sql = `SELECT m.*, c.name AS category FROM menu_items m JOIN categories c ON c.id=m.category_id WHERE m.available=1`;
  const args = [];
  if (category && category !== 'all') { sql += ' AND c.id=?'; args.push(Number(category)); }
  if (veg === '1') sql += ' AND m.veg=1';
  if (q) { sql += ' AND (m.name LIKE ? OR m.description LIKE ?)'; args.push(`%${q}%`, `%${q}%`); }
  sql += { low: ' ORDER BY m.price ASC', high: ' ORDER BY m.price DESC', rating: ' ORDER BY m.rating DESC' }[sort] || ' ORDER BY m.popular DESC, m.id';
  res.json(db.prepare(sql).all(...args));
});

// ---------- coupons & orders ----------
app.post('/api/quote', (req, res) => {
  try {
    res.json(priceOrder(loadLines(req.body.items), req.body.coupon));
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.post('/api/orders', auth, (req, res) => {
  try {
    const { items, address, phone, payment, note, coupon } = req.body || {};
    if (!items || !items.length) return res.status(400).json({ error: 'Your cart is empty.' });
    if (!address || address.trim().length < 8) return res.status(400).json({ error: 'Please enter a full delivery address.' });
    if (!/^\d{10}$/.test(String(phone || ''))) return res.status(400).json({ error: 'Enter a valid 10-digit phone number.' });
    const lines = loadLines(items);
    const p = priceOrder(lines, coupon);
    const pay = ['COD', 'UPI', 'Card'].includes(payment) ? payment : 'COD';
    const r = db.prepare(
      `INSERT INTO orders (user_id,subtotal,discount,delivery_fee,tax,total,coupon,address,phone,payment,note)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`
    ).run(req.user.id, p.subtotal, p.discount, p.delivery_fee, p.tax, p.total, p.coupon, address.trim(), phone, pay, note || '');
    const add = db.prepare('INSERT INTO order_items (order_id,item_id,name,price,qty) VALUES (?,?,?,?,?)');
    lines.forEach((l) => add.run(r.lastInsertRowid, l.item_id, l.name, l.price, l.qty));
    res.json({ id: Number(r.lastInsertRowid), total: p.total });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

function withItems(orders) {
  const get = db.prepare('SELECT name,price,qty FROM order_items WHERE order_id=?');
  return orders.map((o) => ({ ...o, items: get.all(o.id) }));
}

app.get('/api/orders/mine', auth, (req, res) => {
  res.json(withItems(db.prepare('SELECT * FROM orders WHERE user_id=? ORDER BY id DESC').all(req.user.id)));
});

app.post('/api/orders/:id/cancel', auth, (req, res) => {
  const o = db.prepare('SELECT * FROM orders WHERE id=? AND user_id=?').get(Number(req.params.id), req.user.id);
  if (!o) return res.status(404).json({ error: 'Order not found.' });
  if (o.status !== 'Placed') return res.status(400).json({ error: 'This order can no longer be cancelled.' });
  db.prepare("UPDATE orders SET status='Cancelled' WHERE id=?").run(o.id);
  res.json({ ok: true });
});

// ---------- admin ----------
app.get('/api/admin/stats', admin, (req, res) => {
  const one = (sql) => db.prepare(sql).get();
  const rev = one("SELECT COALESCE(SUM(total),0) v FROM orders WHERE status!='Cancelled'").v;
  const orders = one('SELECT COUNT(*) v FROM orders').v;
  res.json({
    revenue: round(rev),
    orders,
    pending: one("SELECT COUNT(*) v FROM orders WHERE status IN ('Placed','Preparing','Out for delivery')").v,
    customers: one("SELECT COUNT(*) v FROM users WHERE role='customer'").v,
    avgOrder: orders ? round(rev / orders) : 0,
    top: db.prepare(
      `SELECT name, SUM(qty) qty FROM order_items oi JOIN orders o ON o.id=oi.order_id
       WHERE o.status!='Cancelled' GROUP BY name ORDER BY qty DESC LIMIT 5`).all(),
    byStatus: db.prepare('SELECT status, COUNT(*) n FROM orders GROUP BY status').all(),
  });
});

app.get('/api/admin/orders', admin, (req, res) => {
  const rows = db.prepare('SELECT o.*, u.name AS customer FROM orders o JOIN users u ON u.id=o.user_id ORDER BY o.id DESC').all();
  res.json(withItems(rows));
});

app.put('/api/admin/orders/:id/status', admin, (req, res) => {
  if (!STATUSES.includes(req.body.status)) return res.status(400).json({ error: 'Invalid status.' });
  db.prepare('UPDATE orders SET status=? WHERE id=?').run(req.body.status, Number(req.params.id));
  res.json({ ok: true });
});

app.get('/api/admin/menu', admin, (req, res) => {
  res.json(db.prepare('SELECT m.*, c.name AS category FROM menu_items m JOIN categories c ON c.id=m.category_id ORDER BY m.id DESC').all());
});

function readItem(b) {
  const price = Number(b.price);
  if (!b.name || !b.name.trim()) throw new Error('Item name is required.');
  if (!(price > 0)) throw new Error('Enter a valid price.');
  if (!db.prepare('SELECT id FROM categories WHERE id=?').get(Number(b.category_id))) throw new Error('Choose a category.');
  return [b.name.trim(), (b.description || '').trim(), price, Number(b.category_id), (b.image || '').trim(),
    b.veg ? 1 : 0, b.available === false || b.available === 0 ? 0 : 1, b.popular ? 1 : 0];
}

app.post('/api/admin/menu', admin, (req, res) => {
  try {
    const v = readItem(req.body);
    const r = db.prepare('INSERT INTO menu_items (name,description,price,category_id,image,veg,available,popular) VALUES (?,?,?,?,?,?,?,?)').run(...v);
    res.json({ id: Number(r.lastInsertRowid) });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.put('/api/admin/menu/:id', admin, (req, res) => {
  try {
    const v = readItem(req.body);
    db.prepare('UPDATE menu_items SET name=?,description=?,price=?,category_id=?,image=?,veg=?,available=?,popular=? WHERE id=?').run(...v, Number(req.params.id));
    res.json({ ok: true });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.delete('/api/admin/menu/:id', admin, (req, res) => {
  db.prepare('DELETE FROM menu_items WHERE id=?').run(Number(req.params.id));
  res.json({ ok: true });
});

app.listen(PORT, () => console.log(`Foodie running at http://localhost:${PORT}`));
