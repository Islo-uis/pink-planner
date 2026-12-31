/**
 * ✿ Pink Planner — email reminders (Google Apps Script)
 *
 * The planner sends its bill list here whenever bills change. Every morning
 * this script emails a reminder for bills that are coming up and not yet paid.
 * Setup steps are in README.md → "Email reminders".
 */

const TIMEZONE = 'Asia/Manila';   // used for the daily trigger
const SEND_HOUR = 8;              // emails go out around 8 AM
const CONFIRM_RESEND_HOURS = 6;   // don't resend the confirm email more often than this
const MAX_BILLS = 30;

/* ---------- run this once from the editor ---------- */
function install() {
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === 'sendReminders')
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('sendReminders').timeBased().everyDays(1).atHour(SEND_HOUR).inTimezone(TIMEZONE).create();
  Logger.log('Daily reminder trigger installed. Emails left today: ' + MailApp.getRemainingDailyQuota());
}

/* ---------- tests: pick one in the editor's function menu and click Run ---------- */

// Sends a sample reminder email (made-up bills) to YOUR Gmail, the account that owns this script.
function testSend() {
  const me = Session.getEffectiveUser().getEmail();
  const today = new Date();
  const inDays = n => new Date(today.getTime() + n * 864e5);
  const rec = { name: '', currency: '₱' };
  const hits = [
    { b: { name: 'Meralco (sample)', amount: 2500 }, days: 0, due: inDays(0) },
    { b: { name: 'Wifi (sample)', amount: 1699 }, days: 1, due: inDays(1) },
    { b: { name: 'Rent (sample)', amount: 8000 }, days: 3, due: inDays(3) },
  ];
  sendReminderEmail(me, rec, hits, '🌸 [TEST] ');
  Logger.log('Sample reminder sent to ' + me + '. Emails left today: ' + MailApp.getRemainingDailyQuota());
}

// Runs the real morning job right now (only emails bills that are actually due soon and unpaid).
function testRunNow() {
  sendReminders();
  Logger.log('Ran sendReminders(). Saved planners: ' + listPlanners().join(', '));
}

// Shows which emails are saved and whether they confirmed.
function listPlanners() {
  const all = PropertiesService.getScriptProperties().getProperties();
  const out = Object.keys(all).filter(k => k.indexOf('u:') === 0).map(k => {
    const rec = JSON.parse(all[k]);
    return k.slice(2) + (rec.confirmed ? ' ✓ confirmed' : ' (waiting for confirm)') + ', ' + (rec.bills || []).length + ' bill(s)';
  });
  Logger.log(out.length ? out.join('\n') : 'No planners saved yet.');
  return out;
}

/* ---------- the planner talks to this ---------- */
function doPost(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return json({ ok: false, error: 'Bad request' }); }

  const email = String(req.email || '').trim().toLowerCase();
  const key = String(req.key || '').slice(0, 64);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ ok: false, error: 'That email doesn’t look right.' });
  if (key.length < 16) return json({ ok: false, error: 'Bad request' });

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const props = PropertiesService.getScriptProperties();
    const id = 'u:' + email;
    let rec = JSON.parse(props.getProperty(id) || 'null');
    if (rec && rec.key !== key) return json({ ok: false, error: 'This email is already linked to another planner.' });

    if (req.action === 'remove') {
      if (rec) props.deleteProperty(id);
      return json({ ok: true, removed: true });
    }

    if (!rec) rec = { key: key, confirmed: false, token: Utilities.getUuid(), confirmSentAt: 0, testSentAt: 0 };
    rec.name = String(req.name || '').slice(0, 40);
    rec.currency = String(req.currency || '₱').slice(0, 4);
    rec.tz = validTz(req.tz);
    rec.bills = (Array.isArray(req.bills) ? req.bills : []).slice(0, MAX_BILLS).map(b => ({
      name: String(b.name || 'Bill').slice(0, 60),
      amount: Number(b.amount) || 0,
      dueDay: Math.min(31, Math.max(1, parseInt(b.dueDay, 10) || 1)),
      remindDays: Math.min(20, Math.max(0, parseInt(b.remindDays, 10) || 0)),
      paid: (Array.isArray(b.paid) ? b.paid : []).slice(-3).map(String),
    }));

    const now = Date.now();
    if (!rec.confirmed && now - rec.confirmSentAt > CONFIRM_RESEND_HOURS * 3600e3) {
      sendConfirm(email, rec);
      rec.confirmSentAt = now;
    }
    let tested = false;
    if (req.action === 'test' && rec.confirmed && now - rec.testSentAt > 10 * 60e3) {
      sendTest(email, rec);
      rec.testSentAt = now;
      tested = true;
    }
    props.setProperty(id, JSON.stringify(rec));
    return json({ ok: true, confirmed: rec.confirmed, tested: tested });
  } finally {
    lock.releaseLock();
  }
}

