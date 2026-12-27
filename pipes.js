// ===== Временные номера (пачки БН1-1, БН1-2…) и пакетная замена =====
const BN_RE = /^БН(\d+)-(\d+)$/i;
const parseTemp = s => {
  const m = String(s || '').trim().match(BN_RE);
  return m ? { batch: +m[1], num: +m[2], key: 'БН' + m[1] } : null;
};
const isTempPipe = p => !!parseTemp(typeof p === 'string' ? p : (p && p.pipe_number));
const nextBnBatch = () => pipes.reduce((mx, p) => {
  const t = parseTemp(p.pipe_number);
  return t ? Math.max(mx, t.batch) : mx;
}, 0) + 1;
const tempBatches = () => {
  const map = new Map();
  pipes.forEach(p => {
    const t = parseTemp(p.pipe_number);
    if (!t) return;
    if (!map.has(t.batch)) map.set(t.batch, []);
    map.get(t.batch).push({ p, num: t.num });
  });
  return [...map.entries()].sort((a, b) => a[0] - b[0]).map(([batch, items]) => ({
    batch,
    key: 'БН' + batch,
    items: items.sort((a, b) => a.num - b.num).map(x => x.p)
  }));
};
const fmtPipeNum = (p, mo) => {
  const t = parseTemp(p.pipe_number);
  if (!t) return esc(p.pipe_number);
  return `<span class="bn-badge inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg border border-dashed border-amber-500 bg-amber-100 text-amber-700 text-base font-black leading-none">б/н ${t.num}${mo ? '' : `<span class="text-[11px] font-bold opacity-80">БН${t.batch}</span>`}</span>`;
};

let bnMode = false;
function updBnPrev() {
  const el = $('f-bn-prev'), ci = $('f-bn-cnt');
  if (!el || !ci) return;
  const cnt = parseInt(ci.value, 10), batch = nextBnBatch();
  el.textContent = cnt >= 1 && cnt <= 500
    ? `Будет создана пачка БН${batch}: БН${batch}-1 … БН${batch}-${cnt} (${cnt} шт.)`
    : 'Укажите количество от 1 до 500';
}

function parseRenameList(txt) {
  return String(txt || '').split(/\r?\n/).flatMap(line => {
    let t = line.trim();
    if (!t) return [];
    // Срезаем ведущую нумерацию вида "1. 11464", "1) 11464" или маркеры списка
    t = t.replace(/^\d+\s*[.):\-–—]\s+(?=\S)/, '').replace(/^[*•]\s+/, '');
    // Если скопировали таблицу с длиной ("11464\t12,01"), берём первый столбец
    if (t.includes('\t')) t = t.split('\t')[0].trim();
    if (!t) return [];
    // Если строка целиком похожа на десятичную длину ("12,01" или "11.85"), не режем по запятой
    if (/^\d{1,2}[.,]\d{1,2}$/.test(t)) return [t.toUpperCase()];
    return t.split(/[\s,;]+/).map(x => x.trim().toUpperCase()).filter(Boolean);
  });
}

let rnState = { mode: 'batch', batch: 1, startNum: 1, raw: '', vals: [] };
function rnOpen(mode, batchNum) {
  if (mode === 'sel') {
    if (!sel.ids.size) return toast('Сначала выберите трубы');
    rnState = { mode: 'sel', batch: 0, startNum: 1, raw: '', vals: [] };
  } else {
    const bs = tempBatches();
    if (!bs.length) return toast('Нет труб без номеров');
    const b = bs.find(x => x.batch === batchNum) || bs[0];
    const first = parseTemp(b.items[0].pipe_number);
    rnState = { mode: 'batch', batch: b.batch, startNum: first ? first.num : 1, raw: '', vals: [] };
  }
  rnModal();
}

function rnTargets() {
  if (rnState.mode === 'sel') return pipes.filter(p => sel.ids.has(p.id));
  const b = tempBatches().find(x => x.batch === rnState.batch);
  if (!b) return [];
  const from = parseInt(rnState.startNum, 10) || 1;
  return b.items.filter(p => { const t = parseTemp(p.pipe_number); return t && t.num >= from; });
}

function rnAnalyze() {
  const targets = rnTargets(), vals = rnState.vals, n = vals.length;
  const sliceTargets = targets.slice(0, n);
  const targetIdSet = new Set(sliceTargets.map(p => p.id));

  const shiftNums = new Set(
    pipes.filter(p => !targetIdSet.has(p.id) && !['rep', 'repm', 'probe'].includes(p.kind))
      .map(p => String(p.pipe_number || '').trim().toUpperCase())
  );

  const lenCount = new Map();
  vals.forEach(v => { if (v) lenCount.set(v.length, (lenCount.get(v.length) || 0) + 1); });
  let modeLen = 0, modeFreq = 0;
  lenCount.forEach((f, len) => { if (f > modeFreq) { modeFreq = f; modeLen = len; } });
  const checkLen = n >= 3 && modeLen >= 2;

  const seen = new Map();
  vals.forEach(v => { if (v) seen.set(v, (seen.get(v) || 0) + 1); });

  let hasError = n === 0 || n > targets.length || (rnState.mode === 'sel' && n !== targets.length);

  const rows = vals.map((raw, i) => {
    const v = String(raw || '').trim().toUpperCase();
    const p = sliceTargets[i] || null;
    const errs = [], warns = [];
    if (!p) { errs.push('лишний номер (нет трубы)'); hasError = true; }
    if (!v) { errs.push('пусто'); hasError = true; }
    else {
      if (seen.get(v) > 1) { errs.push('дубль в списке'); hasError = true; }
      if (p && !['rep', 'repm', 'probe'].includes(p.kind) && shiftNums.has(v)) {
        errs.push('уже есть в смене'); hasError = true;
      }
      if (/[.,]/.test(v)) warns.push('похоже на длину?');
      else if (checkLen && v.length !== modeLen) warns.push(`длина ${v.length} ≠ ${modeLen}`);
      if (isTempPipe(v)) warns.push('остаётся БН');
    }
    if (i > 0 && p && sliceTargets[i - 1] && rnState.mode === 'batch') {
      const prevT = parseTemp(sliceTargets[i - 1].pipe_number);
      const curT = parseTemp(p.pipe_number);
      if (prevT && curT && curT.num !== prevT.num + 1) warns.push('пропуск номера БН');
    }
    return { i, p, v, errs, warns };
  });

  return { targets, rows, n, hasError, left: Math.max(0, targets.length - n) };
}

