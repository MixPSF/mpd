// ===== Константы и состояние =====
const V = '\u0412', H = '\u041d', P = '\u041f', L = [V, H, P];
const CY = ['-', 'N', H, V, 'ЗАК'];
const RA = '\u0420/\u0410', OBR = '\u041e\u0411\u0420';
const MC = { [RA]: 'bg-red-600 text-white', [OBR]: 'bg-purple-700 text-white', '-': 'bg-gray-200 text-gray-600', N: 'bg-emerald-700 text-white', [H]: 'bg-red-600 text-white', [V]: 'bg-orange-700 text-white', 'ЗАК': 'bg-purple-700 text-white' };
const CATS = [V, H, P, V + H, V + P, H + P, V + H + P];
const SID = localStorage.getItem('sid') || (() => { const s = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()); localStorage.setItem('sid', s); return s; })();
const VAPID = ((window.APP_CONFIG || {}).vapid) || 'BB8zNrjhEbzt-bbWY3pmtpGfbB9KvayydNzG4NmuADjhkXG82PC2XKp6_6ttJ5sImCpFx2Qf7Sz8zL8Wi0029ZU';
const normName = s => String(s).trim().replace(/\s+/g, ' ').toLowerCase().replace(/ё/g, 'е').replace(/[aeopcxyk]/g, c => ({ a: 'а', e: 'е', o: 'о', p: 'р', c: 'с', x: 'х', y: 'у', k: 'к' }[c]));
const FEATURES = { cal: false };
const ROLES = { uzk: 'УЗК', mpd: 'МПД', otk: 'ОТК' }, RN = Object.assign({ admin: 'Админ' }, ROLES);
const AVS = ['😀', '😎', '🤠', '👷', '🦊', '🐻', '🐯', '🦁', '🐸', '🐼', '🦉', '🚀', '⚙️', '🔧', '⭐', '🔥'];
const BR = ['Б', 'А', 'В', 'Г'], ANCH = '2026-11-17';

const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };
const setStatus = (t, c) => { const b = $('sync-status'); b.textContent = t; b.className = 'text-[11px] px-2 py-0.5 rounded-lg leading-tight ' + c; if (typeof layoutVars === 'function') layoutVars(); };
const hhmm = iso => iso ? new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : '';

let tt; 
const toast = m => {
  const t = $('toast');
  t.textContent = m;
  t.classList.remove('hidden');
  clearTimeout(tt);
  tt = setTimeout(() => t.classList.add('hidden'), 3000);
};

const showErr = m => { const b = $('err-box'); b.style.display = m ? 'block' : 'none'; b.textContent = m || ''; };

