// ===== Нормализация сортамента (совместимо с pipes.js и порядком загрузки) =====
const _CYR_LAT_MAP = { 'А': 'A', 'В': 'B', 'С': 'C', 'Е': 'E', 'Н': 'H', 'К': 'K', 'М': 'M', 'О': 'O', 'Р': 'P', 'Т': 'T', 'Х': 'X', 'І': 'I' };
const sNormDec = v => {
  if (typeof normDec === 'function') return normDec(v);
  const s = String(v == null ? '' : v).trim().replace(/\s+/g, '').replace(/,/g, '.');
  if (!s) return '';
  if (/^-?\d+(\.\d+)?$/.test(s)) {
    const n = parseFloat(s);
    if (Number.isFinite(n)) return String(Number(n.toFixed(3)));
  }
  return s.toUpperCase();
};
const sNormGrade = v => {
  if (typeof normGrade === 'function') return normGrade(v);
  return String(v == null ? '' : v).trim().replace(/\s+/g, '').toUpperCase().replace(/[АВСЕНКМОРТХІ]/g, c => _CYR_LAT_MAP[c] || c);
};
const sNormKey = s => s ? [sNormDec(s.diameter), sNormDec(s.wall), sNormGrade(s.grade)].join('|') : '';

// ===== Локальный кэш отсортов в IndexedDB =====
const IDB_NAME = 'PipeCacheDB', IDB_VER = 1, STORE_NAME = 'bad_pipes';
let idb = null;

function initCacheDB() {
  return new Promise(resolve => {
    if (!window.indexedDB) return resolve(null);
    const req = indexedDB.open(IDB_NAME, IDB_VER);
    req.onupgradeneeded = e => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('pipe_number', 'pipe_number', { unique: false });
        store.createIndex('created_at', 'created_at', { unique: false });
      }
    };
    req.onsuccess = e => { idb = e.target.result; resolve(idb); };
    req.onerror = () => resolve(null);
  });
}

async function saveBadPipesToCache(list) {
  if (!idb || !list || !list.length) return;
  const tx = idb.transaction(STORE_NAME, 'readwrite');
  const store = tx.objectStore(STORE_NAME);
  list.forEach(p => {
    store.put({
      id: p.id,
      pipe_number: String(p.pipe_number || '').trim().toUpperCase(),
      diameter: sNormDec(p.diameter),
      wall: sNormDec(p.wall),
      grade: sNormGrade(p.grade),
      plavka: p.plavka || '',
      party: p.party || '',
      shift_date: p.shift_date || '',
      created_at: p.created_at || new Date().toISOString()
    });
  });
}

async function searchBadPipeCache(num, d, w, g) {
  if (!idb) return null;
  return new Promise(resolve => {
    const tx = idb.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const index = store.index('pipe_number');
    const req = index.getAll(num.trim().toUpperCase());
    req.onsuccess = () => {
      const matches = req.result || [];
      const nd = sNormDec(d), nw = sNormDec(w), ng = sNormGrade(g);
      const match = matches.find(p =>
        sNormDec(p.diameter) === nd &&
        sNormDec(p.wall) === nw &&
        sNormGrade(p.grade) === ng
      );
      resolve(match || null);
    };
    req.onerror = () => resolve(null);
  });
}

async function syncArchiveCache() {
  if (!db || !navigator.onLine) return;
  try {
    const limitDate = new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10);
    const { data } = await db
      .from('pipes')
      .select('id, pipe_number, plavka, party, uzk_def, uzk_minus, mpd1_val, mpd2_val, created_at, sortaments!inner(diameter, wall, grade, plavka, party), shifts!inner(shift_date)')
      .gte('shifts.shift_date', limitDate)
      .limit(1500);

    if (data && data.length) {
      const bads = data.filter(p => isBadPipe(p) && !isTempPipe(p)).map(p => ({
        id: p.id,
        pipe_number: p.pipe_number,
        diameter: sNormDec(p.sortaments?.diameter),
        wall: sNormDec(p.sortaments?.wall),
        grade: sNormGrade(p.sortaments?.grade),
        plavka: p.plavka || p.sortaments?.plavka || '',
        party: p.party || p.sortaments?.party || '',
        shift_date: p.shifts?.shift_date || '',
        created_at: p.created_at
      }));
      await saveBadPipesToCache(bads);
    }
  } catch (e) {}
}

