/* ✿ Eyna's Planner — everything is stored in this browser (localStorage). ✿ */
(() => {
'use strict';

const KEY = 'pink-planner:v1';
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const MON = MONTHS.map(m => m.slice(0, 3));
const DOW = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const DOW_L = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const SPEND_COLORS = ['#de9aaa','#8fa8d6','#9dbf98','#e3c172','#d39ac0','#eea98a','#9cc3c9','#c9ae96'];
const CHEERS = ['one thing at a time ♡','drink water, bebe ♡','you got this ✿','proud of you ☆','slow days count too ♡','rest is productive ✿','small steps ☆'];

/* ---------- helpers ---------- */
const $ = (s, el = document) => el.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const monthKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const daysIn = (y, m) => new Date(y, m + 1, 0).getDate();
const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const diffDays = (a, b) => Math.round((a - b) / 864e5);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const ordinal = n => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
const fmtTime = t => { if (!t) return ''; let [h, m] = t.split(':').map(Number); const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return `${h}:${pad(m)} ${ap}`; };
const money = n => {
  const v = Number(n) || 0;
  return (v < 0 ? '−' : '') + S.settings.currency + Math.abs(v).toLocaleString('en-PH', { maximumFractionDigits: 2 });
};
const sum = (arr, f = x => x) => arr.reduce((a, x) => a + (Number(f(x)) || 0), 0);
const startOfWeek = d => addDays(d, -((d.getDay() - S.settings.weekStart + 7) % 7));

/* ---------- state ---------- */
function defaults() {
  return {
    version: 1,
    settings: { name: 'Eyna', currency: '₱', weekStart: 0, notified: {}, email: '', emailKey: '', emailStatus: '', lastSync: '' },
    categories: [
      { id: 'work', name: 'Work', color: '#8fa8d6' },
      { id: 'fam', name: 'Fam events', color: '#eea98a' },
      { id: 'masters', name: 'Masters', color: '#9dbf98' },
      { id: 'laag', name: 'Laag', color: '#e3c172' },
      { id: 'me', name: 'Me time', color: '#d39ac0' },
    ],
    events: [],
    moneyCats: ['Food', 'Transport', 'Shopping', 'Bills', 'Self-care', 'Gifts', 'Laag', 'Others'],
    funds: [
      { id: 'savings', name: 'Savings', emoji: '🐷', target: 50000, color: '#9dbf98' },
      { id: 'travel', name: 'For travel', emoji: '✈️', target: 30000, color: '#8fa8d6' },
      { id: 'emergency', name: 'Emergency', emoji: '🩹', target: 20000, color: '#eea98a' },
    ],
    tx: [],
    bills: [],
  };
}
function hydrate(raw) {
  const d = defaults();
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.events)) return null;
  return { ...d, ...raw, settings: { ...d.settings, ...(raw.settings || {}) } };
}
function load() {
  try { return hydrate(JSON.parse(localStorage.getItem(KEY))) || defaults(); }
  catch { return defaults(); }
}
let S = load();
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { alert('Could not save — storage may be full or blocked.'); } };

/* ---------- undo / redo + daily restore points ----------
   Every save() remembers how things looked just before, so any change can be undone.
   The first change of each day also keeps a copy of the day-before state (last 7 days). */
const AUTO_KEY = 'pink-planner:restore-points';
const DEVICE_FIELDS = ['email', 'emailKey', 'emailStatus', 'lastSync', 'notified'];
const hist = { undo: [], redo: [] };
let lastSaved = JSON.stringify(S);
let pendingLabel = '';
const mark = label => { pendingLabel = label; };

function keepDeviceFields(next) {
  DEVICE_FIELDS.forEach(k => { next.settings[k] = S.settings[k]; });
  return next;
}
function save() {
  const now = JSON.stringify(S);
  if (now === lastSaved) { pendingLabel = ''; return; }
  const label = pendingLabel || 'Change';
  pendingLabel = '';
  hist.undo.push({ label, snap: lastSaved });
  if (hist.undo.length > 50) hist.undo.shift();
  hist.redo = [];
  saveRestorePoint(lastSaved);
  lastSaved = now;
  persist(); scheduleSync(); updateUndoBar();
  return label;
}
function applySnapshot(snap) {
  S = keepDeviceFields(hydrate(JSON.parse(snap)) || defaults());
  lastSaved = JSON.stringify(S);
  persist(); scheduleSync(); render(); updateUndoBar();
}
function undo() {
  const h = hist.undo.pop(); if (!h) return;
  hist.redo.push({ label: h.label, snap: lastSaved });
  applySnapshot(h.snap);
  toast(`↶ Undid: ${h.label}`, 'redo');
}
function redo() {
  const h = hist.redo.pop(); if (!h) return;
  hist.undo.push({ label: h.label, snap: lastSaved });
  applySnapshot(h.snap);
  toast(`↷ Redid: ${h.label}`, 'undo');
}
function restorePoints() { try { return JSON.parse(localStorage.getItem(AUTO_KEY)) || []; } catch { return []; } }
function saveRestorePoint(prevSnap) {
  const day = ymd(today());
  const pts = restorePoints();
  if (pts.some(p => p.day === day)) return;          // already have today's "before" copy
  pts.unshift({ day, at: Date.now(), snap: prevSnap });
  while (pts.length > 7) pts.pop();
  try { localStorage.setItem(AUTO_KEY, JSON.stringify(pts)); }
  catch { pts.pop(); try { localStorage.setItem(AUTO_KEY, JSON.stringify(pts)); } catch {} }
}

/* small toast with an Undo / Redo button */
let toastTimer;
function toast(msg, action = 'undo') {
  let t = $('#toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.innerHTML = `<span>${esc(msg)}</span>${action ? `<button class="btn sm" data-act="${action}">${action === 'undo' ? '↶ Undo' : '↷ Redo'}</button>` : ''}`;
  t.classList.add('show'); document.body.classList.add('toasting');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.classList.remove('show'); document.body.classList.remove('toasting'); }, 6000);
}
function updateUndoBar() {
  let bar = $('#undobar');
  if (!bar) { bar = document.createElement('div'); bar.id = 'undobar'; document.body.appendChild(bar); }
  const u = hist.undo[hist.undo.length - 1], r = hist.redo[hist.redo.length - 1];
  bar.innerHTML = (u ? `<button class="btn sm" data-act="undo" title="Undo: ${esc(u.label)}">↶ Undo</button>` : '') +
    (r ? `<button class="btn sm" data-act="redo" title="Redo: ${esc(r.label)}">↷ Redo</button>` : '');
  bar.hidden = !u && !r;
}
/* save + show a toast that offers Undo (used for deletes and other big changes) */
function saveWithUndo(label) { mark(label); if (save()) toast(label); }