function rnUpdateFooter(a) {
  const stEl = $('rn-status'), btn = document.querySelector('[data-act="rnapply"]');
  if (stEl) {
    if (!a.n) {
      stEl.textContent = 'Вставьте номера выше, чтобы увидеть предпросмотр.';
      stEl.className = 'text-xs text-gray-500 dark:text-slate-400';
    } else if (a.n > a.targets.length) {
      stEl.textContent = `⛔ В списке ${a.n} шт., а доступно только ${a.targets.length} шт. Уберите лишние строки.`;
      stEl.className = 'text-xs font-bold text-red-600';
    } else if (rnState.mode === 'sel' && a.n !== a.targets.length) {
      stEl.textContent = `⛔ Выбрано ${a.targets.length} труб, вставлено ${a.n} номеров. Количество должно совпадать.`;
      stEl.className = 'text-xs font-bold text-red-600';
    } else if (a.hasError) {
      stEl.textContent = `⛔ Есть ошибки (дубли или пустые поля) — исправьте подсвеченные строки.`;
      stEl.className = 'text-xs font-bold text-red-600';
    } else {
      stEl.textContent = rnState.mode === 'batch'
        ? `✅ К замене: ${a.n} шт. Останется от БН${rnState.batch}-${rnState.startNum}: ${a.left} шт.`
        : `✅ К замене: ${a.n} шт.`;
      stEl.className = 'text-xs font-bold text-emerald-700 dark:text-emerald-400';
    }
  }
  if (btn) btn.disabled = a.hasError;
}

function rnRefreshWarnings() {
  const a = rnAnalyze();
  a.rows.forEach(r => {
    const w = $('rn-w-' + r.i);
    if (w) {
      const ms = [...r.errs.map(x => `⛔ ${x}`), ...r.warns.map(x => `⚠️ ${x}`)];
      w.textContent = ms.join(' · ');
      w.className = 'text-[11px] font-semibold mt-0.5 ' + (r.errs.length ? 'text-red-600' : r.warns.length ? 'text-amber-700 dark:text-amber-400' : 'hidden');
    }
    const el = document.querySelector(`[data-rn-i="${r.i}"]`);
    if (el) {
      el.classList.toggle('border-red-500', r.errs.length > 0);
      el.classList.toggle('rn-err', r.errs.length > 0);
      el.classList.toggle('border-amber-500', !r.errs.length && r.warns.length > 0);
      el.classList.toggle('rn-warn', !r.errs.length && r.warns.length > 0);
    }
  });
  rnUpdateFooter(a);
}

function rnRenderPreview() {
  const box = $('rn-preview');
  if (!box) return;
  const a = rnAnalyze();
  box.innerHTML = a.rows.map(r => {
    const ms = [...r.errs.map(x => `⛔ ${x}`), ...r.warns.map(x => `⚠️ ${x}`)];
    const lbl = r.p ? `№${r.p.seq} · ${esc(r.p.pipe_number)}` : `Лишн. ${r.i + 1}`;
    const bCls = r.errs.length ? 'border-red-500 rn-err' : r.warns.length ? 'border-amber-500 rn-warn' : '';
    return `<div class="bg-gray-100 dark:bg-slate-800 rounded-xl px-2 py-1.5">
      <div class="flex items-center gap-2">
        <span class="w-24 text-[11px] font-bold font-num text-slate-600 dark:text-slate-300 truncate">${lbl}</span>
        <span class="text-xs text-slate-400">→</span>
        <input data-rn-i="${r.i}" value="${esc(r.v)}" class="flex-1 min-w-0 border-2 ${bCls} px-2 py-1 rounded-lg font-num font-bold text-base uppercase">
      </div>
      <div id="rn-w-${r.i}" class="text-[11px] font-semibold mt-0.5 ${r.errs.length ? 'text-red-600' : r.warns.length ? 'text-amber-700 dark:text-amber-400' : 'hidden'}">${esc(ms.join(' · '))}</div>
    </div>`;
  }).join('');
  rnUpdateFooter(a);
}

function rnModal() {
  const bs = tempBatches();
  let top = '';
  if (rnState.mode === 'batch') {
    const b = bs.find(x => x.batch === rnState.batch);
    if (!b) return toast('Пачка не найдена');
    top = (bs.length > 1
        ? `<select id="rn-batch" class="w-full border-2 p-2.5 rounded-xl font-num">${bs.map(x => `<option value="${x.batch}" ${x.batch === rnState.batch ? 'selected' : ''}>БН${x.batch} (осталось ${x.items.length} шт.)</option>`).join('')}</select>`
        : '') +
      `<div class="flex items-center gap-2 text-sm">
        <span class="whitespace-nowrap">Начать с <b>БН${rnState.batch}-</b></span>
        <input id="rn-start" type="number" min="1" inputmode="numeric" value="${rnState.startNum}" class="w-20 border-2 p-1.5 rounded-xl text-center font-bold font-num">
        <span class="text-xs text-gray-500 dark:text-slate-400">всего БН${rnState.batch}: ${b.items.length}</span>
      </div>
      <p class="text-xs text-gray-500 dark:text-slate-400">Можно заменять по частям (например, 18 шт. с фото) — остальные останутся БН${rnState.batch}. Спорные цифры правьте прямо в строках ниже.</p>`;
  } else {
    const ts = rnTargets();
    top = `<p class="text-xs text-gray-500 dark:text-slate-400">Выбрано труб: <b>${ts.length}</b> (№${ts[0].seq}–№${ts[ts.length - 1].seq}). Вставьте ровно ${ts.length} номеров.</p>`;
  }

  modal(`<h3 class="font-bold text-center text-lg">🔢 Заменить номера</h3>
    ${top}
    <textarea id="rn-nums" rows="4" placeholder="Вставьте столбик номеров из Gemini (по одному на строку)" class="w-full border-2 p-2.5 rounded-xl font-num uppercase">${esc(rnState.raw)}</textarea>
    <div id="rn-preview" class="space-y-1.5 max-h-56 overflow-y-auto"></div>
    <p id="rn-status" class="text-xs"></p>
    <button data-act="rnapply" disabled class="w-full py-3 font-bold text-lg rounded-xl bg-emerald-700 text-white disabled:opacity-40">Применить</button>
    ${mb('close', 'Отмена', 'text-gray-500')}`);
  rnRenderPreview();
  setTimeout(() => $('rn-nums')?.focus(), 50);
}

