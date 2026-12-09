/* Foodie customer app */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rupee = (n) => '₹' + Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const FREE_FROM = 500;

const state = {
  token: localStorage.getItem('token'),
  user: JSON.parse(localStorage.getItem('user') || 'null'),
  cart: JSON.parse(localStorage.getItem('cart') || '{}'),
  all: [], menu: [], categories: [], category: 'all', veg: false,
  coupon: localStorage.getItem('coupon') || '', couponMsg: null, quote: null,
  authMode: 'login', afterAuth: null,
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
  t.innerHTML = icon(bad ? 'alert' : 'check') + `<span>${esc(msg)}</span>`;
  $('#toasts').appendChild(t);
  setTimeout(() => t.remove(), 2800);
}

/* ---------- layers (drawer, modal, auth) ---------- */
const layers = [];
function openLayer(el, focusSel) {
  if (!layers.includes(el)) layers.push(el);
  el.lastFocus = document.activeElement;
  el.classList.add('is-open');
  el.setAttribute('aria-hidden', 'false');
  if (el.id === 'drawer') $('#scrim').classList.add('is-open');
  document.body.classList.add('no-scroll');
  setTimeout(() => { const f = (focusSel && $(focusSel, el)) || $('input, textarea, button', el); f && f.focus({ preventScroll: true }); }, 80);
}
function closeLayer(el) {
  const i = layers.indexOf(el);
  if (i > -1) layers.splice(i, 1);
  el.classList.remove('is-open');
  el.setAttribute('aria-hidden', 'true');
  if (el.id === 'drawer') $('#scrim').classList.remove('is-open');
  if (!layers.length) document.body.classList.remove('no-scroll');
  if (el.lastFocus && document.contains(el.lastFocus)) el.lastFocus.focus({ preventScroll: true });
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && layers.length) closeLayer(layers[layers.length - 1]);
  if (e.key === 'Tab' && layers.length) { // keep focus inside the open layer
    const top = layers[layers.length - 1];
    const f = $$('a[href], button:not([disabled]), input, select, textarea', top).filter((x) => x.offsetParent !== null);
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  }
});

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
  if (!silent) toast('You have logged out');
  if (location.hash === '#orders') loadOrders();
}
function renderAuth() {
  const a = $('#authArea');
  if (state.user) {
    const first = state.user.name.split(' ')[0];
    a.innerHTML = `<span class="avatar" aria-hidden="true">${esc(first[0].toUpperCase())}</span><span class="user-name">${esc(first)}</span>
      ${state.user.role === 'admin' ? '<a class="btn btn-outline btn-sm" href="admin.html">Admin</a>' : ''}
      <button class="icon-btn" id="logoutBtn" aria-label="Log out" title="Log out">${icon('logout')}</button>`;
    $('#logoutBtn').onclick = () => logout();
  } else {
    a.innerHTML = `<button class="btn btn-outline btn-sm" id="loginBtn">${icon('users')}<span class="login-text">Log in</span></button>`;
    $('#loginBtn').onclick = () => openAuth('login');
    $('#loginBtn').setAttribute('aria-label', 'Log in');
  }
}