/* ---------- email reminders (Google Apps Script, see reminders/Code.gs) ---------- */
const REMINDER_URL = ((window.PLANNER_CONFIG || {}).reminderUrl || '').trim();
let syncTimer;
function scheduleSync() { clearTimeout(syncTimer); syncTimer = setTimeout(() => syncReminders(), 1200); }
async function syncReminders(action = 'sync') {
  const s = S.settings;
  if (!REMINDER_URL || !s.email) return null;
  if (!s.emailKey) s.emailKey = uid() + uid() + uid();
  const payload = {
    email: s.email, key: s.emailKey, name: s.name, currency: s.currency,
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Manila',
    bills: S.bills.map(b => ({
      name: b.name, amount: b.amount, dueDay: b.dueDay, remindDays: remindOf(b),
      paid: Object.keys(b.paid || {}).filter(k => b.paid[k]).sort().slice(-3),
    })),
  };
  const sig = JSON.stringify(payload);
  if (action === 'sync' && sig === s.lastSync && s.emailStatus === 'confirmed') return null;
  let r = null;
  try {
    const res = await fetch(REMINDER_URL, { method: 'POST', body: JSON.stringify({ ...payload, action }) });
    r = await res.json();
    if (!r.ok) s.emailStatus = 'error:' + (r.error || 'Something went wrong');
    else { s.emailStatus = r.confirmed ? 'confirmed' : 'pending'; s.lastSync = sig; }
  } catch { s.emailStatus = 'offline'; }
  persist();
  if (ui.tab === 'settings' || ui.tab === 'bills') render();
  return r;
}
function forgetEmail(oldEmail) {
  if (REMINDER_URL && oldEmail && S.settings.emailKey) {
    fetch(REMINDER_URL, { method: 'POST', body: JSON.stringify({ action: 'remove', email: oldEmail, key: S.settings.emailKey }) }).catch(() => {});
  }
  Object.assign(S.settings, { emailStatus: '', lastSync: '' });
}
function emailStatusHtml() {
  const s = S.settings, st = s.emailStatus || '';
  if (!REMINDER_URL) return '<span class="pill soon">the reminder service isn’t connected yet (one-time setup in the README)</span>';
  if (!s.email) return '<span class="muted">add your email above and you’ll get a reminder on the morning a bill is coming up ✿</span>';
  if (st === 'confirmed') return '<span class="pill ok">✓ reminders are on · emails arrive around 8 AM</span><button class="btn sm" data-act="email-test">Send a test email</button>';
  if (st === 'pending') return '<span class="pill soon">📬 check your inbox and tap “Yes, remind me” (peek in Spam too)</span><button class="btn sm" data-act="email-check">I’ve confirmed it</button>';
  if (st === 'offline') return '<span class="pill overdue">couldn’t reach the reminder service</span><button class="btn sm" data-act="email-check">Try again</button>';
  if (st.startsWith('error:')) return `<span class="pill overdue">${esc(st.slice(6))}</span><button class="btn sm" data-act="email-check">Try again</button>`;
  return '<span class="muted">connecting…</span>';
}

const TABS = ['planner', 'money', 'bills', 'settings'];
const ui = {
  tab: TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'planner',
  view: window.innerWidth < 700 ? 'day' : 'month',
  cursor: today(),
  hidden: new Set(),
  moneyMonth: (() => { const d = today(); d.setDate(1); return d; })(),
  bannerClosed: false,
};

/* ---------- planner data ---------- */
const cat = id => S.categories.find(c => c.id === id) || { name: 'Uncategorized', color: '#cbb5ba' };
const isRepeat = e => e.repeat && e.repeat !== 'none';
function occurs(e, ds) {
  if (e.skip && e.skip[ds]) return false;
  if (e.date === ds) return true;
  if (!isRepeat(e) || ds < e.date || (e.until && ds > e.until)) return false;
  const a = parse(e.date), b = parse(ds);
  if (e.repeat === 'weekly') return diffDays(b, a) % 7 === 0;
  if (e.repeat === 'monthly') {
    const last = daysIn(b.getFullYear(), b.getMonth());
    return b.getDate() === Math.min(a.getDate(), last);
  }
  if (e.repeat === 'yearly') return a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  return false;
}
const isDone = (e, ds) => isRepeat(e) ? !!(e.doneOn && e.doneOn[ds]) : !!e.done;
const eventsOn = ds => S.events
  .filter(e => !ui.hidden.has(e.cat) && occurs(e, ds))
  .sort((a, b) => (a.time || '').localeCompare(b.time || ''));

/* ---------- bills ---------- */
function billDue(b, y, m) {
  const first = new Date(y, m, 1);
  const Y = first.getFullYear(), M = first.getMonth();
  return new Date(Y, M, Math.min(b.dueDay, daysIn(Y, M)));
}
function nextCycle(b) {
  const t = today();
  for (let off = 0; off < 14; off++) {
    const due = billDue(b, t.getFullYear(), t.getMonth() + off);
    const mk = monthKey(due);
    if (b.start && mk < b.start) continue;
    if (!(b.paid && b.paid[mk])) return { due, mk, days: diffDays(due, t) };
  }
  return null;
}
function billsOn(ds) {
  if (ui.hidden.has('__bills')) return [];
  const d = parse(ds);
  return S.bills.filter(b => {
    const due = billDue(b, d.getFullYear(), d.getMonth());
    return ymd(due) === ds && (!b.start || monthKey(due) >= b.start);
  }).map(b => ({ b, paid: !!(b.paid && b.paid[ds.slice(0, 7)]) }));
}
const remindOf = b => b.remindDays ?? 3;
const alerts = () => S.bills
  .map(b => ({ b, c: nextCycle(b) }))
  .filter(x => x.c && x.c.days <= remindOf(x.b))
  .sort((a, b) => a.c.days - b.c.days);
function dueText(days) {
  if (days < 0) return `${plural(-days, 'day')} overdue`;
  if (days === 0) return 'due today';
  if (days === 1) return 'due tomorrow';
  return `due in ${days} days`;
}
const billStatus = (b, c) => !c ? 'ok' : c.days < 0 ? 'overdue' : c.days <= remindOf(b) ? 'soon' : 'ok';