async function applyBatchRename() {
  const a = rnAnalyze();
  if (a.hasError) return toast('Исправьте ошибки в списке');
  if (!navigator.onLine) return toast('Нужен интернет для массовой замены');
  const btn = document.querySelector('[data-act="rnapply"]');
  if (btn) { btn.disabled = true; btn.textContent = 'Сохранение…'; }
  if (Object.keys(q).length) await Promise.all(Object.keys(q).map(id => flush(id)));

  const ids = a.rows.map(r => r.p.id), nums = a.rows.map(r => r.v);
  const { error } = await db.rpc('batch_rename_pipes', { p_ids: ids, p_numbers: nums });
  if (error) {
    if (/PGRST202|Could not find|does not exist/i.test(error.message)) {
      // Запасной вариант, если SQL batch_rename_pipes ещё не запускали
      let ok = 0;
      for (let i = 0; i < ids.length; i++) {
        const { error: e2 } = await db.from('pipes').update({ pipe_number: nums[i] }).eq('id', ids[i]);
        if (e2) {
          toast(`Остановлено на ${ok + 1}-й трубе: ${e2.message}`);
          await fetchAll();
          return;
        }
        ok++;
      }
    } else {
      if (btn) { btn.disabled = false; btn.textContent = 'Применить'; }
      return toast(error.message);
    }
  }
  closeM();
  if (sel.on) { sel.on = false; sel.ids.clear(); selBar(); }
  await fetchAll();
  const rem = rnState.mode === 'batch' ? tempBatches().find(x => x.batch === rnState.batch) : null;
  toast(`Заменено номеров: ${ids.length}` + (rem ? ` · осталось БН${rem.batch}: ${rem.items.length}` : ''));
}


// ===== Список =====
const isOtk = () => role() === 'otk';
const uLab = p => isOtk() ? (p.uzk_def === 'N' ? 'N' : RA) : p.uzk_def;
const mnLab = p => p.uzk_minus == null ? 'N' : (isOtk() ? 'S-' : p.uzk_minus);
const mLab = v => isOtk() ? (v === 'ЗАК' ? OBR : (v === H || v === V) ? RA : v) : v;

function cell(p, c, label, val, cls, fixed) {
  return `<button data-id="${p.id}" data-c="${c}" class="${fixed ? 'w-16 flex-none' : 'flex-1 min-w-0'} h-10 rounded-xl flex flex-col items-center justify-center ${cls} ${can(c) ? 'active:scale-95' : (viewOnly() ? '' : 'opacity-60')}"><span class="text-[11px] opacity-90 font-semibold leading-none">${label}</span><span class="font-black text-base leading-tight tracking-wide font-num">${esc(val)}</span></button>`;
}

const tags = (p, mo) => (p.kind === 'rep' ? '<span class="text-[11px] px-1.5 py-0.5 rounded-full bg-sky-100 text-sky-700 font-bold">' + (mo ? 'П' : 'повтор') + '</span>' : p.kind === 'repm' ? '<span class="text-[11px] px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700 font-bold">' + (mo ? 'П' : 'повтор МПД') + '</span>' : p.kind === 'probe' && !mo ? '<span class="text-[11px] px-1.5 py-0.5 rounded-full bg-purple-100 text-purple-700 font-bold">проба</span>' : '')
  + (!mo && (p.plavka || p.party) ? `<span class="text-[11px] text-gray-500 dark:text-slate-400 truncate max-w-[40%] font-num">${p.plavka ? 'пл.' + esc(p.plavka) : ''} ${p.party ? 'п.' + esc(p.party) : ''}</span>` : '');
const isDonePipe = p => !isTempPipe(p) && p.mpd1_val !== '-' && p.mpd2_val !== '-';
const getVisiblePipes = () => pipes.filter(p => {
  if (listFilter === 'bad') return isBadPipe(p);
  if (listFilter === 'unmpd') return p.mpd1_val === '-' || p.mpd2_val === '-';
  if (listFilter === 'bn') return isTempPipe(p);
  return true;
});
const getNextMpdPipe = () => {
  if (role() !== 'mpd' || sel.on) return null;
  return getVisiblePipes().find(p => p.mpd1_val === '-' || p.mpd2_val === '-') || null;
};

function updateMpdNextBtn() {
  const nb = $('mpd-next-btn');
  if (!nb) return;
  const np = (tab === 'list') ? getNextMpdPipe() : null;
  const el = np ? document.querySelector(`[data-row="${np.id}"]`) : null;
  if (!np || !el) { nb.classList.add('hidden'); return; }
  const r = el.getBoundingClientRect();
  const hdrEl = $('hdrbar'), navEl = $('nav');
  const navHidden = !navEl || navEl.classList.contains('hidden') || getComputedStyle(navEl).display === 'none';
  const topLim = (hdrEl ? Math.max(0, hdrEl.getBoundingClientRect().bottom) : 44) + 6;
  const botLim = navHidden ? (window.innerHeight - 10) : (window.innerHeight - ((navEl.offsetHeight || 58) + 28));
  const visible = r.bottom > topLim && r.top < botLim;
  const bt = parseTemp(np.pipe_number);
  const numLbl = bt ? `б/н ${bt.num}` : String(np.pipe_number || '');
  nb.textContent = (r.top >= botLim ? '↓ ' : '↑ ') + 'Далее: ' + numLbl;
  nb.dataset.target = np.id;
  const selEl = $('selbar');
  const off = sel.on ? (selEl && selEl.offsetHeight ? selEl.offsetHeight + 12 : 64) : 12;
  nb.style.bottom = navHidden
    ? `calc(${off}px + env(safe-area-inset-bottom,0px))`
    : `calc(var(--nh,70px) + env(safe-area-inset-bottom,0px) + ${off}px)`;
  nb.classList.toggle('hidden', visible);
}

function scrollToNextMpd() {
  const np = getNextMpdPipe();
  const el = np ? document.querySelector(`[data-row="${np.id}"]`) : null;
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.classList.remove('mpd-next-ping');
  void el.offsetWidth;
  el.classList.add('mpd-next-ping');
  setTimeout(() => { el.classList.remove('mpd-next-ping'); updateMpdNextBtn(); }, 1400);
}

function jumpVis() {
  const j = $('jump'), near = window.innerHeight + window.scrollY >= document.body.scrollHeight - 160;
  j.classList.toggle('hidden', !(tab === 'list' && pipes.length >= 8 && !near));
  const navEl = $('nav'), selEl = $('selbar');
  const navHidden = !navEl || navEl.classList.contains('hidden') || getComputedStyle(navEl).display === 'none';
  const off = sel.on ? (selEl && selEl.offsetHeight ? selEl.offsetHeight + 12 : 64) : 12;
  j.style.bottom = navHidden
    ? `calc(${off}px + env(safe-area-inset-bottom,0px))`
    : `calc(var(--nh,70px) + env(safe-area-inset-bottom,0px) + ${off}px)`;
  updateMpdNextBtn();
}
window.addEventListener('scroll', () => { if (tab === 'list') jumpVis(); }, { passive: true });

