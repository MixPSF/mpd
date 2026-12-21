// ===== Чат =====
function layoutVars() { const r = document.documentElement.style; r.setProperty('--hh', $('hdrbar').offsetHeight + 'px'); r.setProperty('--nh', ($('nav').offsetHeight || 58) + 16 + 'px'); }
function rChat() {
  const v = $('v-chat'); layoutVars();
  if (!$('chat-in')) v.innerHTML = '<div id="chat-wrap" class="bg-gray-100 dark:bg-slate-900"><div id="chat-msgs" class="space-y-2 p-2"></div><div id="chat-form" class="bg-gray-100 dark:bg-slate-900 border-t p-2"><div class="max-w-md mx-auto flex gap-2"><input id="chat-in" type="text" enterkeyhint="send" autocapitalize="sentences" autocomplete="off" maxlength="1000" placeholder="Сообщение" class="flex-1 min-w-0 border-2 p-3 rounded-xl text-base"><button data-act="send" class="px-4 bg-blue-600 text-white font-bold rounded-xl">➤</button></div></div></div>';
  const m = $('chat-msgs'), first = !m.dataset.init, near = m.scrollHeight - m.scrollTop - m.clientHeight < 140;
  
  m.innerHTML = msgs.map(x => {
    const me = x.user_id === ses.uid, canDel = me || role() === 'admin';
    return `<div class="flex ${me ? 'justify-end' : ''} gap-2">
      <div class="max-w-[80%] rounded-2xl p-2.5 ${me ? 'bg-blue-600 text-white' : 'bg-white dark:bg-slate-800'} shadow-sm relative">
        <div class="flex items-center justify-between gap-2 text-xs ${me ? 'text-blue-100' : 'text-gray-500 dark:text-slate-400'} mb-0.5">
          <span>${esc(x.avatar || '')} <b>${esc(x.name)}</b> · ${hhmm(x.created_at)}</span>
          ${canDel ? `<button data-act="msgdel" data-id="${x.id}" class="${me ? 'text-blue-200 hover:text-white' : 'text-red-500 hover:text-red-700'} font-bold px-1" title="Удалить">✕</button>` : ''}
        </div>
        <div class="whitespace-pre-wrap break-words">${esc(x.text)}</div>
      </div>
    </div>`;
  }).join('') || '<p class="text-center text-gray-400 py-8">Сообщений пока нет</p>';
  
  m.dataset.init = '1'; if (first || near) m.scrollTop = m.scrollHeight;
}
async function sendMsg() {
  const i = $('chat-in'), t = i.value.trim(); if (!t) return; i.value = '';
  const { error } = await db.from('messages').insert({ user_id: ses.uid, name: ses.name, avatar: ses.avatar, text: t });
  if (error) { i.value = t; toast(error.message); } else if (BOT_RE.test(t)) setTimeout(() => botSay(t), 600);
  i.focus();
}

document.addEventListener('focusin', e => { 
  if (e.target.id === 'chat-in') { 
    document.body.classList.add('kb'); 
    setTimeout(() => { const m = $('chat-msgs'); if (m) m.scrollTop = m.scrollHeight; }, 300); 
  } 
});

document.addEventListener('focusout', e => { 
  if (e.target.id === 'chat-in') {
    setTimeout(() => {
      if (document.activeElement?.id !== 'chat-in') {
        document.body.classList.remove('kb');
      }
    }, 100);
  }
});

document.addEventListener('pointerdown', e => {
  if (document.body.classList.contains('kb') && !e.target.closest('#chat-form')) {
    const ci = $('chat-in');
    if (ci) ci.blur();
    document.body.classList.remove('kb');
  }
}, { passive: true });

