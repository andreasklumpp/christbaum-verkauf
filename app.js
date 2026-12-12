const FB = 'https://www.gstatic.com/firebasejs/11.0.2/';

// ---------- Artikel ----------
const ITEMS = [
  { id: 'gw', g: 'drink', n: 'Glühwein', s: 'rot | weiß · 0,2 l', p: 3.5, pf: true },
  { id: 'pu', g: 'drink', n: 'Früchte-Punsch', s: 'alkoholfrei · 0,2 l', p: 3, pf: true },
  { id: 'as', g: 'drink', n: 'Apfel Schaf Schorle', s: '0,33 l', p: 3, pf: false },
  { id: 'sp', g: 'drink', n: 'Sprudel', s: 'classic | still · 0,5 l', p: 2, pf: false },
  { id: 'el', g: 'drink', n: 'Eier-Likör', s: 'selbstgemacht · 2 cl', p: 2.5, pf: false },
  { id: 'kv', g: 'food', n: 'Kürbissuppe', s: 'mit Brot (vegetarisch)', p: 6, pf: false },
  { id: 'kw', g: 'food', n: 'Kürbissuppe', s: 'mit Brot & Wurst', p: 9, pf: false },
  { id: 'rw', g: 'food', n: 'Rote Wurst', s: 'im Weckle', p: 4.5, pf: false },
  { id: 'vg', g: 'extra', n: 'Gutschein Glühwein', s: 'Getränk frei', p: 0, pf: true, v: 1 },
  { id: 'vp', g: 'extra', n: 'Gutschein Punsch', s: 'Getränk frei', p: 0, pf: true, v: 1 },
  { id: 'pr', g: 'extra', n: 'Pfand zurück', s: 'Tasse abgegeben', p: 0, ret: 1 },
  { id: 'pa', g: 'extra', n: 'Nur Pfand', s: 'Tasse ohne Getränk', p: 0, pf: true, lock: 1 }
];
const DEFAULT_PF = Object.fromEntries(ITEMS.filter(i => !i.ret && !i.lock).map(i => [i.id, i.pf]));

// ---------- Lokaler Zustand ----------
const LK = 'gluehwein-kasse-v2';
let local = { device: '', settings: { pfand: 3, pf: { ...DEFAULT_PF } }, sales: [], lastId: null };
try { const s = JSON.parse(localStorage.getItem(LK)); if (s) local = { ...local, ...s }; } catch (e) {}
const saveLocal = () => { try { localStorage.setItem(LK, JSON.stringify(local)); } catch (e) {} };
if (!local.device) { local.device = 'Kasse ' + Math.floor(1 + Math.random() * 9); saveLocal(); }

let settings = local.settings;
let cart = {}, given = 0, todaySales = [];
let fb = null; // { db, fs } wenn Firebase läuft
let syncState = 'local';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const eur = x => (Math.round(x * 100) / 100).toFixed(2).replace('.', ',') + '\u00a0€';
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const hasPf = i => i.lock ? true : (i.ret ? false : !!(settings.pf?.[i.id] ?? i.pf));
const pfAmt = () => Number(settings.pfand) || 0;
const unit = i => i.ret ? -pfAmt() : i.p + (hasPf(i) ? pfAmt() : 0);
const label = i => i.id === 'kv' || i.id === 'kw' ? `${i.n} (${i.s.replace('mit ', '')})` : i.n;

function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 1800);
}

// ---------- Warenkorb ----------
function totals() {
  let goods = 0, pf = 0, cnt = 0;
  for (const i of ITEMS) {
    const n = cart[i.id] || 0; if (!n) continue;
    if (!i.ret) cnt += n;
    goods += i.p * n;
    pf += (i.ret ? -pfAmt() : (hasPf(i) ? pfAmt() : 0)) * n;
  }
  return { goods, pf, sum: goods + pf, cnt };
}