/* ---------- confirm link ---------- */
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.ping) return json({ ok: true, service: 'planner-reminders', version: 2 });
  if (p.confirm && p.t) {
    const props = PropertiesService.getScriptProperties();
    const id = 'u:' + String(p.confirm).toLowerCase();
    const rec = JSON.parse(props.getProperty(id) || 'null');
    if (rec && rec.token === p.t) {
      rec.confirmed = true;
      props.setProperty(id, JSON.stringify(rec));
      return page('✿ All set!', 'Bill reminders will arrive in this inbox around 8 AM. You can close this tab ♡');
    }
    return page('Hmm…', 'This link doesn’t work anymore. Open the planner and save your email again.');
  }
  return page('Planner reminders ✿', 'This is the reminder service for the planner. Nothing to see here ♡');
}

/* ---------- the daily job ---------- */
function sendReminders() {
  const all = PropertiesService.getScriptProperties().getProperties();
  Object.keys(all).filter(k => k.indexOf('u:') === 0).forEach(k => {
    const rec = JSON.parse(all[k]);
    if (!rec.confirmed) return;
    const hits = billsToRemind(rec);
    if (hits.length) sendReminderEmail(k.slice(2), rec, hits, '🌸 ');
  });
}

function sendReminderEmail(to, rec, hits, prefix) {
  const first = hits[0];
  const subject = prefix + (hits.length === 1
    ? 'Bill reminder: ' + first.b.name + ' is ' + dueText(first.days)
    : hits.length + ' bills coming up');
  const lines = hits.map(h => '• ' + h.b.name + (h.b.amount ? ' — ' + money(rec, h.b.amount) : '') + ' — ' + dueText(h.days) + ' (' + fmt(h.due) + ')');
  const rows = hits.map(h =>
    '<tr><td style="padding:8px 10px;border-bottom:1px dashed #f0d6da"><b>' + esc(h.b.name) + '</b></td>' +
    '<td style="padding:8px 10px;border-bottom:1px dashed #f0d6da">' + (h.b.amount ? esc(money(rec, h.b.amount)) : '') + '</td>' +
    '<td style="padding:8px 10px;border-bottom:1px dashed #f0d6da;color:#a3455c">' + dueText(h.days) + ' · ' + fmt(h.due) + '</td></tr>').join('');
  MailApp.sendEmail({
    to: to,
    name: 'Planner ✿',
    subject: subject,
    body: 'Hi' + (rec.name ? ' ' + rec.name : '') + '! ♡ Bayrunon reminder:\n\n' + lines.join('\n') + '\n\nMark them paid in your planner so I stop reminding you ✿',
    htmlBody: card('🔔 Bayrunon reminder ✿', 'hi' + (rec.name ? ' ' + esc(rec.name) : '') + '! here’s what’s coming up ♡',
      '<table style="border-collapse:collapse;width:100%;font-size:14px">' + rows + '</table>' +
      '<p style="margin:16px 0 0;color:#a8898f;font-size:13px">Mark them paid in your planner so I stop reminding you ✿</p>'),
  });
}

