/* Foodie customer app */
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rupee = (n) => '₹' + Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const EMOJI = { Pizza: '🍕', Burgers: '🍔', Indian: '🍛', 'Pasta & Noodles': '🍝', Snacks: '🍟', Desserts: '🍰', Drinks: '🥤' };

const state = {
  token: localStorage.getItem('token'),
  user: JSON.parse(localStorage.getItem('user') || 'null'),
  cart: JSON.parse(localStorage.getItem('cart') || '{}'),
  menu: [], categories: [], category: 'all', veg: false, coupon: '', couponMsg: null, quote: null,
};

async function api(url, opts = {}) {
  const res = await fetch(url, {
    method: opts.method || 'GET',
    headers: { 'Content-Type': 'application/json', ...(state.token ? { Authorization: 'Bearer ' + state.token } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && state.token) logout(true);
  if (!res.ok) throw new Error(data.error || 'Something went wrong.');
  return data;
}

function toast(msg, bad) {
  const t = document.createElement('div');
  t.className = 'toast' + (bad ? ' bad' : '');
  t.textContent = msg;
  $('#toasts').appendChild(t);
  setTimeout(() => t.remove(), 2800);
}

/* ---------- auth ---------- */
function setAuth(token, user) {
  state.token = token; state.user = user;
  localStorage.setItem('token', token); localStorage.setItem('user', JSON.stringify(user));
  renderAuth();
}
function logout(silent) {
  state.token = null; state.user = null;
  localStorage.removeItem('token'); localStorage.removeItem('user');
  renderAuth();
  if (!silent) toast('Logged out');
  showView('home');
}
function renderAuth() {
  const a = $('#authArea');
  if (state.user) {
    a.innerHTML = `<div class="user-chip"><div class="avatar">${esc(state.user.name[0].toUpperCase())}</div><span class="nm">${esc(state.user.name.split(' ')[0])}</span>
      ${state.user.role === 'admin' ? '<a class="btn btn-ghost btn-sm" href="admin.html">Admin</a>' : ''}
      <button class="btn btn-ghost btn-sm" id="logoutBtn">Log out</button></div>`;
    $('#logoutBtn').onclick = () => logout();
  } else {
    a.innerHTML = '<button class="btn btn-ghost" id="loginBtn">Log in</button>';
    $('#loginBtn').onclick = () => openAuth('login');
  }
}

function openModal(html, wide) {
  const box = $('#modalBox');
  box.className = 'modal-box' + (wide ? ' wide' : '');
  box.innerHTML = html;
  $('#modal').classList.add('show');
}
function closeModal() { $('#modal').classList.remove('show'); }
$('#modal').addEventListener('mousedown', (e) => { if (e.target.id === 'modal') closeModal(); });

function openAuth(mode, after) {
  const reg = mode === 'register';
  openModal(`
    <h2>${reg ? 'Create account' : 'Welcome back'}</h2>
    <p class="sub">${reg ? 'Sign up to place your first order.' : 'Log in to order and track your food.'}</p>
    <div id="authErr"></div>
    <form id="authForm" novalidate>
      ${reg ? '<div class="field"><label>Full name</label><input name="name" placeholder="Your name" required></div>' : ''}
      <div class="field"><label>Email</label><input name="email" type="email" placeholder="you@example.com" required></div>
      ${reg ? '<div class="field"><label>Phone (optional)</label><input name="phone" inputmode="numeric" maxlength="10" placeholder="10-digit mobile number"></div>' : ''}
      <div class="field"><label>Password</label><input name="password" type="password" placeholder="${reg ? 'At least 6 characters' : 'Your password'}" required></div>
      <button class="btn btn-primary btn-block" type="submit">${reg ? 'Sign up' : 'Log in'}</button>
    </form>
    <div class="switch">${reg ? 'Already have an account? <a id="sw">Log in</a>' : 'New here? <a id="sw">Create an account</a>'}</div>
    ${reg ? '' : '<div class="demo-box"><b>Demo login:</b> demo@food.com / demo123</div>'}
  `);
  $('#sw').onclick = () => openAuth(reg ? 'login' : 'register', after);
  $('#authForm').onsubmit = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target));
    try {
      const r = await api(reg ? '/api/register' : '/api/login', { method: 'POST', body });
      setAuth(r.token, r.user);
      closeModal();
      toast(`Welcome, ${r.user.name.split(' ')[0]}!`);
      if (after) after();
    } catch (err) { $('#authErr').innerHTML = `<div class="err">${esc(err.message)}</div>`; }
  };
}