function selBar() {
  const b = $('selbar');
  if (!b) return;
  if (sel.on) {
    b.innerHTML = `<span class="font-bold whitespace-nowrap">Выбрано ${sel.ids.size}</span><button data-act="selrange" class="px-2 py-1.5 rounded-lg ${sel.range ? 'bg-blue-600' : 'bg-slate-600'}">Диапазон</button><button data-act="selbelow" class="px-2 py-1.5 rounded-lg bg-slate-600">Ниже</button><span class="flex-1"></span><button data-act="selrename" class="px-2.5 py-1.5 rounded-xl bg-blue-600 font-bold whitespace-nowrap">🔢 Номера</button><button data-act="seldel" class="px-2.5 py-1.5 rounded-xl bg-red-600 font-bold">🗑</button><button data-act="selcancel" class="px-2 py-1.5">✕</button>`;
    b.classList.add('open');
    b.setAttribute('aria-hidden', 'false');
  } else {
    b.classList.remove('open');
    b.setAttribute('aria-hidden', 'true');
  }
  jumpVis();
}

function selToggle(id) {
  const i = pipes.findIndex(x => x.id === id), j = sel.last ? pipes.findIndex(x => x.id === sel.last) : -1;
  if (sel.range && j >= 0) { const [a, b] = i < j ? [i, j] : [j, i]; for (let k = a; k <= b; k++) sel.ids.add(pipes[k].id); }
  else if (sel.ids.has(id)) sel.ids.delete(id); else sel.ids.add(id);
  sel.last = id; selBar(); rList();
}

function collapseRows(ids, done) {
  const list = (ids || []).map(id => document.querySelector(`[data-row="${id}"]`)).filter(Boolean);
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!list.length || reduce) { if (done) done(); return; }
  list.forEach(el => {
    el.style.maxHeight = el.offsetHeight + 'px';
    el.style.overflow = 'hidden';
    void el.offsetHeight;
    el.classList.add('row-removing');
  });
  setTimeout(() => { if (done) done(); }, 230);
}

function rowHTML(p, nextMpdId) {
  const cn = cutsOf(p), bad = isBadPipe(p), done = isDonePipe(p), mo = role() === 'mpd';
  const unsent = !!((typeof q !== 'undefined' && q[p.id]) || (typeof inFlight !== 'undefined' && inFlight.has(p.id)));
  const isNext = mo && !sel.on && nextMpdId && p.id === nextMpdId;
  let b = '';
  if (!mo && cols.uzk) b += cell(p, 'uzk', 'УЗК', uLab(p), p.uzk_def === 'N' ? 'cell-ok' : MC[RA]);
  if (!mo && cols.minus) b += cell(p, 'minus', 'Минус', mnLab(p), p.uzk_minus == null ? 'cell-ok' : 'bg-amber-400 text-slate-900');
  if (cols.mpd) b += ['1', '2'].map(n => {
    const raw = p['mpd' + n + '_val'], v = mLab(raw);
    const cls = raw === 'N' ? 'cell-ok' : raw === '-' ? 'cell-empty' : (MC[v] || 'cell-empty');
    return cell(p, 'mpd' + n, 'МПД ' + n, v, cls, mo);
  }).join('');
  if (cols.curve) b += cell(p, 'curve', 'Кривая', p.curved ? 'К' : '—', p.curved ? 'bg-fuchsia-700 text-white' : 'cell-empty');

  const chk = sel.on ? `<span class="text-xl leading-none mr-1">${sel.ids.has(p.id) ? '☑' : '☐'}</span>` : '';
  const dot = unsent ? '<span class="unsent-dot" title="Не отправлено на сервер" aria-label="Не отправлено"></span>' : '';
  const doneB = done ? '<span class="done-badge" title="УЗК и оба МПД готовы" aria-label="Готово">✓</span>' : '';
  const nextTag = isNext ? '<span class="mpd-next-tag">далее</span>' : '';
  const num = chk + `<span class="w-7 text-right text-xs font-bold text-slate-600 dark:text-slate-400 font-num">${p.seq}</span>`
    + dot
    + `<span class="font-black text-xl leading-tight text-slate-900 dark:text-white font-num tracking-tight ${mo ? 'flex-none' : 'flex-1 break-all'}">${fmtPipeNum(p, mo)}</span>`
    + doneB
    + tags(p, mo)
    + nextTag
    + (cn && !mo ? '<span class="text-[11px] px-2 py-0.5 rounded-full bg-fuchsia-100 text-fuchsia-800 font-bold border border-fuchsia-200">ЗАК' + (cn > 1 ? '×2' : '') + '</span>' : '')
    + (mo && bad ? '<span class="text-[11px] font-extrabold text-red-800 dark:text-red-300 px-2 py-0.5 rounded-full bg-red-100 dark:bg-red-950 border border-red-300">БРАК</span>' : '')
    + (mo ? '<span class="flex-1"></span>' : '');

  const rowCls = bad ? 'bad-row' : (done ? 'bg-white done-row' : 'bg-white');
  const at = `data-row="${p.id}" class="pipe-card p-2 rounded-2xl shadow-sm border border-slate-200/80 dark:border-slate-800 ${rowCls}${isNext ? ' mpd-next' : ''}${sel.ids.has(p.id) ? ' ring-2 ring-blue-500' : ''}" ${flashStyle(p)}`;

  return mo ? `<div ${at}><div class="flex items-center gap-1.5">${num}${b}</div></div>`
    : `<div ${at}><div data-edit="${p.id}" class="flex items-center gap-2 py-0.5 mb-1.5">${num}</div>${b ? `<div class="flex gap-1.5">${b}</div>` : ''}</div>`;
}