/* ---------- render: shell ---------- */
function render() {
  document.querySelectorAll('.tabs [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === ui.tab));
  const t = today();
  const name = S.settings.name.trim();
  $('#brand-name').textContent = name ? `${name}'s Planner` : 'My Planner';
  document.title = $('#brand-name').textContent;
  $('#hello').textContent = `${name ? `hi ${name} ♡ ` : ''}${DOW_L[t.getDay()]}, ${MONTHS[t.getMonth()]} ${t.getDate()} · ${CHEERS[t.getDate() % CHEERS.length]}`;
  const views = { planner: renderPlanner, money: renderMoney, bills: renderBills, settings: renderSettings };
  $('#main').innerHTML = banner() + views[ui.tab]();
}

function banner() {
  const list = alerts();
  if (!list.length || ui.bannerClosed || ui.tab === 'bills') return '';
  return `<div class="banner" role="status">
    <span class="bell" aria-hidden="true">🔔</span>
    <div><b>Bayrunon reminder!</b> ${list.map(x => `${esc(x.b.name)}${x.b.amount ? ` (${money(x.b.amount)})` : ''} — ${dueText(x.c.days)}`).join(' · ')}</div>
    <button class="btn sm" data-act="tab" data-tab="bills">See bills</button>
    <button class="x" data-act="close-banner" aria-label="Dismiss">×</button>
  </div>`;
}

/* ---------- render: planner ---------- */
function renderPlanner() {
  const c = ui.cursor;
  let title, body;
  if (ui.view === 'month') { title = `${MONTHS[c.getMonth()]} ${c.getFullYear()}`; body = monthView(); }
  else if (ui.view === 'week') {
    const s = startOfWeek(c), e = addDays(s, 6);
    title = s.getMonth() === e.getMonth()
      ? `${MON[s.getMonth()]} ${s.getDate()} – ${e.getDate()}, ${e.getFullYear()}`
      : `${MON[s.getMonth()]} ${s.getDate()} – ${MON[e.getMonth()]} ${e.getDate()}, ${e.getFullYear()}`;
    body = weekView();
  } else { title = `${DOW_L[c.getDay()]}, ${MONTHS[c.getMonth()]} ${c.getDate()}`; body = dayView(); }

  const legend = [...S.categories, { id: '__bills', name: 'Bills due', color: 'var(--deep)' }];
  return `
  <section class="card toolbar">
    <div class="seg" role="group" aria-label="View">${['day', 'week', 'month'].map(v =>
      `<button data-act="view" data-v="${v}" class="${ui.view === v ? 'on' : ''}">${v[0].toUpperCase() + v.slice(1)}</button>`).join('')}</div>
    <div class="nav">
      <button class="btn icon" data-act="prev" aria-label="Previous">‹</button>
      <button class="btn" data-act="today">Today</button>
      <button class="btn icon" data-act="next" aria-label="Next">›</button>
    </div>
    <h2 class="view-title">${title}</h2>
    <button class="btn primary" data-act="add-event" data-date="${ymd(ui.view === 'day' ? c : (ui.view === 'month' && monthKey(c) !== monthKey(today()) ? new Date(c.getFullYear(), c.getMonth(), 1) : today()))}">+ Add plan</button>
  </section>
  <div class="planner-layout">
    <aside class="card legend">
      <h3>My ganap</h3>
      <div class="legend-list">${legend.map(k => `
        <button class="legend-item ${ui.hidden.has(k.id) ? 'off' : ''}" data-act="filter" data-id="${k.id}" aria-pressed="${!ui.hidden.has(k.id)}">
          <span class="dot" style="--c:${k.color}"></span><span>${esc(k.name)}</span>
        </button>`).join('')}</div>
      <p class="hint muted">tap to show / hide ✿</p>
    </aside>
    <section>${body}</section>
  </div>`;
}

function chip(e, ds) {
  return `<span class="chip ${isDone(e, ds) ? 'done' : ''}" style="--c:${cat(e.cat).color}" data-act="edit-event" data-id="${e.id}" data-date="${ds}" title="${esc(e.title)}">${e.time ? `<b>${fmtTime(e.time)}</b> ` : ''}${esc(e.title)}</span>`;
}
const billChip = ({ b, paid }) =>
  `<span class="chip bill ${paid ? 'done' : ''}" style="--c:var(--deep)" data-act="tab" data-tab="bills" title="${esc(b.name)} bill">₱ ${esc(b.name)}</span>`;

function monthView() {
  const c = ui.cursor, y = c.getFullYear(), m = c.getMonth();
  const first = new Date(y, m, 1);
  const start = startOfWeek(first);
  const weeks = Math.ceil((diffDays(first, start) + daysIn(y, m)) / 7);
  const tds = ymd(today());
  let cells = '';
  for (let i = 0; i < weeks * 7; i++) {
    const d = addDays(start, i), ds = ymd(d);
    const items = [...billsOn(ds).map(billChip), ...eventsOn(ds).map(e => chip(e, ds))];
    const shown = items.slice(0, 3).join('') + (items.length > 3 ? `<div class="more">+${items.length - 3} more</div>` : '');
    cells += `<div class="cell ${d.getMonth() !== m ? 'other' : ''} ${ds === tds ? 'today' : ''}" data-act="open-day" data-date="${ds}">
      <span class="num">${d.getDate()}</span>${shown}</div>`;
  }
  const dows = Array.from({ length: 7 }, (_, i) => `<div>${DOW[(i + S.settings.weekStart) % 7]}</div>`).join('');
  return `<div class="dow-row">${dows}</div><div class="month">${cells}</div>`;
}

function weekView() {
  const s = startOfWeek(ui.cursor), tds = ymd(today());
  let cols = '';
  for (let i = 0; i < 7; i++) {
    const d = addDays(s, i), ds = ymd(d);
    const items = [...billsOn(ds).map(billChip), ...eventsOn(ds).map(e => chip(e, ds))].join('');
    cols += `<div class="card wcol ${ds === tds ? 'today' : ''}">
      <div class="whead" data-act="open-day" data-date="${ds}"><span>${DOW[d.getDay()]}</span><b>${d.getDate()}</b></div>
      ${items}
      <div class="add"><button class="btn sm dashed" data-act="add-event" data-date="${ds}" aria-label="Add plan on ${DOW_L[d.getDay()]}">+</button></div>
    </div>`;
  }
  return `<div class="week">${cols}</div>`;
}

function dayView() {
  const d = ui.cursor, ds = ymd(d);
  const evs = eventsOn(ds), bills = billsOn(ds);
  const spent = S.tx.filter(t => t.date === ds && t.type === 'out');
  const rows = evs.map(e => {
    const k = cat(e.cat), done = isDone(e, ds);
    const sub = [k.name, isRepeat(e) ? `repeats ${e.repeat}` : '', e.notes].filter(Boolean).map(esc).join(' · ');
    return `<li class="row ${done ? 'done' : ''}" style="--c:${k.color}">
      <input type="checkbox" ${done ? 'checked' : ''} data-act="toggle-done" data-id="${e.id}" data-date="${ds}" aria-label="Mark ${esc(e.title)} done">
      <span class="time">${e.time ? fmtTime(e.time) : 'all day'}</span>
      <div class="what"><div class="t">${esc(e.title)}</div><div class="sub">${sub}</div></div>
      <button class="btn icon sm ghost" data-act="edit-event" data-id="${e.id}" data-date="${ds}" aria-label="Edit">✎</button>
    </li>`;
  }).join('');
  return `<div class="day-layout">
    <div class="card">
      <div class="day-head">
        <div class="big-date"><span>${DOW[d.getDay()]}</span><b>${d.getDate()}</b></div>
        <div><h3>${evs.length ? plural(evs.length, 'plan') : 'Nothing planned yet'}</h3><p class="muted">${MONTHS[d.getMonth()]} ${d.getFullYear()}</p></div>
        <button class="btn primary sm" data-act="add-event" data-date="${ds}">+ Add</button>
      </div>
      ${rows ? `<ul class="list">${rows}</ul>` : `<div class="empty">✿ a free day! add something, or just rest ♡</div>`}
    </div>
    <aside class="stack">
      ${bills.length ? `<div class="card"><h3>Bills due today</h3><ul class="mini-list">${bills.map(({ b, paid }) =>
        `<li><span>${esc(b.name)}</span><span class="${paid ? 'paid-note' : ''}">${paid ? 'paid ✓' : money(b.amount)}</span></li>`).join('')}</ul></div>` : ''}
      <div class="card">
        <h3>Spent this day</h3>
        <div class="big">${money(sum(spent, t => t.amount))}</div>
        ${spent.length ? `<ul class="mini-list">${spent.map(t => `<li data-act="edit-tx" data-id="${t.id}" style="cursor:pointer"><span>${esc(t.label || t.cat)}</span><span>${money(t.amount)}</span></li>`).join('')}</ul>` : ''}
        <div class="btn-row"><button class="btn sm" data-act="add-tx" data-type="out" data-date="${ds}">+ Log spending</button></div>
      </div>
    </aside>
  </div>`;
}

/* ---------- render: money ---------- */
function fundBalance(id) { return sum(S.tx.filter(t => t.type === 'save' && t.fund === id), t => t.amount); }

function renderMoney() {
  const m = ui.moneyMonth, mk = monthKey(m);
  const txs = S.tx.filter(t => t.date.startsWith(mk)).sort((a, b) => b.date.localeCompare(a.date));
  const inc = sum(txs.filter(t => t.type === 'in'), t => t.amount);
  const out = sum(txs.filter(t => t.type === 'out'), t => t.amount);
  const saved = sum(txs.filter(t => t.type === 'save'), t => t.amount);
  const left = inc - out - saved;

  const byCat = {};
  txs.filter(t => t.type === 'out').forEach(t => { byCat[t.cat || 'Others'] = (byCat[t.cat || 'Others'] || 0) + Number(t.amount); });
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...cats.map(c => c[1]));
  const colorOf = name => SPEND_COLORS[Math.max(0, S.moneyCats.indexOf(name)) % SPEND_COLORS.length];

  const funds = S.funds.map(f => {
    const bal = fundBalance(f.id), pct = f.target ? Math.min(100, Math.max(0, bal / f.target * 100)) : 0;
    return `<div class="fund" style="--c:${f.color}">
      <div class="fname"><span class="e">${esc(f.emoji || '✿')}</span>${esc(f.name)}</div>
      <div class="bal">${money(bal)}</div>
      <div class="of">${f.target ? `${Math.round(pct)}% of ${money(f.target)}` : 'no goal set'}</div>
      <div class="bar"><i style="width:${pct}%"></i></div>
      <div class="acts">
        <button class="btn sm" data-act="add-tx" data-type="save" data-fund="${f.id}">+ Add</button>
        <button class="btn sm" data-act="add-tx" data-type="save" data-fund="${f.id}" data-dir="out">− Take</button>
        <button class="btn sm ghost" data-act="edit-fund" data-id="${f.id}" aria-label="Edit ${esc(f.name)}">✎</button>
      </div>
    </div>`;
  }).join('');

  const txRows = txs.map(t => {
    const d = parse(t.date);
    const sign = t.type === 'in' ? '+' : t.type === 'out' ? '−' : (t.amount < 0 ? '↩ ' : '→ ');
    const sub = t.type === 'out' ? t.cat : t.type === 'in' ? 'Income' : `${t.amount < 0 ? 'from' : 'to'} ${(S.funds.find(f => f.id === t.fund) || { name: 'fund' }).name}`;
    return `<li class="tx" data-act="edit-tx" data-id="${t.id}">
      <div class="d"><b>${d.getDate()}</b>${MON[d.getMonth()]}</div>
      <div class="what"><div>${esc(t.label || sub)}</div><span class="tag" style="--c:${t.type === 'out' ? colorOf(t.cat) : t.type === 'in' ? '#9dbf98' : '#8fa8d6'}">${esc(sub)}</span></div>
      <div class="amt ${t.type}">${sign}${money(Math.abs(t.amount))}</div>
    </li>`;
  }).join('');

  return `
  <section class="card toolbar">
    <div class="nav">
      <button class="btn icon" data-act="mprev" aria-label="Previous month">‹</button>
      <button class="btn" data-act="mtoday">This month</button>
      <button class="btn icon" data-act="mnext" aria-label="Next month">›</button>
    </div>
    <h2 class="view-title">${MONTHS[m.getMonth()]} ${m.getFullYear()}</h2>
    <button class="btn primary" data-act="add-tx" data-type="out">+ Add entry</button>
  </section>
  <div class="stats">
    <div class="card stat"><span class="emo">💰</span><div class="lbl">Income</div><div class="val">${money(inc)}</div></div>
    <div class="card stat"><span class="emo">💸</span><div class="lbl">Spent</div><div class="val">${money(out)}</div></div>
    <div class="card stat"><span class="emo">🐷</span><div class="lbl">Saved</div><div class="val">${money(saved)}</div></div>
    <div class="card stat"><span class="emo">🌷</span><div class="lbl">Left this month</div><div class="val ${left < 0 ? 'neg' : ''}">${money(left)}</div></div>
  </div>
  <div class="money-grid">
    <section class="card">
      <div class="sec-head"><h3>Savings & funds</h3><button class="btn sm" data-act="add-fund">+ New fund</button></div>
      <div class="funds">${funds || '<button class="fund new" data-act="add-fund">+ make your first fund ✿</button>'}</div>
    </section>
    <section class="card">
      <div class="sec-head"><h3>Where it went</h3><span class="muted">${MON[m.getMonth()]}</span></div>
      ${cats.length ? `<div class="catbars">${cats.map(([n, v]) => `
        <div class="catbar" style="--c:${colorOf(n)}">
          <div class="top-line"><span>${esc(n)}</span><span>${money(v)}</span></div>
          <div class="bar"><i style="width:${v / max * 100}%"></i></div>
        </div>`).join('')}</div>` : '<div class="empty">no spending logged yet ✿</div>'}
    </section>
  </div>
  <section class="card">
    <div class="sec-head"><h3>Entries</h3><span class="muted">${plural(txs.length, 'entry').replace('entrys', 'entries')}</span></div>
    ${txRows ? `<ul class="txlist">${txRows}</ul>` : '<div class="empty">nothing here yet — tap “+ Add entry” ♡</div>'}
  </section>`;
}

