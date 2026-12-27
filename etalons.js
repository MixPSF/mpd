// ===== Эталоны УЗК (пирамиды и СОП) =====
// Схема БД (фактическая в Supabase):
//   etalon_racks: id, num, name, slots, layout, note, created_at
//   etalons:      id, sop_number, diameter, wall, steel, notch_pcts, notches_desc,
//                 status, rack_id, slot, note, updated_by, updated_at, created_at
//   RPC:          move_etalon_slot(p_id, p_rack_id, p_slot, p_swap, p_by)

const ET_CACHE_KEY = 'et_cache_v1';
const ET_PYR_ROWS = [[5], [4, 6], [3, 7], [2, 8], [1, 9]];
const ET_ROW_GAP = ['gap-0', 'gap-[3%]', 'gap-[6%]', 'gap-[9%]', 'gap-[12%]'];
const ET_QUICK_NOTCHES = ['2.5', '5', '10', '12.5', '20'];

const ET_STATUSES = {
  ok: {
    key: 'ok',
    label: 'На месте',
    short: 'На месте',
    icon: '🟢',
    card: 'bg-emerald-50/85 dark:bg-emerald-950/35 border-emerald-500/70 dark:border-emerald-600/70',
    badge: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/70 dark:text-emerald-200',
    circle: 'bg-emerald-600 text-white'
  },
  work: {
    key: 'work',
    label: 'В работе',
    short: 'В работе',
    icon: '🔵',
    card: 'bg-sky-50/90 dark:bg-sky-950/45 border-sky-500 dark:border-sky-500',
    badge: 'bg-sky-100 text-sky-800 dark:bg-sky-900/70 dark:text-sky-200',
    circle: 'bg-sky-600 text-white'
  },
  check: {
    key: 'check',
    label: 'На поверке',
    short: 'Поверка',
    icon: '🟠',
    card: 'bg-amber-50/90 dark:bg-amber-950/40 border-amber-500 dark:border-amber-500',
    badge: 'bg-amber-100 text-amber-800 dark:bg-amber-900/70 dark:text-amber-200',
    circle: 'bg-amber-500 text-slate-950'
  }
};

// Защита от альтернативных кодов статусов при чтении
function etNormStatus(s) {
  const k = String(s || 'ok').toLowerCase();
  if (k === 'work' || k === 'in_work') return 'work';
  if (k === 'check' || k === 'calibration') return 'check';
  return 'ok';
}
const etStInfo = s => ET_STATUSES[etNormStatus(s)] || ET_STATUSES.ok;

const etState = {
  open: false,
  racks: [],
  items: [],
  loading: false,
  q: '',
  stFilter: 'all', // all | ok | work | check | none
  view: localStorage.getItem('et_view') === 'list' ? 'list' : 'pyr',
  ch: null
};

// --- Вспомогательные функции ---
const etFmtNum = v => {
  if (v == null || v === '') return '';
  const n = Number(String(v).replace(',', '.'));
  if (!Number.isFinite(n)) return String(v);
  return String(Number(n.toFixed(2)));
};

const etNorm = s => String(s == null ? '' : s)
  .toLowerCase()
  .replace(/ё/g, 'е')
  .replace(/,/g, '.')
  .replace(/[х×*]/g, 'x')
  .replace(/\s+/g, ' ')
  .trim();

const etNormNotches = arr => {
  if (!Array.isArray(arr)) return [];
  return arr
    .map(v => String(v == null ? '' : v).trim().replace(',', '.').replace(/%+$/, ''))
    .filter(Boolean);
};

const etParseNotchesInput = raw => {
  const out = [];
  const seen = new Set();
  String(raw || '')
    .replace(/%/g, ' ')
    .split(/[\s,;/]+/)
    .forEach(tok => {
      const clean = tok.trim().replace(',', '.');
      if (!clean) return;
      const n = Number(clean);
      const val = Number.isFinite(n) ? String(Number(n.toFixed(2))) : clean;
      if (!seen.has(val)) { seen.add(val); out.push(val); }
    });
  out.sort((a, b) => {
    const na = Number(a), nb = Number(b);
    if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
    return a.localeCompare(b, 'ru');
  });
  return out;
};

const etDbId = v => (v == null || v === '') ? null : (/^\d+$/.test(String(v)) ? Number(v) : String(v));
const etAuthor = () => (typeof ses !== 'undefined' && ses && ses.name) ? String(ses.name) : 'УЗК';

function etSortedRacks() {
  return [...etState.racks].sort((a, b) =>
    ((Number(a.num) || 0) - (Number(b.num) || 0)) ||
    String(a.name || '').localeCompare(String(b.name || ''), 'ru')
  );
}

const etRackById = id => id == null ? null : etState.racks.find(r => String(r.id) === String(id)) || null;
const etItemById = id => id == null ? null : etState.items.find(x => String(x.id) === String(id)) || null;
const etAtSlot = (rackId, pos) => etState.items.find(x => x.rack_id != null && String(x.rack_id) === String(rackId) && Number(x.slot) === Number(pos)) || null;

const etRackTitle = r => r ? (r.name || ('Пирамида №' + (r.num ?? ''))) : '';
const etRackCap = r => Math.max(1, Number(r && r.slots) || 9);

function etHasFilter() {
  return !!etState.q.trim() || etState.stFilter !== 'all';
}

function etNotchesHtml(it, compact) {
  const arr = etNormNotches(it.notch_pcts);
  if (!arr.length) return '';
  const cls = compact
    ? 'px-1 rounded text-[10px] font-bold font-num bg-slate-200/90 dark:bg-slate-700 text-slate-700 dark:text-slate-200 leading-tight'
    : 'px-1.5 py-0.5 rounded-md text-xs font-bold font-num bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-100';
  return arr.map(p => `<span class="${cls}">${esc(p)}%</span>`).join('');
}

function etMatches(it) {
  if (etState.stFilter === 'none') {
    if (it.rack_id != null) return false;
  } else if (etState.stFilter !== 'all') {
    if (etNormStatus(it.status) !== etState.stFilter) return false;
  }
  const qRaw = etNorm(etState.q);
  if (!qRaw) return true;

  const dStr = etFmtNum(it.diameter);
  const wStr = etFmtNum(it.wall);
  const rk = etRackById(it.rack_id);
  const notches = etNormNotches(it.notch_pcts).map(n => `${n}% ${n}`).join(' ');
  const hay = etNorm([
    it.sop_number,
    String(it.sop_number || '').replace(/^4-/, ''),
    dStr, wStr, `${dStr}x${wStr}`, `${dStr} x ${wStr}`,
    it.steel,
    notches,
    it.notches_desc,
    it.note,
    rk ? `${rk.name || ''} п${rk.num ?? ''} пирамида ${rk.num ?? ''} ${rk.note || ''}` : 'без места склад',
    it.slot ? `место ${it.slot}` : ''
  ].filter(Boolean).join(' '));

  const compactHay = hay.replace(/\s*x\s*/g, 'x');
  const qCompact = qRaw.replace(/\s*x\s*/g, 'x');
  return qCompact.split(' ').filter(Boolean).every(tok => compactHay.includes(tok));
}