function refreshListMeta() {
  if (tab !== 'list') return;
  const totalCnt = pipes.length;
  const badCnt = pipes.filter(isBadPipe).length;
  const unmpdCnt = pipes.filter(p => p.mpd1_val === '-' || p.mpd2_val === '-').length;
  const doneOkCnt = pipes.filter(p => !isBadPipe(p) && isDonePipe(p)).length;
  const bnCount = tempBatches().reduce((a, b) => a + b.items.length, 0);

  const setT = (id, v) => { const el = $(id); if (el) el.textContent = v; };
  setT('flt-cnt-all', totalCnt);
  setT('flt-cnt-bad', badCnt);
  setT('flt-cnt-unmpd', unmpdCnt);
  setT('flt-cnt-bn', bnCount);

  const okBar = $('shift-prog-ok'), badBar = $('shift-prog-bad'), progWrap = $('shift-prog');
  const okPct = totalCnt ? (doneOkCnt * 100 / totalCnt) : 0;
  const badPct = totalCnt ? (badCnt * 100 / totalCnt) : 0;
  if (okBar && badBar) {
    okBar.style.width = okPct + '%';
    badBar.style.width = badPct + '%';
  }
  if (progWrap) {
    progWrap.setAttribute('aria-valuenow', String(Math.round(okPct + badPct)));
    progWrap.title = `Готово (годных): ${doneOkCnt} · Брак: ${badCnt} · Всего: ${totalCnt}`;
  }

  // Переносим подсветку следующей неотмеченной трубы на МПД без полной перерисовки
  const nextP = getNextMpdPipe();
  const nextId = nextP ? nextP.id : null;
  document.querySelectorAll('#v-list .pipe-card.mpd-next').forEach(el => {
    if (el.dataset.row !== nextId) {
      el.classList.remove('mpd-next', 'mpd-next-ping');
      const tg = el.querySelector('.mpd-next-tag');
      if (tg) tg.remove();
    }
  });
  if (nextId) {
    const el = document.querySelector(`[data-row="${nextId}"]`);
    if (el && !el.classList.contains('mpd-next')) {
      el.classList.add('mpd-next');
      const rowFlex = el.firstElementChild;
      const spacer = rowFlex ? rowFlex.querySelector('span.flex-1') : null;
      if (rowFlex && !el.querySelector('.mpd-next-tag')) {
        const tg = document.createElement('span');
        tg.className = 'mpd-next-tag';
        tg.textContent = 'далее';
        if (spacer) rowFlex.insertBefore(tg, spacer);
        else rowFlex.appendChild(tg);
      }
    }
  }
  updateMpdNextBtn();
}

