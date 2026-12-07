/* Foodie admin dashboard */
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rupee = (n) => '₹' + Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const STATUSES = ['Placed', 'Preparing', 'Out for delivery', 'Delivered', 'Cancelled'];
const sClass = (s) => 's-' + s.split(' ')[0];
const fmtDate = (d) => new Date(d.replace(' ', 'T') + 'Z').toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

let token = localStorage.getItem('adminToken');
let tab = 'dash';
let cats = [];

async function api(url, opts = {}) {
  const res = await fetch(url, {
    method: opts.method || 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 || res.status === 403) { signOut(); throw new Error(data.error); }
  if (!res.ok) throw new Error(data.error || 'Something went wrong.');
  return data;
}
function toast(msg, bad) {
  const t = document.createElement('div'); t.className = 'toast' + (bad ? ' bad' : ''); t.textContent = msg;
  $('#toasts').appendChild(t); setTimeout(() => t.remove(), 2600);
}

/* ---------- login ---------- */
$('#lForm').onsubmit = async (e) => {
  e.preventDefault();
  try {
    const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error);
    if (d.user.role !== 'admin') throw new Error('This account is not an admin.');
    token = d.token; localStorage.setItem('adminToken', token); enter();
  } catch (err) { $('#lErr').innerHTML = `<div class="err">${esc(err.message)}</div>`; }
};
function signOut() { token = null; localStorage.removeItem('adminToken'); $('#shell').classList.add('hidden'); $('#loginScreen').classList.remove('hidden'); }
$('#out').onclick = signOut;

async function enter() {
  try { cats = await (await fetch('/api/categories')).json(); await api('/api/admin/stats'); }
  catch { return; }
  $('#loginScreen').classList.add('hidden'); $('#shell').classList.remove('hidden'); render();
}
document.querySelectorAll('.tab').forEach((b) => b.onclick = () => {
  tab = b.dataset.tab; document.querySelectorAll('.tab').forEach((x) => x.classList.toggle('active', x === b)); render();
});
function render() { ({ dash: dashboard, orders, menu })[tab](); }

/* ---------- dashboard ---------- */
async function dashboard() {
  const s = await api('/api/admin/stats');
  const max = Math.max(1, ...s.top.map((t) => t.qty));
  const maxS = Math.max(1, ...s.byStatus.map((t) => t.n));
  $('#main').innerHTML = `
    <h1>Dashboard</h1><p style="color:var(--muted)">A quick look at how the restaurant is doing.</p>
    <div class="stats">
      <div class="stat"><span>Total revenue</span><b>${rupee(s.revenue)}</b></div>
      <div class="stat"><span>Total orders</span><b>${s.orders}</b></div>
      <div class="stat"><span>Active orders</span><b>${s.pending}</b></div>
      <div class="stat"><span>Customers</span><b>${s.customers}</b></div>
      <div class="stat"><span>Avg. order value</span><b>${rupee(s.avgOrder)}</b></div>
    </div>
    <div class="two">
      <div class="panel"><h3>Best-selling dishes</h3>${s.top.length ? s.top.map((t) => `<div class="bar"><span>${esc(t.name)}</span><div><i style="width:${(t.qty / max) * 100}%"></i></div><b>${t.qty}</b></div>`).join('') : '<p style="color:var(--muted)">No sales yet.</p>'}</div>
      <div class="panel"><h3>Orders by status</h3>${s.byStatus.map((t) => `<div class="bar"><span>${esc(t.status)}</span><div><i style="width:${(t.n / maxS) * 100}%"></i></div><b>${t.n}</b></div>`).join('')}</div>
    </div>`;
}

/* ---------- orders ---------- */
async function orders() {
  const list = await api('/api/admin/orders');
  $('#main').innerHTML = `<h1>Orders</h1><p style="color:var(--muted)">Update the status as each order moves through the kitchen.</p>
    <div class="panel" style="margin-top:22px"><div class="tbl-scroll"><table>
      <tr><th>#</th><th>Customer</th><th>Items</th><th>Total</th><th>Placed</th><th>Status</th></tr>
      ${list.map((o) => `<tr>
        <td><b>#${o.id}</b></td>
        <td>${esc(o.customer)}<br><small style="color:var(--muted)">${esc(o.phone)} · ${esc(o.payment)}</small></td>
        <td style="max-width:260px">${o.items.map((i) => `${i.qty}× ${esc(i.name)}`).join(', ')}<br><small style="color:var(--muted)">${esc(o.address)}</small></td>
        <td><b>${rupee(o.total)}</b></td>
        <td>${fmtDate(o.created_at)}</td>
        <td><select class="status-sel" data-id="${o.id}">${STATUSES.map((s) => `<option ${s === o.status ? 'selected' : ''}>${s}</option>`).join('')}</select></td></tr>`).join('')}
    </table></div>${list.length ? '' : '<p style="color:var(--muted);padding:20px">No orders yet.</p>'}</div>`;
  document.querySelectorAll('.status-sel').forEach((s) => s.onchange = async () => {
    try { await api(`/api/admin/orders/${s.dataset.id}/status`, { method: 'PUT', body: { status: s.value } }); toast(`Order #${s.dataset.id} → ${s.value}`); }
    catch (e) { toast(e.message, true); }
  });
}