function billsToRemind(rec) {
  const parts = Utilities.formatDate(new Date(), rec.tz || TIMEZONE, 'yyyy-M-d').split('-').map(Number);
  const y = parts[0], m = parts[1], d = parts[2];
  const today = Date.UTC(y, m - 1, d);
  const hits = [];
  (rec.bills || []).forEach(b => {
    for (let off = -1; off <= 1; off++) {
      const first = new Date(Date.UTC(y, m - 1 + off, 1));
      const Y = first.getUTCFullYear(), M = first.getUTCMonth();
      const last = new Date(Date.UTC(Y, M + 1, 0)).getUTCDate();
      const due = Date.UTC(Y, M, Math.min(b.dueDay, last));
      const days = Math.round((due - today) / 864e5);
      const mk = Y + '-' + ('0' + (M + 1)).slice(-2);
      if (b.paid.indexOf(mk) >= 0) continue;
      if (days === b.remindDays || days === 1 || days === 0 || days === -1) hits.push({ b: b, days: days, due: new Date(due) });
    }
  });
  return hits.sort((a, b) => a.days - b.days);
}

/* ---------- emails ---------- */
function sendConfirm(email, rec) {
  const url = ScriptApp.getService().getUrl() + '?confirm=' + encodeURIComponent(email) + '&t=' + rec.token;
  MailApp.sendEmail({
    to: email,
    name: 'Planner ✿',
    subject: '🌸 Confirm your bill reminders',
    body: 'Hi! Tap this link to turn on bill reminders from your planner:\n\n' + url + '\n\nIf you didn’t ask for this, just ignore this email.',
    htmlBody: card('Almost there ✿', 'tap the button to turn on bill reminders from your planner ♡',
      '<p style="text-align:center;margin:18px 0"><a href="' + url + '" style="display:inline-block;background:#de9aaa;color:#fff;text-decoration:none;padding:10px 22px;border-radius:999px;border:2px solid #c36f86;font-weight:bold">Yes, remind me</a></p>' +
      '<p style="color:#a8898f;font-size:13px;margin:0">If you didn’t ask for this, just ignore this email.</p>'),
  });
}

function sendTest(email, rec) {
  MailApp.sendEmail({
    to: email,
    name: 'Planner ✿',
    subject: '🌸 Test: bill reminders are working!',
    body: 'Yay, bill reminders work ♡ You have ' + rec.bills.length + ' bill(s) in your planner.',
    htmlBody: card('It works! ✿', 'bill reminders are all set ♡',
      '<p style="margin:0">You have <b>' + rec.bills.length + '</b> bill(s) in your planner. Reminders arrive around 8 AM.</p>'),
  });
}

/* ---------- helpers ---------- */
function card(title, sub, inner) {
  return '<div style="background:#fbf3ee;padding:24px;font-family:Arial,sans-serif;color:#5a3a43">' +
    '<div style="max-width:480px;margin:auto;background:#fffaf6;border:2px solid #f0d6da;border-radius:18px;box-shadow:4px 4px 0 #ecc8cf;padding:20px">' +
    '<h2 style="margin:0 0 6px;color:#8d4a5d">' + title + '</h2>' +
    '<p style="margin:0 0 14px;color:#a8898f">' + sub + '</p>' + inner + '</div></div>';
}
function page(title, msg) {
  return HtmlService.createHtmlOutput(
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    card(esc(title), esc(msg), '')).setTitle(title);
}
function dueText(days) {
  if (days < 0) return 'was due yesterday';
  if (days === 0) return 'due TODAY';
  if (days === 1) return 'due tomorrow';
  return 'due in ' + days + ' days';
}
function fmt(d) { return Utilities.formatDate(d, 'UTC', 'MMM d'); }
function money(rec, n) { return rec.currency + Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 }); }
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
function validTz(tz) {
  tz = String(tz || '');
  if (!/^[A-Za-z_]+(\/[A-Za-z_+-]+)*$/.test(tz)) return TIMEZONE;
  try { Utilities.formatDate(new Date(), tz, 'Z'); return tz; } catch (e) { return TIMEZONE; }
}
function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