// Проверка порядка Ø по сторонам пирамиды: 1->2->3->4 и 9->8->7->6 (место 5 не проверяем)
function etSlopeIssues(rack) {
  const issues = [];
  const checkSeq = (seq, side) => {
    let prev = null;
    for (const pos of seq) {
      const it = etAtSlot(rack.id, pos);
      if (!it || it.diameter == null || it.diameter === '') continue;
      const d = Number(it.diameter);
      if (!Number.isFinite(d)) continue;
      if (prev && d > prev.d + 0.05) {
        issues.push(`${side}: место ${pos} (Ø${etFmtNum(d)}) крупнее места ${prev.pos} (Ø${etFmtNum(prev.d)})`);
      }
      prev = { pos, d };
    }
  };
  checkSeq([1, 2, 3, 4], 'левая сторона');
  checkSeq([9, 8, 7, 6], 'правая сторона');
  return issues;
}

// --- Кнопка во вкладке «Сортамент» ---
function etalonsBtnHTML() {
  if (typeof uzkish !== 'function' || !uzkish()) return '';
  return `<button type="button" data-act="etalons" class="w-full py-3 px-4 rounded-2xl bg-slate-800 dark:bg-slate-700 text-white font-bold shadow-sm flex items-center justify-between gap-2 active:scale-[0.99] transition-all border border-slate-700 dark:border-slate-600">
    <span class="flex items-center gap-2.5 text-left min-w-0">
      <span class="w-9 h-9 rounded-xl bg-amber-400 text-slate-950 text-lg font-black flex items-center justify-center shrink-0">▲</span>
      <span class="min-w-0">
        <span class="block text-sm leading-tight font-extrabold">Эталоны УЗК (пирамиды)</span>
        <span class="block text-[11px] font-normal text-slate-300 leading-tight truncate">Поиск СОП по Ø×стенке, рискам и статусу</span>
      </span>
    </span>
    <span class="text-slate-300 text-lg font-bold shrink-0">›</span>
  </button>`;
}

// --- Кэш и загрузка ---
function etLoadCache() {
  try {
    const raw = JSON.parse(localStorage.getItem(ET_CACHE_KEY) || 'null');
    if (raw && Array.isArray(raw.racks) && Array.isArray(raw.items)) {
      etState.racks = raw.racks;
      etState.items = raw.items;
    }
  } catch (e) {}
}

function etSaveCache() {
  try {
    localStorage.setItem(ET_CACHE_KEY, JSON.stringify({
      racks: etState.racks,
      items: etState.items,
      ts: Date.now()
    }));
  } catch (e) {}
}

async function etFetch(silent) {
  if (!db) return;
  if (!silent) { etState.loading = true; etRenderBody(); }
  try {
    const [rRes, eRes] = await Promise.all([
      db.from('etalon_racks').select('*').order('num', { ascending: true }).order('name', { ascending: true }),
      db.from('etalons').select('*').order('diameter', { ascending: true }).order('wall', { ascending: true }).order('sop_number', { ascending: true })
    ]);
    if (rRes.error) throw rRes.error;
    if (eRes.error) throw eRes.error;
    etState.racks = rRes.data || [];
    etState.items = eRes.data || [];
    etSaveCache();
  } catch (err) {
    if (!silent) toast('Ошибка загрузки эталонов: ' + (err && err.message ? err.message : err));
  } finally {
    etState.loading = false;
    if (etState.open) { etRenderControls(); etRenderBody(); }
  }
}

function etSubRT() {
  etUnsubRT();
  if (!db) return;
  try {
    etState.ch = db.channel('etalons_ch')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'etalon_racks' }, () => etFetch(true))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'etalons' }, () => etFetch(true))
      .subscribe();
  } catch (e) {}
}

function etUnsubRT() {
  if (etState.ch && db) {
    try { db.removeChannel(etState.ch); } catch (e) {}
  }
  etState.ch = null;
}

// --- Оверлей ---
function etEnsureOverlay() {
  let ov = $('etalons-ov');
  if (ov) return ov;
  ov = document.createElement('div');
  ov.id = 'etalons-ov';
  ov.className = 'hidden fixed inset-0 z-[45] bg-gray-100 dark:bg-slate-900 text-slate-900 dark:text-slate-100 flex flex-col';
  ov.innerHTML = `
    <header class="bg-slate-800 text-white px-2.5 py-2.5 flex items-center gap-2 shadow-md shrink-0" style="padding-top:max(0.625rem, env(safe-area-inset-top))">
      <button type="button" data-et="close" class="w-9 h-9 rounded-xl bg-slate-700 active:bg-slate-600 text-lg font-bold flex items-center justify-center shrink-0" aria-label="Закрыть">←</button>
      <div class="flex-1 min-w-0">
        <div class="font-bold text-base leading-tight truncate flex items-center gap-1.5">
          <span>▲ Эталоны УЗК</span>
          <span id="et-count" class="text-[11px] px-1.5 py-0.5 rounded-full bg-slate-700 text-slate-200 font-semibold"></span>
        </div>
      </div>
      <button type="button" data-et="add" class="px-2.5 py-1.5 rounded-xl bg-emerald-700 active:bg-emerald-600 text-xs font-bold whitespace-nowrap shrink-0">+ СОП</button>
      <button type="button" data-et="racks" class="w-9 h-9 rounded-xl bg-slate-700 active:bg-slate-600 text-base flex items-center justify-center shrink-0" title="Пирамиды" aria-label="Пирамиды">⚙</button>
    </header>
    <div id="et-controls" class="bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 px-2.5 py-2 space-y-2 shrink-0">
      <div class="max-w-md mx-auto space-y-2">
        <div class="relative flex items-center">
          <span class="absolute left-3 text-slate-400 text-sm pointer-events-none">🔍</span>
          <input id="et-q" type="text" inputmode="search" autocapitalize="characters" autocomplete="off"
            placeholder="СОП (1786), Ø×стенка (177,8), сталь, риски..."
            class="w-full pl-9 pr-9 py-2 rounded-xl border-2 border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white text-sm font-num focus:outline-none focus:border-blue-500">
          <button type="button" id="et-clear" data-et="clearq" class="hidden absolute right-2 w-7 h-7 rounded-lg bg-slate-200 dark:bg-slate-700 text-xs font-bold text-slate-600 dark:text-slate-200">✕</button>
        </div>
        <div id="et-shift-chips" class="flex gap-1 overflow-x-auto pb-0.5 empty:hidden"></div>
        <div class="flex items-center gap-1.5">
          <div id="et-st-chips" class="flex-1 flex gap-1 overflow-x-auto text-[11px] font-semibold"></div>
          <div class="flex bg-slate-200 dark:bg-slate-700 p-0.5 rounded-lg text-[11px] font-bold shrink-0">
            <button type="button" data-et="view" data-v="pyr" id="et-v-pyr" class="px-2 py-1 rounded-md">▲</button>
            <button type="button" data-et="view" data-v="list" id="et-v-list" class="px-2 py-1 rounded-md">☰</button>
          </div>
        </div>
      </div>
    </div>
    <div id="et-body" class="flex-1 overflow-y-auto px-2 py-2.5" style="padding-bottom:max(1.25rem, env(safe-area-inset-bottom))"></div>
  `;
  document.body.appendChild(ov);
  return ov;
}