const AUTH_COPY = {
  login: ['Welcome back', 'Log in to order and track your food.', 'Log in'],
  register: ['Create your account', 'Sign up in under a minute to place your first order.', 'Create account'],
};
function pwField(name, label, ph, auto) {
  return `<div class="field"><label for="f-${name}">${label}</label><div class="pw">
    <input class="input" id="f-${name}" name="${name}" type="password" placeholder="${ph}" autocomplete="${auto}" required>
    <button type="button" class="pw-toggle" aria-label="Show password" aria-pressed="false">${icon('eye')}</button></div></div>`;
}
function setAuthMode(mode) {
  state.authMode = mode;
  const [title, sub, cta] = AUTH_COPY[mode];
  const reg = mode === 'register';
  $('#authTabs').dataset.mode = mode;
  $('#tabLogin').setAttribute('aria-selected', String(!reg));
  $('#tabRegister').setAttribute('aria-selected', String(reg));
  $('#authTitle').textContent = title;
  $('#authSub').textContent = sub;
  $('#authErr').innerHTML = '';
  $('#demoBox').hidden = reg;
  $('#authForm').setAttribute('aria-labelledby', reg ? 'tabRegister' : 'tabLogin');
  $('#authForm').innerHTML = `
    ${reg ? '<div class="field"><label for="f-name">Full name</label><input class="input" id="f-name" name="name" placeholder="Your name" autocomplete="name" required></div>' : ''}
    <div class="field"><label for="f-email">Email</label><input class="input" id="f-email" name="email" type="email" placeholder="you@example.com" autocomplete="email" required></div>
    ${reg ? '<div class="field"><label for="f-phone">Phone <span class="muted">(optional)</span></label><input class="input" id="f-phone" name="phone" inputmode="numeric" maxlength="10" placeholder="10-digit mobile number" autocomplete="tel"></div>' : ''}
    ${pwField('password', 'Password', reg ? 'At least 6 characters' : 'Your password', reg ? 'new-password' : 'current-password')}
    <button class="btn btn-primary btn-block" type="submit">${cta}<i data-i="right"></i></button>`;
  paintIcons($('#authForm'));
}
function openAuth(mode = 'login', after = null) {
  state.afterAuth = after;
  setAuthMode(mode);
  openLayer($('#auth'), 'input');
}
$('#authTabs').addEventListener('click', (e) => {
  const b = e.target.closest('[data-mode]');
  if (b && b.tagName === 'BUTTON') { setAuthMode(b.dataset.mode); $('input', $('#authForm')).focus(); }
});
$('#authTabs').addEventListener('keydown', (e) => {
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { const m = state.authMode === 'login' ? 'register' : 'login'; setAuthMode(m); $(m === 'login' ? '#tabLogin' : '#tabRegister').focus(); }
});
$('#auth').addEventListener('click', (e) => {
  if (e.target.closest('[data-close-auth]')) { e.preventDefault(); closeLayer($('#auth')); }
  const t = e.target.closest('.pw-toggle');
  if (t) {
    const inp = t.previousElementSibling, show = inp.type === 'password';
    inp.type = show ? 'text' : 'password';
    t.setAttribute('aria-pressed', String(show));
    t.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    t.innerHTML = icon(show ? 'eyeOff' : 'eye');
  }
});
$('#fillDemo').onclick = () => { $('#f-email').value = 'demo@food.com'; $('#f-password').value = 'demo123'; $('#authForm').requestSubmit(); };
$('#authForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const reg = state.authMode === 'register';
  const body = Object.fromEntries(new FormData(e.target));
  const btn = $('button[type=submit]', e.target);
  btn.disabled = true;
  try {
    const r = await api(reg ? '/api/register' : '/api/login', { method: 'POST', body });
    setAuth(r.token, r.user);
    closeLayer($('#auth'));
    toast(reg ? `Account created. Welcome, ${r.user.name.split(' ')[0]}!` : `Welcome back, ${r.user.name.split(' ')[0]}!`);
    const next = state.afterAuth; state.afterAuth = null;
    if (next) next();
    else if (location.hash === '#orders') loadOrders();
  } catch (err) {
    $('#authErr').innerHTML = `<div class="alert">${icon('alert')}<span>${esc(err.message)}</span></div>`;
  } finally { btn.disabled = false; }
});
document.addEventListener('click', (e) => { const b = e.target.closest('[data-open-auth]'); if (b) openAuth(b.dataset.openAuth); });

/* ---------- menu ---------- */
function renderCategories() {
  const thumb = (cid) => state.all.find((m) => m.category_id === cid)?.image;
  const list = [{ id: 'all', name: 'All dishes' }, ...state.categories];
  $('#cats').innerHTML = list.map((c) => {
    const img = c.id === 'all' ? '' : thumb(c.id);
    return `<button class="cat" data-id="${c.id}" aria-pressed="${String(state.category) === String(c.id)}">
      <span class="cat-thumb">${img ? `<img src="${esc(img.replace('w=700', 'w=200'))}" alt="" loading="lazy">` : icon('grid')}</span>
      <span class="cat-name">${esc(c.name)}</span></button>`;
  }).join('');
}
$('#cats').addEventListener('click', (e) => {
  const b = e.target.closest('.cat'); if (!b) return;
  state.category = b.dataset.id;
  $$('.cat').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  loadMenu();
});