// ===== Опции =====
function alertStatusText() {
  if (!alertSt) return 'Нет данных';
  if (alertSt.missing) return 'Модуль тревог не установлен в базе (файл alerts.sql)';
  return (alertSt.source_ok ? '✅ Источник отвечает' : '⚠️ Нет данных от источника') + (alertSt.checked_at ? ' · ' + hhmm(alertSt.checked_at) : '') + (alertSt.dnipro ? ' · 🚨 тревога' : ' · тревоги нет');
}
function rSet() {
  const ck = (k, n) => `<label class="flex items-center gap-3 py-2"><input type="checkbox" data-col="${k}" ${cols[k] ? 'checked' : ''} class="w-6 h-6"> ${n}</label>`;
  const adm = role() === 'admin';
  $('v-set').innerHTML = `${(() => {
    const tgl = allTabsDef().filter(([k]) => !ALWAYS_TABS.has(k));
    const tck = tgl.map(([k, i, n]) => `<label class="flex items-center gap-3 py-1.5"><input type="checkbox" data-act="toggletab" data-k="${k}" ${!hiddenTabs[k] ? 'checked' : ''} class="w-6 h-6"> ${i} ${n}</label>`).join('');
    return `<div class="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80 dark:border-slate-800"><h3 class="font-bold mb-1">Показывать вкладки (на этом телефоне)</h3>${tck}<div class="flex gap-2 mt-2"><button data-act="tabswork" class="flex-1 py-2 rounded-xl bg-slate-200 dark:bg-slate-700 text-sm font-semibold">🔧 Только работа</button><button data-act="tabsall" class="flex-1 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold">👁 Показать все</button></div><p class="text-xs text-gray-500 dark:text-slate-400 mt-1">Список и Опции всегда остаются видимыми — лишнее можно скрыть на смену и вернуть перед отчётом.</p></div>`;
  })()}
  <div class="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80 dark:border-slate-800"><h3 class="font-bold mb-1">Показывать колонки (на этом телефоне)</h3>${ck('uzk', 'УЗК — отсорт')}${ck('minus', 'УЗК — минус (стенка)')}${ck('mpd', 'МПД')}${ck('curve', 'Кривая')}</div>
  <div class="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80 dark:border-slate-800"><h3 class="font-bold mb-2">Режим интерфейса</h3><div class="grid grid-cols-3 gap-1 text-center text-sm bg-slate-200 dark:bg-slate-800 p-1 rounded-xl mb-2">${[['auto', '🌓 Авто'], ['day', '☀️ День'], ['night', '🌙 Ночь']].map(([k, n]) => `<button data-act="themeset" data-v="${k}" class="py-2 rounded-lg font-medium transition-all ${theme === k ? 'bg-blue-600 text-white font-bold shadow-sm' : 'text-slate-700 dark:text-slate-300'}">${n}</button>`).join('')}</div><p class="text-xs text-gray-500 dark:text-slate-400 mb-2">Авто: тёмная тема в ночную смену (19–07)</p>
  <label class="flex items-center gap-3 py-2 border-t border-slate-200 dark:border-slate-800"><input type="checkbox" data-act="togglecompact" ${navCompact ? 'checked' : ''} class="w-6 h-6"> Компактное меню (только иконки)</label></div>
  <div class="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80 dark:border-slate-800"><h3 class="font-bold mb-1">🚨 Воздушная тревога (Дніпро)</h3>
    <label class="flex items-center gap-3 py-2"><input type="checkbox" data-alerts="1" ${alertsOn() ? 'checked' : ''} class="w-6 h-6"> Показывать баннер на 10 секунд</label>
    <p id="alert-status" class="text-xs text-gray-500 dark:text-slate-400">${alertStatusText()}</p>${mb('alerttest', 'Проверить баннер', 'bg-gray-300 dark:bg-slate-700 text-gray-800 dark:text-slate-200 !text-base')}
    <p class="text-xs text-gray-500 dark:text-slate-400 mt-1">Неофициальный источник (alerts.in.ua), задержка до 1–2 минут. Не заменяет сирены и официальные каналы.</p></div>
  <div class="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80 dark:border-slate-800"><h3 class="font-bold mb-1">🔔 Уведомления (работа в фоне)</h3><p id="push-status" class="text-sm">${pushStatusText()}</p>
    ${localStorage.getItem('pushOn') === '1' ? mb('pushoff', 'Отключить уведомления', 'bg-gray-300 dark:bg-slate-700 text-gray-800 dark:text-slate-200 !text-base') + mb('pushtest', 'Прислать тестовое уведомление', 'bg-gray-200 dark:bg-slate-800 text-gray-800 dark:text-slate-200 !text-base') : mb('pushon', 'Включить уведомления', 'bg-blue-600 text-white !text-base')}
    <p class="text-xs text-gray-500 dark:text-slate-400 mt-1">Уведомление приходит в шторку телефона, даже если приложение свёрнуто или закрыто.</p></div>
${((role() === 'uzk' || role() === 'admin') && !ses.is_guest) ? `<div class="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80 dark:border-slate-800 space-y-2"><h3 class="font-bold">🎫 Гость на смену</h3><p class="text-xs text-gray-500 dark:text-slate-400">Временная ссылка до конца текущей смены (чаще всего для МПД). После смены гость отключится, но его имя останется в отчётах.</p>${inp('g-name', 'Имя гостя (необязательно)')}<div class="grid grid-cols-3 gap-1 text-center text-sm font-semibold">${['mpd', 'uzk', 'otk'].map(r => `<button data-act="grole" data-r="${r}" class="py-2 rounded-xl ${r === (window._gRole || 'mpd') ? 'bg-blue-600 text-white' : 'bg-gray-200 dark:bg-slate-700 text-gray-700 dark:text-slate-200'}">${ROLES[r]}</button>`).join('')}</div>${mb('mkgust', 'Создать ссылку на смену', 'bg-emerald-700 text-white !text-base')}</div>` : ''}
  ${lookHTML()}
  <div class="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80 dark:border-slate-800 text-sm space-y-1"><div>${esc(ses.avatar)} <b>${esc(ses.name)}</b> · ${RN[ses.role]}${ses.pin ? ' · 🔒' : ''}</div></div>` +
    (adm ? '' : mb('pin', ses.pin ? 'Изменить / убрать пароль учётки' : 'Защитить учётку паролем', 'bg-gray-300 dark:bg-slate-700 text-gray-800 dark:text-slate-200')) + mb('logout', adm ? 'Выйти' : 'Сменить пользователя', 'bg-gray-300 dark:bg-slate-700 text-gray-800 dark:text-slate-200') +
    (adm ? '' : mb('delme', 'Удалить мою учётную запись', 'bg-red-100 text-red-700'));
}
async function rAdmin() {
  const [{ data: ex }, { data: invs }] = await Promise.all([db.rpc('ws_exists'), db.rpc('admin_list_app_invites', { p_token: ses.adm }), loadUsers()]);
  const invList = Array.isArray(invs) ? invs : [];
  $('v-admin').innerHTML = card('🎟 Приглашения (1 час)', '<p class="text-xs text-gray-500 dark:text-slate-400">Одноразовая ссылка для регистрации нового постоянного сотрудника с закреплённой ролью.</p><div class="grid grid-cols-3 gap-1">' +
      ['uzk', 'mpd', 'otk'].map(r => `<button data-act="admmkinv" data-r="${r}" class="py-2.5 rounded-xl bg-blue-600 text-white font-bold text-sm">+ ${ROLES[r]}</button>`).join('') + '</div>' +
      (invList.length ? '<div class="pt-1 space-y-1">' + invList.map(i => `<div class="flex items-center gap-2 text-xs py-1 border-t"><span class="flex-1">${i.kind === 'guest' ? '🎫' : '🎟'} <b>${ROLES[i.role] || i.role}</b>${i.guest_name ? ' · ' + esc(i.guest_name) : ''} · до ${hhmm(i.expires_at)}</span><button data-act="admrevinv" data-id="${i.id}" class="px-2 py-1 bg-red-100 text-red-700 rounded-lg font-bold">✕</button></div>`).join('') + '</div>' : '')) +
    card('Учётные записи (' + st.users.length + ')', st.users.map(u => {
      const pending = u.approved === false;
      return `<div class="flex items-center gap-1.5 py-1.5 px-1.5 rounded-xl border-b ${pending ? 'bg-slate-100 dark:bg-slate-800/50 opacity-75' : 'bg-emerald-50/40 dark:bg-emerald-950/20'}"><span class="flex-1 break-all text-sm">${esc(u.avatar)} <b>${esc(u.name)}</b> ${u.has_pin ? '🔒' : ''} ${u.is_guest ? '<span class="text-[11px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 font-bold">гость</span>' : ''} ${pending ? '<span class="text-[11px] px-1.5 py-0.5 rounded bg-slate-300 dark:bg-slate-700 font-bold">⏳ на проверке</span>' : '<span class="text-[11px] text-emerald-700 dark:text-emerald-400 font-bold">✓</span>'} ${u.role && ROLES[u.role] ? `<span class="text-[11px] px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 font-bold">${ROLES[u.role]}</span>` : `<span class="text-[11px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 font-bold">без роли</span>`}</span>${pending ? `<button data-act="admapprove" data-id="${u.id}" class="px-2.5 py-2 bg-emerald-700 text-white rounded-xl text-xs font-bold whitespace-nowrap">✅ Утвердить</button>` : ''}<button data-act="admedit" data-id="${u.id}" class="px-2 py-2 bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-200 rounded-xl text-sm" title="Редактировать">✏️</button>${u.has_pin ? `<button data-act="admreset" data-id="${u.id}" class="px-2 py-2 bg-gray-200 dark:bg-slate-700 rounded-xl text-sm" title="Сбросить PIN">🔑</button>` : ''}<button data-act="admrel" data-id="${u.id}" class="px-2 py-2 bg-gray-200 dark:bg-slate-700 rounded-xl text-sm" title="Освободить вход">🔓</button><button data-act="admdel" data-id="${u.id}" class="px-2 py-2 bg-red-100 text-red-700 rounded-xl text-sm" title="Удалить">🗑</button></div>`;
    }).join('') || '<p class="text-gray-400 text-sm">Пока нет пользователей</p>') +
    card('Архив смен', '<p class="text-sm text-gray-600 dark:text-slate-400">Две последние смены (текущая и прошлая) не удаляются.</p>' + inp('ar-before', 'Удалить смены раньше даты', `type="date" value="${addDays(curKey().date, -180)}"`) + mb('admarch', 'Удалить смены раньше даты', 'bg-red-100 text-red-700 !text-base') + mb('admarchall', 'Удалить весь архив', 'bg-red-600 text-white !text-base')) +
    card('Пароль администратора', inp('ap-old', 'Текущий пароль', 'type="password"') + inp('ap-new', 'Новый пароль', 'type="password"') + mb('admpass', 'Изменить', 'bg-gray-300 dark:bg-slate-700 text-gray-800 dark:text-slate-200 !text-base')) +
    mb('admclear', 'Очистить чат', 'bg-red-600 text-white !text-base');
}
let admEditRole = 'uzk';
function admEditModal(id) {
  const u = st.users.find(x => x.id === id);
  if (!u) return;
  admEditRole = (u.role && ROLES[u.role]) ? u.role : 'uzk';
  const rBtns = Object.keys(ROLES).map(r => `<button data-act="admrole" data-r="${r}" class="py-2.5 rounded-xl font-bold ${r === admEditRole ? 'bg-blue-600 text-white' : 'bg-gray-200 dark:bg-slate-700 text-gray-700 dark:text-slate-200'}">${ROLES[r]}</button>`).join('');
  modal(`<h3 class="font-bold text-center text-lg">${esc(u.avatar)} Редактировать</h3>` +
    inp('ae-name', 'Имя / ник', `value="${esc(u.name)}" maxlength="30"`) +
    `<div id="ae-roles" class="grid grid-cols-3 gap-1 text-center">${rBtns}</div>` +
    mb('admeditsave', 'Сохранить', 'bg-blue-600 text-white', `data-id="${u.id}"`) +
    mb('close', 'Отмена', 'text-gray-500'));
}
function pinModal() {
  modal('<h3 class="font-bold text-center text-lg">Пароль учётки</h3>' + (ses.pin ? inp('p-old', 'Текущий пароль', 'type="password"') : '') + inp('p-new', ses.pin ? 'Новый пароль (пусто — убрать)' : 'Новый пароль', 'type="password"') + mb('pinsave', 'Сохранить', 'bg-blue-600 text-white') + mb('close', 'Отмена', 'text-gray-500'));
}

