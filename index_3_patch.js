// ============================================================================
// index_3_patch.js — Готовый JS/HTML модуль со всеми 7 согласованными правками
// Подключается поверх текущего index.html (перед </body>) или встраивается
// в соответствующие функции (mpdReport, rSet, rAdmin, startRT, init).
// ============================================================================

const APP_VERSION = '3.0.0';

// 1. ОТЧЁТ МПД: счётчик и список ВСЕХ годных (первичные, rep, remp, probe),
//    где оба конца строго 'N', без проверки УЗК.
function getMpdGoodPipes(pipesList) {
  return (pipesList || []).filter(p => p.mpd1_val === 'N' && p.mpd2_val === 'N');
}

function renderMpdGoodBlock(pipesList) {
  const good = getMpdGoodPipes(pipesList);
  const items = good.map(p => {
    const tag = p.kind === 'rep' ? ' [повт]' : p.kind === 'repm' ? ' [повт М]' : p.kind === 'probe' ? ' [проба]' : '';
    const pl = p.plavka ? ` · пл. ${p.plavka}` : '';
    return `<div class="px-2 py-1 border-b border-slate-700/50 text-sm flex justify-between">
      <span class="font-mono font-semibold text-emerald-300">${p.pipe_number || '—'}${tag}</span>
      <span class="text-slate-400 text-xs">${pl}</span>
    </div>`;
  }).join('');
  return `
    <div class="mt-3 rounded-xl border border-emerald-700/60 bg-emerald-950/30 p-3">
      <div class="flex items-center justify-between mb-2">
        <span class="font-bold text-emerald-300">Годные по МПД (оба конца N)</span>
        <span class="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-xs font-bold">${good.length}</span>
      </div>
      <div class="max-h-60 overflow-y-auto rounded bg-slate-900/60">${items || '<div class="p-2 text-xs text-slate-400">Пока нет годных</div>'}</div>
    </div>`;
}

// 2. НАСТРОЙКИ ОКОН (localStorage по каждой роли; 'set' и 'admin' не скрываем)
function getHiddenTabs(role) {
  try { return JSON.parse(localStorage.getItem('hiddenTabs_' + role) || '[]'); } catch { return []; }
}
function toggleTabHidden(role, tabId) {
  if (tabId === 'set' || (role === 'admin' && tabId === 'admin')) return;
  const cur = new Set(getHiddenTabs(role));
  if (cur.has(tabId)) cur.delete(tabId); else cur.add(tabId);
  localStorage.setItem('hiddenTabs_' + role, JSON.stringify([...cur]));
}
function filterVisibleTabs(tabs, role) {
  const hidden = new Set(getHiddenTabs(role));
  return tabs.filter(t => t.id === 'set' || (role === 'admin' && t.id === 'admin') || !hidden.has(t.id));
}

// 4. ЧАТ-УВЕДОМЛЕНИЕ: плашка сверху вниз на 4.5 сек только для свежих живых INSERT
let rtSubAt = 0;
let chatBannerTimer = null;
function showChatBanner(senderName, text) {
  let el = document.getElementById('chat-banner');
  if (!el) {
    el = document.createElement('div');
    el.id = 'chat-banner';
    el.className = 'fixed top-0 left-0 right-0 z-[80] mx-auto max-w-md m-2 p-3 rounded-xl bg-sky-700 text-white shadow-2xl border border-sky-400/50 cursor-pointer transition-transform duration-300 -translate-y-full';
    document.body.appendChild(el);
  }
  el.innerHTML = `<div class="text-xs font-bold text-sky-200">${senderName || 'Чат'}</div><div class="text-sm truncate">${text || ''}</div>`;
  el.onclick = () => {
    el.classList.add('-translate-y-full');
    if (typeof setTab === 'function') setTab('chat');
  };
  requestAnimationFrame(() => el.classList.remove('-translate-y-full'));
  clearTimeout(chatBannerTimer);
  chatBannerTimer = setTimeout(() => el.classList.add('-translate-y-full'), 4500);
}
function handleRealtimeMessageInsert(payload, currentUid, currentTab) {
  const m = payload && payload.new;
  if (!m || !navigator.onLine || currentTab === 'chat' || m.user_id === currentUid) return;
  if (Date.parse(m.created_at) < rtSubAt - 5000) return;
  showChatBanner(m.user_name, m.text);
}

// 5. ИНВАЙТЫ И ГОСТИ (поделиться без сгорания на GET; ws_join убран)
async function shareInviteUrl(url, title = 'Приглашение') {
  if (navigator.share) {
    try { await navigator.share({ title, url }); return true; } catch {}
  }
  if (navigator.clipboard) {
    await navigator.clipboard.writeText(url);
    return true;
  }
  return false;
}

// 7. ПОЖЕЛАНИЯ: максимально простая форма без статусов и без очистки при ошибке
function renderFeedbackFormHtml(userRole, isGuest) {
  const draft = localStorage.getItem('fb_draft') || '';
  return `
    <div class="mt-4 p-3 rounded-xl bg-slate-800/80 border border-slate-700">
      <div class="font-bold text-sm mb-2">Пожелания / баг-репорт <span class="text-xs text-slate-400">(v${APP_VERSION} · ${userRole}${isGuest ? ' гость' : ''})</span></div>
      <div class="flex gap-2 mb-2">
        <select id="fb-kind" class="bg-slate-900 border border-slate-600 rounded px-2 py-1 text-sm">
          <option value="idea">Идея</option>
          <option value="bug">Баг</option>
          <option value="ux">Неудобно</option>
        </select>
      </div>
      <textarea id="fb-text" rows="3" placeholder="Опишите идею или проблему..."
        oninput="localStorage.setItem('fb_draft', this.value)"
        class="w-full rounded bg-slate-900 border border-slate-600 p-2 text-sm text-white">${draft}</textarea>
      <button id="fb-send-btn" onclick="sendFeedbackSimple()"
        class="mt-2 w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm">Отправить</button>
      <div id="fb-status" class="mt-1 text-xs text-slate-400"></div>
    </div>`;
}

async function sendFeedbackSimple() {
  const btn = document.getElementById('fb-send-btn');
  const ta = document.getElementById('fb-text');
  const kind = document.getElementById('fb-kind')?.value || 'idea';
  const status = document.getElementById('fb-status');
  const msg = (ta?.value || '').trim();
  if (!msg) { if (status) status.textContent = 'Введите текст'; return; }
  if (btn) btn.disabled = true;
  if (status) status.textContent = 'Отправка...';
  try {
    const { data, error } = await db.rpc('submit_feedback', {
      p_user_id: ses.uid,
      p_user_name: ses.name || '',
      p_user_role: ses.role || '',
      p_is_guest: !!ses.is_guest,
      p_app_version: APP_VERSION,
      p_kind: kind,
      p_message: msg
    });
    if (error || !data?.ok) throw new Error(error?.message || data?.err || 'Ошибка сети');
    // Очищаем ТОЛЬКО после подтверждённого успеха
    ta.value = '';
    localStorage.removeItem('fb_draft');
    if (status) status.textContent = 'Отправлено, спасибо!';
  } catch (e) {
    if (status) status.textContent = 'Не отправлено (текст сохранён): ' + e.message;
  } finally {
    if (btn) btn.disabled = false;
  }
}