function tile(i) {
  const n = cart[i.id] || 0;
  const pr = i.ret ? '−' + eur(pfAmt()) : eur(i.p) + (hasPf(i) ? ` <i>+ ${eur(pfAmt())} Pfand</i>` : '');
  return `<button class="it ${i.v ? 'v' : ''} ${i.ret ? 'r' : ''} ${n ? 'on' : ''}" data-id="${i.id}">
    <span><b>${i.n}</b><br><small>${i.s}</small></span><span class="p">${pr}</span>
    ${n ? `<span class="n">${n}</span><span class="m" data-minus="${i.id}" role="button" aria-label="${i.n} minus eins">−</span>` : ''}
  </button>`;
}

function render() {
  for (const g of ['drink', 'food', 'extra']) $('g-' + g).innerHTML = ITEMS.filter(i => i.g === g).map(tile).join('');
  const t = totals();
  $('total').textContent = eur(t.sum);
  $('sumInfo').textContent = Object.keys(cart).length
    ? `${t.cnt} Artikel · Pfand ${t.pf < 0 ? '−' : ''}${eur(Math.abs(t.pf))}` : 'Noch nichts gebucht';
  $('devName').textContent = local.device;
}

document.querySelector('main').addEventListener('click', e => {
  const m = e.target.closest('[data-minus]');
  if (m) { const id = m.dataset.minus; cart[id]--; if (cart[id] <= 0) delete cart[id]; render(); return; }
  const b = e.target.closest('.it'); if (!b) return;
  cart[b.dataset.id] = (cart[b.dataset.id] || 0) + 1;
  if (navigator.vibrate) navigator.vibrate(10);
  render();
});
$('clr').onclick = () => { cart = {}; render(); };

// ---------- Kassieren ----------
const CASH = [5, 10, 20, 50, 1, 2];
function payRender() {
  const t = totals();
  $('payLines').innerHTML = ITEMS.filter(i => cart[i.id])
    .map(i => `<div class="row"><span>${cart[i.id]}× ${label(i)}</span><span>${eur(unit(i) * cart[i.id])}</span></div>`).join('')
    + `<div class="row"><span>davon Pfand</span><span>${eur(t.pf)}</span></div>`;
  const out = t.sum < 0;
  $('dueLbl').textContent = out ? 'Auszahlen an Kunde' : 'Zu zahlen';
  $('due').textContent = eur(Math.abs(t.sum));
  $('given').textContent = eur(given);
  const box = $('chgBox');
  if (out) { box.className = 'chg'; $('chgLbl').textContent = 'Gib zurück'; $('chg').textContent = eur(-t.sum + given); return; }
  const d = given - t.sum;
  box.className = 'chg' + (d < 0 && given > 0 ? ' miss' : '');
  $('chgLbl').textContent = given === 0 ? 'Rückgeld' : (d < 0 ? 'Fehlt noch' : 'Rückgeld');
  $('chg').textContent = given === 0 ? '–' : eur(Math.abs(d));
}
$('cash').innerHTML = CASH.map(c => `<button data-c="${c}">+${c} €</button>`).join('')
  + '<button class="wide" data-c="exact">Passend</button><button class="wide" data-c="0">Gegeben zurücksetzen</button>';
$('cash').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const c = b.dataset.c;
  if (c === 'exact') given = Math.max(0, totals().sum); else if (c === '0') given = 0; else given += +c;
  payRender();
});
$('pay').onclick = () => { if (!Object.keys(cart).length) return; given = 0; payRender(); $('paySheet').classList.add('open'); };
$('back').onclick = () => $('paySheet').classList.remove('open');

$('done').onclick = () => {
  const t = totals();
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const sale = {
    day: today(), device: local.device, localTs: Date.now(),
    items: { ...cart }, goods: round(t.goods), pf: round(t.pf), sum: round(t.sum)
  };
  writeSale(id, sale);
  local.lastId = id; saveLocal();
  cart = {}; given = 0;
  $('paySheet').classList.remove('open');
  render();
  toast('Gebucht ✓');
};
const round = x => Math.round(x * 100) / 100;