/* ---------- menu management ---------- */
let items = [];
async function menu() {
  items = await api('/api/admin/menu');
  $('#main').innerHTML = `
    <div class="section-head"><div><h1>Menu items</h1><p style="color:var(--muted)">${items.length} dishes. Add, edit or hide items.</p></div>
      <button class="btn btn-primary" id="newItem">+ Add dish</button></div>
    <div class="panel"><div class="tbl-scroll"><table>
      <tr><th></th><th>Name</th><th>Category</th><th>Price</th><th>Type</th><th>Status</th><th></th></tr>
      ${items.map((m) => `<tr>
        <td>${m.image ? `<img src="${esc(m.image)}" alt="" onerror="this.style.visibility='hidden'">` : ''}</td>
        <td><b>${esc(m.name)}</b>${m.popular ? ' <span class="badge s-Preparing">Bestseller</span>' : ''}</td>
        <td>${esc(m.category)}</td><td>${rupee(m.price)}</td>
        <td><span class="veg-dot ${m.veg ? '' : 'non'}"></span> ${m.veg ? 'Veg' : 'Non-veg'}</td>
        <td><span class="badge ${m.available ? 's-Delivered' : 's-Cancelled'}">${m.available ? 'Available' : 'Hidden'}</span></td>
        <td style="white-space:nowrap"><button class="btn btn-ghost btn-sm" data-edit="${m.id}">Edit</button>
          <button class="btn btn-danger btn-sm" data-del="${m.id}">Delete</button></td></tr>`).join('')}
    </table></div></div>`;
  $('#newItem').onclick = () => itemForm();
  $('#main').onclick = async (e) => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.edit) itemForm(items.find((x) => x.id == t.dataset.edit));
    if (t.dataset.del) {
      const m = items.find((x) => x.id == t.dataset.del);
      if (confirm(`Delete "${m.name}"? This cannot be undone.`)) { await api('/api/admin/menu/' + m.id, { method: 'DELETE' }); toast('Dish deleted'); menu(); }
    }
  };
}

function itemForm(m) {
  const v = m || { name: '', description: '', price: '', category_id: cats[0].id, image: '', veg: 1, available: 1, popular: 0 };
  $('#modalBox').innerHTML = `
    <h2>${m ? 'Edit dish' : 'Add a dish'}</h2><p class="sub">Fill in the details customers will see.</p>
    <div id="fErr"></div>
    <form id="iForm" novalidate>
      <div class="field"><label>Name</label><input name="name" value="${esc(v.name)}" required></div>
      <div class="field"><label>Description</label><textarea name="description" rows="2">${esc(v.description)}</textarea></div>
      <div class="row">
        <div class="field"><label>Price (₹)</label><input name="price" type="number" min="1" step="1" value="${esc(v.price)}" required></div>
        <div class="field"><label>Category</label><select name="category_id">${cats.map((c) => `<option value="${c.id}" ${c.id == v.category_id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
      </div>
      <div class="field"><label>Image URL</label><input name="image" value="${esc(v.image)}" placeholder="https://..."></div>
      <div style="display:flex;gap:20px;flex-wrap:wrap;margin-bottom:18px;font-size:.92rem;font-weight:600">
        <label><input type="checkbox" name="veg" ${v.veg ? 'checked' : ''}> Vegetarian</label>
        <label><input type="checkbox" name="available" ${v.available ? 'checked' : ''}> Available</label>
        <label><input type="checkbox" name="popular" ${v.popular ? 'checked' : ''}> Bestseller</label>
      </div>
      <div style="display:flex;gap:10px"><button type="button" class="btn btn-ghost" id="cancel" style="flex:1">Cancel</button><button class="btn btn-primary" style="flex:2">Save dish</button></div>
    </form>`;
  $('#modal').classList.add('show');
  $('#cancel').onclick = () => $('#modal').classList.remove('show');
  $('#iForm').onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    const body = { name: f.name.value, description: f.description.value, price: f.price.value, category_id: f.category_id.value,
      image: f.image.value, veg: f.veg.checked, available: f.available.checked, popular: f.popular.checked };
    try {
      await api(m ? '/api/admin/menu/' + m.id : '/api/admin/menu', { method: m ? 'PUT' : 'POST', body });
      $('#modal').classList.remove('show'); toast(m ? 'Dish updated' : 'Dish added'); menu();
    } catch (err) { $('#fErr').innerHTML = `<div class="err">${esc(err.message)}</div>`; }
  };
}
$('#modal').addEventListener('mousedown', (e) => { if (e.target.id === 'modal') $('#modal').classList.remove('show'); });

if (token) enter();