/* ---------- menu ---------- */
async function loadCategories() {
  state.categories = await api('/api/categories');
  $('#chips').innerHTML = [{ id: 'all', name: 'All' }, ...state.categories]
    .map((c) => `<button class="chip ${String(state.category) === String(c.id) ? 'active' : ''}" data-id="${c.id}">${EMOJI[c.name] || '🍽️'} ${esc(c.name)}</button>`).join('');
  document.querySelectorAll('.chip').forEach((b) => b.onclick = () => { state.category = b.dataset.id; loadCategories(); loadMenu(); });
}

async function loadMenu() {
  const grid = $('#menuGrid');
  grid.innerHTML = '<div class="skeleton"></div>'.repeat(4);
  const p = new URLSearchParams({ category: state.category, q: $('#q').value.trim(), sort: $('#sort').value, veg: state.veg ? 1 : 0 });
  try { state.menu = await api('/api/menu?' + p); } catch (e) { grid.innerHTML = `<div class="empty"><b>Could not load the menu</b>${esc(e.message)}</div>`; return; }
  if (!state.menu.length) { grid.innerHTML = '<div class="empty" style="grid-column:1/-1"><b>No dishes found</b>Try a different search or category.</div>'; return; }
  grid.innerHTML = state.menu.map(cardHtml).join('');
  bindMenu();
}

function cardHtml(m) {
  const q = state.cart[m.id]?.qty || 0;
  return `<article class="card">
    <div class="card-img">
      <div class="fallback">${EMOJI[m.category] || '🍽️'}</div>
      <img src="${esc(m.image)}" alt="${esc(m.name)}" loading="lazy" onerror="this.remove()">
      <span class="tag"><span class="veg-dot ${m.veg ? '' : 'non'}"></span>${m.veg ? 'Veg' : 'Non-veg'}</span>
      ${m.popular ? '<span class="pop">Bestseller</span>' : ''}
    </div>
    <div class="card-body">
      <div class="card-top"><h3>${esc(m.name)}</h3><span class="rate">★ ${m.rating.toFixed(1)}</span></div>
      <p>${esc(m.description)}</p>
      <div class="card-foot"><span class="price">${rupee(m.price)}</span><span data-ctl="${m.id}">${ctl(m.id, q)}</span></div>
    </div></article>`;
}
const ctl = (id, q) => q
  ? `<span class="qty"><button data-dec="${id}">−</button><span>${q}</span><button data-inc="${id}">+</button></span>`
  : `<button class="add" data-add="${id}">Add +</button>`;

function bindMenu() {
  $('#menuGrid').onclick = (e) => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.add) addToCart(+t.dataset.add);
    if (t.dataset.inc) changeQty(+t.dataset.inc, 1);
    if (t.dataset.dec) changeQty(+t.dataset.dec, -1);
  };
}

/* ---------- cart ---------- */
function saveCart() { localStorage.setItem('cart', JSON.stringify(state.cart)); }
function cartCount() { return Object.values(state.cart).reduce((s, i) => s + i.qty, 0); }
function addToCart(id) {
  const m = state.menu.find((x) => x.id === id) || state.cart[id];
  if (!m) return;
  state.cart[id] = state.cart[id] || { id, name: m.name, price: m.price, image: m.image, qty: 0 };
  state.cart[id].qty++;
  afterCartChange(id);
  toast(`${m.name} added`);
}
function changeQty(id, d) {
  if (!state.cart[id]) return;
  state.cart[id].qty += d;
  if (state.cart[id].qty <= 0) delete state.cart[id];
  else if (state.cart[id].qty > 20) state.cart[id].qty = 20;
  afterCartChange(id);
}
function afterCartChange(id) {
  saveCart();
  $('#cartCount').textContent = cartCount();
  const slot = document.querySelector(`[data-ctl="${id}"]`);
  if (slot) slot.innerHTML = ctl(id, state.cart[id]?.qty || 0);
  if ($('#drawer').classList.contains('show')) renderCart();
}

function openCart() { $('#drawer').classList.add('show'); $('#overlay').classList.add('show'); renderCart(); }
function closeCart() { $('#drawer').classList.remove('show'); $('#overlay').classList.remove('show'); }
$('#cartBtn').onclick = openCart; $('#closeCart').onclick = closeCart; $('#overlay').onclick = closeCart;

