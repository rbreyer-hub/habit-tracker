const $ = s => document.querySelector(s);
// Open dialogs without auto-focusing their first field (that pops the keyboard); fields focus only when tapped.
const _showModal = HTMLDialogElement.prototype.showModal;
HTMLDialogElement.prototype.showModal = function () {
  this.tabIndex = -1; this.setAttribute('autofocus', '');
  _showModal.call(this);
  const f = document.activeElement;
  if (f && f !== this && this.contains(f) && /^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName)) { f.blur(); this.focus({ preventScroll: true }); }
};
const KEY = 'habit-tracker-v1';
const DAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const QUOTES = [
  ["We are what we repeatedly do. Excellence, then, is not an act, but a habit.", "Will Durant"],
  ["Small daily improvements are the key to staggering long-term results.", "Robin Sharma"],
  ["Discipline is choosing between what you want now and what you want most.", "Abraham Lincoln"],
  ["It does not matter how slowly you go as long as you do not stop.", "Confucius"],
  ["The secret of getting ahead is getting started.", "Mark Twain"],
  ["Motivation gets you going, but discipline keeps you growing.", "John C. Maxwell"],
  ["You don't have to be great to start, but you have to start to be great.", "Zig Ziglar"],
  ["Success is the sum of small efforts repeated day in and day out.", "Robert Collier"],
  ["Don't count the days, make the days count.", "Muhammad Ali"],
  ["The only bad workout is the one that didn't happen.", "Unknown"],
  ["Your future is created by what you do today, not tomorrow.", "Robert Kiyosaki"],
  ["Action is the foundational key to all success.", "Pablo Picasso"],
  ["A journey of a thousand miles begins with a single step.", "Lao Tzu"],
  ["Strength does not come from winning. Your struggles develop your strengths.", "Arnold Schwarzenegger"],
  ["The pain you feel today will be the strength you feel tomorrow.", "Unknown"],
  ["Do something today that your future self will thank you for.", "Unknown"],
  ["Habits are the compound interest of self-improvement.", "James Clear"],
  ["You do not rise to the level of your goals. You fall to the level of your systems.", "James Clear"],
  ["Energy and persistence conquer all things.", "Benjamin Franklin"],
  ["Well done is better than well said.", "Benjamin Franklin"],
  ["What you do every day matters more than what you do once in a while.", "Gretchen Rubin"],
  ["Fall seven times, stand up eight.", "Japanese proverb"],
  ["The best time to plant a tree was 20 years ago. The second best time is now.", "Chinese proverb"],
  ["Push yourself, because no one else is going to do it for you.", "Unknown"],
  ["Make each day your masterpiece.", "John Wooden"],
  ["Consistency is what transforms average into excellence.", "Unknown"],
  ["Done is better than perfect.", "Sheryl Sandberg"],
  ["Tough times never last, but tough people do.", "Robert H. Schuller"],
  ["The body achieves what the mind believes.", "Napoleon Hill"],
  ["One percent better every day.", "Unknown"],
  ["Quit doing the same things and expecting different results. Change starts with you.", "Unknown"],
  ["Perseverance is not a long race; it is many short races one after the other.", "Walter Elliot"],
  ["Don't wish it were easier. Wish you were better.", "Jim Rohn"],
  ["Hard work beats talent when talent doesn't work hard.", "Tim Notke"],
  ["Someone is sitting in the shade today because someone planted a tree long ago.", "Warren Buffett"],
  ["Start where you are. Use what you have. Do what you can.", "Arthur Ashe"],
  ["Winners are not people who never fail, but people who never quit.", "Unknown"],
  ["Every rep counts. Every day counts.", "Unknown"],
  ["Be stronger than your excuses.", "Unknown"],
  ["Progress, not perfection.", "Unknown"]
];

const uid = () => Math.random().toString(36).slice(2, 10);
const keyOf = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const pad = n => String(n).padStart(2, '0');

function defaults() {
  return {
    habits: [], people: [], person: '',
    log: {}, fired: {}, firedDay: '',
    settings: { quoteMode: 'minute', quoteTime: '08:00', notify: false, quoteMinuteMigrated: true }
  };
}
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.habits) {
      const st = Object.assign(defaults().settings, s.settings);
      if (!(s.settings && s.settings.quoteMinuteMigrated)) { if (st.quoteMode !== 'off') st.quoteMode = 'minute'; st.quoteMinuteMigrated = true; }
      return Object.assign(defaults(), s, { settings: st });
    }
  } catch (e) {}
  return defaults();
}
let state = load();
// ---------- people (kids etc.): each habit has an optional `person` id; '' / missing = me ----------
const personOf = h => h.person || '';
const curPerson = () => (state.person && (state.people || []).some(p => p.id === state.person)) ? state.person : '';
const mine = () => state.habits.filter(h => personOf(h) === curPerson()); // habits of the selected tab
const personName = id => { const p = (state.people || []).find(x => x.id === id); return p ? p.name : ''; };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} if (window.cloudPush) window.cloudPush(); };

let view = 'today', monthOffset = 0, histHabit = 'all', startCache = {};
let renderedDay = keyOf(new Date());
let quoteShift = 0;
let editingId = null;