// ===== Фото и оформление =====
async function shrink(file, max, q) {
  const bmp = await createImageBitmap(file), k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise(res => c.toBlob(res, 'image/jpeg', q));
}
const toDataUrl = blob => new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob); });

const svgUrl = s => 'url("data:image/svg+xml,' + encodeURIComponent(s) + '")';
const WPS = {
  pipes: "<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><g fill='none' stroke='#64748b' stroke-opacity='.2' stroke-width='10'><circle cx='40' cy='40' r='24'/><circle cx='118' cy='108' r='30'/></g><g fill='none' stroke='#0ea5e9' stroke-opacity='.3' stroke-width='3' stroke-linecap='round'><path d='M70 22a34 34 0 0 1 28 28'/><path d='M74 10a50 50 0 0 1 42 42'/><path d='M20 100a30 30 0 0 0 26 26'/></g></svg>",
  waves: "<svg xmlns='http://www.w3.org/2000/svg' width='160' height='80'><g fill='none' stroke='#0ea5e9' stroke-opacity='.25' stroke-width='3' stroke-linecap='round'><path d='M0 20q20-20 40 0t40 0t40 0t40 0'/><path d='M0 50q20-20 40 0t40 0t40 0t40 0' stroke='#64748b' stroke-opacity='.2'/></g></svg>",
  plate: "<svg xmlns='http://www.w3.org/2000/svg' width='80' height='80'><g fill='none' stroke='#64748b' stroke-opacity='.18' stroke-width='2'><path d='M40 0L80 40L40 80L0 40Z'/><circle cx='40' cy='40' r='4'/></g></svg>"
};
const ACC = { blue: '#2563eb', emerald: '#047857', amber: '#b45309', violet: '#7c3aed', rose: '#e11d48' };
let look = Object.assign({ acc: 'blue', wp: 'pipes' }, JSON.parse(localStorage.getItem('look') || '{}'));
const saveLook = () => localStorage.setItem('look', JSON.stringify(look));
const IMGS = { ind: 'wp-ind.jpg', fun: 'wp-fun.jpg', coffee: 'wp-coffee.jpg' };
function applyLook() {
  const b = document.body; document.documentElement.style.setProperty('--ac', ACC[look.acc] || ACC.blue);
  const calm = !ses.uid || ['chat', 'set', 'cal', 'admin'].includes(tab);
  const key = !ses.uid ? (look.wp === 'none' ? 'none' : 'ind') : look.wp;
  let img = '';
  if (calm && key === 'photo') { const p = localStorage.getItem('wpimg'); if (p) { const o = b.classList.contains('dark') ? '9,13,22,.7' : '255,255,255,.62'; img = `linear-gradient(rgba(${o}),rgba(${o})),url("${p}")`; } }
  else if (calm && IMGS[key]) img = `url("${IMGS[key]}")`;
  else if (calm && WPS[key]) img = svgUrl(WPS[key]);
  b.style.backgroundImage = img; b.style.backgroundAttachment = 'fixed'; b.style.backgroundPosition = 'center';
  b.style.backgroundSize = (key === 'photo' || IMGS[key]) ? 'cover' : key === 'plate' ? '80px' : '160px'; b.classList.toggle('wp', !!img);
}
const lookHTML = () => `<div class="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80 dark:border-slate-800"><h3 class="font-bold mb-2">🎨 Оформление</h3><div class="flex gap-3 mb-2">${Object.entries(ACC).map(([k, c]) => `<button data-act="acc" data-v="${k}" class="w-9 h-9 rounded-full ${look.acc === k ? 'ring-4 ring-offset-2 ring-gray-400' : ''}" style="background:${c}"></button>`).join('')}</div>
  <div class="flex flex-wrap gap-1 text-sm">${[['none', 'Без обоев'], ['ind', 'Индустрия'], ['fun', 'Монстрики'], ['coffee', 'Кофе'], ['pipes', 'Трубы'], ['waves', 'Волны'], ['plate', 'Металл'], ['photo', 'Своё фото']].map(([k, n]) => `<button data-act="wp" data-v="${k}" class="px-3 py-2 rounded-xl ${look.wp === k ? 'bg-blue-600 text-white font-bold' : 'bg-gray-200 dark:bg-slate-700'}">${n}</button>`).join('')}</div>
  <label class="block mt-2 text-sm text-center py-2 bg-gray-200 dark:bg-slate-700 rounded-xl font-bold cursor-pointer">📷 Выбрать фото для обоев<input id="wp-file" type="file" accept="image/*" class="hidden"></label>
  <p class="text-xs text-gray-500 dark:text-slate-400 mt-1">Своё фото хранится только на этом телефоне.</p></div>`;
