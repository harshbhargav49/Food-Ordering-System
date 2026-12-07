/* Foodie admin dashboard */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rupee = (n) => '₹' + Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const STATUSES = ['Placed', 'Preparing', 'Out for delivery', 'Delivered', 'Cancelled'];
const stClass = (s) => 'st-' + s.split(' ')[0].toLowerCase();
const fmtDate = (d) => new Date(d.replace(' ', 'T') + 'Z').toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

let token = localStorage.getItem('adminToken');
let tab = 'dash';
let cats = [];
let items = [];

async function api(url, opts = {}) {
  const res = await fetch(url, {
    method: opts.method || 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 || res.status === 403) { signOut(); throw new Error(data.error || 'Please sign in again.'); }
  if (!res.ok) throw new Error(data.error || 'Something went wrong.');
  return data;
}
function toast(msg, bad) {
  const t = document.createElement('div');
  t.className = 'toast' + (bad ? ' bad' : '');
  t.innerHTML = icon(bad ? 'alert' : 'check') + `<span>${esc(msg)}</span>`;
  $('#toasts').appendChild(t);
  setTimeout(() => t.remove(), 2600);
}
const alertHtml = (m) => `<div class="alert">${icon('alert')}<span>${esc(m)}</span></div>`;

/* ---------- log in ---------- */
document.addEventListener('click', (e) => {
  const t = e.target.closest('.pw-toggle'); if (!t) return;
  const inp = t.previousElementSibling, show = inp.type === 'password';
  inp.type = show ? 'text' : 'password';
  t.setAttribute('aria-pressed', String(show));
  t.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  t.innerHTML = icon(show ? 'eyeOff' : 'eye');
});
$('#fillDemo').onclick = () => { $('#a-email').value = 'admin@food.com'; $('#a-pass').value = 'admin123'; $('#lForm').requestSubmit(); };
$('#lForm').onsubmit = async (e) => {
  e.preventDefault();
  try {
    const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error);
    if (d.user.role !== 'admin') throw new Error('This account is not an admin. Use the admin login.');
    token = d.token; localStorage.setItem('adminToken', token);
    $('#lErr').innerHTML = '';
    enter();
  } catch (err) { $('#lErr').innerHTML = alertHtml(err.message); }
};
function signOut() {
  token = null; localStorage.removeItem('adminToken');
  $('#shell').hidden = true; $('#loginScreen').hidden = false;
}
$('#out').onclick = () => { signOut(); toast('Signed out'); };

async function enter() {
  try { cats = await (await fetch('/api/categories')).json(); await api('/api/admin/stats'); } catch { return; }
  $('#loginScreen').hidden = true; $('#shell').hidden = false;
  render();
}
$$('.side-link').forEach((b) => b.onclick = () => {
  tab = b.dataset.tab;
  $$('.side-link').forEach((x) => x.toggleAttribute('aria-current', x === b));
  if (b.hasAttribute('aria-current')) b.setAttribute('aria-current', 'page');
  render();
  window.scrollTo(0, 0);
});
function render() { ({ dash: dashboard, orders, menu })[tab](); }
const head = (title, sub, extra = '') => `<div class="admin-head"><div><h1>${title}</h1><p>${sub}</p></div>${extra}</div>`;

/* ---------- dashboard ---------- */
async function dashboard() {
  const s = await api('/api/admin/stats');
  const max = Math.max(1, ...s.top.map((t) => t.qty));
  const maxS = Math.max(1, ...s.byStatus.map((t) => t.n));
  const stat = (ic, label, val) => `<div class="stat"><span class="stat-icon">${icon(ic)}</span><div><span>${label}</span><b>${val}</b></div></div>`;
  $('#main').innerHTML = `
    ${head('Dashboard', 'How the kitchen is doing, from every order placed in this browser.')}
    <div class="stats">
      ${stat('wallet', 'Revenue', rupee(s.revenue))}
      ${stat('receipt', 'Total orders', s.orders)}
      ${stat('clock', 'Active orders', s.pending)}
      ${stat('users', 'Customers', s.customers)}
      ${stat('trend', 'Average order', rupee(s.avgOrder))}
    </div>
    <div class="panels">
      <section class="panel"><h2>Best-selling dishes</h2><div class="bars">${s.top.length ? s.top.map((t) => `<div class="bar"><span>${esc(t.name)}</span><b>${t.qty} sold</b><div class="bar-track"><i style="width:${(t.qty / max) * 100}%"></i></div></div>`).join('') : '<p class="muted">No sales yet.</p>'}</div></section>
      <section class="panel"><h2>Orders by status</h2><div class="bars">${s.byStatus.map((t) => `<div class="bar"><span class="status ${stClass(t.status)}">${esc(t.status)}</span><b>${t.n}</b><div class="bar-track"><i style="width:${(t.n / maxS) * 100}%"></i></div></div>`).join('')}</div></section>
    </div>`;
}