const per = h => Math.max(1, h.target || 1);                 // amount for one session (e.g. 10 reps)
const sess = h => Math.max(1, Math.round(h.sessions || 1));  // sessions per day (e.g. 2 times a day)
const target = h => per(h) * sess(h);                        // total needed in a day to complete the habit
const stepOf = h => sess(h) > 1 ? per(h) : (h.step || 10);   // multi-session: one tap logs one session
const setsDone = (h, key) => Math.min(sess(h), Math.floor(countOn(h, key) / per(h) + 1e-9));
const UNITS = {
  reps:    { label: 'Reps / times', abbr: 'reps',   presets: [5, 10, 20, 25] },
  minutes: { label: 'Minutes',      abbr: 'min',    presets: [5, 10, 15, 30] },
  hours:   { label: 'Hours',        abbr: 'hr',     presets: [0.5, 1, 2] },
  pages:   { label: 'Pages',        abbr: 'pages',  presets: [1, 5, 10, 20] },
  glasses: { label: 'Glasses',      abbr: 'glasses', presets: [1, 2, 4] },
  miles:   { label: 'Miles',        abbr: 'mi',     presets: [0.5, 1, 2, 5] },
  km:      { label: 'Kilometers',   abbr: 'km',     presets: [0.5, 1, 2, 5] },
  steps:   { label: 'Steps',        abbr: 'steps',  presets: [500, 1000, 2500, 5000] },
  custom:  { label: 'Custom…',      abbr: '',       presets: [1, 5, 10, 25] }
};
const timedOf = h => h.timed !== undefined ? !!h.timed : (h.unit === 'minutes' || h.unit === 'hours'); // timer only where time matters
const fmt = n => +(+n).toFixed(2);
const unitOf = h => h.unit === 'custom' ? (h.customUnit || '') : h.unit ? (UNITS[h.unit] ? UNITS[h.unit].abbr : h.unit) : '';
const countOn = (h, key) => (state.log[key] && state.log[key][h.id]) || 0;
const isDone = (h, key) => countOn(h, key) >= target(h);
const scheduled = (h, d) => !!perWeek(h) || h.days.includes(d.getDay());

// ---------- "N days a week" habits ----------
// perWeek > 0: do it on any days; each day the daily goal is met counts, and the habit is complete for
// the calendar week (Sun–Sat) once N days are done. perWeek 0/absent: fixed days (h.days).
const perWeek = h => h.perWeek > 0 ? Math.min(7, Math.round(h.perWeek)) : 0;
const weekStart = d => { const s = new Date(d); s.setHours(0, 0, 0, 0); s.setDate(s.getDate() - s.getDay()); return s; };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
function weekDoneDays(h, d, from = '', to = '9999') { // days done in d's week, optionally limited to [from, to)
  const s = weekStart(d); let n = 0;
  for (let i = 0; i < 7; i++) { const k = keyOf(addDays(s, i)); if (k >= from && k < to && isDone(h, k)) n++; }
  return n;
}
const weekMet = (h, d) => weekDoneDays(h, d) >= perWeek(h);
// The week the habit was created in, if it started after Sunday: only counts if you still hit the goal.
const partialFirstWeek = (h, d) => weekStart(d) < parseKey(habitStart(h));
function weekStreak(h) { // consecutive weeks hitting the goal; the current week only counts once it's met
  let s = 0;
  for (let i = 0, d = weekStart(new Date()); i < 260; i++, d = addDays(d, -7)) {
    if (weekMet(h, d)) s++; else if (i > 0) break;
  }
  return s;
}

const parseKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const goalLabel = g => g.months === 12 ? '1-year' : `${g.months}-month`;
function goalInfo(h) {
  const g = h.goal; if (!g) return null;
  const start = parseKey(g.start), end = new Date(start); end.setMonth(end.getMonth() + g.months);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  let required = 0, done = 0;
  if (perWeek(h)) { // N per week: one "required" day per weekly slot; extra days in a week don't count twice
    const pw = perWeek(h), from = keyOf(start), to = keyOf(end);
    required = Math.max(1, Math.round((end - start) / (7 * 864e5))) * pw;
    for (let d = weekStart(start); d <= today && d < end; d = addDays(d, 7)) done += Math.min(pw, weekDoneDays(h, d, from, to));
    return { done, required, end, left: Math.max(0, Math.ceil((end - today) / 864e5)) };
  }
  for (const d = new Date(start); d < end; d.setDate(d.getDate() + 1)) if (scheduled(h, d)) required++;
  for (const d = new Date(start); d <= today; d.setDate(d.getDate() + 1)) if (scheduled(h, d) && isDone(h, keyOf(d))) done++;
  return { done, required: Math.max(1, required), end, left: Math.max(0, Math.ceil((end - today) / 864e5)) };
}
function setCount(h, n, key = keyOf(new Date())) {
  if (n > 0 && key < habitStart(h)) h.created = key; // backdating before the habit's start moves its start earlier
  state.log[key] = state.log[key] || {};
  state.log[key][h.id] = Math.max(0, Math.min(target(h), Math.round(n * 100) / 100));
  const gi = goalInfo(h);
  const justWon = gi && !h.goal.completedOn && gi.done >= gi.required;
  if (justWon) h.goal.completedOn = key;
  save(); render();
  if (justWon) setTimeout(() => alert(`🏆 ${goalLabel(h.goal)} challenge complete!\n"${h.name}" — ${gi.done} days done. Amazing work!`), 50);
}

function streak(h) {
  if (perWeek(h)) return weekStreak(h);
  let s = 0;
  const d = new Date();
  for (let i = 0; i < 400; i++, d.setDate(d.getDate() - 1)) {
    if (!scheduled(h, d)) continue;
    if (isDone(h, keyOf(d))) s++;
    else if (i > 0) break; // today not done yet doesn't break the streak
  }
  return s;
}