document.addEventListener('change', async e => {
  if (e.target.id === 'wp-file' && e.target.files[0]) {
    try { localStorage.setItem('wpimg', await toDataUrl(await shrink(e.target.files[0], 1000, .6))); look.wp = 'photo'; saveLook(); applyLook(); rSet(); } catch (er) { toast('Не удалось сохранить фото'); }
  }
  if (e.target.id === 'n-file') { cal.file = e.target.files[0] || null; $('n-file-l').textContent = cal.file ? '📷 ✓ выбрано' : '📷 Фото'; }
});

// ===== Бот Трубоша =====
const BOT_UID = '00000000-0000-0000-0000-000000000002', BOT_RE = /(^\s*@?(бот|трубоша)(?=[\s,:!.?\-]|$))|(@(бот|трубоша))/i;
const pick = a => a[Math.floor(Math.random() * a.length)];
const JOKES = ['Труба без дефектов — как смена без звонков от начальства: красиво, но редко 😄', 'УЗК слышит дефекты, МПД их видит, а ОТК всегда знает, что «это не мы» 🕵️',
  'Закалочная трещина — это когда труба сказала «я так не договаривалась» и разошлась по швам 💥', 'Если оператор написал «годная», значит у него хороший день. Или кофе ☕',
  'Самый точный прибор в цеху — тот, что показывает, сколько осталось до конца смены ⏳', 'Повтор — это когда труба вернулась на второй круг, потому что не поверила результату 🔁',
  'Минус по стенке — единственный минус, после которого все сразу начинают смотреть на тебя 📏', 'Дефектоскопист не пессимист. Он просто знает, где у вас слабое место 🔍'];