// ===== Время смен =====
const kNow = () => Date.parse(new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Kyiv' }).replace(' ', 'T') + 'Z');
const dms = d => Date.parse(d + 'T00:00:00Z');
const addDays = (d, n) => new Date(dms(d) + n * 864e5).toISOString().slice(0, 10);
const endOf = (d, t) => dms(d) + (t === 'D' ? 19 : 31) * 36e5;
const live = (d, t) => kNow() < endOf(d, t) + 36e5;
const curKey = () => { const n = kNow(), h = new Date(n).getUTCHours(); return { date: new Date(n - 7 * 36e5).toISOString().slice(0, 10), type: h >= 7 && h < 19 ? 'D' : 'N' }; };
const letter = (d, t) => BR[((((dms(d) - dms(ANCH)) / 864e5 - (t === 'N' ? 1 : 0)) % 4) + 4) % 4];
const fd = d => d.split('-').reverse().join('.');
const fdn = d => { const e = addDays(d, 1); return d.slice(8) + '–' + e.slice(8) + '.' + e.slice(5, 7) + '.' + e.slice(0, 4); };
const sDate = s => s.shift_type === 'D' ? fd(s.shift_date) : fdn(s.shift_date);
const sTitle = s => (s.shift_type === 'D' ? '☀️ День' : '🌙 Ночь') + ' · ' + sDate(s) + ' · смена ' + letter(s.shift_date, s.shift_type);

// ===== Состояние =====
let db, ch, pipes = [], sorts = [], msgs = [], cur = null, view = null, grace = null, tab = 'list', unread = 0, tick = null;
let listFilter = 'all'; 
let navCompact = localStorage.getItem('navCompact') === '1';
let statLimit = null;
const getStatPipes = () => {
  const n = parseInt(statLimit);
  return (n > 0 && n < pipes.length) ? pipes.slice(0, n) : pipes;
};
let fixTried = '', rfT = null;
const sel = { on: false, ids: new Set(), last: null, range: false };
const flashes = {};
const flashStyle = p => { const f = flashes[p.id]; if (!f) return ''; const el = (Date.now() - f.t) / 1000; if (el >= 5) { delete flashes[p.id]; return ''; } return `style="animation:${f.k} 5s ease-out ${-el}s"`; };
const q = {}, inFlight = new Set(), lastEdit = {}; let touching = false, needR = false, tick2 = null, alertSt = null, alertTimer = null;
let ses = JSON.parse(localStorage.getItem('ses4') || '{}');
let cols = Object.assign({ uzk: 1, minus: 1, mpd: 1, curve: 0 }, JSON.parse(localStorage.getItem('cols') || '{}'));
let st = { step: 'ws', users: [], pick: null, av: AVS[0], nm: '', role: 'uzk' };
let arch = { from: addDays(curKey().date, -180), to: curKey().date, pl: '', letter: '', type: '', sort: 'date', rows: null, det: null, q: '' };
let theme = localStorage.getItem('theme') || 'auto';
const THN = { auto: '🌓', day: '☀️', night: '🌙' };
function applyTheme() {
  const night = theme === 'night' || (theme === 'auto' && curKey().type === 'N');
  document.body.classList.toggle('dark', night); $('theme').textContent = THN[theme];
  document.querySelector('meta[name=theme-color]').content = night ? '#090d16' : '#1e293b'; applyLook();
}
const setTheme = t => { theme = t; localStorage.setItem('theme', t); applyTheme(); if (ses.uid && cur) render(true); };
const saveS = () => localStorage.setItem('ses4', JSON.stringify(ses));
const role = () => ses.role;
const uzkish = () => role() === 'uzk' || role() === 'admin';
const uzkMode = () => role() === 'uzk' ? (localStorage.getItem('uzkMode') === 'view' ? 'view' : 'input') : 'full';
const viewOnly = () => uzkMode() === 'view';
const can = c => viewOnly() ? false : role() === 'admin' ? true : role() === 'uzk' ? (c === 'uzk' || c === 'minus' || c === 'curve') : role() === 'mpd' && (c === 'mpd1' || c === 'mpd2');

const modal = h => { $('modal').innerHTML = '<div class="bg-white rounded-2xl p-4 space-y-2 max-h-[90vh] overflow-y-auto w-full max-w-sm">' + h + '</div>'; $('modal').classList.remove('hidden'); };
const closeM = () => $('modal').classList.add('hidden');
const mb = (act, txt, cls, extra) => `<button data-act="${act}" ${extra || ''} class="w-full py-3 font-bold text-lg rounded-xl ${cls}">${txt}</button>`;
const card = (t, h) => `<div class="bg-white rounded-2xl p-4 shadow-sm space-y-2 border border-slate-200/80 dark:border-slate-800"><h2 class="font-bold text-slate-700 dark:text-slate-200">${t}</h2>${h}</div>`;
const inp = (id, ph, ex) => `<input id="${id}" placeholder="${ph}" ${ex || ''} class="w-full border-2 p-3 rounded-xl font-num">`;

// ===== Вход =====
const ADMIN_UID = '00000000-0000-0000-0000-000000000001';
let lockModal = false;
async function loadUsers() {
  try { await db.rpc('cleanup_expired_guests'); } catch (e) {}
  const { data, error } = await db.from('users').select('id,name,avatar,has_pin,role,is_guest,active,approved').order('name');
  if (error) {
    const f = await db.from('users').select('id,name,avatar,has_pin,role').order('name');
    st.users = f.data || [];
  } else {
    st.users = (data || []).filter(u => u.active !== false);
  }
}
const admLink = () => mb('admform', '🛠 Вход для администратора', 'text-gray-500 !text-base');
function startUI(step) {
  st.step = step; $('app').classList.add('hidden'); $('nav').classList.add('hidden'); $('online').classList.add('hidden'); $('start').classList.remove('hidden'); $('hdr').textContent = 'Цех МПД / УЗК';
  let h = '';
  if (step === 'ws') h = (st.wsExists ? card('Пароль цеха', inp('w-pass', 'Пароль цеха', 'type="password"') + mb('ws', 'Продолжить', 'bg-blue-600 text-white'))
    : card('Пароль цеха ещё не задан', '<p class="text-sm text-gray-600">Его задаёт администратор: войдите как администратор ниже.</p>')) + admLink();
  if (step === 'users') h = card('Кто вы?', (st.users.length
    ? st.users.map(u => {
        const pending = u.approved === false;
        const cls = pending
          ? 'w-full py-3 px-3 text-left bg-gray-100/70 dark:bg-slate-800/50 rounded-xl font-semibold flex items-center justify-between gap-2 border-l-4 border-slate-400 opacity-60'
          : 'w-full py-3 px-3 text-left bg-emerald-50/70 dark:bg-emerald-950/30 rounded-xl font-semibold flex items-center justify-between gap-2 border-l-4 border-emerald-500';
        const badges = (pending
          ? '<span class="text-[11px] px-2 py-0.5 rounded-full bg-slate-300 dark:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold shrink-0">⏳ на проверке</span>'
          : '<span class="text-[11px] text-emerald-700 dark:text-emerald-400 font-bold shrink-0">✓</span>')
          + (u.is_guest ? '<span class="text-xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 font-bold shrink-0">гость</span>' : '')
          + (u.role && ROLES[u.role] ? `<span class="text-xs px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold shrink-0">${ROLES[u.role]}</span>` : '');
        return `<button data-act="pick" data-id="${u.id}" class="${cls}"><span class="truncate">${esc(u.avatar)} ${esc(u.name)} ${u.has_pin ? '🔒' : ''}</span><span class="flex items-center gap-1 shrink-0">${badges}</span></button>`;
      }).join('')
    : '<p class="text-sm text-gray-500 dark:text-slate-400 text-center py-2">Пользователей пока нет</p>')
    + '<p class="text-xs text-center text-gray-500 dark:text-slate-400 pt-1">Регистрация новых пользователей — только по ссылке-приглашению.</p>') + admLink();
  if (step === 'new') h = card('Новый пользователь', inp('n-name', 'Имя / ник', `value="${esc(st.nm)}" maxlength="30"`) +
    '<div class="grid grid-cols-8 gap-1">' + AVS.map(a => `<button data-act="av" data-a="${a}" class="text-2xl py-1 rounded-lg ${a === st.av ? 'bg-blue-200 dark:bg-blue-900' : ''}">${a}</button>`).join('') + '</div>' +
    mb('create', 'Создать', 'bg-blue-600 text-white') + mb('users', 'Назад', 'text-gray-500')) + admLink();
  if (step === 'role') {
    const fixed = st.pick.role && ROLES[st.pick.role] ? st.pick.role : null;
    const roleBlock = fixed
      ? `<div class="py-2.5 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-center text-sm font-bold text-slate-700 dark:text-slate-200">Роль: ${ROLES[fixed]} <span class="text-xs font-normal opacity-75">(закреплена)</span></div>`
      : '<p class="text-xs text-gray-500 dark:text-slate-400">Выберите роль — она закрепится за учёткой (позже изменить может администратор).</p><div class="grid grid-cols-3 gap-1 text-center font-semibold">' + Object.keys(ROLES).map(r => `<button data-act="role" data-r="${r}" class="py-3 rounded-xl ${r === st.role ? 'bg-blue-600 text-white' : 'bg-gray-200 dark:bg-slate-700 text-gray-700 dark:text-slate-200'}">${ROLES[r]}</button>`).join('') + '</div>';
    h = card(esc(st.pick.avatar) + ' ' + esc(st.pick.name), (st.pick.has_pin ? inp('l-pin', 'Пароль учётки', 'type="password"') : '') +
      roleBlock + mb('login', 'Войти', 'bg-emerald-700 text-white') + mb('users', 'Назад', 'text-gray-500'));
  }
  if (step === 'adm') h = card('Администратор', inp('ad-login', 'Логин', 'value="admin" autocapitalize="none" autocomplete="off"') + inp('ad-pass', 'Пароль', 'type="password"') + mb('admlogin', 'Войти', 'bg-emerald-700 text-white') + mb('admback', 'Назад', 'text-gray-500'));
  if (step === 'invite') {
    const iv = st.inv || {};
    if (!iv.ok) {
      const msg = { expired: 'Срок действия приглашения истёк.', used: 'Эта ссылка уже была использована.', revoked: 'Приглашение отозвано.' }[iv.error] || 'Приглашение не найдено.';
      h = card('Приглашение недействительно', `<p class="text-sm text-gray-600 dark:text-slate-300">${msg}</p>` + mb('admback', 'К обычному входу', 'bg-blue-600 text-white'));
    } else if (iv.kind === 'guest') {
      const exp = iv.expires_at ? ' до ' + hhmm(iv.expires_at) : '';
      h = card('🎫 Гостевой вход на смену', `<div class="text-center space-y-1"><div class="text-lg font-bold">${esc(iv.guest_name || 'Гость')}</div><div class="text-sm text-gray-600 dark:text-slate-300">Роль: <b>${ROLES[iv.role] || iv.role}</b>${exp}</div><p class="text-xs text-gray-500 dark:text-slate-400">После окончания смены учётная запись отключится автоматически, но ваше имя останется в отчётах.</p></div>` + mb('invredeem', 'Войти на смену', 'bg-emerald-700 text-white') + mb('admback', 'Отмена', 'text-gray-500'));
    } else {
      h = card('🎟 Приглашение в цех', `<div class="py-2 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-center text-sm font-bold">Роль: ${ROLES[iv.role] || iv.role}</div>` +
        inp('inv-name', 'Ваше имя / ник', `value="${esc(st.nm)}" maxlength="30"`) +
        '<div class="grid grid-cols-8 gap-1">' + AVS.map(a => `<button data-act="invav" data-a="${a}" class="text-2xl py-1 rounded-lg ${a === st.av ? 'bg-blue-200 dark:bg-blue-900' : ''}">${a}</button>`).join('') + '</div>' +
        '<p class="text-xs text-gray-500 dark:text-slate-400 text-center">После отправки заявка появится в списке и откроется после утверждения администратором.</p>' + mb('invredeem', 'Отправить заявку', 'bg-emerald-700 text-white') + mb('admback', 'Отмена', 'text-gray-500'));
    }
  }
  $('start').innerHTML = h; applyLook();
}
async function startWs() { const { data } = await db.rpc('ws_exists'); st.wsExists = !!data; startUI('ws'); }
async function toUsers() { await loadUsers(); startUI('users'); }
async function doLogin() {
  const { data, error } = await db.rpc('claim_session', { p_id: st.pick.id, p_sid: SID, p_pin: st.pick.has_pin ? $('l-pin').value : '' });
  if (error) return toast(error.message);
  if (data === 'bad_pin') return toast('Неверный пароль учётки');
  if (data === 'busy') return toast('Эта учётная запись сейчас открыта на другом устройстве.');
  if (data === 'gone') { toast('Учётная запись удалена'); return toUsers(); }
  if (data === 'unapproved') return toast('Учётная запись ожидает подтверждения администратора');
  if (data === 'inactive') { toast('Учётная запись отключена'); return toUsers(); }
  if (data === 'expired') { toast('Срок гостевого доступа истёк'); return toUsers(); }
  let userRole = st.pick.role && ROLES[st.pick.role] ? st.pick.role : st.role;
  if (!st.pick.role) {
    const { data: locked } = await db.rpc('set_user_role_once', { p_id: st.pick.id, p_sid: SID, p_role: userRole });
    if (locked && ROLES[locked]) userRole = locked;
  }
  ses = { ws: true, uid: st.pick.id, name: st.pick.name, avatar: st.pick.avatar, role: userRole, pin: st.pick.has_pin }; saveS(); enter();
}
async function doAdminLogin() {
  const pass = $('ad-pass').value;
  const { data, error } = await db.rpc('admin_login', { p_login: $('ad-login').value, p_pass: pass });
  if (error) return toast(error.message);
  if (!data || !data.length) return toast('Неверный логин или пароль');
  ses = { ws: true, uid: ADMIN_UID, name: 'Администратор', avatar: '🛠', role: 'admin', adm: data[0].tok }; saveS(); st.admOld = pass;
  await enter(); if (data[0].must) admForce();
}
function admForce() {
  lockModal = true;
  modal('<h3 class="font-bold text-center text-lg">Смените пароль администратора</h3><p class="text-sm text-gray-600">Пароль по умолчанию небезопасен. Минимум 4 символа, не «admin».</p>' + inp('af-new', 'Новый пароль', 'type="password"') + inp('af-new2', 'Повторите пароль', 'type="password"') + mb('admfirst', 'Сохранить', 'bg-blue-600 text-white'));
}
function wsModal() { modal('<h3 class="font-bold text-center text-lg">Пароль цеха</h3><p class="text-sm text-gray-600">Его будут вводить сотрудники при первом входе на телефоне. Минимум 4 символа.</p>' + inp('a-ws', 'Новый пароль цеха', 'type="password"') + mb('admws', 'Сохранить', 'bg-blue-600 text-white') + mb('close', 'Отмена', 'text-gray-500')); }
async function admRpc(fn, args) {
  const { data, error } = await db.rpc(fn, Object.assign({ p_token: ses.adm }, args));
  if (error) { toast(error.message); return false; }
  if (!data) { toast('Не удалось. Сессия администратора могла устареть — войдите заново'); return false; }
  return true;
}
let hb = null;
async function heartbeat() {
  if (!ses.uid || ses.uid === ADMIN_UID || !db) return;
  const { data, error } = await db.rpc('touch_session', { p_id: ses.uid, p_sid: SID });
  if (!error && data === false) { toast('Вход выполнен на другом устройстве — вы вышли из учётной записи'); logout(true); }
}
function logout(kicked) {
  if (!kicked && ses.uid && ses.uid !== ADMIN_UID && db) db.rpc('release_session', { p_id: ses.uid, p_sid: SID });
  pushUnsave(); ses = { ws: true }; saveS(); stopRT(); closeM(); toUsers();
}

// ===== Вход в приложение =====
async function enter() {
  if (ses.uid && ses.uid !== ADMIN_UID) {
    const { data: rs } = await db.rpc('resume_session', { p_id: ses.uid, p_sid: SID });
    if (rs === 'busy') { toast('Эта учётная запись открыта на другом устройстве'); return logout(true); }
    if (rs === 'gone') { toast('Учётная запись удалена'); return logout(true); }
    if (rs === 'unapproved') { toast('Учётная запись ожидает подтверждения администратора'); return logout(true); }
    if (rs === 'inactive') { toast('Учётная запись отключена'); return logout(true); }
    if (rs === 'expired') { toast('Срок гостевого доступа истёк'); return logout(true); }
    const { data: meRow } = await db.from('users').select('name,avatar,role,is_guest,guest_expires_at,active,approved').eq('id', ses.uid).maybeSingle();
    if (meRow && meRow.approved === false) { toast('Учётная запись ожидает подтверждения администратора'); return logout(true); }
    if (meRow && meRow.is_guest && meRow.guest_expires_at && new Date(meRow.guest_expires_at) < new Date()) {
      toast('Срок гостевого доступа истёк');
      return logout(true);
    }
    if (meRow && meRow.active === false) {
      toast(meRow.is_guest ? 'Срок гостевого доступа истёк' : 'Учётная запись отключена');
      return logout(true);
    }
    if (meRow) {
      ses.name = meRow.name || ses.name;
      ses.avatar = meRow.avatar || ses.avatar;
      if (meRow.role && ROLES[meRow.role]) ses.role = meRow.role;
      ses.is_guest = !!meRow.is_guest;
      saveS();
    }
  }
  $('start').classList.add('hidden'); $('app').classList.remove('hidden'); $('nav').classList.remove('hidden'); $('online').classList.remove('hidden');
  $('hdr').textContent = `${ses.avatar} ${ses.name} · ${RN[ses.role]}`;
  tab = 'list'; unread = 0; startRT(); clearInterval(hb); hb = setInterval(heartbeat, 30000); if (localStorage.getItem('pushOn') === '1') pushSync();
  try { const sn = JSON.parse(localStorage.getItem('snap') || 'null'), ms = JSON.parse(localStorage.getItem('msnap') || '[]');
    if (sn && sn.view && live(sn.view.shift_date, sn.view.shift_type)) { cur = sn.cur; view = sn.view; grace = sn.grace; pipes = sn.pipes; sorts = sn.sorts; msgs = ms; setTab(tab); } } catch (e) {}
  await loadShift(); loadMsgs(); setTab(tab); flushPendingQ();
  const qp = new URLSearchParams(location.search);
  const tp = qp.get('tab'); if (tp && tabsDef().some(t => t[0] === tp)) setTab(tp);
  clearInterval(tick); tick = setInterval(rollover, 30000);
  clearInterval(tick2); tick2 = setInterval(() => { if (ses.uid && view && !touching && !Object.keys(q).length && ['list', 'stat', 'sort'].includes(tab)) fetchAll(); }, 60000);
}
async function loadShift() {
  const { data, error } = await db.rpc('current_shift');
  if (error) { setStatus('Ошибка', 'bg-red-600'); return showErr(error.message); }
  cur = Array.isArray(data) ? data[0] : data;
  const { data: rs } = await db.from('shifts').select('*').order('shift_date', { ascending: false }).order('shift_type', { ascending: false }).limit(3);
  grace = (rs || []).find(s => s.id !== cur.id && live(s.shift_date, s.shift_type)) || null;
  if (!view || (view.id !== cur.id && !(grace && view.id === grace.id))) view = cur;
  await fetchAll();
}
function rollover() {
  applyTheme(); if (!cur) return; const k = curKey();
  if (cur.shift_date !== k.date || cur.shift_type !== k.type) { view = null; loadShift().then(() => { render(); toast('Новая смена: ' + sTitle(cur)); }); }
  else if (view && view.id !== cur.id && !live(view.shift_date, view.shift_type)) { view = cur; fetchAll(); }
}

// ===== Вкладки =====
let hiddenTabs = JSON.parse(localStorage.getItem('hiddenTabs') || '{}');
const saveHiddenTabs = () => localStorage.setItem('hiddenTabs', JSON.stringify(hiddenTabs));
const ALWAYS_TABS = new Set(['list', 'set', 'admin']);
function allTabsDef() {
  const r = role(), t = [['list', '📋', 'Список']];
  if (uzkish() && !viewOnly()) t.push(['sort', '➕', 'Сортамент']);
  t.push(['stat', '📊', 'Отчёт']);
  if (uzkish()) t.push(['arch', '🗄', 'Архив']);
  if (FEATURES.cal) t.push(['cal', '🏖', 'Отпуска']);
  if (r === 'uzk' || r === 'admin') t.push(['ban', '📣', 'Баннеры']);
  t.push(['chat', '💬', 'Чат'], ['set', '⚙️', 'Опции']);
  if (r === 'admin') t.push(['admin', '🛡', 'Админ']);
  return t;
}
function tabsDef() {
  return allTabsDef().filter(([k]) => ALWAYS_TABS.has(k) || !hiddenTabs[k]);
}
let chatPopT = null;
function chatNotice(m) {
  let el = $('chat-pop');
  if (!el) {
    el = document.createElement('button');
    el.id = 'chat-pop';
    el.type = 'button';
    el.className = 'hidden fixed inset-x-3 z-[85] bg-slate-900/95 text-white border border-blue-500/70 rounded-2xl p-3 shadow-2xl text-left backdrop-blur-md active:scale-[0.99] transition-all';
    el.style.top = 'calc(var(--hh, 52px) + 8px)';
    el.addEventListener('click', () => {
      el.classList.add('hidden');
      clearTimeout(chatPopT);
      if (hiddenTabs.chat) { delete hiddenTabs.chat; saveHiddenTabs(); }
      setTab('chat');
    });
    document.body.appendChild(el);
  }
  const txt = String(m.text || '').replace(/\s+/g, ' ').trim();
  const short = txt.length > 90 ? txt.slice(0, 90) + '…' : txt;
  el.innerHTML = `<div class="flex items-center justify-between gap-2 text-xs text-blue-300 font-bold mb-0.5"><span>💬 ${esc(m.avatar || '')} ${esc(m.name || 'Чат')}</span><span class="opacity-80">Открыть ›</span></div><div class="text-sm font-medium text-white truncate">${esc(short)}</div>`;
  el.classList.remove('hidden');
  clearTimeout(chatPopT);
  chatPopT = setTimeout(() => el.classList.add('hidden'), 5000);
}
function navUpd() {
  $('nav').innerHTML = tabsDef().map(([k, i, n]) => `
    <button data-tab="${k}" class="py-1.5 ${navCompact ? 'px-2 min-w-[38px]' : 'px-2.5 min-w-[52px]'} shrink-0 flex-1 relative rounded-xl transition-all duration-150 ${k === tab ? 'bg-blue-600 font-bold text-white shadow-lg shadow-blue-600/40' : 'text-slate-400 hover:text-white active:scale-95'}">
      <div class="${navCompact ? 'text-xl' : 'text-base'} leading-none ${navCompact ? '' : 'mb-0.5'}">${i}</div>
      ${navCompact ? '' : `<div class="text-[11px] font-semibold leading-none whitespace-nowrap truncate">${n}</div>`}
      ${k === 'chat' && unread ? `<span class="absolute -top-1 -right-1 bg-red-500 text-white font-extrabold rounded-full px-1.5 py-0.5 text-[11px] shadow-md border border-slate-900">${unread}</span>` : ''}
    </button>
  `).join('');
  if (typeof layoutVars === 'function') layoutVars();
}
window.addEventListener('resize', () => { if (typeof layoutVars === 'function') layoutVars(); });
window.addEventListener('orientationchange', () => setTimeout(() => { if (typeof layoutVars === 'function') layoutVars(); }, 120));
function setTab(t) {
  document.body.classList.remove('kb');
  if (document.activeElement) document.activeElement.blur();

  tab = t; if (t === 'chat') { unread = 0; const cp = $('chat-pop'); if (cp) cp.classList.add('hidden'); }
  ['list', 'sort', 'stat', 'arch', 'cal', 'ban', 'chat', 'set', 'admin'].forEach(x => $('v-' + x).classList.toggle('hidden', x !== t));
  sel.on = false; sel.ids.clear(); selBar(); $('jump').classList.add('hidden');
  navUpd(); layoutVars(); applyLook(); render(true);
}
function render(force) {
  if (!view) return;
  if (touching && !force) { needR = true; return; }
  if (['arch', 'chat', 'cal'].includes(tab) && !force) return;
  ({ list: rList, sort: rSort, stat: rStat, arch: rArch, chat: rChat, set: rSet, admin: rAdmin, cal: rCal, ban: rBan })[tab]();
}
function shiftBar() {
  const b = (s, l) => `<button data-act="vs" data-id="${s.id}" class="flex-1 py-2 rounded-xl text-sm ${view.id === s.id ? 'bg-blue-600 text-white font-bold' : 'bg-gray-200 dark:bg-slate-700'}">${l}</button>`;
  return `<div class="text-xs font-semibold text-slate-600 dark:text-slate-300 px-1 mb-1">${sTitle(view)}</div>` + (grace ? `<div class="flex gap-1 mb-1">${b(cur, 'Текущая')}${b(grace, 'Прошлая (доработка)')}</div>` : '');
}


function inviteShareModal(res) {
  const url = location.origin + location.pathname + '?invite=' + encodeURIComponent(res.token);
  const exp = res.expires_at ? hhmm(res.expires_at) : '';
  const title = res.kind === 'guest' ? `🎫 Гость на смену (${ROLES[res.role] || res.role})` : `🎟 Инвайт на 1 час (${ROLES[res.role] || res.role})`;
  modal(`<h3 class="font-bold text-center text-lg">${title}</h3>` +
    (res.guest_name ? `<p class="text-sm text-center font-semibold">${esc(res.guest_name)}</p>` : '') +
    `<p class="text-xs text-center text-gray-500 dark:text-slate-400">Одноразовая ссылка · действует до <b>${exp}</b></p>` +
    `<input id="inv-url" readonly value="${esc(url)}" class="w-full border-2 p-2.5 rounded-xl text-xs font-num">` +
    mb('invshare', '📤 Поделиться', 'bg-blue-600 text-white', `data-u="${esc(url)}" data-t="${esc(title)}"`) +
    mb('invcopy', '📋 Копировать ссылку', 'bg-gray-300 dark:bg-slate-700 text-gray-800 dark:text-slate-200', `data-u="${esc(url)}"`) +
    mb('close', 'Готово', 'text-gray-500'));
}