function weekDots(h) {
  const out = [];
  if (perWeek(h)) { // this calendar week, Sun–Sat
    const s = weekStart(new Date()), t = keyOf(new Date());
    for (let i = 0; i < 7; i++) { const k = keyOf(addDays(s, i)); out.push(`<span class="${isDone(h, k) ? 'on' : ''} ${k === t ? 'today' : ''} ${k > t ? 'fut' : ''}" title="${k}"></span>`); }
    return out.join('');
  }
  for (let i = 6; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    out.push(`<span class="${isDone(h, keyOf(d)) ? 'on' : ''} ${i === 0 ? 'today' : ''}" title="${keyOf(d)}"></span>`);
  }
  return out.join('');
}

function habitHTML(h, active) {
  const key = keyOf(new Date()), c = countOn(h, key), t = target(h), done = isDone(h, key), st = streak(h), pw = perWeek(h);
  const wd = pw ? weekDoneDays(h, new Date()) : 0;
  const setTxt = sess(h) > 1 ? `Set ${Math.min(sess(h), setsDone(h, key) + (done ? 0 : 1))} of ${sess(h)} · ${fmt(per(h))} ${unitOf(h)} each · ${fmt(c)}/${fmt(t)}`.replace(/ +/g, ' ') : '';
  const meta = [pw ? (wd >= pw ? `✓ ${wd}/${pw} this week` : `${wd}/${pw} this week`) : '', setTxt ? (pw ? 'today ' : '') + setTxt : t > 1 ? `${pw ? 'today ' : ''}${fmt(c)}/${fmt(t)} ${unitOf(h)}`.trim() : '', h.time ? '⏰ ' + h.time : '', `🔥 ${st}${pw ? ' wk' : ''}`].filter(Boolean).join(' · ');
  return `<div class="habit ${done || (pw && wd >= pw) ? 'done' : ''}" data-id="${h.id}">
    <div class="row">
      <button class="check" data-act="toggle" aria-label="Toggle done">${done ? '✓' : h.emoji || ''}</button>
      <button class="info" data-act="edit"><div class="name">${esc(h.name)}</div><div class="meta">${meta || 'Tap ✓ when done'}</div></button>
    </div>
    ${sess(h) > 1 ? `<div class="sets">${Array.from({ length: sess(h) }, (_, i) => `<span class="${i < setsDone(h, key) ? 'on' : ''}"></span>`).join('')}</div>` : ''}
    ${t > 1 ? `<div class="bar"><i style="width:${Math.min(100, c / t * 100)}%"></i></div>` : ''}
    ${goalHTML(h)}
    <div class="tools">
      ${active && pw ? `<button data-act="logwo" class="logwo ${done ? 'on' : ''}">${done ? '✓ Logged today · tap to undo' : '＋ Log workout today'}</button>` : ''}
      ${active && timedOf(h) ? '<button data-act="timer" class="timer-btn" aria-label="Start timer">⏱</button>' : ''}
      ${active && t > 1 ? `<button data-act="add">${sess(h) > 1 ? (done ? '✓ All sets done' : `✓ Log set ${setsDone(h, key) + 1}/${sess(h)} (+${fmt(stepOf(h))} ${unitOf(h)})`) : `+${fmt(stepOf(h))} ${unitOf(h)}`}</button><button data-act="sub">${sess(h) > 1 ? 'Undo set' : '−' + fmt(stepOf(h))}</button>` : ''}
      <div class="dots">${weekDots(h)}</div>
    </div>
  </div>`;
}
function goalHTML(h) {
  const gi = goalInfo(h); if (!gi) return '';
  if (h.goal.completedOn) return `<div class="goal won"><span>🏆 ${goalLabel(h.goal)} challenge complete!</span><button data-act="newgoal">Start new</button></div>`;
  const pct = Math.min(100, gi.done / gi.required * 100);
  return `<div class="goal"><span>🎯 ${goalLabel(h.goal)} challenge: ${gi.done}/${gi.required} days · ${gi.left} days left (ends ${gi.end.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })})</span><div class="bar"><i style="width:${pct}%"></i></div></div>`;
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// 'minute' mode: random quote, new one on every page load and every 60s while the app is open
let liveIdx = Math.floor(Math.random() * QUOTES.length), liveAt = Date.now();
function newLiveQuote() {
  let i; do { i = Math.floor(Math.random() * QUOTES.length); } while (i === liveIdx && QUOTES.length > 1);
  liveIdx = i; liveAt = Date.now();
}
function renderQuote() {
  const q = $('#quote');
  q.hidden = state.settings.quoteMode === 'off';
  if (q.hidden) return;
  const [t, a] = currentQuote();
  $('#qText').textContent = `“${t}”`; $('#qAuthor').textContent = '— ' + a;
}
function currentQuote() {
  if (state.settings.quoteMode === 'minute') return QUOTES[liveIdx];
  const now = new Date();
  const base = state.settings.quoteMode === 'hourly'
    ? Math.floor(now.getTime() / 3600000)
    : Math.floor((now.getTime() - now.getTimezoneOffset() * 60000) / 86400000);
  return QUOTES[(((base * 7 + quoteShift) % QUOTES.length) + QUOTES.length) % QUOTES.length];
}

function render() {
  const now = new Date();
  renderedDay = keyOf(now);
  $('#date').textContent = now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  renderQuote();
  renderPeople();
  const hs = mine();
  const todays = hs.filter(h => !perWeek(h) && scheduled(h, now));
  const weekly = hs.filter(h => perWeek(h));
  const others = hs.filter(h => !perWeek(h) && !scheduled(h, now));
  const doneN = todays.filter(h => isDone(h, renderedDay)).length;
  $('#progress').textContent = !hs.length ? `No habits yet${curPerson() ? ' for ' + personName(curPerson()) : ''}. Tap + to add the first one.` : todays.length ? `${doneN} of ${todays.length} done today${doneN === todays.length ? ' 🎉' : ''}` : weekly.length ? 'No daily habits today. Check off any weekly ones you do below.' : 'Nothing scheduled today. Tap + to add a habit.';
  $('#today').innerHTML = todays.map(h => habitHTML(h, true)).join('');
  $('#week').innerHTML = weekly.map(h => habitHTML(h, true)).join('');
  $('#weekH').hidden = !weekly.length;
  $('#later').innerHTML = others.map(h => habitHTML(h, false)).join('');
  $('#laterH').hidden = !others.length;
  startCache = {};
  if (view === 'hist') renderHistory();
}

document.addEventListener('click', e => {
  const btn = e.target.closest('[data-act]');
  if (!btn) return;
  const h = state.habits.find(x => x.id === btn.closest('.habit').dataset.id);
  const c = countOn(h, keyOf(new Date()));
  const act = btn.dataset.act;
  if (act === 'toggle' || act === 'logwo') setCount(h, isDone(h, keyOf(new Date())) ? 0 : target(h));
  else if (act === 'add') setCount(h, c + stepOf(h));
  else if (act === 'sub') setCount(h, c - stepOf(h));
  else if (act === 'edit') openHabit(h);
  else if (act === 'timer' && window.openTimer) window.openTimer(h);
  else if (act === 'newgoal') { h.goal = { months: h.goal.months, start: keyOf(new Date()) }; save(); render(); }
});
$('#qNext').onclick = () => { if (state.settings.quoteMode === 'minute') newLiveQuote(); else quoteShift++; renderQuote(); };

// ---------- habit start date ----------
function habitStart(h) {
  if (h.created) return h.created;
  if (startCache[h.id]) return startCache[h.id];
  const ks = Object.keys(state.log).filter(k => state.log[k][h.id]).sort();
  return (startCache[h.id] = ks.length ? ks[0] : keyOf(new Date()));
}
// ---------- streak calendar / history ----------
function dayCounts(h, d) {
  const k = keyOf(d), hs = h ? [h] : mine();
  let s = 0, dn = 0, part = false;
  hs.forEach(x => {
    if (!scheduled(x, d) || k < habitStart(x)) return;
    if (perWeek(x) && !countOn(x, k)) return; // weekly habit not done this day: rest day, not a miss
    s++; if (isDone(x, k)) dn++; else if (countOn(x, k) > 0) part = true;
  });
  return { s, dn, part };
}
function dayStatus(h, d, today) {
  if (h && perWeek(h)) { // done days green; unlogged days only count as missed if that week fell short
    const k = keyOf(d);
    if (k < habitStart(h) || d > today) return d > today ? 'fut' : 'na';
    if (isDone(h, k)) return 'ok';
    if (countOn(h, k) > 0) return 'part';
    if (d.getTime() === today.getTime()) return 'now';
    return addDays(weekStart(d), 7) <= today && !weekMet(h, d) && !partialFirstWeek(h, d) ? 'miss' : 'na';
  }
  const { s, dn, part } = dayCounts(h, d);
  if (!s) return 'na';
  if (d > today) return 'fut';
  if (dn === s) return 'ok';
  const some = dn > 0 || part;
  return d.getTime() === today.getTime() ? (some ? 'part' : 'now') : (some ? 'part' : 'miss');
}
// One habit: a day counts when its goal is met. All habits: a day counts when at least one habit's goal is met
// (so a habit you never do can't hold your overall streak at zero).
function streakStats(h) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const hs = h ? [h] : mine();
  if (!hs.length) return { cur: 0, best: 0, ok: 0, rate: null };
  if (h && perWeek(h)) { // streaks are counted in weeks that hit the goal
    let cur = 0, best = 0, ok = 0, met = 0, tot = 0;
    const thisWeek = weekStart(today).getTime();
    for (let d = weekStart(parseKey(habitStart(h))); d <= today; d = addDays(d, 7)) {
      ok += weekDoneDays(h, d);
      if (weekMet(h, d)) { cur++; met++; tot++; best = Math.max(best, cur); }
      else if (d.getTime() !== thisWeek && !partialFirstWeek(h, d)) { cur = 0; tot++; } // this week is still open
    }
    return { cur, best, ok, rate: tot ? Math.round(met / tot * 100) : null, wk: true };
  }
  let cur = 0, best = 0, ok = 0, tot = 0;
  for (const d = parseKey(hs.map(habitStart).sort()[0]); d <= today; d.setDate(d.getDate() + 1)) {
    const c = dayCounts(h, d);
    if (!c.s) continue;
    if (h ? c.dn === c.s : c.dn >= 1) { cur++; ok++; tot++; best = Math.max(best, cur); }
    else if (d.getTime() !== today.getTime()) { cur = 0; tot++; } // today still pending: doesn't break the streak
  }
  return { cur, best, ok, rate: tot ? Math.round(ok / tot * 100) : null };
}
function renderHistory() {
  if (histHabit !== 'all' && !mine().find(x => x.id === histHabit)) histHabit = 'all';
  const h = histHabit === 'all' ? null : state.habits.find(x => x.id === histHabit);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const m = new Date(today.getFullYear(), today.getMonth() + monthOffset, 1);
  const dim = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
  const st = streakStats(h);
  const rows = h || mine().length < 2 ? '' : `<h2>By habit</h2>` + mine().map(x => { const s = streakStats(x), u = s.wk ? ' wk' : ''; return `<div class="srow" data-h="${x.id}"><span>${esc(x.emoji || '')} ${esc(x.name)}</span><span>🔥 ${s.cur}${u} · 🏅 ${s.best}${u}</span></div>`; }).join('');
  let cells = '';
  for (let i = 0; i < m.getDay(); i++) cells += '<div></div>';
  for (let n = 1; n <= dim; n++) {
    const d = new Date(m.getFullYear(), m.getMonth(), n);
    cells += `<div class="d ${dayStatus(h, d, today)} ${d.getTime() === today.getTime() ? 'today' : ''}" title="${keyOf(d)}" ${d <= today ? `data-date="${keyOf(d)}"` : ''}>${n}</div>`;
  }
  $('#histView').innerHTML = `
    <select id="histSel" class="hist-sel"><option value="all">All habits</option>${mine().map(x => `<option value="${x.id}" ${x.id === histHabit ? 'selected' : ''}>${esc(x.emoji || '')} ${esc(x.name)}</option>`).join('')}</select>
    <div class="stats4">
      <div class="stat"><strong>🔥 ${st.cur}</strong><span>current streak${st.wk ? ' (weeks)' : ''}</span></div>
      <div class="stat"><strong>🏅 ${st.best}</strong><span>best streak${st.wk ? ' (weeks)' : ''}</span></div>
      <div class="stat"><strong>${st.ok}</strong><span>days done</span></div>
      <div class="stat"><strong>${st.rate === null ? '—' : st.rate + '%'}</strong><span>success rate</span></div>
    </div>
    <p class="hint" style="margin:-6px 0 12px">${h && perWeek(h) ? `A week (Sun–Sat) counts once you do it on ${perWeek(h)} day${perWeek(h) > 1 ? 's' : ''}; days off don't count against you.` : h ? "A day counts once you finish that day's full goal." : 'In All habits, a day counts when you finish at least one habit.'} Today stays open until midnight.</p>
    ${rows}
    <div class="wk-nav" style="margin-top:14px"><button id="mPrev" aria-label="Previous month">‹</button><b>${m.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</b><button id="mNext" aria-label="Next month" ${monthOffset >= 0 ? 'disabled' : ''}>›</button></div>
    <div class="cal"><div class="grid">${DAYS.map(x => `<div class="dh">${x}</div>`).join('')}${cells}</div>
      <p class="hint" style="margin:0 0 10px">Tap a day to edit it.</p><div class="legend"><span><i style="background:var(--ok)"></i>Done</span><span><i style="background:var(--warn)"></i>Partial</span><span><i style="background:rgba(239,68,68,.35)"></i>Missed</span></div></div>`;
  $('#histSel').onchange = e => { histHabit = e.target.value; renderHistory(); };
  $('#mPrev').onclick = () => { monthOffset--; renderHistory(); };
  $('#mNext').onclick = () => { if (monthOffset < 0) { monthOffset++; renderHistory(); } };
}
function setView(v) {
  view = v; monthOffset = 0;
  [['today', '#tabToday', '#todayView'], ['hist', '#tabHist', '#histView']].forEach(([n, t, p]) => {
    $(t).classList.toggle('on', v === n); $(p).hidden = v !== n;
  });
  $('#addBtn').hidden = v !== 'today';
  render();
}
$('#tabToday').onclick = () => setView('today');

// ---------- people tabs ----------
function renderPeople() {
  const ps = state.people || [], cur = curPerson();
  $('#title').textContent = cur ? `${personName(cur)}'s habits` : 'Habits';
  $('#people').innerHTML = [{ id: '', name: 'Me', emoji: '🙂' }, ...ps].map(p =>
    `<button data-person="${p.id}" class="${p.id === cur ? 'on' : ''}" title="${p.id && p.id === cur ? 'Tap again to edit' : ''}">${esc(p.emoji || '')} ${esc(p.name)}</button>`).join('')
    + '<button data-person="+" class="add" aria-label="Add person">＋ Person</button>';
}
let editingPerson = null;
function openPerson(p) {
  editingPerson = p ? p.id : null;
  $('#pTitle').textContent = p ? 'Edit person' : 'Add person';
  $('#pName').value = p ? p.name : '';
  $('#pEmoji').value = p ? p.emoji || '' : '🧒';
  $('#pDelete').hidden = !p;
  $('#personDlg').showModal();
}
$('#people').onclick = e => {
  const b = e.target.closest('[data-person]'); if (!b) return;
  const id = b.dataset.person;
  if (id === '+') return openPerson(null);
  if (id && id === curPerson()) return openPerson(state.people.find(p => p.id === id));
  state.person = id; histHabit = 'all'; save(); render();
};
$('#pCancel').onclick = () => $('#personDlg').close();
$('#personForm').onsubmit = () => {
  const name = $('#pName').value.trim(), emoji = $('#pEmoji').value.trim();
  if (!name) return;
  state.people = state.people || [];
  if (editingPerson) Object.assign(state.people.find(p => p.id === editingPerson), { name, emoji });
  else { const id = uid(); state.people.push({ id, name, emoji }); state.person = id; histHabit = 'all'; }
  save(); render();
};
$('#pDelete').onclick = () => {
  const n = state.habits.filter(h => personOf(h) === editingPerson).length;
  if (!confirm(`Remove ${personName(editingPerson)}${n ? ` and their ${n} habit${n > 1 ? 's' : ''}` : ''}? This can't be undone.`)) return;
  state.habits = state.habits.filter(h => personOf(h) !== editingPerson);
  state.people = state.people.filter(p => p.id !== editingPerson);
  state.person = ''; save(); render(); $('#personDlg').close();
};
$('#tabHist').onclick = () => setView('hist');

// ---------- day editor (backdating) ----------
let dayKey = null;
function renderDay() {
  const d = parseKey(dayKey);
  $('#dayTitle').textContent = d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  const hs = mine().filter(h => scheduled(h, d));
  $('#dayList').innerHTML = hs.length ? hs.map(h => {
    const c = countOn(h, dayKey), t = target(h), done = isDone(h, dayKey);
    return `<div class="habit ${done ? 'done' : ''}" data-id="${h.id}"><div class="row">
      <button class="check" data-dact="toggle" aria-label="Toggle done">${done ? '✓' : esc(h.emoji || '')}</button>
      <div class="info"><div class="name">${esc(h.name)}</div><div class="meta">${[sess(h) > 1 ? `${setsDone(h, dayKey)}/${sess(h)} sets · ${fmt(c)}/${fmt(t)} ${unitOf(h)}`.replace(/ +/g, ' ') : t > 1 ? `${fmt(c)}/${fmt(t)} ${unitOf(h)}`.trim() : done ? 'Done' : 'Not done', perWeek(h) ? `${weekDoneDays(h, d)}/${perWeek(h)} that week` : ''].filter(Boolean).join(' · ')}</div></div></div>
      ${sess(h) > 1 ? `<div class="sets edit">${Array.from({ length: sess(h) }, (_, i) => `<span data-dact="set" data-i="${i}" class="${i < setsDone(h, dayKey) ? 'on' : ''}">${i + 1}</span>`).join('')}</div><p class="hint" style="margin:6px 0 0">Tap a set to mark it done (or tap the last done set to undo).</p>` : ''}
      ${t > 1 ? `<div class="bar"><i style="width:${Math.min(100, c / t * 100)}%"></i></div><div class="tools"><button data-dact="add">${sess(h) > 1 ? 'Log set' : ''} +${fmt(stepOf(h))} ${unitOf(h)}</button><button data-dact="sub">${sess(h) > 1 ? 'Undo set' : '−' + fmt(stepOf(h))}</button></div>` : ''}
    </div>`;
  }).join('') : '<p class="note">No habits were scheduled on this day.</p>';
}
function openDay(key) {
  if (key > keyOf(new Date())) return; // can't log the future
  dayKey = key; renderDay(); $('#dayDlg').showModal();
}
$('#dayList').addEventListener('click', e => {
  const b = e.target.closest('[data-dact]'); if (!b) return;
  const h = state.habits.find(x => x.id === b.closest('.habit').dataset.id), c = countOn(h, dayKey);
  const a = b.dataset.dact;
  if (a === 'set') { const n = +b.dataset.i + 1; setCount(h, (n === setsDone(h, dayKey) ? n - 1 : n) * per(h), dayKey); }
  else if (a === 'toggle') setCount(h, isDone(h, dayKey) ? 0 : target(h), dayKey);
  else if (a === 'add') setCount(h, c + stepOf(h), dayKey);
  else if (a === 'sub') setCount(h, c - stepOf(h), dayKey);
  renderDay();
});
$('#dayClose').onclick = () => $('#dayDlg').close();
$('#yBtn').onclick = () => { const d = new Date(); d.setDate(d.getDate() - 1); openDay(keyOf(d)); };
$('#histView').addEventListener('click', e => {
  const r = e.target.closest('[data-h]'); if (r) { histHabit = r.dataset.h; return renderHistory(); }
  const c = e.target.closest('[data-date]'); if (c) openDay(c.dataset.date);
});

// ---------- habit dialog ----------
$('#fDays').innerHTML = DAYS.map((d, i) => `<label><input type="checkbox" value="${i}"><span>${d}</span></label>`).join('');
function openHabit(h) {
  editingId = h ? h.id : null;
  $('#dlgTitle').textContent = h ? 'Edit habit' : 'New habit';
  $('#fName').value = h ? h.name : '';
  $('#fEmoji').value = h ? h.emoji : '✅';
  $('#fTime').value = h ? h.time : '';
  $('#fTarget').value = h ? per(h) : 1;
  $('#fSessions').value = h ? sess(h) : 1;
  $('#fStep').value = h ? fmt(h.step || 10) : 10;
  $('#fUnit').value = h && h.unit ? h.unit : 'reps';
  $('#fCustomUnit').value = h && h.customUnit || '';
  $('#fTimed').checked = h ? timedOf(h) : false;
  unitUI(false);
  $('#fGoal').value = h && h.goal ? h.goal.months : 0;
  document.querySelectorAll('#fDays input').forEach(i => i.checked = h ? (!perWeek(h) && h.days.includes(+i.value)) : false);
  $('#fFreq').value = h ? perWeek(h) : 0;
  freqUI();
  $('#fDelete').hidden = !h;
  $('#fPerson').innerHTML = [['', 'Me'], ...(state.people || []).map(p => [p.id, `${p.emoji || ''} ${p.name}`.trim()])].map(([v, n]) => `<option value="${v}">${esc(n)}</option>`).join('');
  $('#fPerson').value = h ? personOf(h) : curPerson();
  $('#fPersonWrap').hidden = !(state.people || []).length;
  $('#habitDlg').showModal();
}
$('#fUnit').innerHTML = Object.entries(UNITS).map(([k, u]) => `<option value="${k}">${u.label}</option>`).join('');
function unitUI(setDefault) {
  const u = $('#fUnit').value, ps = UNITS[u].presets;
  $('#fCustomUnit').hidden = u !== 'custom';
  if (setDefault) $('#fStep').value = ps[Math.min(1, ps.length - 1)];
  const cur = parseFloat($('#fStep').value);
  $('#fChips').innerHTML = ps.map(p => `<button type="button" data-p="${p}" class="${p === cur ? 'on' : ''}">${p}${UNITS[u].abbr ? ' ' + UNITS[u].abbr : ''}</button>`).join('');
}
$('#fUnit').onchange = () => { unitUI(true); $('#fTimed').checked = ['minutes', 'hours'].includes($('#fUnit').value); };
$('#fStep').oninput = () => unitUI(false);
$('#fChips').onclick = e => { const b = e.target.closest('button'); if (b) { $('#fStep').value = b.dataset.p; unitUI(false); } };
function freqUI() {
  const weekly = +$('#fFreq').value > 0;
  $('#fDays').hidden = weekly; $('#fFreqNote').hidden = !weekly;
  $('#fTargetL').textContent = weekly ? 'Amount each day you do it' : 'Amount each time';
}
$('#fFreq').onchange = freqUI;
$('#addBtn').onclick = () => openHabit(null);
$('#fCancel').onclick = () => $('#habitDlg').close();
$('#fDelete').onclick = () => {
  if (!confirm('Delete this habit and its history?')) return;
  state.habits = state.habits.filter(h => h.id !== editingId);
  save(); render(); $('#habitDlg').close();
};
$('#habitForm').onsubmit = () => {
  const days = [...document.querySelectorAll('#fDays input:checked')].map(i => +i.value);
  const unitVal = $('#fUnit').value;
  const data = {
    timed: $('#fTimed').checked,
    unit: unitVal, customUnit: unitVal === 'custom' ? $('#fCustomUnit').value.trim() : '',
    name: $('#fName').value.trim(), emoji: $('#fEmoji').value.trim(), time: $('#fTime').value,
    target: Math.max(1, parseFloat($('#fTarget').value) || 1), sessions: Math.max(1, Math.min(24, Math.round(parseFloat($('#fSessions').value) || 1))), step: Math.max(0.1, parseFloat($('#fStep').value) || 10),
    perWeek: +$('#fFreq').value || 0,
    days: days.length && !+$('#fFreq').value ? days : [0, 1, 2, 3, 4, 5, 6],
    person: $('#fPerson').value
  };
  if (!data.name) return;
  const months = +$('#fGoal').value, old = editingId && state.habits.find(h => h.id === editingId).goal;
  data.goal = !months ? null : (old && old.months === months ? old : { months, start: keyOf(new Date()) });
  if (editingId) Object.assign(state.habits.find(h => h.id === editingId), data);
  else state.habits.push({ id: uid(), ...data, created: keyOf(new Date()) });
  if (data.person !== curPerson()) state.person = data.person; // follow the habit to its person's tab
  save(); render();
};

// ---------- settings ----------
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
function notifReason() {
  if (!window.isSecureContext) return 'Notifications need a secure (https) page.';
  if (!('Notification' in window))
    return isIOS && !isStandalone()
      ? 'On iPhone/iPad, notifications only work from the Home Screen app (iOS 16.4+). Tap Share → Add to Home Screen, then open Habit Tracker from the new icon and enable them there.'
      : /FBAN|FBAV|Instagram|Line\/|GSA\/|; wv\)|Snapchat|Twitter|LinkedInApp|Slack/i.test(navigator.userAgent)
        ? "You're in an app's built-in browser, which can't do notifications. Open this page in Chrome (Android) or Safari instead."
        : "This browser doesn't support notifications. Try Chrome, Edge or Firefox (on iPhone, add the site to your Home Screen first).";
  if (Notification.permission === 'denied')
    return 'Blocked. ' + (isStandalone() ? 'Open your phone Settings → Notifications → Habit Tracker and allow them.' : 'Tap the lock/ⓘ icon next to the address bar → Site settings → Notifications → Allow, then come back.');
  if (Notification.permission === 'default') return 'The permission prompt was dismissed or hidden. Tap the button again and choose Allow.';
  return '';
}
function notifNote() {
  const on = state.settings.notify && 'Notification' in window && Notification.permission === 'granted';
  $('#sEnable').textContent = on ? 'Notifications on ✓ (tap to turn off)' : 'Enable notifications';
  $('#notifNote').textContent = on ? 'Habit reminders and quote notifications are on for this device.' : notifReason();
}
const askPermission = () => new Promise(res => {
  try { const p = Notification.requestPermission(res); if (p && p.then) p.then(res); } catch (e) { res(Notification.permission); }
});
$('#sEnable').onclick = async () => {
  if (state.settings.notify) { state.settings.notify = false; save(); return notifNote(); }
  if (!('Notification' in window) || !window.isSecureContext) return notifNote();
  if (Notification.permission === 'default') await askPermission();
  state.settings.notify = Notification.permission === 'granted';
  save(); notifNote();
  if (state.settings.notify) notify('Habit Tracker', 'Notifications are on 🎉', 'test');
};
$('#settingsBtn').onclick = () => {
  $('#sMode').value = state.settings.quoteMode;
  $('#sQTime').value = state.settings.quoteTime;
  notifNote();
  if (window.pushNote) window.pushNote();
  $('#setDlg').showModal();
};
$('#sClose').onclick = () => {
  state.settings.quoteMode = $('#sMode').value;
  state.settings.quoteTime = $('#sQTime').value || '08:00';
  save(); render(); $('#setDlg').close();
};
$('#sTest').onclick = async () => {
  if (!('Notification' in window)) return notifNote();
  if (Notification.permission === 'default') await askPermission();
  if (Notification.permission !== 'granted') return notifNote();
  state.settings.notify = true; save(); notifNote();
  notify('Habit Tracker', 'Notifications are working 🎉', 'test');
};