function botReply(raw) {
  const t = raw.toLowerCase().replace(/^\s*@?(бот|трубоша)[\s,:!.\-]*/, '').replace(/@(бот|трубоша)/g, ''), has = (...w) => w.some(x => t.includes(x));
  if (!t.trim() || has('привет', 'здравств', 'хай', 'добр')) return pick(['Привет! Я Трубоша 🤖 — про трубы, смены и немного сарказма. Напиши «помощь» 🔧', 'На связи Трубоша! Дефектов не вижу, но это пока 😏 Спроси «помощь»']);
  if (has('помощ', 'умеешь', 'команд', 'help')) return 'Умею: «смена» 👷, «статистика» 📊, «тревога» 🚨, «онлайн» 👥, «время» ⏰, «анекдот» 😄 и объясняю термины: УЗК, МПД, ЗАК, минус, ОТК, повтор/проба 🔧';
  if (has('смен', 'бригад', 'кто работ')) {
    const k = curKey(); let d = k.date, ty = k.type; const ls = [];
    for (let i = 0; i < 4; i++) { ls.push(`${ty === 'D' ? '☀️' : '🌙'} ${letter(d, ty)}`); if (ty === 'D') ty = 'N'; else { ty = 'D'; d = addDays(d, 1); } }
    return `Сейчас ${k.type === 'D' ? 'день' : 'ночь'}: работает смена ${ls[0].slice(3)} 👷 Дальше: ${ls.slice(1).join(' → ')} 🗓️`;
  }
  if (has('статист', 'подано', 'сколько', 'брак', 'годн')) {
    if (!pipes.length) return 'В списке пока пусто — работы нет, можно выдохнуть ☕';
    const n = pipes.length, bad = pipes.filter(p => p.uzk_def !== 'N' || p.uzk_minus != null).length, pc = Math.round((n - bad) / n * 100);
    return `Подано ${n}, отсорт ${bad}, годных ${n - bad} (${pc}%) 📊 ${pc >= 90 ? 'Красота, ОТК аплодирует 👏' : pc >= 75 ? 'Нормально, но можно лучше 🤔' : 'Ого, трубы сегодня с характером 😬'}`;
  }
  if (has('тревог', 'сирен')) return !alertSt || alertSt.missing ? 'Модуль тревог не подключён 🤷' : alertSt.dnipro ? '🚨 В Дніпрі тревога! Не спорь с ботом — иди в укрытие.' : 'Сейчас тревоги не вижу ✅';
  if (has('онлайн', 'кто тут', 'кто здесь')) { const ps = Object.values(ch ? ch.presenceState() : {}).map(a => a[0]).filter(Boolean); return `Онлайн ${ps.length}: ${ps.map(u => u.avatar + ' ' + u.name).join(', ') || 'никого 🦗'}`; }
  if (has('анекдот', 'шутк', 'пошути', 'юмор', 'смешн')) return pick(JOKES);
  if (has('узк', 'ультразвук')) return 'УЗК — ультразвуковой контроль: «слушаем» трубу ультразвуком 🔊';
  if (has('мпд', 'магнит')) return 'МПД — магнитопорошковая дефектоскопия 🧲';
  if (has('зак', 'закал')) return 'Закалочные трещины появляются при термообработке 🔥 У МПД это ЗАК, а ОТК видит их как ОБР.';
  if (has('минус', 's-', 'стенк')) return 'Минус — когда фактическая стенка меньше допуска 📏';
  if (has('отк')) return 'ОТК — отдел технического контроля 🕵️';
  if (has('повтор', 'проб')) return 'Повтор и проба вставляются через тап по номеру трубы 🔁';
  if (has('врем', 'котор час', 'час')) return 'Сейчас ' + new Date(kNow()).toISOString().slice(11, 16) + ' по Киеву ⏰';
  if (has('спасибо', 'благодар')) return pick(['Обращайся! 🤝', 'Рад стараться 😎']);
  return pick(['Хм, это выше моего ранга 🤷 Спроси «помощь».', 'Не понял, но звучит серьёзно 🧐 Попробуй «помощь».']);
}
async function botSay(q) { await db.from('messages').insert({ user_id: BOT_UID, name: 'Трубоша', avatar: '🤖', text: botReply(q) }); }