async function loadMenu() {
  const grid = $('#dishes');
  grid.setAttribute('aria-busy', 'true');
  if (!state.menu.length) grid.innerHTML = '<div class="skeleton"></div>'.repeat(4);
  const p = new URLSearchParams({ category: state.category, q: $('#q').value.trim(), sort: $('#sort').value, veg: state.veg ? 1 : 0 });
  try { state.menu = await api('/api/menu?' + p); }
  catch (e) { grid.innerHTML = emptyHtml('alert', 'The menu could not load', e.message); return; }
  grid.removeAttribute('aria-busy');
  $('#resultCount').textContent = `${state.menu.length} ${state.menu.length === 1 ? 'dish' : 'dishes'}`;
  grid.innerHTML = state.menu.length
    ? state.menu.map(dishHtml).join('')
    : emptyHtml('search', 'No dishes match', 'Try another word or category, or turn off Veg only.', '<button class="btn btn-outline" id="clearFilters">Clear filters</button>');
  const cf = $('#clearFilters');
  if (cf) cf.onclick = () => { $('#q').value = ''; state.category = 'all'; state.veg = false; $('#vegToggle').setAttribute('aria-pressed', 'false'); renderCategories(); loadMenu(); };
}

const emptyHtml = (ic, title, text, extra = '') =>
  `<div class="empty"><div class="empty-icon">${icon(ic)}</div><h3>${esc(title)}</h3><p>${esc(text)}</p>${extra}</div>`;

function dishHtml(m) {
  const q = state.cart[m.id]?.qty || 0;
  return `<article class="dish">
    <div class="dish-media">
      <div class="ph">${icon('plate')}</div>
      <img src="${esc(m.image)}" alt="${esc(m.name)}" loading="lazy" onerror="this.remove()">
      <span class="tag"><span class="vg ${m.veg ? '' : 'nv'}" aria-hidden="true"></span>${m.veg ? 'Veg' : 'Non-veg'}</span>
      ${m.popular ? '<span class="tag tag-best">Bestseller</span>' : ''}
    </div>
    <div class="dish-body">
      <div class="dish-meta"><span>${esc(m.category)}</span><span class="rating" aria-label="Rated ${m.rating.toFixed(1)} out of 5">${icon('star')}${m.rating.toFixed(1)}</span></div>
      <h3>${esc(m.name)}</h3>
      <p>${esc(m.description)}</p>
      <div class="dish-foot"><span class="price">${rupee(m.price)}</span><span data-ctl="${m.id}">${ctl(m.id, q, m.name)}</span></div>
    </div></article>`;
}
function ctl(id, q, name = '') {
  return q
    ? `<span class="stepper"><button data-dec="${id}" aria-label="Remove one ${esc(name)}">${icon('minus')}</button><output aria-live="polite">${q}</output><button data-inc="${id}" aria-label="Add one more ${esc(name)}">${icon('plus')}</button></span>`
    : `<button class="add-btn" data-add="${id}" aria-label="Add ${esc(name)} to cart">${icon('plus')}Add</button>`;
}
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-add],[data-inc],[data-dec]'); if (!t) return;
  if (t.dataset.add) addToCart(+t.dataset.add);
  if (t.dataset.inc) changeQty(+t.dataset.inc, 1);
  if (t.dataset.dec) changeQty(+t.dataset.dec, -1);
});

function renderPick() {
  const m = state.all.filter((x) => x.popular).sort((a, b) => b.rating - a.rating)[0];
  if (!m) return;
  $('#pick').innerHTML = `<div class="pick-media"><img src="${esc(m.image)}" alt="${esc(m.name)}"></div>
    <div class="pick-body"><div><span class="pick-label">Chef's pick · ${icon('star')} ${m.rating.toFixed(1)}</span><h2>${esc(m.name)}</h2><p class="pick-price">${rupee(m.price)}</p></div>
    <span data-ctl="${m.id}">${ctl(m.id, state.cart[m.id]?.qty || 0, m.name)}</span></div>`;
  $('.pick-label .i', $('#pick')).style.cssText = 'width:13px;height:13px;vertical-align:-1px';
}