function rList() {
  const uzkSw = role() === 'uzk' ? `<div class="flex gap-1 bg-slate-200 dark:bg-slate-800 p-1 rounded-xl mb-1.5">${[['input', '✏️ 1-й оператор (ввод)'], ['view', '👁 2-й оператор (просмотр)']].map(([k, n]) => `<button data-act="uzkmode" data-v="${k}" class="flex-1 py-1.5 rounded-lg text-sm transition-all ${(viewOnly() ? 'view' : 'input') === k ? 'bg-blue-600 text-white font-bold shadow-sm' : 'text-slate-600 dark:text-slate-300'}">${n}</button>`).join('')}</div>` : '';

  const bs = tempBatches(), bnCount = bs.reduce((a, b) => a + b.items.length, 0);
  if (listFilter === 'bn' && !bnCount) listFilter = 'all';

  const totalCnt = pipes.length;
  const badCnt = pipes.filter(isBadPipe).length;
  const unmpdCnt = pipes.filter(p => p.mpd1_val === '-' || p.mpd2_val === '-').length;
  const doneOkCnt = pipes.filter(p => !isBadPipe(p) && isDonePipe(p)).length;
  const okPct = totalCnt ? (doneOkCnt * 100 / totalCnt) : 0;
  const badPct = totalCnt ? (badCnt * 100 / totalCnt) : 0;

  const filters = [
    ['all', 'Все', totalCnt],
    ['bad', 'Брак', badCnt],
    ['unmpd', 'Без МПД', unmpdCnt]
  ];
  if (bnCount > 0) filters.push(['bn', 'БН', bnCount]);

  const filterBtns = `<div class="flex gap-1 mb-1 bg-slate-200 dark:bg-slate-800 p-1 rounded-xl text-[11px] font-semibold">
    ${filters.map(([f, label, cnt]) => `
      <button data-act="setfilter" data-f="${f}" class="flt-btn flex-1 px-1 py-1 rounded-lg transition-all whitespace-nowrap ${listFilter === f ? 'bg-blue-600 text-white font-bold shadow-sm' : 'text-slate-600 dark:text-slate-300'}">
        <span class="leading-none">${label}</span>
        <span id="flt-cnt-${f}" class="flt-cnt font-num">${cnt}</span>
      </button>
    `).join('')}
  </div>
  <div id="shift-prog" class="shift-prog mb-1.5" role="progressbar" aria-valuenow="${Math.round(okPct + badPct)}" aria-valuemin="0" aria-valuemax="100" title="Готово (годных): ${doneOkCnt} · Брак: ${badCnt} · Всего: ${totalCnt}">
    <div id="shift-prog-ok" class="shift-prog-ok" style="width:${okPct}%"></div>
    <div id="shift-prog-bad" class="shift-prog-bad" style="width:${badPct}%"></div>
  </div>`;

  const bnBar = (uzkish() && !viewOnly() && !sel.on && bnCount > 0)
    ? `<div class="bn-badge flex items-center justify-between gap-2 bg-amber-100 text-amber-700 px-3 py-2 rounded-xl border border-amber-500/50 mb-1.5">
        <span class="text-xs font-bold">Без номеров: ${bnCount} шт. (${bs.map(x => `БН${x.batch}`).join(', ')})</span>
        <button data-act="rnopen" class="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold whitespace-nowrap">🔢 Заменить</button>
      </div>` : '';

  let last = null;
  let h = shiftBar() + uzkSw + filterBtns + bnBar + (uzkish() && !viewOnly() && !sel.on && pipes.length ? '<div class="flex justify-end mb-1"><button data-act="seltoggle" class="px-3 py-1 rounded-xl bg-gray-200 dark:bg-slate-800 text-sm font-semibold">☑ Выбрать несколько</button></div>' : '');

  const visiblePipes = getVisiblePipes();
  const nextP = (role() === 'mpd' && !sel.on) ? visiblePipes.find(p => p.mpd1_val === '-' || p.mpd2_val === '-') : null;
  const nextId = nextP ? nextP.id : null;

  if (!visiblePipes.length) h += '<p class="text-center text-gray-400 py-8">' + (pipes.length ? 'Нет труб по выбранному фильтру' : 'Список пуст') + '</p>';

  visiblePipes.forEach(p => {
    if (p.sort_id !== last) {
      last = p.sort_id; const s = sortOf(p.sort_id);
      if (s) h += `<div class="text-xs text-slate-500 dark:text-slate-400 font-semibold px-1 pt-2 font-num">${esc(s.diameter)} x ${esc(s.wall)} ${esc(s.grade)}${s.plavka ? ' · пл. ' + esc(s.plavka) : ''}${s.party ? ' · парт. ' + esc(s.party) : ''}</div>`;
    }
    h += rowHTML(p, nextId);
  });
  if (uzkish() && !viewOnly() && pipes.length && !sel.on) h += '<button data-act="addend" class="w-full py-3 rounded-2xl bg-emerald-700 text-white font-bold shadow-lg shadow-emerald-600/30 mt-2">➕ Добавить трубы в конец списка</button>';
  $('v-list').innerHTML = h; jumpVis();
}
function updRow(id, rt) {
  const p = pipes.find(x => x.id === id);
  if (tab !== 'list' || !p) return render();
  if (rt && touching) { needR = true; return; }
  const el = document.querySelector(`[data-row="${id}"]`);
  if (!el) return render();
  const np = getNextMpdPipe();
  el.outerHTML = rowHTML(p, np ? np.id : null);
  refreshListMeta();
}
let pt = null, lf = false, tsafe = null; const lst = $('v-list');
const endTouch = () => { clearTimeout(pt); clearTimeout(tsafe); setTimeout(() => { touching = false; if (needR) { needR = false; render(true); } }, 150); };
lst.addEventListener('pointerdown', e => {
  touching = true; clearTimeout(tsafe); tsafe = setTimeout(endTouch, 4000);
  const b = e.target.closest('button[data-id]'); if (!b || sel.on) return; lf = false;
  pt = setTimeout(() => { lf = true; buzz(40); mpdModal(b.dataset.id, b.dataset.c); }, 600);
});
['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => lst.addEventListener(ev, endTouch));
lst.addEventListener('click', e => {
  if (sel.on) { const r = e.target.closest('[data-row]'); if (r) selToggle(r.dataset.row); return; }
  const n = e.target.closest('[data-edit]'); if (n) { if (uzkish() && !viewOnly()) editModal(n.dataset.edit); return; }
  const b = e.target.closest('button[data-id]'); if (!b || lf) return;
  const { id, c } = b.dataset, p = pipes.find(x => x.id === id); if (!p || !can(c)) return; buzz(20);
  if (c === 'mpd1' || c === 'mpd2') { const i = CY.indexOf(p[c + '_val']); setMpd(id, c, i >= 4 ? 'N' : CY[i + 1]); }
  else if (c === 'uzk') uzkModal(id); else if (c === 'minus') minusModal(id); else if (c === 'curve') patch(id, { curved: !p.curved });
});
function mpdModal(id, c) {
  if (!(c === 'mpd1' || c === 'mpd2') || !can(c)) return;
  const nm = { N: 'N — Годная', [H]: H + ' — Наружный', [V]: V + ' — Внутренний', 'ЗАК': 'ЗАК — Закалочная', '-': 'Сбросить (-)' };
  modal('<h3 class="font-bold text-center text-lg">МПД ' + c.slice(3) + '</h3>' + CY.map(v => mb('mpdset', nm[v], MC[v], `data-id="${id}" data-c="${c}" data-v="${v}"`)).join('') + mb('close', 'Отмена', 'text-gray-500'));
}
function uzkModal(id) {
  const p = pipes.find(x => x.id === id); if (!p) return; const cur = p.uzk_def === 'N' ? '' : p.uzk_def;
  modal('<h3 class="font-bold text-center text-lg">Отсорт УЗК · №' + p.seq + '</h3><div class="grid grid-cols-3 gap-2">' +
    L.map(l => mb('uzkt', l, cur.includes(l) ? 'bg-red-600 text-white' : 'bg-gray-200 dark:bg-slate-700 text-gray-700 dark:text-slate-200', `data-id="${id}" data-l="${l}"`)).join('') + '</div>' +
    mb('uzkset', 'N — годная', MC.N, `data-id="${id}"`) + mb('close', 'Готово', 'bg-slate-800 text-white'));
}
function minusModal(id) {
  const p = pipes.find(x => x.id === id); if (!p) return;
  modal('<h3 class="font-bold text-center text-lg">Минус · фактическая стенка</h3>' + `<input id="m-val" type="number" step="0.01" inputmode="decimal" value="${p.uzk_minus == null ? '' : p.uzk_minus}" class="w-full border-2 p-3 rounded-xl text-2xl font-bold text-center font-num">` +
    mb('minsave', 'Сохранить', 'bg-amber-400 text-slate-900', `data-id="${id}"`) + mb('minreset', 'N (сброс)', MC.N, `data-id="${id}"`) + mb('close', 'Отмена', 'text-gray-500'));
}
let curKind = '';
const kindChips = cur => [['', 'Обычная'], ['rep', 'Повтор'], ['probe', 'Проба'], ['repm', 'Повтор МПД']].map(([k, n]) => `<button data-act="kind" data-k="${k}" class="flex-1 py-2 rounded-xl text-sm ${cur === k ? 'bg-blue-600 text-white font-bold' : 'bg-gray-200 dark:bg-slate-700'}">${n}</button>`).join('');
function editModal(id) {
  const p = pipes.find(x => x.id === id); if (!p) return; curKind = p.kind || ''; const s = sortOf(p.sort_id) || {};
  modal('<h3 class="font-bold text-center text-lg">Труба №' + p.seq + '</h3>' + `<input id="e-num" value="${esc(p.pipe_number)}" class="w-full border-2 p-3 rounded-xl text-xl font-bold uppercase font-num">` +
    `<div id="kinds" class="flex flex-wrap gap-1">${kindChips(curKind)}</div>` + inp('e-pl', 'Плавка (по умолчанию: ' + (s.plavka || '—') + ')', `value="${esc(p.plavka || '')}"`) + inp('e-pa', 'Партия (по умолчанию: ' + (s.party || '—') + ')', `value="${esc(p.party || '')}"`) +
    mb('esave', 'Сохранить', 'bg-blue-600 text-white', `data-id="${id}"`) + mb('insform', '➕ Вставить трубу после этой', 'bg-emerald-700 text-white', `data-id="${id}"`) + mb('edel', 'Удалить трубу', 'bg-red-100 text-red-700', `data-id="${id}"`) + mb('close', 'Отмена', 'text-gray-500'));
}
async function insModal(id, pre) {
  const p = pipes.find(x => x.id === id); if (!p) return; pre = pre || {}; const s = sortOf(p.sort_id) || {};
  curKind = pre.kind !== undefined ? pre.kind : (p.kind || 'rep');
  
  let pl = pre.pl !== undefined ? pre.pl : (p.plavka || s.plavka || '');
  let pa = pre.pa !== undefined ? pre.pa : (p.party || s.party || '');

  if (['rep', 'repm', 'probe'].includes(curKind)) {
    const info = await lookupPrimaryPipeGlobal(p.pipe_number, p.sort_id, curKind === 'probe');
    if (info) {
      pl = info.plavka || pl;
      pa = info.party || pa;
    }
  }

  modal('<h3 class="font-bold text-center text-lg">' + (pre.msg ? esc(pre.msg) + '<br>' : '') + 'Вставить после №' + p.seq + ' (' + esc(p.pipe_number) + ')</h3>' +
    '<p class="text-xs text-gray-500 dark:text-slate-400">Плавка и партия подставлены от этой трубы или из первичного отсорта / соседней пробы.</p>' +
    inp('i-num', 'Номер(а) трубы (обязательно)', 'autocapitalize="characters" class="font-num"') + `<div id="kinds" class="flex flex-wrap gap-1">${kindChips(curKind)}</div>` +
    inp('i-pl', 'Плавка', `value="${esc(pl)}"`) + inp('i-pa', 'Плавка/Партия', `value="${esc(pa)}"`) +
    mb('insgo', 'Вставить', 'bg-emerald-700 text-white', `data-id="${id}"`) + mb('close', 'Готово', 'text-gray-500'));
  setTimeout(() => $('i-num').focus(), 50);
}

// ===== Сортамент =====
function expand(txt) {
  const out = [];
  txt.toUpperCase().replace(/\s*[-–—]\s*/g, '-').split(/[\s,;]+/).filter(Boolean).forEach(t => {
    const m = t.match(/^(\D*)(\d+)-(\D*)(\d+)$/);
    if (m && (m[3] === '' || m[3] === m[1])) { const a = +m[2], b = +m[4], w = m[2].length; if (b > a && b - a <= 500) { for (let i = a; i <= b; i++) out.push(m[1] + String(i).padStart(w, '0')); return; } }
    out.push(t);
  });
  return [...new Set(out)];
}
const sLabel = s => `${s.diameter} x ${s.wall} ${s.grade || ''}${s.plavka ? ' · пл. ' + s.plavka : ''}`;
function rSort() {
  const next = pipes.reduce((m, p) => Math.max(m, p.seq), 0) + 1;
  let h = shiftBar() + mb('sortform', '+ Добавить трубы / сортамент', 'bg-blue-600 text-white', `data-next="${next}"`);
  if (typeof etalonsBtnHTML === 'function') h += etalonsBtnHTML();
  sorts.forEach(s => {
    const ps = pipes.filter(p => p.sort_id === s.id);
    h += `<div class="bg-white rounded-2xl p-4 shadow-sm flex justify-between items-center gap-2 border border-slate-200/80 dark:border-slate-800"><div class="text-sm"><div class="font-bold font-num">${esc(sLabel(s))}</div>
      <div class="text-gray-500 dark:text-slate-400">парт. ${esc(s.party || '—')} · труб ${ps.length}${ps.length ? ' (№' + ps[0].seq + '–' + ps[ps.length - 1].seq + ')' : ''}</div></div>
      <button data-act="sortdel" data-id="${s.id}" class="px-3 py-2 bg-red-100 text-red-700 rounded-xl text-sm font-semibold">Удалить</button></div>`;
  });
  $('v-sort').innerHTML = h;
}
function sortForm(next) {
  curKind = ''; bnMode = false;
  const bnNext = nextBnBatch();
  modal('<h3 class="font-bold text-center text-lg">Добавить трубы</h3>' +
    `<select id="f-sel" class="w-full border-2 p-3 rounded-xl font-num"><option value="">➕ Новый сортамент</option>${sorts.map(s => `<option value="${s.id}">${esc(sLabel(s))}</option>`).join('')}</select>` +
    `<div id="f-new" class="space-y-2">${inp('f-p', 'Плавка')}${inp('f-d', 'Диаметр, мм (339.7)', 'inputmode="decimal"')}${inp('f-w', 'Толщина стенки (10.92)', 'inputmode="decimal"')}${inp('f-g', 'Марка стали (N80Q)')}${inp('f-n', 'Номер партии')}</div>` +
    `<div id="f-ex" class="space-y-2" style="display:none"><p class="text-xs text-gray-500 dark:text-slate-400">Плавка и партия подставлены от предыдущей трубы этого сортамента — измените, если они другие.</p><div id="kinds" class="flex flex-wrap gap-1">${kindChips('')}</div>${inp('f-xp', 'Плавка')}${inp('f-xa', 'Партия')}</div>` +
    '<label class="block text-xs text-gray-600 dark:text-slate-400">Поставить на позицию № (остальные сдвинутся вниз)</label>' + inp('f-s', '', `type="number" inputmode="numeric" value="${next}"`) +
    `<div class="flex gap-1 bg-slate-200 dark:bg-slate-800 p-1 rounded-xl text-xs font-semibold">
      <button data-act="bnmode" data-v="0" id="f-btn-nums" class="flex-1 py-2 rounded-lg bg-blue-600 text-white font-bold">🔢 С номерами</button>
      <button data-act="bnmode" data-v="1" id="f-btn-bn" class="flex-1 py-2 rounded-lg text-slate-600 dark:text-slate-300">⏳ Без номеров (БН${bnNext})</button>
    </div>` +
    '<div id="f-nums-wrap"><textarea id="f-nums" rows="4" placeholder="Номера: через пробел, запятую, с новой строки или диапазоном 5525-5530" class="w-full border-2 p-3 rounded-xl uppercase font-num"></textarea><p id="f-prev" class="text-xs text-gray-500 dark:text-slate-400 mt-1"></p></div>' +
    `<div id="f-bn-wrap" style="display:none" class="space-y-2">
      ${inp('f-bn-cnt', 'Количество труб (1–500)', 'type="number" min="1" max="500" inputmode="numeric" value="200"')}
      <div class="flex gap-1 text-xs font-bold">${[20, 50, 100, 200].map(n => `<button data-act="bncnt" data-v="${n}" class="flex-1 py-1.5 rounded-lg bg-gray-200 dark:bg-slate-700">${n}</button>`).join('')}</div>
      <p id="f-bn-prev" class="text-xs font-semibold text-amber-700 dark:text-amber-400"></p>
    </div>` +
    mb('sortsave', 'Добавить', 'bg-blue-600 text-white') + mb('close', 'Отмена', 'text-gray-500'));
  updBnPrev();
}
document.addEventListener('input', async e => {
  if (e.target.id === 'f-bn-cnt') return updBnPrev();
  if (e.target.id === 'rn-nums') {
    rnState.raw = e.target.value;
    rnState.vals = parseRenameList(rnState.raw);
    return rnRenderPreview();
  }
  if (e.target.id === 'rn-start') {
    rnState.startNum = parseInt(e.target.value, 10) || 1;
    return rnRenderPreview();
  }
  if (e.target.dataset && e.target.dataset.rnI !== undefined) {
    rnState.vals[+e.target.dataset.rnI] = e.target.value.trim().toUpperCase();
    return rnRefreshWarnings();
  }
  if (e.target.id === 'f-nums') {
    const a = expand(e.target.value);
    $('f-prev').textContent = a.length ? `Будет добавлено: ${a.length} (${a[0]}${a.length > 1 ? ' … ' + a[a.length - 1] : ''})` : '';
    
    if (['rep', 'repm', 'probe'].includes(curKind) && a.length === 1 && $('f-sel')?.value) {
      const info = await lookupPrimaryPipeGlobal(a[0], $('f-sel').value, curKind === 'probe');
      if (info) {
        if ($('f-xp')) $('f-xp').value = info.plavka;
        if ($('f-xa')) $('f-xa').value = info.party;
        toast(`Подтянуты плавка (${info.plavka}) и партия (${info.party}) ${info.infoStr}`);
      }
    }
  }

  if (e.target.id === 'i-num') {
    const a = expand(e.target.value);
    if (['rep', 'repm', 'probe'].includes(curKind) && a.length === 1) {
      const modalBtn = document.querySelector('[data-act="insgo"]');
      const insAfterId = modalBtn ? modalBtn.dataset.id : null;
      const basePipe = pipes.find(x => x.id === insAfterId);
      if (basePipe) {
        const info = await lookupPrimaryPipeGlobal(a[0], basePipe.sort_id, curKind === 'probe');
        if (info) {
          if ($('i-pl')) $('i-pl').value = info.plavka;
          if ($('i-pa')) $('i-pa').value = info.party;
          toast(`Подтянуты плавка (${info.plavka}) и партия (${info.party}) ${info.infoStr}`);
        }
      }
    }
  }
});

document.addEventListener('change', e => {
  if (e.target.id === 'rn-batch') {
    rnState.batch = +e.target.value;
    const b = tempBatches().find(x => x.batch === rnState.batch);
    const first = b && b.items[0] ? parseTemp(b.items[0].pipe_number) : null;
    rnState.startNum = first ? first.num : 1;
    return rnModal();
  }
  if (e.target.id === 'f-sel') { const v = e.target.value; $('f-new').style.display = v ? 'none' : 'block'; $('f-ex').style.display = v ? 'block' : 'none'; if (v) inheritFor(v); }
  if (e.target.id === 'stat-limit') {
    const val = parseInt(e.target.value);
    statLimit = (val > 0 && val <= pipes.length) ? val : null;
    if (tab === 'stat') rStat();
  }
  if (e.target.dataset.alerts) localStorage.setItem('alerts', e.target.checked ? 'on' : 'off');
  const k = e.target.dataset.col; if (k) { cols[k] = e.target.checked ? 1 : 0; localStorage.setItem('cols', JSON.stringify(cols)); }
});

async function inheritFor(sid) {
  const s = sorts.find(x => x.id === sid) || {}, pos = parseInt($('f-s').value) || pipes.length + 1;
  const before = pipes.slice(0, Math.max(0, pos - 1)).filter(p => p.sort_id === sid), prev = before[before.length - 1];
  
  let defPl = prev ? (prev.plavka || s.plavka || '') : (s.plavka || '');
  let defPa = prev ? (prev.party || s.party || '') : (s.party || '');

  const numInput = $('f-nums') ? $('f-nums').value.trim() : '';
  const nums = expand(numInput);
  
  if (['rep', 'repm', 'probe'].includes(curKind) && nums.length === 1) {
    const info = await lookupPrimaryPipeGlobal(nums[0], sid, curKind === 'probe');
    if (info) {
      defPl = info.plavka || defPl;
      defPa = info.party || defPa;
      toast(`Подтянуты плавка (${defPl}) и партия (${defPa}) ${info.infoStr}`);
    }
  }

  $('f-xp').value = defPl; 
  $('f-xa').value = defPa;
  curKind = bnMode ? '' : (prev ? (prev.kind || '') : '');
  $('kinds').innerHTML = kindChips(curKind);
}

async function sortSave() {
  const g = id => $(id).value.trim(), selId = g('f-sel');
  let nums = [], bnBatch = 0;
  if (bnMode) {
    const cnt = parseInt(g('f-bn-cnt'), 10);
    if (!(cnt >= 1 && cnt <= 500)) return toast('Укажите количество от 1 до 500');
    bnBatch = nextBnBatch();
    nums = Array.from({ length: cnt }, (_, i) => `БН${bnBatch}-${i + 1}`);
  } else {
    nums = expand(g('f-nums'));
    if (!nums.length) return toast('Введите номера труб');
  }
  if (!selId && (!g('f-d') || !g('f-w'))) return toast('Нужны диаметр и стенка');
  const have = new Set(pipes.map(p => p.pipe_number));
  const fresh = bnMode ? nums : (selId && ['rep', 'repm', 'probe'].includes(curKind) ? nums : nums.filter(n => !have.has(n)));
  if (!fresh.length) return toast('Все номера уже есть в смене' + (selId ? '. Для повтора/пробы выберите соответствующий тип' : ''));
  const btn = document.querySelector('[data-act="sortsave"]');
  if (btn) { btn.disabled = true; btn.textContent = 'Сохранение…'; }
  let sid = selId, created = null;
  if (!sid) {
    const { data, error } = await db.from('sortaments').insert({ shift_id: view.id, plavka: g('f-p'), diameter: g('f-d'), wall: g('f-w'), grade: g('f-g'), party: g('f-n'), special: 'curve' }).select().single();
    if (error) { if (btn) { btn.disabled = false; btn.textContent = 'Добавить'; } return toast(error.message); }
    sid = created = data.id;
  }
  const so = selId ? sorts.find(x => x.id === selId) : null, xp = selId ? g('f-xp') : '', xa = selId ? g('f-xa') : '';
  const start = Math.min(Math.max(parseInt(g('f-s')) || pipes.length + 1, 1), pipes.length + 1);
  if (start <= pipes.length) await db.rpc('make_room', { p_shift: view.id, p_at: start, p_count: fresh.length });
  const { error: e2 } = await db.from('pipes').insert(fresh.map((n, i) => ({ shift_id: view.id, sort_id: sid, seq: start + i, pipe_number: n, added_by: ses.name,
    plavka: so && xp && xp !== (so.plavka || '') ? xp : null, party: so && xa && xa !== (so.party || '') ? xa : null, kind: !bnMode && so && curKind ? curKind : null })));
  if (e2) {
    if (created) await db.from('sortaments').delete().eq('id', created);
    await db.rpc('renumber_shift', { p_shift: view.id });
    if (btn) { btn.disabled = false; btn.textContent = 'Добавить'; }
    return toast(e2.message);
  }
  await db.rpc('renumber_shift', { p_shift: view.id });
  closeM();
  toast(bnMode ? `Добавлена пачка БН${bnBatch}: ${fresh.length} шт.` : (`Добавлено труб: ${fresh.length}` + (nums.length - fresh.length ? `, дублей пропущено: ${nums.length - fresh.length}` : '')));
  await fetchAll(); setTab('list');
}