async function openEtalons() {
  if (typeof uzkish !== 'function' || !uzkish()) return toast('Доступно только для УЗК и администратора');
  const ov = etEnsureOverlay();
  etLoadCache();
  etState.open = true;
  ov.classList.remove('hidden');
  document.body.classList.add('overflow-hidden');
  const qi = $('et-q');
  if (qi && qi.value !== etState.q) qi.value = etState.q;
  etRenderControls();
  etRenderBody();
  etSubRT();
  await etFetch(false);
}

function closeEtalons() {
  const ov = $('etalons-ov');
  if (ov) ov.classList.add('hidden');
  etState.open = false;
  document.body.classList.remove('overflow-hidden');
  etUnsubRT();
}

function etRenderControls() {
  const clr = $('et-clear');
  if (clr) clr.classList.toggle('hidden', !etState.q);

  const stBox = $('et-st-chips');
  if (stBox) {
    const sts = [
      ['all', 'Все'],
      ['ok', '🟢 На месте'],
      ['work', '🔵 В работе'],
      ['check', '🟠 Поверка'],
      ['none', '📦 Без места']
    ];
    stBox.innerHTML = sts.map(([k, lbl]) => {
      const on = etState.stFilter === k;
      return `<button type="button" data-et="stf" data-v="${k}" class="px-2 py-1 rounded-lg whitespace-nowrap transition-all ${on ? 'bg-blue-600 text-white shadow-sm' : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'}">${lbl}</button>`;
    }).join('');
  }

  const vp = $('et-v-pyr'), vl = $('et-v-list');
  if (vp && vl) {
    vp.className = `px-2.5 py-1 rounded-md ${etState.view === 'pyr' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'}`;
    vl.className = `px-2.5 py-1 rounded-md ${etState.view === 'list' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'}`;
  }

  // Быстрый подбор по текущему сортаменту смены
  const scBox = $('et-shift-chips');
  if (scBox) {
    const seen = new Set(), chips = [];
    if (typeof sorts !== 'undefined' && Array.isArray(sorts)) {
      sorts.forEach(s => {
        const d = etFmtNum(s.diameter), w = etFmtNum(s.wall);
        if (!d || !w) return;
        const key = `${d}x${w}`;
        if (seen.has(key)) return;
        seen.add(key);
        chips.push({ key, label: `${d}×${w}` });
      });
    }
    scBox.innerHTML = chips.length
      ? `<span class="text-[11px] text-slate-500 dark:text-slate-400 self-center pr-1 shrink-0">Смена:</span>` +
        chips.map(c => `<button type="button" data-et="quickq" data-q="${esc(c.key)}" class="px-2 py-0.5 rounded-full text-[11px] font-bold font-num whitespace-nowrap border ${etNorm(etState.q) === etNorm(c.key) ? 'bg-amber-400 border-amber-500 text-slate-950' : 'bg-slate-100 dark:bg-slate-700 border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200'}">${esc(c.label)}</button>`).join('')
      : '';
  }
}

// --- Рендер ячеек и пирамид ---
function etSlotCard(rack, pos, hasFlt) {
  const it = etAtSlot(rack.id, pos);
  if (!it) {
    return `<button type="button" data-et="slot-add" data-rk="${esc(rack.id)}" data-pos="${pos}"
      class="w-[44%] min-h-[56px] rounded-xl border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50/75 dark:bg-slate-900/50 px-2 py-1.5 flex items-center gap-2 text-left active:scale-[0.98] transition-all ${hasFlt ? 'opacity-30' : ''}">
      <span class="w-6 h-6 rounded-full border border-dashed border-slate-400 dark:border-slate-500 text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center justify-center shrink-0">${pos}</span>
      <span class="text-[11px] text-slate-400 dark:text-slate-500 leading-tight">пусто<br>+ сюда</span>
    </button>`;
  }
  const st = etStInfo(it.status);
  const hit = etMatches(it);
  const dimCls = hasFlt ? (hit ? 'ring-2 ring-amber-400 !border-amber-400 shadow-md z-10' : 'opacity-25') : '';
  const stTag = st.key === 'work'
    ? `<span class="px-1 rounded text-[10px] font-bold bg-sky-600 text-white leading-tight">в работе</span>`
    : st.key === 'check'
      ? `<span class="px-1 rounded text-[10px] font-bold bg-amber-500 text-slate-950 leading-tight">поверка</span>`
      : '';
  const nHtml = etNotchesHtml(it, true);
  return `<button type="button" data-et="open" data-id="${esc(it.id)}"
    class="relative w-[44%] min-h-[56px] rounded-xl border-2 px-1.5 py-1 flex items-center gap-1.5 text-left shadow-sm active:scale-[0.98] transition-all ${st.card} ${dimCls}">
    <span class="w-6 h-6 rounded-full text-xs font-black flex items-center justify-center shrink-0 ${st.circle}">${pos}</span>
    <span class="flex-1 min-w-0">
      <span class="block font-num font-black text-[12px] leading-tight text-slate-900 dark:text-white truncate">${esc(etFmtNum(it.diameter))}×${esc(etFmtNum(it.wall))}</span>
      <span class="block text-[11px] leading-tight text-slate-600 dark:text-slate-300 truncate"><b class="font-num">${esc(it.sop_number)}</b>${it.steel ? ' · ' + esc(it.steel) : ''}</span>
      ${(stTag || nHtml) ? `<span class="flex flex-wrap gap-0.5 mt-0.5">${stTag}${nHtml}</span>` : ''}
    </span>
  </button>`;
}