// ---------- Speicherung (Firestore oder lokal) ----------
function writeSale(id, sale) {
  if (fb) {
    const { db, fs } = fb;
    // Nicht awaiten: offline wird lokal gepuffert und später automatisch hochgeladen.
    fs.setDoc(fs.doc(db, 'sales', id), { ...sale, ts: fs.serverTimestamp() }).catch(err => toast('Fehler beim Speichern: ' + err.code));
  } else {
    local.sales.push({ id, ...sale }); saveLocal(); setToday(local.sales);
  }
}
function deleteSale(id) {
  if (fb) fb.fs.deleteDoc(fb.fs.doc(fb.db, 'sales', id)).catch(err => toast('Fehler: ' + err.code));
  else { local.sales = local.sales.filter(s => s.id !== id); saveLocal(); setToday(local.sales); }
}
function saveSettings() {
  local.settings = settings; saveLocal();
  if (fb) fb.fs.setDoc(fb.fs.doc(fb.db, 'config', 'settings'), settings).catch(err => toast('Fehler: ' + err.code));
}
function setToday(list) {
  const d = today();
  todaySales = list.filter(s => s.day === d);
  statRender();
}

// ---------- Tagesübersicht ----------
let confirmUndo = false;
function statRender() {
  const all = { items: {}, goods: 0, pf: 0, sum: 0, n: 0 };
  const per = {};
  for (const s of todaySales) {
    for (const [k, v] of Object.entries(s.items || {})) all.items[k] = (all.items[k] || 0) + v;
    all.goods += s.goods || 0; all.pf += s.pf || 0; all.sum += s.sum || 0; all.n++;
    const p = per[s.device] ??= { sum: 0, n: 0 };
    p.sum += s.sum || 0; p.n++;
  }
  const last = local.lastId && todaySales.find(s => s.id === local.lastId);
  let h = '';
  if (!all.n) h = '<p class="hint">Heute noch keine Verkäufe.</p>';
  else {
    h += ITEMS.filter(i => all.items[i.id]).map(i => `<div class="row"><span>${label(i)}</span><span>${all.items[i.id]}×</span></div>`).join('');
    h += `<div class="row"><span>Kunden</span><span>${all.n}</span></div>
      <div class="row"><span>Umsatz Ware</span><span>${eur(all.goods)}</span></div>
      <div class="row"><span>Pfand-Saldo (Tassen draußen)</span><span>${eur(all.pf)}</span></div>
      <div class="row t"><span>Bargeld-Eingang gesamt</span><span>${eur(all.sum)}</span></div>
      <div class="row h"><span>Je Kasse</span><span></span></div>`;
    h += Object.entries(per).sort().map(([d, p]) => `<div class="row"><span>${esc(d)} · ${p.n} Kunden</span><span>${eur(p.sum)}</span></div>`).join('');
  }
  if (last) h += `<button class="btn2" id="undo">${confirmUndo ? 'Wirklich stornieren? Nochmal tippen' : `Letzten Verkauf dieser Kasse stornieren (${eur(last.sum)})`}</button>`;
  $('statBody').innerHTML = h;
  const u = $('undo');
  if (u) u.onclick = () => {
    if (!confirmUndo) { confirmUndo = true; statRender(); setTimeout(() => { confirmUndo = false; statRender(); }, 4000); return; }
    confirmUndo = false; deleteSale(local.lastId); local.lastId = null; saveLocal(); toast('Storniert'); statRender();
  };
}