// ---------- notifications ----------
async function notify(title, body, tag) {
  try {
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : null;
    if (reg) return reg.showNotification(title, { body, tag, icon: 'icon.svg', badge: 'icon.svg' });
    new Notification(title, { body, tag, icon: 'icon.svg' });
  } catch (e) {}
}
function tick() {
  const now = new Date(), today = keyOf(now);
  if (today !== renderedDay) render(); // midnight: every habit restarts
  if (state.settings.push) return; // the server sends reminders; avoid duplicates
  if (!state.settings.notify || !('Notification' in window) || Notification.permission !== 'granted') return;
  if (state.firedDay !== today) { state.fired = {}; state.firedDay = today; }
  const hm = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const fire = (k, fn) => { if (!state.fired[k]) { state.fired[k] = 1; save(); fn(); } };
  state.habits.forEach(h => {
    if (h.time && scheduled(h, now) && hm >= h.time && !isDone(h, today) && !(perWeek(h) && weekMet(h, now)) && now - new Date(`${today}T${h.time}`) < 3600000)
      fire('h' + h.id, () => notify(`${h.emoji || ''} ${personOf(h) ? personName(personOf(h)) + ': ' : ''}${h.name}`.trim(), target(h) > 1 ? (sess(h) > 1 ? `Goal: ${sess(h)} × ${fmt(per(h))}` : `Goal: ${fmt(target(h))}`) + `${unitOf(h) ? ' ' + unitOf(h) : ''}. Let's go!` : "Time to check it off!", h.id));
  });
  const m = state.settings.quoteMode;
  if (m === 'hourly' && now.getMinutes() < 5) fire('qh' + now.getHours(), () => { const [t, a] = currentQuote(); notify('Motivation', `${t} — ${a}`, 'quote'); });
  if ((m === 'daily' || m === 'minute') && hm >= state.settings.quoteTime && now - new Date(`${today}T${state.settings.quoteTime}`) < 3600000)
    fire('qd', () => { const [t, a] = currentQuote(); notify('Motivation', `${t} — ${a}`, 'quote'); });
}
setInterval(tick, 20000);
setInterval(() => { if (state.settings.quoteMode === 'minute' && !document.hidden) { newLiveQuote(); renderQuote(); } }, 60000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (state.settings.quoteMode === 'minute' && Date.now() - liveAt >= 60000) newLiveQuote();
  tick(); render();
});

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
render(); tick();