function etRenderRackCard(rack, hasFlt) {
  const cap = etRackCap(rack);
  const rackItems = etState.items.filter(x => x.rack_id != null && String(x.rack_id) === String(rack.id));
  const matchItems = hasFlt ? rackItems.filter(etMatches) : rackItems;
  const firstEmpty = (() => {
    for (let i = 1; i <= cap; i++) if (!etAtSlot(rack.id, i)) return i;
    return null;
  })();
  const slopeWarn = etSlopeIssues(rack);

  const pyrRows = ET_PYR_ROWS.map((slots, ri) => {
    const gap = ET_ROW_GAP[ri] || 'gap-[4%]';
    const cells = slots.map(pos => pos <= cap ? etSlotCard(rack, pos, hasFlt) : '').join('');
    return `<div class="relative z-10 flex items-stretch justify-center ${gap}">${cells}</div>`;
  }).join('');

  let extra = '';
  if (cap > 9) {
    const more = [];
    for (let pos = 10; pos <= cap; pos++) more.push(etSlotCard(rack, pos, hasFlt).replace('w-[44%]', 'w-full'));
    extra = `<div class="grid grid-cols-2 gap-1.5 mt-2 pt-2 border-t border-slate-200 dark:border-slate-700">${more.join('')}</div>`;
  }

  return `<section id="et-rack-${esc(rack.id)}" class="bg-white/90 dark:bg-slate-800/90 rounded-2xl p-2.5 border ${hasFlt && matchItems.length ? 'border-amber-400 shadow-md' : 'border-slate-200 dark:border-slate-700'} shadow-sm ${hasFlt && !matchItems.length ? 'opacity-60' : ''}">
    <div class="flex items-center justify-between gap-2 mb-1.5 px-0.5">
      <div class="font-bold text-sm text-slate-800 dark:text-slate-100 flex items-center gap-1.5 min-w-0">
        <span class="truncate">▲ ${esc(etRackTitle(rack))}</span>
        <span class="text-[11px] font-semibold px-1.5 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 shrink-0">${rackItems.length}/${cap}</span>
        ${hasFlt && matchItems.length ? `<span class="text-[11px] font-bold px-1.5 py-0.5 rounded-full bg-amber-300 text-slate-950 shrink-0">найдено ${matchItems.length}</span>` : ''}
      </div>
      ${firstEmpty ? `<button type="button" data-et="slot-add" data-rk="${esc(rack.id)}" data-pos="${firstEmpty}" class="text-[11px] font-bold px-2 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 whitespace-nowrap">+ место ${firstEmpty}</button>` : ''}
    </div>
    ${rack.note ? `<div class="text-[11px] text-slate-500 dark:text-slate-400 mb-1.5 px-0.5 truncate">📍 ${esc(rack.note)}</div>` : ''}
    <div class="relative space-y-1.5 py-1">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" class="pointer-events-none absolute inset-0 w-full h-full text-slate-300 dark:text-slate-600">
        <line x1="50" y1="6" x2="22" y2="96" stroke="currentColor" stroke-width="2.5" vector-effect="non-scaling-stroke"/>
        <line x1="50" y1="6" x2="78" y2="96" stroke="currentColor" stroke-width="2.5" vector-effect="non-scaling-stroke"/>
        <line x1="43" y1="29" x2="57" y2="29" stroke="currentColor" stroke-width="1.8" vector-effect="non-scaling-stroke"/>
        <line x1="36" y1="49" x2="64" y2="49" stroke="currentColor" stroke-width="1.8" vector-effect="non-scaling-stroke"/>
        <line x1="30" y1="69" x2="70" y2="69" stroke="currentColor" stroke-width="1.8" vector-effect="non-scaling-stroke"/>
        <line x1="23" y1="90" x2="77" y2="90" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"/>
      </svg>
      ${pyrRows}
    </div>
    ${extra}
    ${slopeWarn.length ? `<div class="mt-1.5 px-2 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-400/60 text-[10px] text-amber-800 dark:text-amber-200 leading-snug">⚠️ Порядок Ø: ${esc(slopeWarn.join('; '))}</div>` : ''}
    <div class="text-[10px] text-center text-slate-400 dark:text-slate-500 mt-1">снизу больше Ø · выше меньше Ø · сверху (5) — любая</div>
  </section>`;
}

function etRenderListRow(it) {
  const st = etStInfo(it.status);
  const rk = etRackById(it.rack_id);
  const loc = rk ? `▲ ${etRackTitle(rk)} · место ${it.slot}` : '📦 Без места';
  return `<button type="button" data-et="open" data-id="${esc(it.id)}" class="w-full rounded-2xl border-2 p-2.5 text-left shadow-sm active:scale-[0.99] transition-all ${st.card}">
    <div class="flex items-center justify-between gap-2">
      <div class="font-num font-black text-base text-slate-900 dark:text-white leading-tight">${esc(etFmtNum(it.diameter))} × ${esc(etFmtNum(it.wall))}${it.steel ? ` <span class="text-xs font-bold text-slate-600 dark:text-slate-300">${esc(it.steel)}</span>` : ''}</div>
      <span class="px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${st.badge}">${st.icon} ${st.short}</span>
    </div>
    <div class="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1 text-xs text-slate-600 dark:text-slate-300">
      <span class="font-num font-bold text-slate-800 dark:text-slate-100">СОП ${esc(it.sop_number)}</span>
      <span>${esc(loc)}</span>
      ${etNotchesHtml(it, true)}
    </div>
    ${(it.notches_desc || it.note) ? `<div class="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">${esc([it.notches_desc, it.note].filter(Boolean).join(' · '))}</div>` : ''}
  </button>`;
}

function etRenderBody() {
  const body = $('et-body'), cnt = $('et-count');
  if (!body) return;
  const hasFlt = etHasFilter();
  const matched = etState.items.filter(etMatches);
  if (cnt) cnt.textContent = hasFlt ? `${matched.length} / ${etState.items.length}` : `${etState.items.length} шт.`;

  if (etState.loading && !etState.items.length && !etState.racks.length) {
    body.innerHTML = `<div class="text-center text-sm text-slate-500 py-10">Загрузка эталонов…</div>`;
    return;
  }

  const racks = etSortedRacks();
  if (!racks.length && !etState.items.length) {
    body.innerHTML = `<div class="max-w-md mx-auto bg-white dark:bg-slate-800 rounded-2xl p-5 text-center space-y-2 border border-slate-200 dark:border-slate-700">
      <div class="text-3xl">▲</div>
      <div class="font-bold">Пирамид пока нет</div>
      <p class="text-xs text-slate-500 dark:text-slate-400">Добавьте пирамиду через ⚙ или загрузите начальные данные SQL-скриптом из архива.</p>
      <button type="button" data-et="racks" class="mt-2 px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-bold">⚙ Настроить пирамиды</button>
    </div>`;
    return;
  }

  if (etState.view === 'list') {
    const sorted = [...matched].sort((a, b) =>
      ((Number(a.diameter) || 0) - (Number(b.diameter) || 0)) ||
      ((Number(a.wall) || 0) - (Number(b.wall) || 0)) ||
      String(a.sop_number || '').localeCompare(String(b.sop_number || ''), 'ru')
    );
    body.innerHTML = `<div class="max-w-md mx-auto space-y-1.5">${sorted.length ? sorted.map(etRenderListRow).join('') : '<p class="text-center text-sm text-slate-400 py-10">Ничего не найдено</p>'}</div>`;
    return;
  }

  // Режим Пирамиды
  let jumpBar = '';
  if (hasFlt) {
    const hits = racks.map(r => ({ r, n: etState.items.filter(x => x.rack_id != null && String(x.rack_id) === String(r.id) && etMatches(x)).length })).filter(x => x.n > 0);
    const unHits = etState.items.filter(x => x.rack_id == null && etMatches(x)).length;
    jumpBar = `<div class="flex flex-wrap gap-1.5 items-center bg-amber-50 dark:bg-amber-950/40 border border-amber-400/70 rounded-xl p-2 text-xs">
      ${(hits.length || unHits)
        ? `<span class="font-bold text-amber-800 dark:text-amber-200">Совпадения:</span>` +
          hits.map(h => `<button type="button" data-et="jump" data-rk="${esc(h.r.id)}" class="px-2 py-0.5 rounded-lg bg-amber-400 text-slate-950 font-bold">${esc(etRackTitle(h.r).replace('Пирамида ', 'П'))} (${h.n})</button>`).join('') +
          (unHits ? `<button type="button" data-et="jump" data-rk="none" class="px-2 py-0.5 rounded-lg bg-slate-700 text-white font-bold">Без места (${unHits})</button>` : '')
        : `<span class="font-semibold text-amber-800 dark:text-amber-200">Совпадений нет. Попробуйте сократить запрос или сбросить фильтр.</span>`}
    </div>`;
  }

  const unassigned = etState.items.filter(x => x.rack_id == null);
  const unBox = unassigned.length
    ? `<section id="et-rack-none" class="bg-white/90 dark:bg-slate-800/90 rounded-2xl p-2.5 border border-slate-200 dark:border-slate-700 shadow-sm space-y-1.5">
        <div class="font-bold text-sm text-slate-700 dark:text-slate-200 flex items-center gap-1.5">📦 Без места <span class="text-[11px] font-semibold px-1.5 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700">${unassigned.length}</span></div>
        <div class="space-y-1.5">${unassigned.map(it => {
          const dim = hasFlt && !etMatches(it) ? 'opacity-30' : '';
          return `<div class="${dim}">${etRenderListRow(it)}</div>`;
        }).join('')}</div>
      </section>`
    : '';

  body.innerHTML = `<div class="max-w-md mx-auto space-y-2.5">${jumpBar}${racks.map(r => etRenderRackCard(r, hasFlt)).join('')}${unBox}</div>`;
}