/* ---------- render: bills ---------- */
function renderBills() {
  const t = today();
  const sorted = [...S.bills].sort((a, b) => ((nextCycle(a) || { days: 999 }).days) - ((nextCycle(b) || { days: 999 }).days));
  const cards = sorted.map(b => {
    const c = nextCycle(b), st = billStatus(b, c);
    const paidKeys = Object.keys(b.paid || {}).filter(k => b.paid[k]).sort();
    const lastPaid = paidKeys[paidKeys.length - 1];
    const lp = lastPaid ? parse(lastPaid + '-01') : null;
    return `<article class="card billcard ${st}">
      <div class="bill-top"><h3>${esc(b.name)}</h3><span class="amt">${b.amount ? money(b.amount) : ''}</span></div>
      <p class="muted">every ${ordinal(b.dueDay)} · remind ${plural(remindOf(b), 'day')} before${b.notes ? ` · ${esc(b.notes)}` : ''}</p>
      ${c ? `<div><span class="pill ${st}">${st === 'overdue' ? '⚠︎' : st === 'soon' ? '🔔' : '✿'} ${MON[c.due.getMonth()]} ${c.due.getDate()} — ${dueText(c.days)}</span></div>` : ''}
      ${lp ? `<p class="paid-note">✓ ${MONTHS[lp.getMonth()]} paid · <button class="linkish" data-act="unpay-bill" data-id="${b.id}" data-mk="${lastPaid}">undo</button></p>` : ''}
      <div class="acts">
        ${c ? `<button class="btn sm primary" data-act="pay-bill" data-id="${b.id}" data-mk="${c.mk}">Mark ${MON[c.due.getMonth()]} paid</button>` : ''}
        <button class="btn sm" data-act="edit-bill" data-id="${b.id}">Edit</button>
      </div>
    </article>`;
  }).join('');

  const total = sum(S.bills, b => b.amount);
  const perm = 'Notification' in window ? Notification.permission : 'unsupported';
  return `
  <div class="page-head">
    <div><h2>Bayrunon ♡</h2><p class="muted">monthly bills · ${S.bills.length ? `${money(total)} a month in total` : 'nothing yet'}</p></div>
    <button class="btn primary" data-act="add-bill">+ Add bill</button>
  </div>
  ${cards ? `<div class="bills">${cards}</div>` : `<div class="card empty" style="margin-bottom:20px">no bills yet — add rent, Meralco, wifi, phone, tuition… ✿</div>`}
  <div class="two">
    <section class="card">
      <h3>🔔 Reminders on this device</h3>
      <p class="muted">A reminder banner shows at the top whenever a bill is close to its due date. You can also get a pop-up notification when you open the planner.</p>
      <div class="btn-row">
        ${perm === 'granted' ? '<span class="pill ok">✓ pop-ups are on</span>'
          : perm === 'denied' ? '<span class="pill overdue">pop-ups are blocked in this browser’s settings</span>'
          : perm === 'unsupported' ? '<span class="pill soon">pop-ups aren’t supported here — on iPhone, “Add to Home Screen” first</span>'
          : '<button class="btn sm" data-act="notify-on">Turn on pop-ups</button>'}
      </div>
    </section>
    <section class="card">
      <h3>💌 Email reminders</h3>
      <p class="muted">Get an email on the morning a bill is coming up, the day before, and on the due day — even when the planner is closed. Bills you mark paid are skipped.</p>
      ${S.settings.email ? `<p style="margin-top:10px">Sending to <b>${esc(S.settings.email)}</b></p>` : ''}
      <div class="btn-row">${emailStatusHtml()}</div>
      <div class="btn-row"><button class="btn sm" data-act="tab" data-tab="settings">${S.settings.email ? 'Change email' : 'Add my email'}</button></div>
    </section>
  </div>`;
}