// ---------- Einstellungen ----------
function setRender() {
  $('devIn').value = local.device;
  $('pfAmt').value = settings.pfand;
  $('tgList').innerHTML = ITEMS.filter(i => !i.ret && !i.lock).map(i =>
    `<div class="tg"><span>${i.n} <small style="color:var(--mute)">${i.s}</small></span><button aria-pressed="${hasPf(i)}" data-t="${i.id}" aria-label="Pfand für ${i.n}"></button></div>`).join('');
  $('syncInfo').textContent = {
    local: 'Firebase ist nicht eingerichtet – Daten bleiben nur auf diesem Gerät.',
    ok: 'Synchronisiert mit allen Kassen.',
    wait: 'Offline-Buchungen werden hochgeladen, sobald wieder Netz da ist.',
    off: 'Kein Netz – Buchungen werden lokal gespeichert und später synchronisiert.'
  }[syncState];
}
$('setBtn').onclick = $('devBtn').onclick = () => { setRender(); $('setSheet').classList.add('open'); };
$('tgList').addEventListener('click', e => {
  const b = e.target.closest('[data-t]'); if (!b) return;
  const i = ITEMS.find(x => x.id === b.dataset.t);
  settings = { ...settings, pf: { ...settings.pf, [i.id]: !hasPf(i) } };
  saveSettings(); setRender(); render();
});
$('pfAmt').addEventListener('change', e => {
  const v = parseFloat(String(e.target.value).replace(',', '.'));
  if (!isNaN(v) && v >= 0) { settings = { ...settings, pfand: v }; saveSettings(); render(); }
});
$('devIn').addEventListener('change', e => {
  const v = e.target.value.trim(); if (v) { local.device = v; saveLocal(); render(); }
});
$('setDone').onclick = () => { $('devIn').blur(); $('pfAmt').blur(); $('setSheet').classList.remove('open'); };
document.querySelectorAll('.sheet').forEach(s => s.addEventListener('click', e => { if (e.target === s) s.classList.remove('open'); }));

// ---------- Sync-Anzeige ----------
let pending = false;
function setSync() {
  syncState = !fb ? 'local' : !navigator.onLine ? 'off' : pending ? 'wait' : 'ok';
  $('sync').className = 'dot ' + ({ local: '', ok: 'ok', wait: 'wait', off: 'off' }[syncState]);
}
addEventListener('online', setSync); addEventListener('offline', setSync);

// ---------- Start ----------
render();
setToday(local.sales);
setSync();

async function initFirebase() {
  try {
    // Dynamisch laden: ein Fehler in der Konfiguration legt die Kasse nicht lahm
    const { firebaseConfig } = await import('./firebase-config.js');
    if (!firebaseConfig?.projectId) return;
    const [{ initializeApp }, fs] = await Promise.all([import(FB + 'firebase-app.js'), import(FB + 'firebase-firestore.js')]);
    const app = initializeApp(firebaseConfig);
    const db = fs.initializeFirestore(app, {
      localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() })
    });
    fb = { db, fs };
    setSync();

    // Buchungen, die vor dem Laden von Firebase nur lokal gespeichert wurden, nachträglich hochladen
    if (local.sales.length) {
      for (const { id, ...s } of local.sales) fs.setDoc(fs.doc(db, 'sales', id), { ...s, ts: fs.serverTimestamp() });
      local.sales = []; saveLocal();
    }

    fs.onSnapshot(fs.doc(db, 'config', 'settings'), snap => {
      if (snap.exists()) {
        const d = snap.data();
        settings = { pfand: d.pfand ?? 3, pf: { ...DEFAULT_PF, ...(d.pf || {}) } };
        local.settings = settings; saveLocal(); render();
        if ($('setSheet').classList.contains('open')) setRender();
      }
    });

    const q = fs.query(fs.collection(db, 'sales'), fs.where('day', '==', today()));
    fs.onSnapshot(q, { includeMetadataChanges: true }, snap => {
      pending = snap.metadata.hasPendingWrites;
      setSync();
      setToday(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    }, err => toast('Sync-Fehler: ' + err.code));
  } catch (err) {
    console.warn('Firebase nicht verfügbar', err);
    fb = null; setSync();
  }
}
initFirebase();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