// ---------- manual refresh (home-screen apps can hold on to old files) ----------
$('#refreshBtn').onclick = async () => {
  const b = $('#refreshBtn'); b.disabled = true; b.textContent = '⏳';
  try { // data lives in localStorage / Firestore, so clearing caches and the service worker loses nothing
    if ('serviceWorker' in navigator) for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
    if (window.caches) for (const k of await caches.keys()) await caches.delete(k);
  } catch (e) {}
  location.replace(location.pathname + '?r=' + Date.now().toString(36) + location.hash);
};

// Lock the page behind an open dialog. iOS ignores overflow:hidden on the body, so pin the body in place
// and stop touch-scrolling from reaching the page (scroll chaining at the top/bottom of the dialog).
let lockY = null, touchY = 0;
function syncLock() {
  const open = !!document.querySelector('dialog[open]'), b = document.body;
  if (open && lockY === null) {
    lockY = window.scrollY;
    b.style.cssText += `;position:fixed;top:-${lockY}px;left:0;right:0;width:100%`;
  } else if (!open && lockY !== null) {
    b.style.position = b.style.top = b.style.left = b.style.right = b.style.width = '';
    window.scrollTo(0, lockY); lockY = null;
  }
}
document.querySelectorAll('dialog').forEach(d => new MutationObserver(syncLock).observe(d, { attributes: true, attributeFilter: ['open'] }));
document.addEventListener('touchstart', e => { touchY = e.touches[0].clientY; }, { passive: true });
document.addEventListener('touchmove', e => {
  if (lockY === null) return;
  const dlg = e.target.closest && e.target.closest('dialog[open]');
  if (!dlg) return e.preventDefault();
  const dy = e.touches[0].clientY - touchY, max = dlg.scrollHeight - dlg.clientHeight;
  if (max <= 1 || (dy > 0 && dlg.scrollTop <= 0) || (dy < 0 && dlg.scrollTop >= max - 1)) e.preventDefault();
}, { passive: false });