// ===== Отпуска =====
const KC = { vac: 'bg-emerald-700', donor: 'bg-rose-700', sick: 'bg-amber-700' }, KN = { vac: '🏖 Отпуск', donor: '🩸 Донорский день', sick: '🤒 Больничный' };
const MN = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
let cal = { m: null, abs: [], notes: {}, mode: 'view', kind: 'vac', fresh: false, file: null, day: null }, paint = null;
const todayK = () => new Date(kNow()).toISOString().slice(0, 10);
function calRange() { const [y, m] = cal.m.split('-').map(Number), last = new Date(Date.UTC(y, m, 0)).getUTCDate(); return { y, m, last, from: `${cal.m}-01`, to: `${cal.m}-${String(last).padStart(2, '0')}` }; }
async function calLoad() {
  if (!cal.m) cal.m = todayK().slice(0, 7); const r = calRange(); cal.fresh = true;
  const [a, n] = await Promise.all([db.from('absences').select('*').gte('day', r.from).lte('day', r.to), db.from('day_notes').select('id,day').gte('day', r.from).lte('day', r.to)]);
  cal.abs = a.data || []; cal.notes = {}; (n.data || []).forEach(x => cal.notes[x.day] = (cal.notes[x.day] || 0) + 1); if (tab === 'cal') rCal(true);
}
function rCal(noLoad) {
  if (!cal.m) cal.m = todayK().slice(0, 7); if (!cal.fresh && !noLoad) calLoad();
  const r = calRange(), pad = (new Date(Date.UTC(r.y, r.m - 1, 1)).getUTCDay() + 6) % 7, td = todayK(), draw = cal.mode === 'draw';
  const chip = (act, v, txt, on, cls) => `<button data-act="${act}" data-v="${v}" class="px-3 py-2 rounded-xl text-sm ${on ? (cls || 'bg-blue-600') + ' text-white font-bold' : 'bg-gray-200 dark:bg-slate-700'}">${txt}</button>`;
  let cells = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map(x => `<div class="text-center text-xs text-gray-500 dark:text-slate-400">${x}</div>`).join('') + '<div></div>'.repeat(pad);
  for (let n = 1; n <= r.last; n++) {
    const d = `${cal.m}-${String(n).padStart(2, '0')}`, mine = cal.abs.find(a => a.day === d && a.user_id === ses.uid), oth = cal.abs.filter(a => a.day === d && a.user_id !== ses.uid);
    cells += `<div data-day="${d}" class="relative h-14 rounded-xl border text-center leading-tight ${mine ? KC[mine.kind] + ' text-white' : 'bg-white dark:bg-slate-800'} ${d === td ? 'ring-2 ring-blue-500' : ''}"><div class="font-bold text-xs">${n}</div><div class="text-[11px] opacity-80">☀${letter(d, 'D')} 🌙${letter(d, 'N')}</div><div class="text-[11px] leading-none">${oth.slice(0, 3).map(a => esc(a.avatar || '👤')).join('')}${oth.length > 3 ? '+' + (oth.length - 3) : ''}</div>${cal.notes[d] ? '<span class="absolute top-0 right-0.5 text-[11px]">💬</span>' : ''}</div>`;
  }
  $('v-cal').innerHTML = `<div class="flex items-center justify-between bg-white dark:bg-slate-800 rounded-2xl p-2 shadow-sm border border-slate-200/80 dark:border-slate-800"><button data-act="cprev" class="px-4 py-2 text-xl font-bold">‹</button><b>${MN[r.m - 1]} ${r.y}</b><button data-act="cnext" class="px-4 py-2 text-xl font-bold">›</button></div>
    <div class="flex gap-1">${chip('cmode', 'view', '👁 Смотреть', !draw)}${chip('cmode', 'draw', '✏️ Отмечать себя', draw)}</div>
    ${draw ? `<div class="flex flex-wrap gap-1">${['vac', 'donor', 'sick'].map(k => chip('ckind', k, KN[k], cal.kind === k, KC[k])).join('')}${chip('ckind', 'erase', '🧽 Стереть', cal.kind === 'erase', 'bg-slate-600')}</div><p class="text-xs text-gray-500 dark:text-slate-400">Проведите пальцем по клеткам.</p>` : ''}
    <div id="cal-grid" class="grid grid-cols-7 gap-1" style="touch-action:${draw ? 'none' : 'pan-y'}">${cells}</div>`;
}
function paintAt(x, y) { const el = document.elementFromPoint(x, y), c = el && el.closest && el.closest('#cal-grid [data-day]'); if (c && !paint.days.has(c.dataset.day)) { paint.days.add(c.dataset.day); c.classList.add('ring-2', 'ring-blue-500'); buzz(8); } }
document.addEventListener('pointerdown', e => { if (tab === 'cal' && cal.mode === 'draw' && e.target.closest && e.target.closest('#cal-grid')) { paint = { days: new Set() }; paintAt(e.clientX, e.clientY); } });
document.addEventListener('pointermove', e => { if (paint) paintAt(e.clientX, e.clientY); });
const endPaint = () => { if (!paint) return; const days = [...paint.days]; paint = null; if (days.length) calApply(days); };
['pointerup', 'pointercancel'].forEach(ev => document.addEventListener(ev, endPaint));
document.addEventListener('click', e => { const c = e.target.closest && e.target.closest('#cal-grid [data-day]'); if (c && cal.mode === 'view') calDay(c.dataset.day); });
async function calApply(days) {
  const k = cal.kind, me = ses.uid; cal.abs = cal.abs.filter(a => !(a.user_id === me && days.includes(a.day)));
  if (k === 'erase') { rCal(true); const { error } = await db.from('absences').delete().eq('user_id', me).in('day', days); if (error) toast(error.message); return; }
  const rows = days.map(day => ({ user_id: me, name: ses.name, avatar: ses.avatar, day, kind: k })); cal.abs.push(...rows); rCal(true);
  const { error } = await db.from('absences').upsert(rows, { onConflict: 'user_id,day' }); if (error) { toast(error.message); calLoad(); }
}
async function calDay(d) {
  const { data } = await db.from('day_notes').select('*').eq('day', d).order('created_at'), ab = cal.abs.filter(a => a.day === d), url = p => db.storage.from('daynotes').getPublicUrl(p).data.publicUrl;
  cal.file = null; cal.day = d;
  modal(`<h3 class="font-bold text-center text-lg">${fd(d)} · ☀️ ${letter(d, 'D')} 🌙 ${letter(d, 'N')}</h3>` +
    (ab.length ? ab.map(a => `<div class="text-sm">${esc(a.avatar || '')} <b>${esc(a.name)}</b> — ${KN[a.kind]}</div>`).join('') : '<p class="text-sm text-gray-500 dark:text-slate-400">Никто не отмечен</p>') +
    '<div class="border-t pt-2 space-y-2">' + ((data || []).map(n => `<div class="text-sm bg-gray-100 dark:bg-slate-800 rounded-xl p-2.5"><div class="text-xs text-gray-500 dark:text-slate-400">${esc(n.avatar || '')} <b>${esc(n.name)}</b> · ${hhmm(n.created_at)}${n.user_id === ses.uid ? ` <button data-act="ndel" data-id="${n.id}" data-p="${esc(n.photo || '')}" class="text-red-600 font-bold">удалить</button>` : ''}</div>${n.text ? `<div class="whitespace-pre-wrap break-words mt-0.5">${esc(n.text)}</div>` : ''}${n.photo ? `<a href="${url(n.photo)}" target="_blank"><img src="${url(n.photo)}" loading="lazy" class="mt-1 rounded-xl max-h-48"></a>` : ''}</div>`).join('') || '<p class="text-xs text-gray-400">Комментариев нет</p>') + '</div>' +
    `<textarea id="n-text" rows="2" maxlength="500" placeholder="Комментарий" class="w-full border-2 p-2 rounded-xl font-num"></textarea><div class="flex gap-2"><label class="flex-1 py-3 text-center bg-gray-200 dark:bg-slate-700 rounded-xl font-bold cursor-pointer"><span id="n-file-l">📷 Фото</span><input id="n-file" type="file" accept="image/*" class="hidden"></label>${mb('nsend', 'Отправить', 'bg-blue-600 text-white !text-base').replace('w-full', 'flex-1')}</div>` + mb('close', 'Закрыть', 'text-gray-500'));
}