/* ---------- render: settings ---------- */
function renderSettings() {
  const s = S.settings;
  return `<div class="settings-grid">
    <div class="stack">
      <section class="card">
        <h3>About you</h3>
        <label>Name<input type="text" data-set="name" value="${esc(s.name)}" maxlength="30"></label>
        <div class="row2">
          <label>Currency symbol<input type="text" data-set="currency" value="${esc(s.currency)}" maxlength="4"></label>
          <label>Week starts on<select data-set="weekStart">
            <option value="0" ${s.weekStart == 0 ? 'selected' : ''}>Sunday</option>
            <option value="1" ${s.weekStart == 1 ? 'selected' : ''}>Monday</option>
          </select></label>
        </div>
      </section>
      <section class="card" id="email-card">
        <h3>💌 Email reminders</h3>
        <label>Your email<input type="email" data-set="email" value="${esc(s.email)}" placeholder="you@gmail.com" autocomplete="email" inputmode="email"></label>
        <div class="btn-row" style="margin-top:0">${emailStatusHtml()}</div>
        ${REMINDER_URL ? '<div class="btn-row"><button class="btn sm ghost" data-act="email-ping">🔌 Test connection</button></div>' : ''}
      </section>
      <section class="card">
        <h3>Spending categories</h3>
        <label>Separate with commas<textarea id="moneyCats" rows="3">${esc(S.moneyCats.join(', '))}</textarea></label>
      </section>
      <section class="card">
        <h3>↶ Fix a mistake</h3>
        <p class="muted">Tap <b>↶ Undo</b> (bottom corner) to take back your last changes one by one. Deleted something days ago? Go back to how everything looked at the start of an earlier day:</p>
        ${(() => {
          const pts = restorePoints();
          if (!pts.length) return '<p class="muted" style="margin-top:10px;font-size:13px">No earlier days saved yet. One is kept automatically each day you use the planner (the last 7 days).</p>';
          return `<div class="btn-row">${pts.map(p => {
            const d = parse(p.day), label = `${DOW[d.getDay()]}, ${MON[d.getMonth()]} ${d.getDate()}`;
            return `<button class="btn sm" data-act="restore-point" data-day="${p.day}" data-label="${esc(label)}">${p.day === ymd(today()) ? 'This morning' : esc(label)}</button>`;
          }).join('')}</div>`;
        })()}
      </section>
      <section class="card">
        <h3>Backup</h3>
        <p class="muted">Everything is saved in this browser only. Download a backup once in a while — and use it to move your planner to another phone or laptop.</p>
        <div class="btn-row">
          <button class="btn sm" data-act="export-backup">Download backup</button>
          <button class="btn sm" data-act="import-backup">Restore from backup</button>
          <button class="btn sm ghost danger" data-act="reset">Erase everything</button>
        </div>
      </section>
    </div>
    <section class="card">
      <h3>Planner categories</h3>
      <p class="muted" style="margin-bottom:12px">Color-code your ganap ♡ tap a circle to change its color.</p>
      ${S.categories.map(c => `<div class="cat-row">
        <input type="color" value="${c.color}" data-cat-color="${c.id}" aria-label="Color for ${esc(c.name)}">
        <input type="text" value="${esc(c.name)}" data-cat-name="${c.id}" aria-label="Category name">
        <button class="btn icon sm ghost danger" data-act="del-cat" data-id="${c.id}" aria-label="Delete ${esc(c.name)}">×</button>
      </div>`).join('')}
      <div class="btn-row"><button class="btn sm" data-act="add-cat">+ Add category</button></div>
    </section>
  </div>`;
}

/* ---------- modal ---------- */
const modal = $('#modal');
modal.addEventListener('click', e => { if (e.target === modal) modal.close(); });
/* onSave / onDelete return a short label for the undo history, or false to keep the form open.
   opts.extra = { label, fn } adds a second delete-style button (e.g. "Skip just this day"). */
function openModal(title, body, onSave, onDelete, opts = {}) {
  modal.innerHTML = `<form class="modal-form">
    <header><h3>${title}</h3><button type="button" class="x" data-close aria-label="Close">×</button></header>
    <div class="modal-body">${body}</div>
    <footer>
      ${onDelete ? `<button type="button" class="btn sm ghost danger" data-del>${opts.deleteLabel || 'Delete'}</button>` : ''}
      ${opts.extra ? `<button type="button" class="btn sm ghost" data-extra>${opts.extra.label}</button>` : ''}
      <span class="sp"></span>
      <button type="button" class="btn" data-close>Cancel</button>
      <button type="submit" class="btn primary">Save</button>
    </footer>
  </form>`;
  const form = modal.querySelector('form');
  const finish = (label, withToast) => {
    if (label === false) return;
    mark(typeof label === 'string' ? label : 'Change');
    const done = save();
    modal.close(); render();
    if (done && withToast) toast(done);
  };
  form.onsubmit = ev => { ev.preventDefault(); finish(onSave(new FormData(form), form), false); };
  modal.querySelectorAll('[data-close]').forEach(b => b.onclick = () => modal.close());
  if (onDelete) form.querySelector('[data-del]').onclick = () => finish(onDelete(), true);
  if (opts.extra) form.querySelector('[data-extra]').onclick = () => finish(opts.extra.fn(), true);
  modal.showModal();
  const first = form.querySelector('.modal-body input:not([type=radio]):not([type=checkbox]), .modal-body select, .modal-body textarea');
  if (first && window.matchMedia('(pointer: fine)').matches) first.focus();
  return form;
}