// --- Карточка СОП (просмотр и быстрая смена статуса) ---
function etOpenItem(id) {
  const it = etItemById(id);
  if (!it) return;
  const st = etStInfo(it.status);
  const rk = etRackById(it.rack_id);
  const loc = rk ? `▲ ${etRackTitle(rk)} · место ${it.slot}` : '📦 Без места';
  const nHtml = etNotchesHtml(it, false);
  const stBtns = ['ok', 'work', 'check'].map(k => {
    const s = ET_STATUSES[k];
    const on = st.key === k;
    return `<button type="button" data-et="setst" data-id="${esc(it.id)}" data-st="${k}" class="py-2 px-1 rounded-xl text-xs font-bold border-2 transition-all ${on ? s.card + ' ring-2 ring-blue-500/40' : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'}">${s.icon} ${s.short}</button>`;
  }).join('');

  modal(`<div class="space-y-3">
    <div class="flex items-start justify-between gap-2">
      <div>
        <div class="text-xs font-semibold text-slate-500 dark:text-slate-400">СОП ${esc(it.sop_number)}</div>
        <div class="font-num font-black text-2xl leading-tight">${esc(etFmtNum(it.diameter))} × ${esc(etFmtNum(it.wall))} мм</div>
        ${it.steel ? `<div class="text-sm font-bold text-slate-600 dark:text-slate-300">Сталь: ${esc(it.steel)}</div>` : ''}
      </div>
      <span class="px-2.5 py-1 rounded-full text-xs font-bold shrink-0 ${st.badge}">${st.icon} ${st.label}</span>
    </div>
    <div class="rounded-xl bg-slate-100 dark:bg-slate-800 px-3 py-2 text-sm flex items-center justify-between gap-2">
      <span class="font-semibold">${esc(loc)}</span>
      <button type="button" data-et="move" data-id="${esc(it.id)}" class="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-xs font-bold">⇄ Переставить</button>
    </div>
    ${(nHtml || it.notches_desc) ? `<div class="space-y-1">
      <div class="text-xs font-bold text-slate-500 dark:text-slate-400">Риски / искусственные дефекты</div>
      ${nHtml ? `<div class="flex flex-wrap gap-1">${nHtml}</div>` : ''}
      ${it.notches_desc ? `<div class="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap">${esc(it.notches_desc)}</div>` : ''}
    </div>` : ''}
    ${it.note ? `<div class="rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300/70 px-3 py-2 text-xs text-slate-800 dark:text-slate-200"><b>Заметка:</b> ${esc(it.note)}</div>` : ''}
    <div>
      <div class="text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">Быстро сменить статус:</div>
      <div class="grid grid-cols-3 gap-1.5">${stBtns}</div>
    </div>
    ${it.updated_by || it.updated_at ? `<div class="text-[11px] text-slate-400 text-center">Обновлено: ${esc(it.updated_by || '—')}${it.updated_at ? ' · ' + esc(hhmm(it.updated_at)) : ''}</div>` : ''}
    <div class="grid grid-cols-2 gap-2">
      <button type="button" data-et="edit" data-id="${esc(it.id)}" class="py-2.5 rounded-xl bg-blue-600 text-white font-bold text-sm">✏️ Изменить</button>
      <button type="button" data-et="del" data-id="${esc(it.id)}" class="py-2.5 rounded-xl bg-red-100 text-red-700 font-bold text-sm">🗑 Удалить</button>
    </div>
    ${mb('close', 'Закрыть', 'text-gray-500 !py-2 !text-base')}
  </div>`);
}

// --- Пустое место: создать новый СОП или поставить существующий без места ---
function etSlotAddChooser(rackId, pos) {
  const rk = etRackById(rackId);
  const unassigned = etState.items.filter(x => x.rack_id == null);
  if (!unassigned.length) return etFormModal(null, rackId, pos);
  modal(`<div class="space-y-2.5">
    <h3 class="font-bold text-center text-base">▲ ${esc(etRackTitle(rk))} · место ${pos}</h3>
    <button type="button" data-et="add-at" data-rk="${esc(rackId)}" data-pos="${pos}" class="w-full py-3 rounded-xl bg-emerald-700 text-white font-bold">+ Добавить новый СОП сюда</button>
    <div class="text-xs font-bold text-slate-500 dark:text-slate-400 pt-1">Или поставить эталон без места:</div>
    <div class="space-y-1.5 max-h-56 overflow-y-auto">${unassigned.map(u => `
      <button type="button" data-et="place-here" data-id="${esc(u.id)}" data-rk="${esc(rackId)}" data-pos="${pos}" class="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-left text-sm">
        <div class="font-num font-black">${esc(etFmtNum(u.diameter))} × ${esc(etFmtNum(u.wall))}${u.steel ? ' · ' + esc(u.steel) : ''}</div>
        <div class="text-xs text-slate-500 dark:text-slate-400 font-num">СОП ${esc(u.sop_number)}</div>
      </button>`).join('')}</div>
    ${mb('close', 'Отмена', 'text-gray-500 !py-2 !text-base')}
  </div>`);
}