// ===== Push-уведомления и Баннеры =====
const b64u = s => { const raw = atob((s + '='.repeat((4 - s.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(raw, c => c.charCodeAt(0)); };
async function sendPush(roles, title, body, extra) {
  const c = window.APP_CONFIG || {};
  try {
    const r = await fetch(c.url + '/functions/v1/notify', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: c.key }, body: JSON.stringify(Object.assign({ roles, title, body }, extra || {})) });
    return await r.json().catch(() => ({ error: 'HTTP ' + r.status }));
  } catch (e) { return { error: String(e) }; }
}
const sameKey = sub => { try { const k = sub.options && sub.options.applicationServerKey; if (!k) return true; const a = new Uint8Array(k), b = b64u(VAPID); return a.length === b.length && a.every((x, i) => x === b[i]); } catch (e) { return true; } };
async function pushSubscribe(reg) {
  let sub = await reg.pushManager.getSubscription();
  if (sub && !sameKey(sub)) { await sub.unsubscribe(); sub = null; }
  return sub || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(VAPID) });
}
async function pushSave(sub) { const j = sub.toJSON(); await db.rpc('push_save', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_user: ses.uid, p_name: ses.name, p_role: ses.role }); }
async function pushSync() { try { if (Notification.permission !== 'granted') return; const reg = await navigator.serviceWorker.ready; await pushSave(await pushSubscribe(reg)); } catch (e) {} }
async function pushUnsave() { try { const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription(); if (sub) await db.rpc('push_remove', { p_endpoint: sub.endpoint }); } catch (e) {} }
async function pushEnable() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return toast('Этот браузер не поддерживает push-уведомления');
  const perm = await Notification.requestPermission(); if (perm !== 'granted') return toast('Разрешение на уведомления не выдано');
  try {
    const reg = await navigator.serviceWorker.ready, sub = await pushSubscribe(reg);
    await pushSave(sub); localStorage.setItem('pushOn', '1'); toast('Уведомления включены'); rSet();
  } catch (e) { toast('Не удалось включить: ' + e.message); }
}
async function pushOff() { await pushUnsave(); try { const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription(); if (sub) await sub.unsubscribe(); } catch (e) {} localStorage.removeItem('pushOn'); toast('Уведомления выключены'); rSet(); }
function pushStatusText() {
  if (!('Notification' in window)) return 'Браузер не поддерживает уведомления';
  if (Notification.permission === 'denied') return '⛔ Запрещены в настройках браузера';
  return localStorage.getItem('pushOn') === '1' && Notification.permission === 'granted' ? '✅ Включены' : 'Выключены';
}
function localNotify(title, body, tag) {
  if (!('Notification' in window) || Notification.permission !== 'granted' || localStorage.getItem('pushOn') === '1') return;
  navigator.serviceWorker.ready.then(r => r.showNotification(title, { body, tag, vibrate: [300, 120, 300], icon: 'icon-192.png' }));
}
let brakT = null;
function brakNotice(seq, num, id) {
  buzz([300, 120, 300]);
  if (document.hidden) return localNotify('🔴 БРАК!', `№${seq} · труба ${num}`, 'brak-' + id);
  const b = $('brak'); b.innerHTML = `<div class="font-bold text-xl font-num">№${seq}</div><div class="text-sm opacity-80 font-num">труба ${esc(num)}</div><div class="text-5xl font-black text-red-600 leading-tight">БРАК!</div>`;
  b.classList.remove('hidden'); clearTimeout(brakT); brakT = setTimeout(() => b.classList.add('hidden'), 6000);
}
const BANS = [['🍽', 'ОБЕД'], ['🏁', 'ПОСЛЕДНЯЯ ТРУБА'], ['☕', 'ПЕРЕРЫВ'], ['⏹', 'КОНЕЦ СМЕНЫ']];
function rBan() {
  $('v-ban').innerHTML = card('📣 Баннер для МПД', '<p class="text-sm text-gray-600 dark:text-slate-400">Нажмите: у всех МПД на весь экран появится баннер на 10 секунд.</p>' +
    BANS.map(([i, t]) => mb('banner', i + ' ' + t, 'bg-blue-600 text-white', `data-i="${i}" data-t="${t}"`)).join('')) +
    card('Свой текст', inp('b-text', 'Короткий текст (до 60 знаков)', 'maxlength="60"') + mb('bannercustom', '📣 Отправить', 'bg-slate-700 text-white'));
}
let banAt = 0;
function sendBanner(icon, text) {
  if (Date.now() - banAt < 4000) return toast('Подождите пару секунд'); banAt = Date.now();
  ch && ch.send({ type: 'broadcast', event: 'banner', payload: { icon, text, from: ses.name } });
  sendPush(['mpd'], icon + ' ' + text, 'от ' + ses.name, { tag: 'banner', ri: true }); toast('Баннер отправлен МПД'); buzz(30);
}
function showBanner(icon, title, sub) {
  $('alert').classList.add('info'); $('alert-icon').textContent = icon; $('alert-title').textContent = title; $('alert-sub').textContent = sub;
  $('alert').classList.remove('hidden'); buzz([400, 200, 400]); clearTimeout(alertTimer); alertTimer = setTimeout(hideAlert, 10000);
}
function onBanner(p) { if (role() !== 'mpd' || !p) return; if (document.hidden) localNotify((p.icon || '') + ' ' + p.text, 'от ' + p.from, 'banner'); else showBanner(p.icon || '📣', p.text, 'от ' + p.from); }