async function renderCart() {
  const items = Object.values(state.cart);
  const body = $('#cartBody'), foot = $('#cartFoot');
  if (!items.length) {
    body.innerHTML = '<div class="empty"><div style="font-size:3rem">🛒</div><b>Your cart is empty</b>Add something tasty from the menu.</div>';
    foot.innerHTML = ''; state.quote = null; return;
  }
  body.innerHTML = items.map((i) => `<div class="line-item">
      ${i.image ? `<img src="${esc(i.image)}" alt="" onerror="this.outerHTML='<div class=ph></div>'">` : '<div class="ph"></div>'}
      <div class="info"><b>${esc(i.name)}</b><small>${rupee(i.price)} each</small></div>
      <span class="qty"><button data-d="${i.id}">−</button><span>${i.qty}</span><button data-i="${i.id}">+</button></span></div>`).join('');
  body.onclick = (e) => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.i) changeQty(+t.dataset.i, 1);
    if (t.dataset.d) changeQty(+t.dataset.d, -1);
  };
  try {
    state.quote = await api('/api/quote', { method: 'POST', body: { items: items.map((i) => ({ id: i.id, qty: i.qty })), coupon: state.coupon } });
  } catch (e) {
    // an item became unavailable: drop it
    toast(e.message, true); state.cart = {}; saveCart(); $('#cartCount').textContent = 0; return renderCart();
  }
  const q = state.quote;
  if (state.coupon && !q.coupon) state.couponMsg = { bad: true, text: q.couponMsg };
  else if (q.coupon) state.couponMsg = { text: `${q.coupon} applied. You saved ${rupee(q.discount)}.` };
  foot.innerHTML = `
    <div class="coupon"><input id="couponIn" placeholder="Coupon code" value="${esc(state.coupon)}"><button class="btn btn-ghost btn-sm" id="applyCoupon">Apply</button></div>
    ${state.couponMsg ? `<div class="coupon-msg ${state.couponMsg.bad ? 'bad' : 'ok'}">${esc(state.couponMsg.text)}</div>` : ''}
    <div class="sum">
      <div><span>Subtotal</span><span>${rupee(q.subtotal)}</span></div>
      ${q.discount ? `<div class="disc"><span>Discount</span><span>− ${rupee(q.discount)}</span></div>` : ''}
      <div><span>Delivery</span><span>${q.delivery_fee ? rupee(q.delivery_fee) : 'Free'}</span></div>
      <div><span>GST (5%)</span><span>${rupee(q.tax)}</span></div>
      <div class="total"><span>Total</span><span>${rupee(q.total)}</span></div>
    </div>
    <button class="btn btn-primary btn-block" id="checkoutBtn">Proceed to checkout</button>`;
  $('#applyCoupon').onclick = () => { state.coupon = $('#couponIn').value.trim().toUpperCase(); state.couponMsg = null; renderCart(); };
  $('#checkoutBtn').onclick = () => { closeCart(); startCheckout(); };
}

/* ---------- checkout ---------- */
function startCheckout() {
  if (!cartCount()) return toast('Your cart is empty', true);
  if (!state.token) { toast('Please log in to place your order'); return openAuth('login', startCheckout); }
  const q = state.quote;
  let pay = 'COD';
  openModal(`
    <h2>Checkout</h2><p class="sub">Tell us where to deliver your food.</p>
    <div id="coErr"></div>
    <form id="coForm" novalidate>
      <div class="field"><label>Delivery address</label><textarea name="address" rows="2" placeholder="House no, street, area, city, pincode" required></textarea></div>
      <div class="row">
        <div class="field"><label>Phone</label><input name="phone" inputmode="numeric" maxlength="10" value="${esc(state.user.phone || '')}" placeholder="10-digit number" required></div>
        <div class="field"><label>Note (optional)</label><input name="note" placeholder="Less spicy, no onion..."></div>
      </div>
      <div class="field"><label>Payment method</label></div>
      <div class="pay-opts" style="margin-top:-8px">
        <button type="button" class="pay-opt on" data-p="COD">💵 Cash</button>
        <button type="button" class="pay-opt" data-p="UPI">📱 UPI</button>
        <button type="button" class="pay-opt" data-p="Card">💳 Card</button>
      </div>
      <div class="sum"><div class="total"><span>Amount to pay</span><span>${rupee(q.total)}</span></div></div>
      <button class="btn btn-primary btn-block" type="submit">Place order</button>
    </form>`, true);
  document.querySelectorAll('.pay-opt').forEach((b) => b.onclick = () => {
    pay = b.dataset.p; document.querySelectorAll('.pay-opt').forEach((x) => x.classList.toggle('on', x === b));
  });
  $('#coForm').onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const btn = e.target.querySelector('button[type=submit]'); btn.disabled = true; btn.textContent = 'Placing order...';
    try {
      const r = await api('/api/orders', { method: 'POST', body: { ...f, payment: pay, coupon: state.quote?.coupon || '', items: Object.values(state.cart).map((i) => ({ id: i.id, qty: i.qty })) } });
      state.cart = {}; state.coupon = ''; state.couponMsg = null; saveCart();
      $('#cartCount').textContent = 0;
      loadMenu();
      openModal(`<div class="success"><div class="check">✓</div><h2>Order placed!</h2>
        <p class="sub">Order #${r.id} for ${rupee(r.total)} is confirmed. The kitchen is on it.</p>
        <button class="btn btn-primary btn-block" id="trackBtn">Track my order</button></div>`);
      $('#trackBtn').onclick = () => { closeModal(); showView('orders'); };
    } catch (err) {
      btn.disabled = false; btn.textContent = 'Place order';
      $('#coErr').innerHTML = `<div class="err">${esc(err.message)}</div>`;
    }
  };
}