// ===== Поиск соседних номеров для Умных Проб (±1 и ±2 трубы) =====
async function lookupAdjacentPipeGlobal(pipeNum, sortId) {
  if (!pipeNum) return null;
  const raw = pipeNum.trim().toUpperCase();
  const m = raw.match(/^([A-ZА-Я]*?)(\d+)$/);
  if (!m) return null;

  const prefix = m[1];
  const digits = m[2];
  const val = parseInt(digits, 10);
  const padLen = digits.length;

  const adjNums = [
    prefix + String(val - 1).padStart(padLen, '0'),
    prefix + String(val + 1).padStart(padLen, '0'),
    prefix + String(val - 2).padStart(padLen, '0'),
    prefix + String(val + 2).padStart(padLen, '0')
  ];

  const s = sortId ? sortOf(sortId) : null;
  const sk = s ? sNormKey(s) : '';

  // 1. Поиск среди труб текущей смены
  const localMatches = pipes.slice().reverse().filter(p => {
    if (!adjNums.includes(p.pipe_number.trim().toUpperCase())) return false;
    if (s) return sNormKey(sortOf(p.sort_id)) === sk;
    return true;
  });

  if (localMatches.length) {
    localMatches.sort((a, b) => {
      const numA = parseInt((a.pipe_number.match(/\d+$/) || [0])[0], 10);
      const numB = parseInt((b.pipe_number.match(/\d+$/) || [0])[0], 10);
      return Math.abs(numA - val) - Math.abs(numB - val);
    });
    const localMatch = localMatches[0];
    const ms = sortOf(localMatch.sort_id) || {};
    return {
      plavka: localMatch.plavka || ms.plavka || '',
      party: localMatch.party || ms.party || '',
      sort_id: localMatch.sort_id,
      infoStr: `по соседней трубе №${localMatch.pipe_number} (тек. смена)`
    };
  }

  // 2. Запрос в Supabase
  if (!db || !navigator.onLine) return null;
  try {
    const query = db
      .from('pipes')
      .select('plavka, party, sort_id, pipe_number, sortaments!inner(diameter, wall, grade, plavka, party)')
      .in('pipe_number', adjNums);

    const { data } = await query
      .order('created_at', { ascending: false })
      .limit(50);

    const matched = s
      ? (data || []).filter(p => sNormKey(p.sortaments) === sk)
      : (data || []);

    if (matched.length) {
      matched.sort((a, b) => {
        const numA = parseInt((a.pipe_number.match(/\d+$/) || [0])[0], 10);
        const numB = parseInt((b.pipe_number.match(/\d+$/) || [0])[0], 10);
        return Math.abs(numA - val) - Math.abs(numB - val);
      });
      const p = matched[0];
      const ms = p.sortaments || {};
      return {
        plavka: p.plavka || ms.plavka || '',
        party: p.party || ms.party || '',
        sort_id: p.sort_id,
        infoStr: `по соседней трубе №${p.pipe_number} из архива`
      };
    }
  } catch (e) {}

  return null;
}