/* ---------- cart ---------- */
function saveCart() { localStorage.setItem('cart', JSON.stringify(state.cart)); }
const cartItems = () => Object.values(state.cart);
const cartCount = () => cartItems().reduce((s, i) => s + i.qty, 0);
const cartSubtotal = () => cartItems().reduce((s, i) => s + i.qty * i.price, 0);

function addToCart(id) {
  const m = state.all.find((x) => x.id === id) || state.cart[id];
  if (!m) return;
  state.cart[id] = state.cart[id] || { id, name: m.name, price: m.price, image: m.image, qty: 0 };
  state.cart[id].qty = Math.min(20, state.cart[id].qty + 1);
  afterCartChange(id);
  toast(`${m.name} added to cart`);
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
  updateCartUI(true);
  $$(`[data-ctl="${id}"]`).forEach((slot) => {
    const had = slot.contains(document.activeElement);
    const name = state.all.find((x) => x.id === id)?.name || '';
    slot.innerHTML = ctl(id, state.cart[id]?.qty || 0, name);
    if (had) ($('[data-inc]', slot) || $('[data-add]', slot))?.focus();
  });
  if ($('#drawer').classList.contains('is-open')) renderCart();
}
function updateCartUI(bump) {
  const n = cartCount();
  const c = $('#cartCount');
  c.textContent = n;
  $('#cartBtn').setAttribute('aria-label', `Open cart, ${n} ${n === 1 ? 'item' : 'items'}`);
  if (bump) { c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); }
  const bar = $('#cartBar');
  bar.classList.toggle('show', n > 0);
  bar.tabIndex = n > 0 ? 0 : -1;
  document.body.classList.toggle('has-cart', n > 0);
  $('#cartBarCount').textContent = `${n} ${n === 1 ? 'item' : 'items'}`;
  $('#cartBarTotal').textContent = `${rupee(cartSubtotal())} plus taxes`;
}

function openCart() { renderCart(); openLayer($('#drawer'), '#closeCart'); }
$('#cartBtn').onclick = openCart;
$('#cartBar').onclick = openCart;
$('#closeCart').onclick = () => closeLayer($('#drawer'));
$('#scrim').onclick = () => closeLayer($('#drawer'));

