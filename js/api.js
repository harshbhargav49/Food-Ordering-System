/* Foodie in-browser backend.
   Replaces the Node/Express server so the site runs on GitHub Pages with no setup.
   It intercepts fetch('/api/...') calls and answers them from a database kept in localStorage. */
(function () {
  const KEY = 'foodie_db_v1', SESS = 'foodie_sessions_v1';
  const STATUSES = ['Placed', 'Preparing', 'Out for delivery', 'Delivered', 'Cancelled'];
  const U = (id) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=700&q=75`;
  const round = (n) => Math.round(n * 100) / 100;
  const now = (offsetMs = 0) => new Date(Date.now() + offsetMs).toISOString().slice(0, 19).replace('T', ' ');

  async function hash(pw) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('foodie:' + pw));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  /* ---------- seed ---------- */
  async function seed() {
    const cats = ['Pizza', 'Burgers', 'Indian', 'Pasta & Noodles', 'Snacks', 'Desserts', 'Drinks'].map((name, i) => ({ id: i + 1, name }));
    const cid = (n) => cats.find((c) => c.name === n).id;
    // name, description, price, category, image, veg, rating, popular
    const rows = [
      ['Margherita Pizza', 'Hand-tossed base, San Marzano tomato sauce, fresh mozzarella and basil.', 299, 'Pizza', 'photo-1574071318508-1cdbab80d002', 1, 4.6, 1],
      ['Farmhouse Pizza', 'Loaded with capsicum, onion, mushroom, sweet corn and olives.', 379, 'Pizza', 'photo-1552539618-7eec9b4d1796', 1, 4.4, 0],
      ['Pepperoni Feast', 'Double pepperoni, mozzarella and a hint of chilli oil.', 449, 'Pizza', 'photo-1628840042765-356cda07504e', 0, 4.7, 1],
      ['Classic Cheeseburger', 'Juicy grilled patty, cheddar, lettuce, pickles and house sauce.', 219, 'Burgers', 'photo-1586190848861-99aa4a171e90', 0, 4.5, 1],
      ['Crispy Veg Burger', 'Crunchy veggie patty with tangy mayo and fresh greens.', 179, 'Burgers', 'photo-1525059696034-4967a8e1dca2', 1, 4.2, 0],
      ['Hyderabadi Chicken Biryani', 'Slow-cooked basmati rice layered with spiced chicken, served with raita.', 329, 'Indian', 'photo-1589302168068-964664d93dc0', 0, 4.8, 1],
      ['Paneer Butter Masala', 'Soft paneer cubes in a rich, creamy tomato gravy. Pairs with naan.', 289, 'Indian', 'photo-1708782341807-ed35fc16b4ea', 1, 4.5, 1],
      ['Masala Dosa', 'Crisp rice crepe filled with spiced potato, sambar and chutneys.', 149, 'Indian', 'photo-1727404496374-21f174663abb', 1, 4.4, 0],
      ['Creamy Alfredo Pasta', 'Fettuccine tossed in a silky parmesan cream sauce with garlic.', 269, 'Pasta & Noodles', 'photo-1662197480393-2a82030b7b83', 1, 4.3, 0],
      ['Hakka Noodles', 'Wok-tossed noodles with crunchy vegetables and soy.', 199, 'Pasta & Noodles', 'photo-1565976469791-9cbef1241c1f', 1, 4.1, 0],
      ['Peri Peri Fries', 'Golden fries dusted with fiery peri peri seasoning.', 129, 'Snacks', 'photo-1630384060421-cb20d0e0649d', 1, 4.3, 1],
      ['Steamed Veg Momos', 'Eight soft dumplings with a spicy red chutney.', 139, 'Snacks', 'photo-1664138218128-2dcf791a9d27', 1, 4.2, 0],
      ['Punjabi Samosa (2 pcs)', 'Flaky pastry stuffed with spiced potato and peas.', 59, 'Snacks', 'photo-1732519970445-8f2d6998961f', 1, 4.4, 0],
      ['Chocolate Lava Cake', 'Warm cake with a molten dark chocolate centre.', 149, 'Desserts', 'photo-1617305855058-336d24456869', 1, 4.7, 1],
      ['Vanilla Bean Ice Cream', 'Two scoops of real vanilla bean ice cream.', 99, 'Desserts', 'photo-1784042104673-9bef0eabc64a', 1, 4.3, 0],
      ['Cold Coffee', 'Chilled blended coffee topped with whipped cream.', 119, 'Drinks', 'photo-1461023058943-07fcbe16d735', 1, 4.4, 0],
      ['Fresh Lime Soda', 'Sweet, salted or mixed: fizzy and refreshing.', 69, 'Drinks', 'photo-1575596510825-f748919a2bf7', 1, 4.0, 0],
    ];
    const menu = rows.map((r, i) => ({ id: i + 1, name: r[0], description: r[1], price: r[2], category_id: cid(r[3]), image: U(r[4]), veg: r[5], rating: r[6], popular: r[7], available: 1 }));
    const users = [
      { id: 1, name: 'Admin', email: 'admin@food.com', phone: '9999999999', password: await hash('admin123'), role: 'admin' },
      { id: 2, name: 'Demo Customer', email: 'demo@food.com', phone: '9876543210', password: await hash('demo123'), role: 'customer' },
    ];
    const coupons = [
      { code: 'WELCOME10', percent: 10, min_order: 200, active: 1 },
      { code: 'SAVE15', percent: 15, min_order: 400, active: 1 },
      { code: 'FEAST20', percent: 20, min_order: 800, active: 1 },
    ];
    const H = 3600e3;
    const samples = [
      ['Delivered', [[1, 'Margherita Pizza', 299, 2]], -48 * H],
      ['Delivered', [[6, 'Hyderabadi Chicken Biryani', 329, 1], [17, 'Fresh Lime Soda', 69, 2]], -24 * H],
      ['Preparing', [[4, 'Classic Cheeseburger', 219, 2], [11, 'Peri Peri Fries', 129, 1]], -1 * H],
    ];
    const orders = samples.map(([status, lines, off], i) => {
      const sub = lines.reduce((s, l) => s + l[2] * l[3], 0);
      const fee = sub >= 500 ? 0 : 40, tax = round(sub * 0.05);
      return { id: i + 1, user_id: 2, status, subtotal: sub, discount: 0, delivery_fee: fee, tax, total: round(sub + fee + tax), coupon: null,
        address: '12 MG Road, Pune', phone: '9876543210', payment: 'COD', note: '', created_at: now(off),
        items: lines.map((l) => ({ item_id: l[0], name: l[1], price: l[2], qty: l[3] })) };
    });
    return { users, categories: cats, menu, coupons, orders, next: { user: 3, menu: menu.length + 1, order: orders.length + 1 } };
  }

  // Earlier versions seeded some dishes with photos that did not match the dish. Swap only those exact photos,
  // so a photo the owner set in the admin panel is never touched.
  const OLD_PHOTOS = { '1513104890138-7c749659a591': '1574071318508-1cdbab80d002', '1565299624946-b28f40a0ae38': '1552539618-7eec9b4d1796', '1568901346375-23c9450c58cd': '1586190848861-99aa4a171e90', '1550547660-d9450f859349': '1525059696034-4967a8e1dca2', '1563379091339-03b21ab4a4f8': '1589302168068-964664d93dc0', '1631452180519-c014fe946bc7': '1708782341807-ed35fc16b4ea', '1668236543090-82eba5ee5976': '1727404496374-21f174663abb', '1621996346565-e3dbc646d9a9': '1662197480393-2a82030b7b83', '1569718212165-3a8278d5f624': '1565976469791-9cbef1241c1f', '1573080496219-bb080dd4f877': '1630384060421-cb20d0e0649d', '1625220194771-7ebdea0b70b9': '1664138218128-2dcf791a9d27', '1601050690597-df0568f70950': '1732519970445-8f2d6998961f', '1624353365286-3f8d62daad51': '1617305855058-336d24456869', '1563805042-7684c019e1cb': '1784042104673-9bef0eabc64a', '1621263764928-df1444c5e859': '1575596510825-f748919a2bf7' };
  function upgradePhotos(d) {
    let changed = false;
    (d.menu || []).forEach((m) => {
      const id = String(m.image || '').match(/photo-([\w-]+)/);
      if (id && OLD_PHOTOS[id[1]]) { m.image = m.image.replace(id[1], OLD_PHOTOS[id[1]]); changed = true; }
    });
    return changed;
  }

  let db = null;
  async function load() {
    if (db) return db;
    try { db = JSON.parse(localStorage.getItem(KEY)); } catch { db = null; }
    if (!db) { db = await seed(); save(); }
    else if (upgradePhotos(db)) save();
    return db;
  }
  const save = () => localStorage.setItem(KEY, JSON.stringify(db));
  const sessions = () => { try { return JSON.parse(localStorage.getItem(SESS)) || {}; } catch { return {}; } };

  /* ---------- helpers ---------- */
  class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
  const bad = (m) => new HttpError(400, m);
  const safeUser = (u) => ({ id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role });

  function authUser(headers, needAdmin) {
    const t = ((headers && (headers.Authorization || headers.authorization)) || '').replace('Bearer ', '');
    const id = sessions()[t];
    const u = id && db.users.find((x) => x.id === id);
    if (!u) throw new HttpError(401, 'Please log in to continue.');
    if (needAdmin && u.role !== 'admin') throw new HttpError(403, 'Admins only.');
    return u;
  }
  function newSession(u) {
    const t = 'tok_' + crypto.getRandomValues(new Uint32Array(4)).join('');
    const s = sessions(); s[t] = u.id; localStorage.setItem(SESS, JSON.stringify(s));
    return { token: t, user: safeUser(u) };
  }
  function loadLines(items) {
    return (items || []).map((it) => {
      const m = db.menu.find((x) => x.id === Number(it.id));
      if (!m || !m.available) throw bad(`"${m ? m.name : 'An item'}" is no longer available.`);
      return { item_id: m.id, name: m.name, price: m.price, qty: Math.max(1, Math.min(20, parseInt(it.qty, 10) || 1)) };
    });
  }
  function priceOrder(lines, code) {
    const sub = round(lines.reduce((s, l) => s + l.price * l.qty, 0));
    let discount = 0, coupon = null, couponMsg = null;
    if (code) {
      const c = db.coupons.find((x) => x.code === String(code).toUpperCase() && x.active);
      if (!c) couponMsg = 'Invalid coupon code.';
      else if (sub < c.min_order) couponMsg = `Add items worth ₹${c.min_order} to use ${c.code}.`;
      else { discount = round((sub * c.percent) / 100); coupon = c.code; }
    }
    const after = sub - discount;
    const delivery_fee = sub === 0 || after >= 500 ? 0 : 40;
    const tax = round(after * 0.05);
    return { subtotal: sub, discount, delivery_fee, tax, total: round(after + delivery_fee + tax), coupon, couponMsg };
  }
  const catName = (id) => (db.categories.find((c) => c.id === id) || {}).name;
  const withCat = (m) => ({ ...m, category: catName(m.category_id) });

  function readItem(b) {
    const price = Number(b.price);
    if (!b.name || !String(b.name).trim()) throw bad('Item name is required.');
    if (!(price > 0)) throw bad('Enter a valid price.');
    if (!db.categories.find((c) => c.id === Number(b.category_id))) throw bad('Choose a category.');
    return { name: b.name.trim(), description: (b.description || '').trim(), price, category_id: Number(b.category_id), image: (b.image || '').trim(),
      veg: b.veg ? 1 : 0, available: b.available === false || b.available === 0 ? 0 : 1, popular: b.popular ? 1 : 0 };
  }

  /* ---------- routes ---------- */
  async function route(method, path, query, body, headers) {
    await load();
    let m;

    if (method === 'POST' && path === '/register') {
      const { name, email, phone, password } = body;
      if (!name || !email || !password) throw bad('Name, email and password are required.');
      if (!/^\S+@\S+\.\S+$/.test(email)) throw bad('Enter a valid email address.');
      if (password.length < 6) throw bad('Password must be at least 6 characters.');
      if (db.users.find((u) => u.email === email.toLowerCase())) throw new HttpError(409, 'An account with this email already exists.');
      const u = { id: db.next.user++, name: name.trim(), email: email.toLowerCase(), phone: phone || '', password: await hash(password), role: 'customer' };
      db.users.push(u); save();
      return newSession(u);
    }
    if (method === 'POST' && path === '/login') {
      const u = db.users.find((x) => x.email === String(body.email || '').toLowerCase());
      if (!u || u.password !== (await hash(body.password || ''))) throw new HttpError(401, 'Incorrect email or password.');
      return newSession(u);
    }
    if (method === 'GET' && path === '/me') return safeUser(authUser(headers));

    if (method === 'GET' && path === '/categories') return db.categories;
    if (method === 'GET' && path === '/menu') {
      const { category, q, veg, sort } = query;
      let list = db.menu.filter((x) => x.available);
      if (category && category !== 'all') list = list.filter((x) => x.category_id === Number(category));
      if (veg === '1') list = list.filter((x) => x.veg);
      if (q) { const s = q.toLowerCase(); list = list.filter((x) => x.name.toLowerCase().includes(s) || x.description.toLowerCase().includes(s)); }
      const by = { low: (a, b) => a.price - b.price, high: (a, b) => b.price - a.price, rating: (a, b) => b.rating - a.rating }[sort]
        || ((a, b) => b.popular - a.popular || a.id - b.id);
      return list.sort(by).map(withCat);
    }

    if (method === 'POST' && path === '/quote') return priceOrder(loadLines(body.items), body.coupon);

    if (method === 'POST' && path === '/orders') {
      const u = authUser(headers);
      const { items, address, phone, payment, note, coupon } = body;
      if (!items || !items.length) throw bad('Your cart is empty.');
      if (!address || address.trim().length < 8) throw bad('Please enter a full delivery address.');
      if (!/^\d{10}$/.test(String(phone || ''))) throw bad('Enter a valid 10-digit phone number.');
      const lines = loadLines(items), p = priceOrder(lines, coupon);
      const o = { id: db.next.order++, user_id: u.id, status: 'Placed', subtotal: p.subtotal, discount: p.discount, delivery_fee: p.delivery_fee,
        tax: p.tax, total: p.total, coupon: p.coupon, address: address.trim(), phone, payment: ['COD', 'UPI', 'Card'].includes(payment) ? payment : 'COD',
        note: note || '', created_at: now(), items: lines };
      db.orders.push(o); save();
      return { id: o.id, total: o.total };
    }
    if (method === 'GET' && path === '/orders/mine') {
      const u = authUser(headers);
      return db.orders.filter((o) => o.user_id === u.id).sort((a, b) => b.id - a.id);
    }
    if ((m = path.match(/^\/orders\/(\d+)\/cancel$/)) && method === 'POST') {
      const u = authUser(headers);
      const o = db.orders.find((x) => x.id === +m[1] && x.user_id === u.id);
      if (!o) throw new HttpError(404, 'Order not found.');
      if (o.status !== 'Placed') throw bad('This order can no longer be cancelled.');
      o.status = 'Cancelled'; save();
      return { ok: true };
    }

    /* admin */
    if (method === 'GET' && path === '/admin/stats') {
      authUser(headers, true);
      const live = db.orders.filter((o) => o.status !== 'Cancelled');
      const rev = live.reduce((s, o) => s + o.total, 0);
      const tally = {};
      live.forEach((o) => o.items.forEach((i) => { tally[i.name] = (tally[i.name] || 0) + i.qty; }));
      const by = {};
      db.orders.forEach((o) => { by[o.status] = (by[o.status] || 0) + 1; });
      return {
        revenue: round(rev), orders: db.orders.length,
        pending: db.orders.filter((o) => ['Placed', 'Preparing', 'Out for delivery'].includes(o.status)).length,
        customers: db.users.filter((u) => u.role === 'customer').length,
        avgOrder: db.orders.length ? round(rev / db.orders.length) : 0,
        top: Object.entries(tally).map(([name, qty]) => ({ name, qty })).sort((a, b) => b.qty - a.qty).slice(0, 5),
        byStatus: Object.entries(by).map(([status, n]) => ({ status, n })),
      };
    }
    if (method === 'GET' && path === '/admin/orders') {
      authUser(headers, true);
      return db.orders.slice().sort((a, b) => b.id - a.id).map((o) => ({ ...o, customer: (db.users.find((u) => u.id === o.user_id) || {}).name || 'Unknown' }));
    }
    if ((m = path.match(/^\/admin\/orders\/(\d+)\/status$/)) && method === 'PUT') {
      authUser(headers, true);
      if (!STATUSES.includes(body.status)) throw bad('Invalid status.');
      const o = db.orders.find((x) => x.id === +m[1]); if (o) o.status = body.status; save();
      return { ok: true };
    }
    if (method === 'GET' && path === '/admin/menu') { authUser(headers, true); return db.menu.slice().sort((a, b) => b.id - a.id).map(withCat); }
    if (method === 'POST' && path === '/admin/menu') {
      authUser(headers, true);
      const it = { id: db.next.menu++, rating: 4.2, ...readItem(body) };
      db.menu.push(it); save();
      return { id: it.id };
    }
    if ((m = path.match(/^\/admin\/menu\/(\d+)$/))) {
      authUser(headers, true);
      const id = +m[1];
      if (method === 'PUT') { const it = db.menu.find((x) => x.id === id); if (it) Object.assign(it, readItem(body)); save(); return { ok: true }; }
      if (method === 'DELETE') { db.menu = db.menu.filter((x) => x.id !== id); save(); return { ok: true }; }
    }
    throw new HttpError(404, 'Not found.');
  }

  /* ---------- fetch interception ---------- */
  const realFetch = window.fetch.bind(window);
  window.fetch = async (input, init = {}) => {
    const url = typeof input === 'string' ? input : input.url;
    const mt = url.match(/(?:^|\/)api(\/[^?]*)(?:\?(.*))?$/);
    if (!mt) return realFetch(input, init);
    const query = Object.fromEntries(new URLSearchParams(mt[2] || ''));
    let status = 200, data;
    try {
      data = await route((init.method || 'GET').toUpperCase(), mt[1], query, init.body ? JSON.parse(init.body) : {}, init.headers);
    } catch (e) {
      status = e.status || 500; data = { error: e.message };
    }
    return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
  };
})();