/* ---------- orders ---------- */
const FLOW = ['Placed', 'Preparing', 'Out for delivery', 'Delivered'];
const sClass = (s) => 's-' + s.split(' ')[0];
const fmtDate = (d) => new Date(d.replace(' ', 'T') + 'Z').toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

async function loadOrders() {
  const box = $('#ordersList');
  if (!state.token) {
    box.innerHTML = '<div class="empty"><b>Log in to see your orders</b><button class="btn btn-primary" style="margin-top:14px" id="lo">Log in</button></div>';
    $('#lo').onclick = () => openAuth('login', loadOrders); return;
  }
  box.innerHTML = '<div class="skeleton" style="height:180px"></div>';
  let orders;
  try { orders = await api('/api/orders/mine'); } catch (e) { box.innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
  if (!orders.length) { box.innerHTML = '<div class="empty"><div style="font-size:3rem">🍽️</div><b>No orders yet</b>Your orders will show up here.</div>'; return; }
  box.innerHTML = orders.map((o) => {
    const idx = FLOW.indexOf(o.status);
    return `<div class="order">
      <div class="order-head"><div><b>Order #${o.id}</b><small>${fmtDate(o.created_at)} · ${esc(o.payment)}</small></div><span class="badge ${sClass(o.status)}">${esc(o.status)}</span></div>
      ${o.status === 'Cancelled' ? '' : `<div class="track">${FLOW.map((s, i) => `<div class="step ${i <= idx ? 'done' : ''}">${s}</div>`).join('')}</div>`}
      <div class="order-items">${o.items.map((i) => `<div><span>${i.qty} × ${esc(i.name)}</span><span>${rupee(i.price * i.qty)}</span></div>`).join('')}</div>
      <div class="order-foot"><span><small style="color:var(--muted)">Deliver to:</small> ${esc(o.address)}</span>
        <span style="display:flex;gap:10px;align-items:center"><b class="serif" style="font-size:1.2rem">${rupee(o.total)}</b>
        ${o.status === 'Placed' ? `<button class="btn btn-danger btn-sm" data-cancel="${o.id}">Cancel</button>` : ''}
        <button class="btn btn-ghost btn-sm" data-again="${o.id}">Order again</button></span></div></div>`;
  }).join('');
  box.onclick = async (e) => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.cancel) {
      try { await api(`/api/orders/${t.dataset.cancel}/cancel`, { method: 'POST' }); toast('Order cancelled'); loadOrders(); } catch (err) { toast(err.message, true); }
    }
    if (t.dataset.again) {
      const o = orders.find((x) => x.id == t.dataset.again);
      const all = await api('/api/menu');
      o.items.forEach((li) => { const m = all.find((x) => x.name === li.name); if (m) { state.menu.push(m); for (let k = 0; k < li.qty; k++) addToCart(m.id); } });
      openCart();
    }
  };
}

/* ---------- views ---------- */
function showView(v) {
  $('#viewHome').classList.toggle('hidden', v !== 'home');
  $('#viewOrders').classList.toggle('hidden', v !== 'orders');
  document.querySelectorAll('.nav-links a').forEach((a) => a.classList.toggle('active', a.dataset.view === v));
  if (v === 'orders') loadOrders();
  window.scrollTo({ top: 0 });
}
document.querySelectorAll('[data-view]').forEach((a) => a.onclick = (e) => { e.preventDefault(); showView(a.dataset.view); });

let timer;
$('#q').oninput = () => { clearTimeout(timer); timer = setTimeout(loadMenu, 250); };
$('#sort').onchange = loadMenu;
$('#vegToggle').onclick = (e) => { state.veg = !state.veg; e.currentTarget.classList.toggle('on', state.veg); loadMenu(); };
$('#heroCoupon').onclick = () => { state.coupon = 'WELCOME10'; toast('WELCOME10 will be applied in your cart'); };

(async function init() {
  renderAuth();
  $('#cartCount').textContent = cartCount();
  await loadCategories();
  await loadMenu();
})();