/* ---------- orders ---------- */
async function orders() {
  const list = await api('/api/admin/orders');
  $('#main').innerHTML = `
    ${head('Orders', 'Change the status as each order moves through the kitchen.')}
    <div class="table-wrap"><table class="table">
      <thead><tr><th>Order</th><th>Customer</th><th>Items</th><th>Total</th><th>Placed</th><th>Status</th></tr></thead>
      <tbody>${list.map((o) => `<tr>
        <td><b>#${o.id}</b></td>
        <td><b>${esc(o.customer)}</b><div class="muted small">${esc(o.phone)} · ${esc(o.payment)}</div></td>
        <td style="max-width:280px">${o.items.map((i) => `${i.qty} × ${esc(i.name)}`).join(', ')}<div class="muted small">${esc(o.address)}</div></td>
        <td><b>${rupee(o.total)}</b></td>
        <td class="muted">${fmtDate(o.created_at)}</td>
        <td><label class="sr-only" for="st-${o.id}">Status of order ${o.id}</label><select class="status-select" id="st-${o.id}" data-id="${o.id}">${STATUSES.map((s) => `<option ${s === o.status ? 'selected' : ''}>${s}</option>`).join('')}</select></td></tr>`).join('')}
      </tbody></table>
      ${list.length ? '' : '<p class="muted" style="padding:24px">No orders yet.</p>'}</div>`;
  $$('.status-select').forEach((s) => s.onchange = async () => {
    try { await api(`/api/admin/orders/${s.dataset.id}/status`, { method: 'PUT', body: { status: s.value } }); toast(`Order #${s.dataset.id} is now ${s.value}`); }
    catch (e) { toast(e.message, true); }
  });
}

/* ---------- menu ---------- */
async function menu() {
  items = await api('/api/admin/menu');
  $('#main').innerHTML = `
    ${head('Menu items', `${items.length} dishes. Add, edit, hide or delete them.`, `<button class="btn btn-primary" id="newItem">${icon('plus')}Add a dish</button>`)}
    <div class="table-wrap"><table class="table">
      <thead><tr><th><span class="sr-only">Photo</span></th><th>Dish</th><th>Category</th><th>Price</th><th>Type</th><th>Status</th><th><span class="sr-only">Actions</span></th></tr></thead>
      <tbody>${items.map((m) => `<tr>
        <td>${m.image ? `<img class="thumb" src="${esc(m.image.replace('w=700', 'w=120'))}" alt="" onerror="this.style.visibility='hidden'">` : '<span class="thumb" style="display:block"></span>'}</td>
        <td><b>${esc(m.name)}</b>${m.popular ? ' <span class="status st-preparing" style="margin-left:6px">Bestseller</span>' : ''}</td>
        <td>${esc(m.category)}</td><td><b>${rupee(m.price)}</b></td>
        <td><span style="display:inline-flex;align-items:center;gap:8px"><span class="vg ${m.veg ? '' : 'nv'}" aria-hidden="true"></span>${m.veg ? 'Veg' : 'Non-veg'}</span></td>
        <td><span class="status ${m.available ? 'st-delivered' : 'st-cancelled'}">${m.available ? 'On menu' : 'Hidden'}</span></td>
        <td><div class="row-actions"><button class="btn btn-outline btn-sm" data-edit="${m.id}" aria-label="Edit ${esc(m.name)}">${icon('edit')}Edit</button>
          <button class="icon-btn" data-del="${m.id}" aria-label="Delete ${esc(m.name)}" style="color:var(--red)">${icon('trash')}</button></div></td></tr>`).join('')}
      </tbody></table></div>`;
  $('#newItem').onclick = () => itemForm();
  $('#main').onclick = async (e) => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.edit) itemForm(items.find((x) => x.id == t.dataset.edit));
    if (t.dataset.del) {
      const m = items.find((x) => x.id == t.dataset.del);
      if (confirm(`Delete "${m.name}"? This cannot be undone.`)) { await api('/api/admin/menu/' + m.id, { method: 'DELETE' }); toast(`${m.name} deleted`); menu(); }
    }
  };
}