// ===== Воздушная тревога =====
const alertsOn = () => localStorage.getItem('alerts') !== 'off';
const hideAlert = () => { clearTimeout(alertTimer); $('alert').classList.add('hidden'); };
function showAlert(level, test) {
  if (!alertsOn() && !test) return;
  $('alert').classList.remove('info'); $('alert-icon').textContent = '🚨'; $('alert-title').textContent = 'Дніпро оголошена повітряна тривога!';
  $('alert-sub').textContent = test ? 'Тест баннера' : level === 'yellow' ? 'Жовтий рівень (загроза БпЛА)' : level === 'red' ? 'Червоний рівень' : '';
  $('alert').classList.remove('hidden'); buzz([400, 200, 400, 200, 800]);
  clearTimeout(alertTimer); alertTimer = setTimeout(hideAlert, 10000);
}
function alertApply(row) {
  alertSt = row; const el = $('alert-status'); if (el) el.textContent = alertStatusText();
  if (row && row.dnipro && row.since) { const k = String(new Date(row.since).getTime()); if (localStorage.getItem('alert_seen') !== k) { localStorage.setItem('alert_seen', k); showAlert(row.level); } }
}
async function alertPull() { const { data, error } = await db.from('alert_state').select('*').eq('id', 1).maybeSingle(); alertApply(error ? { missing: true } : data); }
function alertInit() {
  alertPull();
  db.channel('alert_ch').on('postgres_changes', { event: '*', schema: 'public', table: 'alert_state' }, p => alertApply(p.new)).subscribe();
  setInterval(alertPull, 60000);
}