// ===== Поиск первичного отсорта / соседней пробы =====
async function lookupPrimaryPipeGlobal(pipeNum, sortId, isProbe = false) {
  if (!pipeNum || isTempPipe(pipeNum)) return null;
  const num = pipeNum.trim().toUpperCase();

  // 1. Для проб — поиск по соседним номерам (±1 и ±2) с учётом сортамента
  if (isProbe) {
    return await lookupAdjacentPipeGlobal(num, sortId);
  }

  // 2. Для Повторов (rep, repm) — поиск СТРОГО по точному номеру трубы и сортаменту
  const s = sortOf(sortId);
  if (!s) return null;

  const d = sNormDec(s.diameter);
  const w = sNormDec(s.wall);
  const g = sNormGrade(s.grade);
  const sk = sNormKey(s);

  // Поиск в текущей смене среди брака
  const localMatch = pipes.slice().reverse().find(p => {
    if (p.pipe_number.trim().toUpperCase() !== num) return false;
    if (!isBadPipe(p)) return false;
    return sNormKey(sortOf(p.sort_id)) === sk;
  });

  if (localMatch) {
    const ms = sortOf(localMatch.sort_id) || {};
    return {
      plavka: localMatch.plavka || ms.plavka || '',
      party: localMatch.party || ms.party || '',
      infoStr: `из отсортов тек. смены (№${localMatch.seq})`
    };
  }

  // Поиск в локальном кэше IndexedDB
  const cachedMatch = await searchBadPipeCache(num, d, w, g);
  if (cachedMatch) {
    const dateStr = cachedMatch.shift_date ? fd(cachedMatch.shift_date) : '';
    return {
      plavka: cachedMatch.plavka || '',
      party: cachedMatch.party || '',
      infoStr: `из локального кэша отсортов${dateStr ? ' (' + dateStr + ')' : ''}`
    };
  }

  // Запрос на сервер Supabase
  if (db && navigator.onLine) {
    try {
      const limitDate = new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10);
      const { data } = await db
        .from('pipes')
        .select('id, plavka, party, uzk_def, uzk_minus, mpd1_val, mpd2_val, created_at, sortaments!inner(diameter, wall, grade, plavka, party), shifts!inner(shift_date)')
        .ilike('pipe_number', num)
        .gte('shifts.shift_date', limitDate)
        .order('created_at', { ascending: false })
        .limit(40);

      if (data && data.length) {
        const match = data.find(p => sNormKey(p.sortaments) === sk && isBadPipe(p));

        if (match) {
          const ms = match.sortaments || {};
          const dateStr = match.shifts?.shift_date ? fd(match.shifts.shift_date) : '';
          return {
            plavka: match.plavka || ms.plavka || '',
            party: match.party || ms.party || '',
            infoStr: `из архива отсортов от ${dateStr}`
          };
        }
      }
    } catch (e) {}
  }

  return null;
}

// ===== Офлайн-очередь =====
const savePendingQ = () => {
  const raw = {};
  Object.keys(q).forEach(id => { raw[id] = { obj: q[id].obj, old: q[id].old }; });
  try { localStorage.setItem('pending_q', JSON.stringify(raw)); } catch (e) {}
  updQueueBadge();
};

const updQueueBadge = () => {
  const count = Object.keys(q).length;
  const b = $('sync-status');
  if (!b) return;
  if (count > 0) {
    b.textContent = `⏳ В очереди: ${count}`;
    b.className = 'text-[11px] px-2 py-0.5 bg-amber-700 text-white rounded-lg leading-tight font-bold animate-pulse';
  } else if (navigator.onLine && db) {
    b.textContent = 'Онлайн';
    b.className = 'text-[11px] px-2 py-0.5 bg-emerald-700 text-white rounded-lg leading-tight';
  } else {
    b.textContent = 'Нет связи';
    b.className = 'text-[11px] px-2 py-0.5 bg-red-600 text-white rounded-lg leading-tight';
  }
  if (typeof layoutVars === 'function') layoutVars();
};

async function flushPendingQ() {
  if (!db || !navigator.onLine) return;
  let raw = {};
  try { raw = JSON.parse(localStorage.getItem('pending_q') || '{}') || {}; } catch (e) { raw = {}; }
  const ids = Object.keys(raw);
  if (!ids.length) return;

  let successCount = 0;
  for (const id of ids) {
    const item = raw[id];
    const { error } = await db.from('pipes').update(item.obj).eq('id', id);
    if (!error) {
      delete raw[id];
      delete q[id];
      successCount++;
    }
  }

  try { localStorage.setItem('pending_q', JSON.stringify(raw)); } catch (e) {}
  updQueueBadge();
  if (successCount > 0) {
    toast(`Офлайн-данные отправлены (${successCount} шт.)`);
    fetchAll();
  }
}

// ===== Вспомогательная функция проверки отсорта =====
function isBadPipe(p) {
  if (!p) return false;
  const isUzkBad = (p.uzk_def && p.uzk_def !== 'N') || p.uzk_minus != null;
  const isMpdBad = ['Н', 'В', 'ЗАК'].includes(p.mpd1_val) || ['Н', 'В', 'ЗАК'].includes(p.mpd2_val);
  return isUzkBad || isMpdBad;
}