/* ---------- modal ---------- */
let lastFocus;
function openModal(html) {
  lastFocus = document.activeElement;
  $('#modalBody').innerHTML = html;
  $('#modal').classList.add('is-open'); $('#modal').setAttribute('aria-hidden', 'false');
  document.body.classList.add('no-scroll');
  setTimeout(() => $('input', $('#modalBody'))?.focus(), 80);
}
function closeModal() {
  $('#modal').classList.remove('is-open'); $('#modal').setAttribute('aria-hidden', 'true');
  document.body.classList.remove('no-scroll');
  lastFocus?.focus?.();
}
$('#modalClose').onclick = closeModal;
$('#modal').addEventListener('mousedown', (e) => { if (e.target.id === 'modal') closeModal(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#modal').classList.contains('is-open')) closeModal(); });

function itemForm(m) {
  const v = m || { name: '', description: '', price: '', category_id: cats[0].id, image: '', veg: 1, available: 1, popular: 0 };
  openModal(`
    <h2 id="modalTitle">${m ? 'Edit dish' : 'Add a dish'}</h2><p class="modal-sub">Customers see these details on the menu.</p>
    <div id="fErr" aria-live="assertive"></div>
    <form id="iForm" novalidate>
      <div class="field"><label for="i-name">Name</label><input class="input" id="i-name" name="name" value="${esc(v.name)}" required></div>
      <div class="field"><label for="i-desc">Description</label><textarea class="input" id="i-desc" name="description" rows="2">${esc(v.description)}</textarea></div>
      <div class="grid-2">
        <div class="field"><label for="i-price">Price (₹)</label><input class="input" id="i-price" name="price" type="number" min="1" step="1" value="${esc(v.price)}" required></div>
        <div class="field"><label for="i-cat">Category</label><select class="select" style="border-radius:14px" id="i-cat" name="category_id">${cats.map((c) => `<option value="${c.id}" ${c.id == v.category_id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
      </div>
      <div class="field"><label for="i-img">Photo URL</label><input class="input" id="i-img" name="image" value="${esc(v.image)}" placeholder="https://…"></div>
      <div class="checks">
        <label class="check"><input type="checkbox" name="veg" ${v.veg ? 'checked' : ''}>Vegetarian</label>
        <label class="check"><input type="checkbox" name="available" ${v.available ? 'checked' : ''}>On the menu</label>
        <label class="check"><input type="checkbox" name="popular" ${v.popular ? 'checked' : ''}>Bestseller</label>
      </div>
      <div class="form-actions"><button type="button" class="btn btn-outline" id="cancelForm">Cancel</button><button class="btn btn-primary" type="submit">${m ? 'Save changes' : 'Add dish'}</button></div>
    </form>`);
  $('#cancelForm').onclick = closeModal;
  $('#iForm').onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    const body = { name: f.name.value, description: f.description.value, price: f.price.value, category_id: f.category_id.value,
      image: f.image.value, veg: f.veg.checked, available: f.available.checked, popular: f.popular.checked };
    try {
      await api(m ? '/api/admin/menu/' + m.id : '/api/admin/menu', { method: m ? 'PUT' : 'POST', body });
      closeModal(); toast(m ? 'Dish updated' : 'Dish added'); menu();
    } catch (err) { $('#fErr').innerHTML = alertHtml(err.message); }
  };
}

paintIcons();
if (token) enter();