// --- Форма добавления / редактирования СОП ---
function etFormModal(id, presetRackId, presetPos) {
  const it = id ? etItemById(id) : null;
  const racks = etSortedRacks();
  const defRk = it ? (it.rack_id ?? '') : (presetRackId ?? '');
  const defPos = it ? (it.slot ?? '') : (presetPos ?? '');
  const defSt = it ? etNormStatus(it.status) : 'ok';
  const defPcts = it ? etNormNotches(it.notch_pcts) : [];
  const pctStr = defPcts.join(', ');

  const rkOpts = `<option value="">📦 Без места (склад)</option>` +
    racks.map(r => `<option value="${esc(r.id)}" ${String(r.id) === String(defRk) ? 'selected' : ''}>${esc(etRackTitle(r))} (${etRackCap(r)} мест)</option>`).join('');

  modal(`<div class="space-y-2.5">
    <h3 class="font-bold text-center text-lg">${it ? 'Редактировать СОП' : 'Новый эталон (СОП)'}</h3>
    <div class="grid grid-cols-2 gap-2">
      <div>
        <label class="text-[11px] font-bold text-slate-500 dark:text-slate-400">Номер СОП *</label>
        <input id="ef-sop" value="${esc(it ? it.sop_number : '')}" placeholder="4-1786" class="w-full border-2 p-2.5 rounded-xl font-num text-sm">
      </div>
      <div>
        <label class="text-[11px] font-bold text-slate-500 dark:text-slate-400">Группа / марка стали</label>
        <input id="ef-steel" value="${esc(it ? (it.steel || '') : '')}" placeholder="N80Q, P110" class="w-full border-2 p-2.5 rounded-xl font-num text-sm">
      </div>
    </div>
    <div class="grid grid-cols-2 gap-2">
      <div>
        <label class="text-[11px] font-bold text-slate-500 dark:text-slate-400">Диаметр, мм *</label>
        <input id="ef-d" inputmode="decimal" value="${esc(it ? etFmtNum(it.diameter) : '')}" placeholder="177.8" class="w-full border-2 p-2.5 rounded-xl font-num text-sm">
      </div>
      <div>
        <label class="text-[11px] font-bold text-slate-500 dark:text-slate-400">Толщина стенки, мм *</label>
        <input id="ef-w" inputmode="decimal" value="${esc(it ? etFmtNum(it.wall) : '')}" placeholder="9.19" class="w-full border-2 p-2.5 rounded-xl font-num text-sm">
      </div>
    </div>
    <div class="grid grid-cols-3 gap-2">
      <div class="col-span-2">
        <label class="text-[11px] font-bold text-slate-500 dark:text-slate-400">Пирамида</label>
        <select id="ef-rk" class="w-full border-2 p-2.5 rounded-xl text-sm">${rkOpts}</select>
      </div>
      <div>
        <label class="text-[11px] font-bold text-slate-500 dark:text-slate-400">Место (1–9)</label>
        <input id="ef-pos" type="number" inputmode="numeric" min="1" max="50" value="${esc(defPos)}" placeholder="—" class="w-full border-2 p-2.5 rounded-xl font-num text-sm">
      </div>
    </div>
    <div>
      <label class="text-[11px] font-bold text-slate-500 dark:text-slate-400">Статус</label>
      <div class="grid grid-cols-3 gap-1.5 mt-0.5">${['ok', 'work', 'check'].map(k => {
        const s = ET_STATUSES[k];
        return `<button type="button" data-et="f-st" data-st="${k}" class="py-2 rounded-xl text-xs font-bold border-2 ${defSt === k ? s.card + ' ring-2 ring-blue-500/40' : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700'}">${s.icon} ${s.short}</button>`;
      }).join('')}</div>
      <input type="hidden" id="ef-st" value="${defSt}">
    </div>
    <div>
      <label class="text-[11px] font-bold text-slate-500 dark:text-slate-400">Риски (% глубины) — через запятую</label>
      <input id="ef-pcts" value="${esc(pctStr)}" placeholder="5, 10, 12.5" class="w-full border-2 p-2 rounded-xl font-num text-sm">
      <div class="flex flex-wrap gap-1 mt-1">${ET_QUICK_NOTCHES.map(p => `<button type="button" data-et="notch-chip" data-p="${p}" class="px-2 py-0.5 rounded-lg text-[11px] font-bold font-num ${defPcts.includes(p) ? 'bg-blue-600 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'}">${p}%</button>`).join('')}</div>
    </div>
    <div>
      <label class="text-[11px] font-bold text-slate-500 dark:text-slate-400">Описание рисок (прод./попер., вн./нар., длина)</label>
      <textarea id="ef-ndesc" rows="2" placeholder="Напр.: 2 прод. нар/вн по 25 мм, 1 попер." class="w-full border-2 p-2 rounded-xl text-sm">${esc(it ? (it.notches_desc || '') : '')}</textarea>
    </div>
    <div>
      <label class="text-[11px] font-bold text-slate-500 dark:text-slate-400">Заметка</label>
      <input id="ef-note" value="${esc(it ? (it.note || '') : '')}" placeholder="Поверка, особенности, на КНК..." class="w-full border-2 p-2 rounded-xl text-sm">
    </div>
    <button type="button" data-et="save" data-id="${esc(it ? it.id : '')}" class="w-full py-3 rounded-xl bg-blue-600 text-white font-bold text-base">💾 Сохранить</button>
    ${mb('close', 'Отмена', 'text-gray-500 !py-2 !text-base')}
  </div>`);
}

async function etSaveForm(id) {
  const sop = ($('ef-sop') ? $('ef-sop').value : '').trim();
  const dRaw = ($('ef-d') ? $('ef-d').value : '').trim().replace(',', '.');
  const wRaw = ($('ef-w') ? $('ef-w').value : '').trim().replace(',', '.');
  const steel = ($('ef-steel') ? $('ef-steel').value : '').trim() || null;
  const rkRaw = $('ef-rk') ? $('ef-rk').value : '';
  const posRaw = ($('ef-pos') ? $('ef-pos').value : '').trim();
  const status = etNormStatus($('ef-st') ? $('ef-st').value : 'ok');
  const notch_pcts = etParseNotchesInput($('ef-pcts') ? $('ef-pcts').value : '');
  const notches_desc = ($('ef-ndesc') ? $('ef-ndesc').value : '').trim() || null;
  const note = ($('ef-note') ? $('ef-note').value : '').trim() || null;

  const diameter = Number(dRaw), wall = Number(wRaw);
  if (!sop) return toast('Укажите номер СОП');
  if (!dRaw || !Number.isFinite(diameter) || diameter <= 0) return toast('Укажите корректный диаметр');
  if (!wRaw || !Number.isFinite(wall) || wall <= 0) return toast('Укажите корректную толщину стенки');

  let rack_id = etDbId(rkRaw);
  let slot = null;
  if (rack_id != null) {
    const rk = etRackById(rack_id);
    slot = parseInt(posRaw, 10);
    if (!slot || slot < 1) return toast('Укажите номер места на пирамиде (1–' + (rk ? etRackCap(rk) : 9) + ')');
    const busy = etAtSlot(rack_id, slot);
    if (busy && String(busy.id) !== String(id || '')) {
      return toast(`Место ${slot} уже занято (СОП ${busy.sop_number}). Сначала освободите или используйте «Переставить».`);
    }
  }

  const payload = {
    sop_number: sop,
    diameter,
    wall,
    steel,
    notch_pcts,
    notches_desc,
    status,
    rack_id,
    slot,
    note,
    updated_by: etAuthor(),
    updated_at: new Date().toISOString()
  };

  try {
    let res;
    if (id) {
      res = await db.from('etalons').update(payload).eq('id', id);
    } else {
      res = await db.from('etalons').insert(payload);
    }
    if (res.error) throw res.error;
    closeM();
    buzz(25);
    toast(id ? 'Эталон обновлён' : 'Эталон добавлен');
    await etFetch(true);
  } catch (err) {
    toast('Ошибка сохранения: ' + (err && err.message ? err.message : err));
  }
}