async function renderCart() {
  const items = cartItems();
  const body = $('#cartBody'), foot = $('#cartFoot');
  if (!items.length) {
    body.innerHTML = emptyHtml('bag', 'Your cart is empty', 'Add a dish from the menu and it will show up here.', '<button class="btn btn-dark" id="browseBtn">Browse the menu</button>');
    $('#browseBtn').onclick = () => { closeLayer($('#drawer')); location.hash = '#menu'; };
    foot.innerHTML = ''; state.quote = null; return;
  }
  body.innerHTML = items.map((i) => `<div class="line">
      ${i.image ? `<img src="${esc(i.image.replace('w=700', 'w=160'))}" alt="" onerror="this.outerHTML='<div class=ph></div>'">` : '<div class="ph"></div>'}
      <div><div class="line-name">${esc(i.name)}</div><div class="line-price">${rupee(i.price)} × ${i.qty} = <b>${rupee(i.price * i.qty)}</b></div></div>
      <span class="stepper soft"><button data-dec="${i.id}" aria-label="Remove one ${esc(i.name)}">${icon('minus')}</button><output>${i.qty}</output><button data-inc="${i.id}" aria-label="Add one more ${esc(i.name)}">${icon('plus')}</button></span></div>`).join('');

  try {
    state.quote = await api('/api/quote', { method: 'POST', body: { items: items.map((i) => ({ id: i.id, qty: i.qty })), coupon: state.coupon } });
  } catch (e) {
    toast(e.message, true); state.cart = {}; saveCart(); updateCartUI(); return renderCart();
  }
  const q = state.quote;
  if (state.coupon && !q.coupon) state.couponMsg = { bad: true, text: q.couponMsg };
  else if (q.coupon) state.couponMsg = { text: `${q.coupon} applied: you save ${rupee(q.discount)}` };
  else state.couponMsg = null;

  const after = q.subtotal - q.discount, left = Math.max(0, FREE_FROM - after);
  body.insertAdjacentHTML('beforeend', `<div class="free-ship ${left ? '' : 'done'}">
    ${left ? `Add <b>${rupee(left)}</b> more for free delivery` : `${icon('check')} You've unlocked free delivery`}
    <div class="meter" aria-hidden="true"><i style="width:${Math.min(100, (after / FREE_FROM) * 100)}%"></i></div></div>`);
  $('.free-ship .i', body)?.setAttribute('style', 'width:16px;height:16px;vertical-align:-3px');

  foot.innerHTML = `
    <form class="coupon-row" id="couponForm"><label for="couponIn" class="sr-only">Coupon code</label>
      <input id="couponIn" class="input" placeholder="Coupon code" value="${esc(state.coupon)}" autocomplete="off">
      <button class="btn btn-outline btn-sm" type="submit">${state.coupon && q.coupon ? 'Change' : 'Apply'}</button></form>
    ${state.couponMsg ? `<p class="coupon-msg ${state.couponMsg.bad ? 'bad' : 'ok'}">${esc(state.couponMsg.text)}</p>` : ''}
    <div class="summary">
      <div><span>Subtotal</span><span>${rupee(q.subtotal)}</span></div>
      ${q.discount ? `<div class="discount"><span>Discount (${esc(q.coupon)})</span><span>− ${rupee(q.discount)}</span></div>` : ''}
      <div><span>Delivery</span><span>${q.delivery_fee ? rupee(q.delivery_fee) : 'Free'}</span></div>
      <div><span>GST (5%)</span><span>${rupee(q.tax)}</span></div>
      <div class="total"><span>Total</span><span>${rupee(q.total)}</span></div>
    </div>
    <button class="btn btn-primary btn-block" id="checkoutBtn">Go to checkout · ${rupee(q.total)}</button>`;
  $('#couponForm').onsubmit = (e) => { e.preventDefault(); setCoupon($('#couponIn').value.trim().toUpperCase()); renderCart(); };
  $('#checkoutBtn').onclick = () => { closeLayer($('#drawer')); startCheckout(); };
}
function setCoupon(code) { state.coupon = code; code ? localStorage.setItem('coupon', code) : localStorage.removeItem('coupon'); }

$$('[data-coupon]').forEach((b) => b.onclick = () => {
  setCoupon(b.dataset.coupon);
  if (cartCount()) { toast(`${b.dataset.coupon} added to your cart`); openCart(); }
  else toast(`${b.dataset.coupon} will apply when you add dishes`);
});

/* ---------- modal ---------- */
function openModal(html, focusSel) { $('#modalBody').innerHTML = html; paintIcons($('#modalBody')); openLayer($('#modal'), focusSel); }
const closeModal = () => closeLayer($('#modal'));
$('#modalClose').onclick = closeModal;
$('#modal').addEventListener('mousedown', (e) => { if (e.target.id === 'modal') closeModal(); });

/* ---------- checkout ---------- */
function startCheckout() {
  if (!cartCount()) return toast('Your cart is empty', true);
  if (!state.token) { toast('Log in to place your order'); return openAuth('login', startCheckout); }
  const q = state.quote;
  openModal(`
    <h2 id="modalTitle">Checkout</h2><p class="modal-sub">Where should we bring your food?</p>
    <div id="coErr" aria-live="assertive"></div>
    <form id="coForm" novalidate>
      <div class="field"><label for="co-addr">Delivery address</label><textarea class="input" id="co-addr" name="address" rows="2" placeholder="House, street, area, city" autocomplete="street-address" required></textarea></div>
      <div class="grid-2">
        <div class="field"><label for="co-phone">Phone</label><input class="input" id="co-phone" name="phone" inputmode="numeric" maxlength="10" value="${esc(state.user.phone || '')}" placeholder="10-digit number" autocomplete="tel" required></div>
        <div class="field"><label for="co-note">Note for the kitchen <span class="muted">(optional)</span></label><input class="input" id="co-note" name="note" placeholder="Less spicy, no onion"></div>
      </div>
      <fieldset class="pay"><legend class="label">Payment method</legend>
        <label><input type="radio" name="payment" value="COD" checked><i data-i="cash"></i>Cash</label>
        <label><input type="radio" name="payment" value="UPI"><i data-i="phone"></i>UPI</label>
        <label><input type="radio" name="payment" value="Card"><i data-i="card"></i>Card</label>
      </fieldset>
      <div class="co-items">
        ${cartItems().map((i) => `<div><span>${i.qty} × ${esc(i.name)}</span><span>${rupee(i.qty * i.price)}</span></div>`).join('')}
        ${q.discount ? `<div class="muted"><span>Discount</span><span>− ${rupee(q.discount)}</span></div>` : ''}
        <div class="muted"><span>Delivery + GST</span><span>${rupee(q.delivery_fee + q.tax)}</span></div>
        <div class="total"><span>To pay</span><span>${rupee(q.total)}</span></div>
      </div>
      <button class="btn btn-primary btn-block" type="submit">Place order · ${rupee(q.total)}</button>
    </form>`, 'textarea');
  $('#coForm').onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const btn = $('button[type=submit]', e.target); btn.disabled = true; btn.textContent = 'Placing your order…';
    try {
      const r = await api('/api/orders', { method: 'POST', body: { ...f, coupon: state.quote?.coupon || '', items: cartItems().map((i) => ({ id: i.id, qty: i.qty })) } });
      const ids = Object.keys(state.cart).map(Number);
      state.cart = {}; setCoupon(''); saveCart(); updateCartUI();
      ids.forEach((id) => $$(`[data-ctl="${id}"]`).forEach((s) => { s.innerHTML = ctl(id, 0, state.all.find((x) => x.id === id)?.name); }));
      openModal(`<div class="success"><div class="success-icon">${icon('check')}</div>
        <h2 id="modalTitle">Order placed!</h2>
        <p class="modal-sub">Order #${r.id} for ${rupee(r.total)} is with the kitchen. You can follow it on My orders.</p>
        <div class="actions"><button class="btn btn-primary btn-block" id="trackBtn">Track my order</button>
        <button class="btn btn-outline btn-block" id="moreBtn">Keep browsing</button></div></div>`, '#trackBtn');
      $('#trackBtn').onclick = () => { closeModal(); location.hash = '#orders'; };
      $('#moreBtn').onclick = closeModal;
    } catch (err) {
      btn.disabled = false; btn.textContent = `Place order · ${rupee(state.quote.total)}`;
      $('#coErr').innerHTML = `<div class="alert">${icon('alert')}<span>${esc(err.message)}</span></div>`;
    }
  };
}

/* ---------- orders ---------- */
const FLOW = ['Placed', 'Preparing', 'Out for delivery', 'Delivered'];
const stClass = (s) => 'st-' + s.split(' ')[0].toLowerCase();
const fmtDate = (d) => new Date(d.replace(' ', 'T') + 'Z').toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

async function loadOrders() {
  const box = $('#ordersList');
  if (!state.token) {
    box.innerHTML = emptyHtml('receipt', 'Log in to see your orders', 'Your order history and live tracking appear here once you log in.', '<button class="btn btn-primary" data-open-auth="login">Log in</button>');
    return;
  }
  box.innerHTML = '<div class="skeleton" style="aspect-ratio:auto;height:220px"></div>';
  let orders;
  try { orders = await api('/api/orders/mine'); } catch (e) { box.innerHTML = emptyHtml('alert', 'Orders could not load', e.message); return; }
  if (!orders.length) {
    box.innerHTML = emptyHtml('utensils', 'No orders yet', 'When you place an order, you can track it here.', '<a class="btn btn-primary" href="#menu">Browse the menu</a>');
    return;
  }
  box.innerHTML = orders.map((o) => {
    const idx = FLOW.indexOf(o.status);
    return `<article class="order">
      <div class="order-top"><div><h2 class="order-id">Order #${o.id}</h2><p class="order-when">${fmtDate(o.created_at)} · ${esc(o.payment)}${o.coupon ? ` · ${esc(o.coupon)}` : ''}</p></div>
        <span class="status ${stClass(o.status)}">${esc(o.status)}</span></div>
      ${o.status === 'Cancelled' ? '' : `<ol class="tracker" aria-label="Order progress">${FLOW.map((s, i) => `<li class="${i <= idx ? 'done' : ''} ${i === idx ? 'now' : ''}" ${i === idx ? 'aria-current="step"' : ''}>${s}</li>`).join('')}</ol>`}
      <div class="order-lines" ${o.status === 'Cancelled' ? 'style="margin-top:20px"' : ''}>${o.items.map((i) => `<div><span>${i.qty} × ${esc(i.name)}</span><span>${rupee(i.price * i.qty)}</span></div>`).join('')}</div>
      <div class="order-foot"><p class="order-addr">${icon('pin')}${esc(o.address)}</p>
        <div class="order-actions"><span class="order-total">${rupee(o.total)}</span>
        ${o.status === 'Placed' ? `<button class="btn btn-danger btn-sm" data-cancel="${o.id}">Cancel order</button>` : ''}
        <button class="btn btn-dark btn-sm" data-again="${o.id}">Order again</button></div></div></article>`;
  }).join('');
  box.onclick = async (e) => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.cancel) {
      if (!confirm(`Cancel order #${t.dataset.cancel}?`)) return;
      try { await api(`/api/orders/${t.dataset.cancel}/cancel`, { method: 'POST' }); toast('Order cancelled'); loadOrders(); } catch (err) { toast(err.message, true); }
    }
    if (t.dataset.again) {
      const o = orders.find((x) => x.id == t.dataset.again);
      let added = 0;
      o.items.forEach((li) => {
        const m = state.all.find((x) => x.name === li.name);
        if (!m) return;
        state.cart[m.id] = state.cart[m.id] || { id: m.id, name: m.name, price: m.price, image: m.image, qty: 0 };
        state.cart[m.id].qty = Math.min(20, state.cart[m.id].qty + li.qty); added++;
      });
      saveCart(); updateCartUI(true);
      added ? openCart() : toast('These dishes are no longer on the menu', true);
    }
  };
}