function eventForm(e, date, occ) {
  const isNew = !e;
  e = e || { title: '', date: date || ymd(ui.cursor), time: '', cat: S.categories[0]?.id, notes: '', repeat: 'none', until: '' };
  const reps = [['none', 'Does not repeat'], ['weekly', 'Every week'], ['monthly', 'Every month'], ['yearly', 'Every year']];
  const skipped = Object.keys(e.skip || {}).filter(k => e.skip[k]).sort();
  const occDate = occ && occ !== e.date && isRepeat(e) ? occ : null;
  openModal(isNew ? 'New plan ✿' : 'Edit plan', `
    <label>What's the plan?<input name="title" required value="${esc(e.title)}" placeholder="e.g. thesis consult, Lola's birthday, beach day"></label>
    <div class="row2">
      <label>${isRepeat(e) ? 'Starts on' : 'Date'}<input type="date" name="date" required value="${e.date}"></label>
      <label>Time <small>(optional)</small><input type="time" name="time" value="${e.time || ''}"></label>
    </div>
    <fieldset class="swatches"><legend>Category</legend><div class="opts">${S.categories.map(c =>
      `<label class="sw" style="--c:${c.color}"><input type="radio" name="cat" value="${c.id}" ${c.id === e.cat ? 'checked' : ''}><span>${esc(c.name)}</span></label>`).join('')}</div></fieldset>
    <div class="row2">
      <label>Repeat<select name="repeat">${reps.map(([v, l]) => `<option value="${v}" ${e.repeat === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label>Until <small>(optional)</small><input type="date" name="until" value="${e.until || ''}"></label>
    </div>
    ${skipped.length ? `<fieldset class="swatches"><legend>Skipped days <small>(untick to bring a day back)</small></legend><div class="opts">${skipped.map(d => {
      const x = parse(d); return `<label class="sw" style="--c:var(--rose)"><input type="checkbox" name="skip" value="${d}" checked><span>${MON[x.getMonth()]} ${x.getDate()}, ${x.getFullYear()}</span></label>`; }).join('')}</div></fieldset>` : ''}
    <label>Notes<textarea name="notes" rows="2" placeholder="where, who, what to bring…">${esc(e.notes)}</textarea></label>`,
    fd => {
      const v = Object.fromEntries(fd);
      const data = { title: v.title.trim(), date: v.date, time: v.time, cat: v.cat || S.categories[0]?.id, notes: v.notes.trim(), repeat: v.repeat, until: v.repeat === 'none' ? '' : v.until };
      if (!data.title || !data.date) return false;
      const keep = new Set(fd.getAll('skip'));
      data.skip = Object.fromEntries(skipped.filter(d => keep.has(d)).map(d => [d, true]));
      if (isNew) { S.events.push({ id: uid(), done: false, doneOn: {}, ...data }); return `Added “${data.title}”`; }
      Object.assign(e, data);
      return `Edited “${data.title}”`;
    },
    isNew ? null : () => {
      S.events = S.events.filter(x => x.id !== e.id);
      return isRepeat(e) ? `Deleted “${e.title}” and all its repeats` : `Deleted “${e.title}”`;
    },
    occDate ? {
      deleteLabel: 'Delete all',
      extra: { label: 'Skip just this day', fn: () => { e.skip = { ...(e.skip || {}), [occDate]: true }; return `Skipped “${e.title}” on ${MON[parse(occDate).getMonth()]} ${parse(occDate).getDate()}`; } },
    } : {});
}

function txForm(t, preset = {}) {
  const isNew = !t;
  t = t || { type: 'out', amount: '', label: '', date: ymd(today()), cat: S.moneyCats[0], fund: S.funds[0]?.id, ...preset };
  const dir = t.amount < 0 || preset.dir === 'out' ? 'out' : 'in';
  const types = [['out', 'Spent 💸'], ['in', 'Income 💰'], ['save', 'Savings 🐷']];
  const cats = S.moneyCats.includes(t.cat) || !t.cat ? S.moneyCats : [...S.moneyCats, t.cat];
  const form = openModal(isNew ? 'New entry ✿' : 'Edit entry', `
    <div class="seg full" role="radiogroup" aria-label="Type">${types.map(([v, l]) =>
      `<label><input type="radio" name="type" value="${v}" ${t.type === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
    <div class="row2">
      <label>Amount (${esc(S.settings.currency)})<input name="amount" type="number" min="0" step="0.01" inputmode="decimal" required value="${t.amount ? Math.abs(t.amount) : ''}"></label>
      <label>Date<input type="date" name="date" required value="${t.date}"></label>
    </div>
    <label>Label<input name="label" value="${esc(t.label)}" placeholder="e.g. groceries, salary, milk tea"></label>
    <label data-show="out">Category<select name="cat">${cats.map(c => `<option ${c === t.cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
    <div class="row2" data-show="save">
      <label>Fund<select name="fund">${S.funds.map(f => `<option value="${f.id}" ${f.id === t.fund ? 'selected' : ''}>${esc(f.emoji)} ${esc(f.name)}</option>`).join('')}</select></label>
      <label>Put in or take out?<select name="dir"><option value="in" ${dir === 'in' ? 'selected' : ''}>Put in</option><option value="out" ${dir === 'out' ? 'selected' : ''}>Take out</option></select></label>
    </div>`,
    fd => {
      const v = Object.fromEntries(fd);
      let amount = Math.abs(parseFloat(v.amount));
      if (!amount) return false;
      if (v.type === 'save' && !S.funds.length) { alert('Make a fund first ✿'); return false; }
      if (v.type === 'save' && v.dir === 'out') amount = -amount;
      const data = { type: v.type, amount, date: v.date, label: v.label.trim(), cat: v.type === 'out' ? v.cat : '', fund: v.type === 'save' ? v.fund : '' };
      const name = data.label || (data.type === 'in' ? 'income' : data.type === 'save' ? 'savings' : data.cat);
      if (isNew) { S.tx.push({ id: uid(), ...data }); return `Added ${name}`; }
      Object.assign(t, data);
      return `Edited ${name}`;
    },
    isNew ? null : () => {
      S.tx = S.tx.filter(x => x.id !== t.id);
      if (t.billRef) { const [bid, mk] = t.billRef.split('|'); const b = S.bills.find(x => x.id === bid); if (b && b.paid) delete b.paid[mk]; }
      return `Deleted ${t.label || 'entry'}`;
    });
  const sync = () => {
    const type = form.querySelector('[name=type]:checked').value;
    form.querySelectorAll('[data-show]').forEach(el => el.hidden = el.dataset.show !== type);
  };
  form.addEventListener('change', sync); sync();
  if (window.matchMedia('(pointer: fine)').matches) form.querySelector('[name=amount]').focus();
}

function fundForm(f) {
  const isNew = !f;
  f = f || { name: '', emoji: '🌷', target: '', color: SPEND_COLORS[S.funds.length % SPEND_COLORS.length] };
  openModal(isNew ? 'New fund ✿' : 'Edit fund', `
    <div class="row2">
      <label>Name<input name="name" required value="${esc(f.name)}" placeholder="e.g. Japan trip"></label>
      <label>Emoji<input name="emoji" value="${esc(f.emoji)}" maxlength="4"></label>
    </div>
    <div class="row2">
      <label>Goal amount <small>(optional)</small><input name="target" type="number" min="0" step="1" value="${f.target || ''}"></label>
      <label>Color<input name="color" type="color" value="${f.color}"></label>
    </div>`,
    fd => {
      const v = Object.fromEntries(fd);
      if (!v.name.trim()) return false;
      const data = { name: v.name.trim(), emoji: v.emoji.trim(), target: Number(v.target) || 0, color: v.color };
      if (isNew) { S.funds.push({ id: uid(), ...data }); return `Added fund “${data.name}”`; }
      Object.assign(f, data);
      return `Edited fund “${data.name}”`;
    },
    isNew ? null : () => {
      S.funds = S.funds.filter(x => x.id !== f.id);
      S.tx = S.tx.filter(t => !(t.type === 'save' && t.fund === f.id));
      return `Deleted fund “${f.name}”`;
    });
}

function billForm(b) {
  const isNew = !b;
  b = b || { name: '', amount: '', dueDay: '', remindDays: 3, notes: '', paid: {} };
  const t = today();
  const months = Array.from({ length: 7 }, (_, i) => monthKey(new Date(t.getFullYear(), t.getMonth() - 5 + i, 1)));
  openModal(isNew ? 'New bill ✿' : 'Edit bill', `
    <div class="row2">
      <label>Bill name<input name="name" required value="${esc(b.name)}" placeholder="e.g. Meralco, wifi, rent"></label>
      <label>Amount (${esc(S.settings.currency)}) <small>(usual)</small><input name="amount" type="number" min="0" step="0.01" inputmode="decimal" value="${b.amount || ''}"></label>
    </div>
    <div class="row2">
      <label>Due every month on day<input name="dueDay" type="number" min="1" max="31" required value="${b.dueDay}" placeholder="1 – 31"></label>
      <label>Remind me how many days before?<input name="remindDays" type="number" min="0" max="20" required value="${b.remindDays}"></label>
    </div>
    ${isNew ? '' : `
    <label>Start tracking from <small>(month)</small><input name="start" type="month" value="${b.start || ''}" placeholder="YYYY-MM"></label>
    <fieldset class="swatches"><legend>Paid months <small>(tick or untick to fix a mistake)</small></legend><div class="opts">${months.map(mk => {
      const x = parse(mk + '-01');
      return `<label class="sw" style="--c:#9dbf98"><input type="checkbox" name="paid" value="${mk}" ${b.paid && b.paid[mk] ? 'checked' : ''}><span>${MON[x.getMonth()]} ${String(x.getFullYear()).slice(2)}</span></label>`; }).join('')}</div></fieldset>`}
    <label>Notes <small>(optional)</small><input name="notes" value="${esc(b.notes)}" placeholder="account no. hint, where to pay…"></label>`,
    fd => {
      const v = Object.fromEntries(fd);
      const dueDay = Math.min(31, Math.max(1, parseInt(v.dueDay, 10) || 0));
      if (!v.name.trim() || !dueDay) return false;
      const data = { name: v.name.trim(), amount: Number(v.amount) || 0, dueDay, remindDays: Math.max(0, parseInt(v.remindDays, 10) || 0), notes: v.notes.trim() };
      if (isNew) {
        const thisDue = billDue(data, t.getFullYear(), t.getMonth());
        const start = thisDue < t ? monthKey(new Date(t.getFullYear(), t.getMonth() + 1, 1)) : monthKey(t);
        S.bills.push({ id: uid(), paid: {}, start, ...data });
        return `Added bill “${data.name}”`;
      }
      if (/^\d{4}-\d{2}$/.test(v.start || '')) data.start = v.start;
      Object.assign(b, data);
      const want = new Set(fd.getAll('paid'));
      months.forEach(mk => {
        const has = !!(b.paid && b.paid[mk]);
        if (want.has(mk) && !has) payBill(b, mk);
        if (!want.has(mk) && has) unpayBill(b, mk);
      });
      const earliest = [...want].sort()[0];
      if (earliest && b.start && earliest < b.start) b.start = earliest;
      return `Edited bill “${data.name}”`;
    },
    isNew ? null : () => {
      S.bills = S.bills.filter(x => x.id !== b.id);
      return `Deleted bill “${b.name}”`;
    });
}

/* ---------- actions ---------- */
function shift(n) {
  const c = new Date(ui.cursor);
  if (ui.view === 'month') { c.setDate(1); c.setMonth(c.getMonth() + n); }
  else c.setDate(c.getDate() + (ui.view === 'week' ? 7 : 1) * n);
  ui.cursor = c;
}
function download(name, obj) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function payBill(b, mk) {
  b.paid = b.paid || {};
  b.paid[mk] = true;
  const due = billDue(b, +mk.slice(0, 4), +mk.slice(5) - 1);
  if (b.amount) S.tx.push({ id: uid(), type: 'out', amount: b.amount, date: ymd(due < today() ? due : today()), label: `${b.name} bill`, cat: S.moneyCats.includes('Bills') ? 'Bills' : S.moneyCats[0], fund: '', billRef: `${b.id}|${mk}` });
}
function unpayBill(b, mk) {
  if (b.paid) delete b.paid[mk];
  S.tx = S.tx.filter(t => t.billRef !== `${b.id}|${mk}`);
}

document.addEventListener('click', ev => {
  const el = ev.target.closest('[data-act]');
  if (!el || el.closest('dialog')) return;
  const { act, id } = el.dataset;
  const find = (arr) => arr.find(x => x.id === id);
  switch (act) {
    case 'undo': undo(); return;
    case 'redo': redo(); return;
    case 'tab': ui.tab = el.dataset.tab; history.replaceState(null, '', '#' + ui.tab); window.scrollTo(0, 0); break;
    case 'view': ui.view = el.dataset.v; break;
    case 'prev': shift(-1); break;
    case 'next': shift(1); break;
    case 'today': ui.cursor = today(); break;
    case 'open-day': ui.cursor = parse(el.dataset.date); ui.view = 'day'; break;
    case 'filter': ui.hidden.has(id) ? ui.hidden.delete(id) : ui.hidden.add(id); break;
    case 'close-banner': ui.bannerClosed = true; break;
    case 'add-event': return eventForm(null, el.dataset.date);
    case 'edit-event': { const e = find(S.events); if (e) eventForm(e, null, el.dataset.date); return; }
    case 'toggle-done': {
      const e = find(S.events); if (!e) return;
      if (isRepeat(e)) { e.doneOn = e.doneOn || {}; e.doneOn[el.dataset.date] ? delete e.doneOn[el.dataset.date] : (e.doneOn[el.dataset.date] = true); }
      else e.done = !e.done;
      mark(`${isDone(e, el.dataset.date) ? 'Ticked' : 'Unticked'} “${e.title}”`); save(); break;
    }
    case 'mprev': case 'mnext': { const d = new Date(ui.moneyMonth); d.setMonth(d.getMonth() + (act === 'mnext' ? 1 : -1)); ui.moneyMonth = d; break; }
    case 'mtoday': { const d = today(); d.setDate(1); ui.moneyMonth = d; break; }
    case 'add-tx': {
      const p = { type: el.dataset.type || 'out' };
      if (el.dataset.fund) p.fund = el.dataset.fund;
      if (el.dataset.dir) p.dir = el.dataset.dir;
      if (el.dataset.date) p.date = el.dataset.date;
      else if (ui.tab === 'money' && monthKey(ui.moneyMonth) !== monthKey(today())) p.date = ymd(ui.moneyMonth);
      return txForm(null, p);
    }
    case 'edit-tx': { const t = find(S.tx); if (t) txForm(t); return; }
    case 'add-fund': return fundForm(null);
    case 'edit-fund': { const f = find(S.funds); if (f) fundForm(f); return; }
    case 'add-bill': return billForm(null);
    case 'edit-bill': { const b = find(S.bills); if (b) billForm(b); return; }
    case 'pay-bill': { const b = find(S.bills); if (b) { payBill(b, el.dataset.mk); saveWithUndo(`Marked ${b.name} paid`); } break; }
    case 'unpay-bill': { const b = find(S.bills); if (b) { unpayBill(b, el.dataset.mk); saveWithUndo(`Marked ${b.name} unpaid`); } break; }
    case 'notify-on':
      Notification.requestPermission().then(() => { render(); notifyDue(); });
      return;
    case 'email-check':
      el.disabled = true; el.textContent = 'checking…';
      syncReminders('check');
      return;
    case 'email-ping':
      el.disabled = true; el.textContent = 'testing…';
      fetch(REMINDER_URL + (REMINDER_URL.includes('?') ? '&' : '?') + 'ping=1')
        .then(r => r.text())
        .then(txt => {
          let r = null; try { r = JSON.parse(txt); } catch {}
          alert(r && r.ok
            ? '✓ Connected! The reminder service is reachable ✿'
            : 'The service answered, but it’s an older version of the script. Paste the new reminders/Code.gs into Apps Script, then Deploy → Manage deployments → ✏️ → Version: New version → Deploy.');
        })
        .catch(() => alert('Couldn’t reach the reminder service ✿\n\nUsually this means the script isn’t public yet. In Apps Script: Deploy → Manage deployments → ✏️ → Who has access: Anyone → Version: New version → Deploy.'))
        .finally(render);
      return;
    case 'email-test':
      el.disabled = true; el.textContent = 'sending…';
      syncReminders('test').then(r => {
        if (r && r.tested) alert('Test email sent ✿ check your inbox!');
        else if (r && r.ok) alert('A test was sent a few minutes ago — check your inbox (and Spam) ♡');
      });
      return;
    case 'restore-point': {
      const pt = restorePoints().find(p => p.day === el.dataset.day); if (!pt) return;
      if (!confirm(`Go back to how everything was at the start of ${el.dataset.label}? (You can Undo this.)`)) return;
      S = keepDeviceFields(hydrate(JSON.parse(pt.snap)) || defaults());
      saveWithUndo(`Went back to ${el.dataset.label}`); break;
    }
    case 'export-backup': download(`planner-backup-${ymd(today())}.json`, S); return;
    case 'import-backup': $('#importFile').click(); return;
    case 'reset':
      if (confirm('Erase ALL plans, money entries and bills on this device?\n\nYou can still get them back with Undo, or from “Go back to an earlier day” in Settings.')) {
        const keep = {}; DEVICE_FIELDS.forEach(k => { keep[k] = S.settings[k]; });
        S = defaults(); Object.assign(S.settings, keep);
        saveWithUndo('Erased everything');
      }
      break;
    case 'add-cat': {
      const colors = ['#a8c3c9', '#c9ae96', '#b7a6d6', '#e6a6a0', '#a6cfb8'];
      S.categories.push({ id: uid(), name: 'New category', color: colors[S.categories.length % colors.length] });
      mark('Added a category'); save(); break;
    }
    case 'del-cat': {
      if (S.categories.length <= 1) { alert('Keep at least one category ✿'); return; }
      const c = find(S.categories), used = S.events.filter(e => e.cat === id).length;
      const rest = S.categories.filter(x => x.id !== id);
      S.events.forEach(e => { if (e.cat === id) e.cat = rest[0].id; });
      S.categories = rest; ui.hidden.delete(id);
      saveWithUndo(`Deleted category “${c.name}”${used ? ` (${plural(used, 'plan')} moved to ${rest[0].name})` : ''}`); break;
    }
    default: return;
  }
  render();
});

document.addEventListener('change', ev => {
  const t = ev.target;
  if (t.closest('dialog')) return;
  if (t.dataset.set === 'email') {
    const email = t.value.trim().toLowerCase();
    if (email && !t.checkValidity()) { alert('That email doesn’t look right ✿'); return; }
    if (email === S.settings.email) return;
    forgetEmail(S.settings.email);
    S.settings.email = email;
    persist(); lastSaved = JSON.stringify(S); scheduleSync(); render();   // not an undo step
    return;
  } else if (t.dataset.set) {
    S.settings[t.dataset.set] = t.dataset.set === 'weekStart' ? Number(t.value) : t.value.trim() || (t.dataset.set === 'currency' ? '₱' : '');
  } else if (t.dataset.catName) {
    const c = S.categories.find(x => x.id === t.dataset.catName); if (c) c.name = t.value.trim() || c.name;
  } else if (t.dataset.catColor) {
    const c = S.categories.find(x => x.id === t.dataset.catColor); if (c) c.color = t.value;
  } else if (t.id === 'moneyCats') {
    const list = t.value.split(',').map(s => s.trim()).filter(Boolean);
    if (list.length) S.moneyCats = [...new Set(list)];
  } else if (t.id === 'importFile') {
    const file = t.files[0]; t.value = '';
    if (!file) return;
    file.text().then(txt => {
      let data;
      try { data = hydrate(JSON.parse(txt)); } catch { data = null; }
      if (!data) return alert('That doesn’t look like a planner backup file.');
      if (!confirm('Replace everything on this device with this backup? (You can Undo this.)')) return;
      S = keepDeviceFields(data); saveWithUndo('Restored from backup file'); render();
    });
    return;
  } else return;
  mark(t.dataset.set ? 'Changed settings' : t.id === 'moneyCats' ? 'Changed spending categories' : 'Changed a category');
  save(); render();
});

window.addEventListener('hashchange', () => {
  const h = location.hash.slice(1);
  if (TABS.includes(h) && h !== ui.tab) { ui.tab = h; render(); }
});

/* ---------- device notifications ---------- */
async function notifyDue() {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const t = ymd(today());
  const sent = S.settings.notified || {};
  for (const k in sent) if (sent[k] !== t) delete sent[k];
  const list = alerts().filter(x => !sent[`${x.b.id}|${x.c.mk}`]);
  if (!list.length) return;
  const title = list.length === 1 ? `🔔 ${list[0].b.name} is ${dueText(list[0].c.days)}` : `🔔 ${list.length} bills coming up`;
  const body = list.map(x => `${x.b.name}${x.b.amount ? ` ${money(x.b.amount)}` : ''} — ${dueText(x.c.days)}`).join('\n');
  try {
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : null;
    if (reg) await reg.showNotification(title, { body, icon: 'icon.svg', tag: 'bills' });
    else new Notification(title, { body, icon: 'icon.svg', tag: 'bills' });
  } catch { return; }
  list.forEach(x => { sent[`${x.b.id}|${x.c.mk}`] = t; });
  S.settings.notified = sent; persist(); lastSaved = JSON.stringify(S);
}

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) { render(); notifyDue(); syncReminders(); } });

document.addEventListener('keydown', ev => {
  if (!(ev.metaKey || ev.ctrlKey) || ev.key.toLowerCase() !== 'z') return;
  if (ev.target.closest('input, textarea, select') || modal.open) return;
  ev.preventDefault();
  ev.shiftKey ? redo() : undo();
});

render();
updateUndoBar();
notifyDue();
syncReminders();
})();