// --- Перестановка / обмен мест (через RPC move_etalon_slot) ---
function etMoveModal(id) {
  const it = etItemById(id);
  if (!it) return;
  const racks = etSortedRacks();
  const curRk = etRackById(it.rack_id);
  const rkOpts = racks.map(r => `<option value="${esc(r.id)}" ${curRk && String(curRk.id) === String(r.id) ? 'selected' : ''}>${esc(etRackTitle(r))}</option>`).join('');
  const firstRk = curRk || racks[0] || null;

  modal(`<div class="space-y-3">
    <h3 class="font-bold text-center text-base">⇄ Переставить СОП ${esc(it.sop_number)}</h3>
    <div class="text-xs text-center text-slate-500 dark:text-slate-400">
      Сейчас: ${curRk ? `▲ ${esc(etRackTitle(curRk))} · место ${it.slot}` : '📦 Без места'}
    </div>
    ${racks.length ? `
      <div class="space-y-2">
        <select id="em-rk" class="w-full border-2 p-2.5 rounded-xl text-sm">${rkOpts}</select>
        <div id="em-slots" class="grid grid-cols-3 gap-1.5"></div>
        <label class="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 px-1">
          <input type="checkbox" id="em-swap" checked class="w-5 h-5">
          Если место занято — поменять эталоны местами
        </label>
      </div>
    ` : '<p class="text-xs text-center text-slate-500">Нет доступных пирамид</p>'}
    <button type="button" data-et="move-go" data-id="${esc(it.id)}" data-clear="1" class="w-full py-2.5 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold text-sm">📦 Снять с пирамиды (Без места)</button>
    ${mb('close', 'Отмена', 'text-gray-500 !py-2 !text-base')}
  </div>`);

  if (firstRk) etRenderMoveSlots(it.id, firstRk.id);
}

function etRenderMoveSlots(itemId, rackId) {
  const box = $('em-slots');
  const rk = etRackById(rackId);
  if (!box || !rk) return;
  const cap = etRackCap(rk);
  const cells = [];
  for (let pos = 1; pos <= cap; pos++) {
    const occ = etAtSlot(rk.id, pos);
    const isSelf = occ && String(occ.id) === String(itemId);
    const cls = isSelf
      ? 'bg-blue-600 text-white border-blue-600'
      : occ
        ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-400 text-slate-800 dark:text-slate-100'
        : 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-400 text-emerald-900 dark:text-emerald-200';
    const sub = isSelf ? 'текущее' : occ ? esc(occ.sop_number) : 'свободно';
    cells.push(`<button type="button" ${isSelf ? 'disabled' : `data-et="move-go" data-id="${esc(itemId)}" data-rk="${esc(rk.id)}" data-pos="${pos}"`}
      class="py-2 px-1 rounded-xl border-2 text-center ${cls} ${isSelf ? 'opacity-75' : 'active:scale-95 transition-all'}">
      <div class="font-black text-sm leading-none">${pos}</div>
      <div class="text-[10px] font-num truncate mt-0.5">${sub}</div>
    </button>`);
  }
  box.innerHTML = cells.join('');
}

async function etDoMove(id, rackId, slot, swap) {
  const pRack = etDbId(rackId);
  const pSlot = pRack != null ? Number(slot) : null;
  try {
    const { error } = await db.rpc('move_etalon_slot', {
      p_id: etDbId(id),
      p_rack_id: pRack,
      p_slot: pSlot,
      p_swap: !!swap,
      p_by: etAuthor()
    });
    if (error) throw error;
    closeM();
    buzz(25);
    toast(pRack != null ? `Переставлено на место ${pSlot}` : 'Снято с пирамиды');
    await etFetch(true);
  } catch (err) {
    toast('Ошибка перемещения: ' + (err && err.message ? err.message : err));
  }
}

// --- Управление пирамидами ---
function etRacksModal() {
  const racks = etSortedRacks();
  const rows = racks.map(r => {
    const cnt = etState.items.filter(x => x.rack_id != null && String(x.rack_id) === String(r.id)).length;
    return `<div class="rounded-xl border border-slate-200 dark:border-slate-700 p-2.5 space-y-1.5 bg-slate-50/70 dark:bg-slate-800/60">
      <div class="flex items-center justify-between gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
        <span>№${esc(r.num)} · мест: ${etRackCap(r)} · занято: ${cnt}</span>
        <button type="button" data-et="rk-del" data-id="${esc(r.id)}" class="px-2 py-0.5 rounded-lg bg-red-100 text-red-700 text-xs font-bold">🗑</button>
      </div>
      <div class="flex gap-1.5">
        <input id="rk-nm-${esc(r.id)}" value="${esc(r.name || '')}" placeholder="Название" class="flex-1 border-2 p-1.5 rounded-lg text-sm">
        <button type="button" data-et="rk-save" data-id="${esc(r.id)}" class="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold">OK</button>
      </div>
      <input id="rk-nt-${esc(r.id)}" value="${esc(r.note || '')}" placeholder="Где стоит (участок, линия...)" class="w-full border p-1.5 rounded-lg text-xs">
    </div>`;
  }).join('');

  modal(`<div class="space-y-3">
    <h3 class="font-bold text-center text-lg">⚙ Пирамиды</h3>
    <div class="space-y-2 max-h-[50vh] overflow-y-auto">${rows || '<p class="text-xs text-center text-slate-500">Пока нет пирамид</p>'}</div>
    <div class="border-t border-slate-200 dark:border-slate-700 pt-2 space-y-1.5">
      <div class="text-xs font-bold text-slate-500 dark:text-slate-400">Добавить новую пирамиду (9 мест)</div>
      <input id="rk-new-nm" placeholder="Напр.: Пирамида №8" class="w-full border-2 p-2 rounded-xl text-sm">
      <input id="rk-new-nt" placeholder="Заметка / расположение (необязательно)" class="w-full border p-2 rounded-xl text-xs">
      <button type="button" data-et="rk-add" class="w-full py-2.5 rounded-xl bg-emerald-700 text-white font-bold text-sm">+ Добавить пирамиду</button>
    </div>
    ${mb('close', 'Готово', 'text-gray-500 !py-2 !text-base')}
  </div>`);
}