/* ---------- routing ---------- */
function route() {
  const orders = location.hash === '#orders';
  $('#viewHome').hidden = orders;
  $('#viewOrders').hidden = !orders;
  $$('.nav a').forEach((a) => a.toggleAttribute('aria-current', orders ? a.hash === '#orders' : false));
  if (orders) { loadOrders(); window.scrollTo(0, 0); }
  else if (location.hash.length > 1) { const el = $(location.hash); if (el) requestAnimationFrame(() => el.scrollIntoView()); }
  else window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);
document.addEventListener('click', (e) => { // a link to the hash we are already on still scrolls
  const a = e.target.closest('a[href^="#"]');
  if (a && a.getAttribute('href') === location.hash && a.hash !== '#orders') { e.preventDefault(); route(); }
  if (a && a.getAttribute('href') === '#') { e.preventDefault(); history.pushState('', '', location.pathname); route(); }
});

/* ---------- filters ---------- */
let timer;
$('#q').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(loadMenu, 220); });
$('#sort').onchange = loadMenu;
$('#vegToggle').onclick = (e) => { state.veg = !state.veg; e.currentTarget.setAttribute('aria-pressed', String(state.veg)); loadMenu(); };
$('#heroSearch').onsubmit = (e) => {
  e.preventDefault();
  $('#q').value = $('#heroQ').value.trim();
  state.category = 'all'; renderCategories(); loadMenu();
  $('#menu').scrollIntoView();
};
addEventListener('scroll', () => $('#topbar').classList.toggle('scrolled', scrollY > 8), { passive: true });

/* ---------- start ---------- */
(async function init() {
  paintIcons();
  $('#year').textContent = new Date().getFullYear();
  renderAuth();
  updateCartUI();
  [state.categories, state.all] = await Promise.all([api('/api/categories'), api('/api/menu')]);
  // keep photos of dishes already in a saved cart in step with the menu
  Object.values(state.cart).forEach((c) => { const m = state.all.find((x) => x.id === c.id); if (m) c.image = m.image; });
  saveCart();
  $('#statDishes').textContent = state.all.length;
  $('#statRating').textContent = (state.all.reduce((s, m) => s + m.rating, 0) / state.all.length).toFixed(1);
  renderPick();
  renderCategories();
  await loadMenu();
  route();
})();