// ===== Данные и реальное время =====
async function fetchAll() {
  const id = view.id;
  const [a, b] = await Promise.all([
    db.from('sortaments').select('*').eq('shift_id', id).order('created_at'),
    db.from('pipes').select('*').eq('shift_id', id).order('seq').order('created_at')]);
  const er = a.error || b.error;
  if (er) { setStatus('Ошибка загрузки', 'bg-red-600'); return showErr((er.code || '') + ' ' + er.message); }
  showErr(''); sorts = a.data; pipes = b.data;
  const gap = pipes.some((p, i) => p.seq !== i + 1), key = id + ':' + pipes.length;
  pipes.forEach((p, i) => { p.dbseq = p.seq; p.seq = i + 1; });
  if (gap && fixTried !== key) { fixTried = key; db.rpc('renumber_shift', { p_shift: id }); }
  render();
  try { localStorage.setItem('snap', JSON.stringify({ cur, view, grace, pipes, sorts })); } catch (e) {}

  if (pipes && pipes.length) {
    const currentBads = pipes.filter(p => isBadPipe(p) && !isTempPipe(p)).map(p => {
      const s = sortOf(p.sort_id) || {};
      return {
        id: p.id,
        pipe_number: p.pipe_number,
        diameter: sNormDec(s.diameter),
        wall: sNormDec(s.wall),
        grade: sNormGrade(s.grade),
        plavka: p.plavka || s.plavka || '',
        party: p.party || s.party || '',
        shift_date: view?.shift_date || '',
        created_at: p.created_at
      };
    });
    saveBadPipesToCache(currentBads);
  }
}
async function loadMsgs() {
  const { data } = await db.from('messages').select('*').order('created_at', { ascending: false }).limit(100);
  msgs = (data || []).reverse(); if (tab === 'chat') rChat();
  try { localStorage.setItem('msnap', JSON.stringify(msgs.slice(-40))); } catch (e) {}
}
function startRT() {
  stopRT();
  const up = (arr, row) => { const i = arr.findIndex(x => x.id === row.id); i >= 0 ? arr[i] = row : arr.push(row); };
  ch = db.channel('mpd_ch', { config: { presence: { key: ses.uid } } })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'pipes' }, p => {
      if (!view) return;
      if (p.eventType === 'DELETE') { pipes = pipes.filter(x => x.id !== p.old.id); return refetchSoon(); }
      if (p.new.shift_id !== view.id) return;
      const id = p.new.id, cur = pipes.find(x => x.id === id);
      if (cur && role() === 'mpd' && !isBad(cur) && isBad(p.new)) brakNotice(cur.seq, p.new.pipe_number, p.new.id);
      if (cur && uzkish() && cur.mpd2_val === '-' && p.new.mpd2_val !== '-') { flashes[id] = { t: Date.now(), k: (p.new.uzk_def !== 'N' || p.new.uzk_minus != null) ? 'flashbad' : 'flashok' }; buzz(25); }
      if (!cur || p.new.seq !== cur.dbseq) return refetchSoon();
      if (q[id] || Date.now() - (lastEdit[id] || 0) < 2500) { ['mpd1_val', 'mpd1_by', 'mpd1_at', 'mpd2_val', 'mpd2_by', 'mpd2_at'].forEach(k => cur[k] = p.new[k]); updRow(id, true); return; }
      const keep = cur.seq; Object.assign(cur, p.new, { seq: keep }); updRow(id, true);
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'sortaments' }, p => {
      if (!view) return;
      if (p.eventType === 'DELETE') { sorts = sorts.filter(x => x.id !== p.old.id); pipes = pipes.filter(x => x.sort_id !== p.old.id); }
      else if (p.new.shift_id === view.id) up(sorts, p.new);
      if (tab === 'sort' && document.activeElement?.id === 'sort-q' && typeof rSortListOnly === 'function') rSortListOnly();
      else render();
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, p => {
      if (msgs.some(m => m.id === p.new.id)) return; msgs.push(p.new);
      if (tab === 'chat') rChat(); else if (p.new.user_id !== ses.uid) { unread++; navUpd(); buzz(30); chatNotice(p.new); }
    })
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages' }, p => {
      msgs = msgs.filter(m => m.id !== p.old.id);
      if (tab === 'chat') rChat();
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'absences' }, p => {
      const r = p.eventType === 'DELETE' ? p.old : p.new; cal.abs = cal.abs.filter(a => !(a.user_id === r.user_id && a.day === r.day));
      if (p.eventType !== 'DELETE') cal.abs.push(p.new); if (tab === 'cal' && !paint) rCal(true);
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'day_notes' }, () => { cal.fresh = false; if (tab === 'cal' && !paint) calLoad(); })
    .on('broadcast', { event: 'banner' }, m => onBanner(m.payload))
    .on('presence', { event: 'sync' }, () => { const n = Object.keys(ch.presenceState()).length; $('online').textContent = '👥 ' + n; })
    .subscribe(async s => {
      if (s === 'SUBSCRIBED') { setStatus('Онлайн', 'bg-emerald-700'); await ch.track({ uid: ses.uid, name: ses.name, avatar: ses.avatar, role: ses.role }); if (view) fetchAll(); }
      else if (['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(s)) setStatus('Нет связи', 'bg-red-600');
    });
}
function refetchSoon() { clearTimeout(rfT); rfT = setTimeout(() => { if (view && (touching || Object.keys(q).length)) refetchSoon(); else if (view) fetchAll(); }, 450); }
function stopRT() { if (ch) { db.removeChannel(ch); ch = null; } clearInterval(tick); clearInterval(tick2); clearInterval(hb); }
function onlineModal() {
  const ps = Object.values(ch ? ch.presenceState() : {}).map(a => a[0]).filter(Boolean);
  modal('<h3 class="font-bold text-center text-lg">Сейчас онлайн: ' + ps.length + '</h3>' + ps.map(u => `<div class="py-2 border-b font-medium">${esc(u.avatar)} <b>${esc(u.name)}</b> · ${RN[u.role] || ''}</div>`).join('') + mb('close', 'Закрыть', 'bg-slate-800 text-white'));
}

function patch(id, obj, local, now) {
  const p = pipes.find(x => x.id === id); if (!p) return;
  const e = q[id] || (q[id] = { obj: {}, old: {}, t: null });

  Object.keys(obj).concat(Object.keys(local || {})).forEach(k => { if (!(k in e.old)) e.old[k] = p[k]; });
  Object.assign(e.obj, obj); Object.assign(p, obj, local); lastEdit[id] = Date.now();
  
  savePendingQ();
  updRow(id); clearTimeout(e.t); e.t = setTimeout(() => flush(id), now ? 0 : 300);
}

async function flush(id) {
  const e = q[id]; if (!e) return; clearTimeout(e.t);

  if (!navigator.onLine) {
    updQueueBadge();
    if (typeof updRow === 'function') updRow(id);
    return;
  }

  delete q[id];
  if (typeof inFlight !== 'undefined') inFlight.add(id);
  savePendingQ();

  const { error } = await db.from('pipes').update(e.obj).eq('id', id); lastEdit[id] = Date.now();
  if (typeof inFlight !== 'undefined') inFlight.delete(id);
  if (error) {
    q[id] = q[id]
      ? { obj: Object.assign({}, e.obj, q[id].obj), old: Object.assign({}, q[id].old, e.old), t: q[id].t }
      : e;
    savePendingQ();
    if (typeof updRow === 'function') updRow(id);
    toast('Не сохранилось на сервере. Данные в очереди.');
    buzz([100, 50, 100]);
  } else {
    if (typeof updRow === 'function') updRow(id);
    if (uzkish()) brakCheck(id, e);
  }
}

const isBad = p => p.uzk_def !== 'N' || p.uzk_minus != null;
function brakCheck(id, e) {
  const p = pipes.find(x => x.id === id); if (!p) return;
  const was = ('uzk_def' in e.old ? e.old.uzk_def : p.uzk_def) !== 'N' || ('uzk_minus' in e.old ? e.old.uzk_minus : p.uzk_minus) != null;
  if (isBad(p) && !was) sendPush(['mpd'], '🔴 БРАК!', `№${p.seq} · труба ${p.pipe_number}`, { tag: 'brak-' + p.id });
}
const flushAll = () => Object.keys(q).forEach(flush);
const setMpd = (id, c, v) => patch(id, { [c + '_val']: v, [c + '_by']: ses.name }, { [c + '_at']: v === '-' ? null : new Date().toISOString() });
const setUzk = (id, o) => patch(id, Object.assign({ uzk_by: ses.name }, o), { uzk_at: new Date().toISOString() });
const sortOf = id => sorts.find(s => s.id === id);