// --- Обработчики событий ---
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-et]');
  if (!b) return;
  const act = b.dataset.et;
  switch (act) {
    case 'close': return closeEtalons();
    case 'clearq': {
      etState.q = '';
      if ($('et-q')) $('et-q').value = '';
      etRenderControls(); etRenderBody();
      return;
    }
    case 'quickq': {
      const qv = b.dataset.q || '';
      etState.q = etNorm(etState.q) === etNorm(qv) ? '' : qv;
      if ($('et-q')) $('et-q').value = etState.q;
      etRenderControls(); etRenderBody();
      return;
    }
    case 'stf': {
      etState.stFilter = b.dataset.v || 'all';
      etRenderControls(); etRenderBody();
      return;
    }
    case 'view': {
      etState.view = b.dataset.v === 'list' ? 'list' : 'pyr';
      localStorage.setItem('et_view', etState.view);
      etRenderControls(); etRenderBody();
      return;
    }
    case 'jump': {
      const el = $('et-rack-' + b.dataset.rk);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    case 'add': return etFormModal(null, null, null);
    case 'add-at': return etFormModal(null, b.dataset.rk, Number(b.dataset.pos));
    case 'slot-add': return etSlotAddChooser(b.dataset.rk, Number(b.dataset.pos));
    case 'place-here': return etDoMove(b.dataset.id, b.dataset.rk, Number(b.dataset.pos), false);
    case 'open': return etOpenItem(b.dataset.id);
    case 'edit': return etFormModal(b.dataset.id, null, null);
    case 'move': return etMoveModal(b.dataset.id);
    case 'move-go': {
      if (b.dataset.clear === '1') return etDoMove(b.dataset.id, null, null, false);
      const swap = $('em-swap') ? $('em-swap').checked : true;
      return etDoMove(b.dataset.id, b.dataset.rk, Number(b.dataset.pos), swap);
    }
    case 'setst': {
      const id = b.dataset.id, stVal = etNormStatus(b.dataset.st);
      try {
        const { error } = await db.from('etalons').update({
          status: stVal, updated_by: etAuthor(), updated_at: new Date().toISOString()
        }).eq('id', id);
        if (error) throw error;
        const locIt = etItemById(id);
        if (locIt) { locIt.status = stVal; locIt.updated_by = etAuthor(); locIt.updated_at = new Date().toISOString(); }
        buzz(20);
        toast('Статус: ' + ET_STATUSES[stVal].label);
        etOpenItem(id);
        etRenderBody();
        await etFetch(true);
      } catch (err) {
        toast('Ошибка статуса: ' + (err && err.message ? err.message : err));
      }
      return;
    }
    case 'f-st': {
      const stVal = etNormStatus(b.dataset.st);
      if ($('ef-st')) $('ef-st').value = stVal;
      document.querySelectorAll('[data-et="f-st"]').forEach(btn => {
        const k = etNormStatus(btn.dataset.st);
        const s = ET_STATUSES[k];
        btn.className = `py-2 rounded-xl text-xs font-bold border-2 ${k === stVal ? s.card + ' ring-2 ring-blue-500/40' : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700'}`;
      });
      return;
    }
    case 'notch-chip': {
      const p = b.dataset.p;
      const inpEl = $('ef-pcts');
      if (!inpEl) return;
      const cur = etParseNotchesInput(inpEl.value);
      const idx = cur.indexOf(p);
      if (idx >= 0) cur.splice(idx, 1); else cur.push(p);
      const next = etParseNotchesInput(cur.join(','));
      inpEl.value = next.join(', ');
      b.className = `px-2 py-0.5 rounded-lg text-[11px] font-bold font-num ${idx < 0 ? 'bg-blue-600 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'}`;
      return;
    }
    case 'save': return etSaveForm(b.dataset.id || null);
    case 'del': {
      const it = etItemById(b.dataset.id);
      if (!it) return;
      if (!confirm(`Удалить СОП ${it.sop_number} (${etFmtNum(it.diameter)}×${etFmtNum(it.wall)})?`)) return;
      try {
        const { error } = await db.from('etalons').delete().eq('id', it.id);
        if (error) throw error;
        closeM();
        toast('Удалено: СОП ' + it.sop_number);
        await etFetch(true);
      } catch (err) {
        toast('Ошибка удаления: ' + (err && err.message ? err.message : err));
      }
      return;
    }
    case 'racks': return etRacksModal();
    case 'rk-save': {
      const id = b.dataset.id;
      const nm = ($('rk-nm-' + id) ? $('rk-nm-' + id).value : '').trim();
      const nt = ($('rk-nt-' + id) ? $('rk-nt-' + id).value : '').trim() || null;
      if (!nm) return toast('Название не может быть пустым');
      try {
        const { error } = await db.from('etalon_racks').update({ name: nm, note: nt }).eq('id', id);
        if (error) throw error;
        toast('Сохранено');
        await etFetch(true);
        etRacksModal();
      } catch (err) {
        toast('Ошибка: ' + (err && err.message ? err.message : err));
      }
      return;
    }
    case 'rk-add': {
      const nextNum = etState.racks.reduce((m, r) => Math.max(m, Number(r.num) || 0), 0) + 1;
      const nm = ($('rk-new-nm') ? $('rk-new-nm').value : '').trim() || ('Пирамида №' + nextNum);
      const nt = ($('rk-new-nt') ? $('rk-new-nt').value : '').trim() || null;
      try {
        const { error } = await db.from('etalon_racks').insert({ num: nextNum, name: nm, slots: 9, layout: 'pyr_9', note: nt });
        if (error) throw error;
        toast('Добавлена: ' + nm);
        await etFetch(true);
        etRacksModal();
      } catch (err) {
        toast('Ошибка: ' + (err && err.message ? err.message : err));
      }
      return;
    }
    case 'rk-del': {
      const id = b.dataset.id;
      const rk = etRackById(id);
      if (!rk) return;
      const inside = etState.items.filter(x => x.rack_id != null && String(x.rack_id) === String(id)).length;
      const msg = inside
        ? `Удалить «${etRackTitle(rk)}»? ${inside} этал. перейдут в «Без места».`
        : `Удалить пустую «${etRackTitle(rk)}»?`;
      if (!confirm(msg)) return;
      try {
        if (inside) {
          const u = await db.from('etalons').update({ rack_id: null, slot: null }).eq('rack_id', id);
          if (u.error) throw u.error;
        }
        const { error } = await db.from('etalon_racks').delete().eq('id', id);
        if (error) throw error;
        toast('Пирамида удалена');
        await etFetch(true);
        etRacksModal();
      } catch (err) {
        toast('Ошибка удаления: ' + (err && err.message ? err.message : err));
      }
      return;
    }
  }
});

document.addEventListener('input', e => {
  if (e.target && e.target.id === 'et-q') {
    etState.q = e.target.value;
    etRenderControls();
    etRenderBody();
  }
});

document.addEventListener('change', e => {
  if (e.target && e.target.id === 'em-rk') {
    const goBtn = document.querySelector('[data-et="move-go"][data-clear="1"]');
    if (goBtn) etRenderMoveSlots(goBtn.dataset.id, e.target.value);
  }
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && etState.open) {
    const m = $('modal');
    if (m && !m.classList.contains('hidden')) closeM();
    else closeEtalons();
  }
});

window.addEventListener('online', () => { if (etState.open) etFetch(true); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && etState.open) etFetch(true); });

window.openEtalons = openEtalons;
window.closeEtalons = closeEtalons;
window.etalonsBtnHTML = etalonsBtnHTML;