// Easy ways out of any dialog: a ✕ pinned top-right, or tap the dark area outside it.
document.querySelectorAll('dialog').forEach(d => {
  const x = document.createElement('button');
  x.type = 'button'; x.className = 'dclose'; x.textContent = '✕'; x.setAttribute('aria-label', 'Close');
  x.onclick = () => d.close();
  d.insertBefore(x, d.firstChild);
  let downOnBackdrop = false;
  d.addEventListener('pointerdown', e => { downOnBackdrop = e.target === d; });
  d.addEventListener('click', e => { if (e.target === d && downOnBackdrop) d.close(); });
});

// ---------- theme: auto (follow phone) / light / dark, per device ----------
function applyTheme() {
  let t = 'auto'; try { t = localStorage.getItem('ht-theme') || 'auto'; } catch (e) {}
  if (t === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', t);
  const dark = t === 'dark' || (t === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = dark ? '#0b1020' : '#f4f6fb';
}
$('#sTheme').onchange = e => { try { localStorage.setItem('ht-theme', e.target.value); } catch (_) {} applyTheme(); };
{ const s = $('#settingsBtn'), prev = s.onclick; s.onclick = e => { try { $('#sTheme').value = localStorage.getItem('ht-theme') || 'auto'; } catch (_) {} return prev.call(s, e); }; }
applyTheme();
