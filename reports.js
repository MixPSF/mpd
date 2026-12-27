// ===== Отчёт =====
const mpdBad = v => v === H || v === V || v === 'ЗАК';
const trub = n => n % 10 === 1 && n % 100 !== 11 ? 'труба' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'трубы' : 'труб';

function mpdReport() {
  const f = x => sNormDec(x).replace('.', ','), D = view.shift_type === 'D', start = D ? 7 : 19;
  const LB = D ? ['07:00–11:00', '11:00–15:00', '15:00–19:00'] : ['19:00–23:00', '23:00–03:00', '03:00–07:00'];
  const hourK = iso => +new Date(iso).toLocaleString('sv-SE', { timeZone: 'Europe/Kyiv' }).slice(11, 13);
  const win = iso => iso ? Math.min(2, Math.floor(((((hourK(iso) - start) % 24) + 24) % 24) / 4)) : -1;
  const W = [0, 1, 2].map(() => ({ pass: 0, good: 0, sizes: new Map() })), T = { pass: 0, good: 0, sizes: new Map() };
  const sz = (m, s) => {
    const k = sNormKey(s);
    if (!m.has(k)) {
      const g = sNormGrade(s.grade);
      m.set(k, { label: `${f(s.diameter)}*${f(s.wall)}${g ? ' ' + g : ''}`.trim(), a: 0, b: 0, pls: new Map() });
    }
    return m.get(k);
  };
  let lastPl = '';
  pipes.forEach(p => {
    const s = sortOf(p.sort_id) || {}, own = p.plavka || s.plavka || '';
    if (!p.kind) lastPl = own;
    const pl = p.kind ? (lastPl || own) : own;
    const t = sz(T.sizes, s), ends = [1, 2].map(n => ({ v: p['mpd' + n + '_val'], at: p['mpd' + n + '_at'] }));
    ends.forEach((e, k) => {
      if (e.v === '-') return; const bad = mpdBad(e.v); if (bad) t[k ? 'b' : 'a']++;
      const w = win(e.at); if (w < 0) return;
      const x = sz(W[w].sizes, s); if (!x.pls.has(pl)) x.pls.set(pl, { a: 0, b: 0 }); if (bad) x.pls.get(pl)[k ? 'b' : 'a']++;
    });
    if (ends[0].v !== '-' && ends[1].v !== '-') {
      const ok = !mpdBad(ends[0].v) && !mpdBad(ends[1].v);
      T.pass++;
      if (ok) T.good++;
      const lastAt = ends[0].at && ends[1].at
        ? (new Date(ends[0].at) > new Date(ends[1].at) ? ends[0].at : ends[1].at)
        : (ends[0].at || ends[1].at);
      const wi = win(lastAt);
      if (wi >= 0) {
        W[wi].pass++;
        if (ok) W[wi].good++;
      }
    }
  });
  const wt = i => {
    const w = W[i];
    let t = `${LB[i]}\nПрошло ${w.pass} ${trub(w.pass)}` + (w.pass ? `\nГодных (МПД) ${w.good} (${pc1(w.good, w.pass)}%)` : '');
    w.sizes.forEach(x => {
      t += '\n' + x.label;
      let totA = 0, totB = 0;
      x.pls.forEach((v, pl) => {
        t += `\nпл. ${pl || '—'}: МПД1 ${v.a}, МПД2 ${v.b}`;
        totA += v.a; totB += v.b;
      });
      if (x.pls.size > 1) {
        t += `\nИтого отсорт: МПД1 ${totA}, МПД2 ${totB}`;
      }
    });
    return t;
  };
  let tot = `Всего за смену\nПрошло ${T.pass} ${trub(T.pass)}` + (T.pass ? `\nГодных (МПД) ${T.good} (${pc1(T.good, T.pass)}%)` : ''); const tb = [...T.sizes.values()].map(x => `${x.label}\nОтсорт МПД1 ${x.a}\nОтсорт МПД2 ${x.b}`);
  if (tb.length) tot += '\n' + tb.join('\n\n');
  return `За смену ${sDate(view)} ${D ? 'день' : 'ночь'}\n\n` + [0, 1, 2].map(wt).join('\n\n') + '\n\n' + tot;
}

const cutsOf = p => (p.mpd1_val === 'ЗАК' ? 1 : 0) + (p.mpd2_val === 'ЗАК' ? 1 : 0);
const PROBE_AS_REP = true;
const FINAL_LETTERS = [V], FINAL_MINUS = true;
const hasL = (p, l) => p.uzk_def !== 'N' && p.uzk_def.includes(l);
const isRepP = p => p.kind === 'rep' || (PROBE_AS_REP && p.kind === 'probe');
const pc1 = (a, b) => b ? (Math.round(a / b * 1000) / 10).toFixed(1) : '0.0';
const nowHM = () => new Date(kNow()).toISOString().slice(11, 16);

function uzkGrp(arr) {
  const n = arr.length, bad = arr.filter(isBad).length;
  const cutsCount = arr.reduce((a, p) => a + cutsOf(p), 0);
  const ext = p => cutsOf(p) > 0 || !!p.curved;
  const reasons = p => [hasL(p, V), hasL(p, H), hasL(p, P), p.uzk_minus != null, ext(p)].filter(Boolean).length;
  const goodAll = arr.filter(p => !isBad(p) && !ext(p)).length;

  return {
    n, bad, ok: n - bad,
    vp: arr.filter(p => hasL(p, V)).length,
    np: arr.filter(p => hasL(p, H)).length,
    pp: arr.filter(p => hasL(p, P)).length,
    s: arr.filter(p => p.uzk_minus != null).length,
    extra: arr.filter(ext).length,
    cuts: cutsCount,
    goodAll, badAll: n - goodAll,
    comb: arr.filter(p => reasons(p) >= 2).length
  };
}

function uzkBlock(s, arr) {
  const rp = arr.filter(isRepP), F = uzkGrp(arr.filter(p => !p.kind)), R = uzkGrp(rp);
  const final = rp.filter(p => FINAL_LETTERS.some(l => hasL(p, l)) || (FINAL_MINUS && p.uzk_minus != null)).length;
  const mk = arr.filter(p => p.kind === 'repm'), M = { n: mk.length, bad: mk.filter(p => mpdBad(p.mpd1_val) || mpdBad(p.mpd2_val)).length }; M.ok = M.n - M.bad;
  const totalCuts = F.cuts + R.cuts;
  return {
    label: `${sNormDec(s.diameter)} x ${sNormDec(s.wall)}${sNormGrade(s.grade) ? ' ' + sNormGrade(s.grade) : ''}`.trim(),
    tol: s.tol == null ? 12.5 : s.tol,
    cut: totalCuts > 0,
    F, R, final, M,
    total: F.n + R.n + M.n,
    goodAll: F.goodAll + R.goodAll + M.ok,
    badAll: F.badAll + R.badAll + M.bad,
    abs: arr.filter(p => !isBad(p) && cutsOf(p) === 0 && p.mpd1_val === 'N' && p.mpd2_val === 'N').length
  };
}

function uzkBlocks(arr, info) {
  const g = new Map();
  arr.forEach(p => {
    const s = info(p) || {}, k = sNormKey(s);
    if (!g.has(k)) g.set(k, { s, arr: [] });
    else if (g.get(k).s.tol == null && s.tol != null) g.get(k).s = Object.assign({}, g.get(k).s, { tol: s.tol });
    g.get(k).arr.push(p);
  });
  return [...g.values()].map(x => uzkBlock(x.s, x.arr));
}

function uzkText(blocks, sh, at) {
  const L = [`КНК за смену ${letter(sh.shift_date, sh.shift_type)} · ${sDate(sh)} (${sh.shift_type === 'D' ? 'день' : 'ночь'}):`];
  blocks.forEach(b => {
    const ex = b.cut ? 'Подрез' : 'Кривая';
    L.push('', `${b.label}  ${b.tol}%`, `Всего за смену ${b.total}`, `Всего ГОДНЫХ ${b.goodAll} (${pc1(b.goodAll, b.total)}%)`, `Всего ОТСОРТОВ ${b.badAll} (${pc1(b.badAll, b.total)}%)`);
    
    const sec = (t, g) => {
      L.push('', `${t} ${g.n}`, `Отсорт (УЗК) ${g.bad} (${pc1(g.bad, g.n)}%)`, `Норма (УЗК) ${g.ok} (${pc1(g.ok, g.n)}%)`, `ВП ${g.vp}, НП ${g.np}, ПП ${g.pp}, S- ${g.s}`);
      if (g.extra > 0) {
        L.push(`${ex} ${g.extra}` + (b.cut ? `, подрезов ${g.cuts}` : ''), `Годное (УЗК + ${ex}) ${g.goodAll}`, `Отсорт (УЗК + ${ex}) ${g.badAll}`);
      }
      L.push(`Совместные ${g.comb}`);
    };

    if (b.F.n > 0) sec('Первично УЗК', b.F);
    if (b.R.n > 0) {
      sec('Повторно УЗК', b.R);
      L.push(`Окончательный БРАК ${b.final}`);
    }
    if (b.M.n > 0) {
      L.push('', `Повторно МПД ${b.M.n}`, `Норма (МПД) ${b.M.ok}`, `Отсорт (МПД) ${b.M.bad}`);
    }
    if (b.cut && (b.F.cuts + b.R.cuts > 0 || b.F.extra + b.R.extra > 0)) {
      L.push('', `Абсолютно годных (УЗК + МПД) ${b.abs}`, `Подрезов всего ${b.F.cuts + b.R.cuts} (труб ${b.F.extra + b.R.extra})`);
    }
  });
  return L.join('\n');
}

function drawBlock(b, caption) {
  const W = 750, rh = 38, pad = 14, lw = 520, vw = 90, x0 = pad, xv = x0 + lw, xp = xv + vw, ex = b.cut ? 'Подрез' : 'Кривая';
  const GR = '#bdbdd0', GR2 = '#a9a9bd', Y = '#f5e58b', GN = '#3fe03f', RD = '#e22222', GD = '#2fa046', PU = '#a98bf0', WH = '#ffffff';
  const row = (l, v, p, lc, vc) => ({ l, v, p: p || '', lc: lc || GR, vc: vc || GR });
  const sec = (t, g, fin) => [row(t, g.n, '', GR, GN), row('Отсорт (УЗК)', g.bad, pc1(g.bad, g.n) + '%', RD, RD), row('Норма (УЗК)', g.ok, pc1(g.ok, g.n) + '%', GD, GD), row('ВП', g.vp, '', GR, PU), row('НП', g.np, '', GR, PU), row('ПП', g.pp, '', GR, PU), row('S-', g.s, '', GR, PU),
    row(ex, g.extra, '', GR, PU)].concat(b.cut ? [row('Подрезов (всего)', g.cuts, '', GR, PU)] : [], [row(`Годное (УЗК + ${ex})`, g.goodAll, '', GR, WH), row(`Отсорт (УЗК + ${ex})`, g.badAll, '', GR, WH), row('Совместные', g.comb, '', GR, PU)], fin ? [row('Окончательный БРАК', b.final, '', GR, PU)] : []);
  const boxes = [[row('Всего за смену', b.total, '', GR, Y), row('Всего ГОДНЫХ', b.goodAll, pc1(b.goodAll, b.total) + '%', GR, Y), row('Всего ОТСОРТОВ', b.badAll, pc1(b.badAll, b.total) + '%', GR, Y)], sec('Первично УЗК', b.F, false), sec('Повторно УЗК', b.R, true),
    [row('Повторно МПД', b.M.n, '', GR2, PU), row('Норма (МПД)', b.M.ok, '', GR2, PU), row('Отсорт (МПД)', b.M.bad, '', GR2, PU)]];
  if (b.cut) boxes.push([row('Абсолютно годных (УЗК + МПД)', b.abs, '', GR, GN)]);
  const H0 = 34 + 46, Hh = H0 + boxes.reduce((a, x) => a + x.length * rh + 16, 0) + pad, c = document.createElement('canvas'); c.width = W; c.height = Hh;
  const g = c.getContext('2d'); g.fillStyle = '#eef0f6'; g.fillRect(0, 0, W, Hh); g.textBaseline = 'middle';
  g.fillStyle = '#555'; g.font = '16px Arial'; g.textAlign = 'left'; g.fillText(caption, x0, 18);
  g.fillStyle = '#000'; g.font = 'bold 28px Arial'; g.fillText(b.label, x0, 34 + 24); g.textAlign = 'center'; g.fillText(b.tol + '%', xv + vw / 2 + 20, 34 + 24);
  let y = H0; g.font = 'bold 23px Arial';
  boxes.forEach(bx => {
    const y0 = y;
    bx.forEach(r => {
      g.fillStyle = r.lc; g.fillRect(x0, y, lw, rh); g.fillStyle = r.vc; g.fillRect(xv, y, vw, rh); if (r.p) { g.fillStyle = GR; g.fillRect(xp, y, W - pad - xp, rh); }
      g.fillStyle = '#111'; g.textAlign = 'left'; g.fillText(r.l, x0 + 8, y + rh / 2 + 1); g.textAlign = 'center'; g.fillText(String(r.v), xv + vw / 2, y + rh / 2 + 1); if (r.p) g.fillText(r.p, xp + (W - pad - xp) / 2, y + rh / 2 + 1);
      y += rh;
    });
    g.strokeStyle = '#111'; g.lineWidth = 2.5; g.strokeRect(x0, y0, lw + vw, y - y0); y += 16;
  });
  return new Promise(res => c.toBlob(res, 'image/png'));
}
async function shareImgs(arr, info, sh, at) {
  const bl = uzkBlocks(arr, info); if (!bl.length) return toast('Нет данных для отчёта');
  const cap = `Отчёт · смена ${letter(sh.shift_date, sh.shift_type)} · ${sDate(sh)} ${sh.shift_type === 'D' ? 'день' : 'ночь'}`, files = [];
  for (let i = 0; i < bl.length; i++) files.push(new File([await drawBlock(bl[i], cap)], `otchet-${at.replace(':', '')}-${i + 1}.png`, { type: 'image/png' }));
  if (navigator.canShare && navigator.canShare({ files })) { try { await navigator.share({ files, title: 'Отчёт УЗК' }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  files.forEach(f => { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); }); toast('Картинки сохранены в загрузки');
}
const reportText = (arr = getStatPipes()) => role() === 'mpd' ? mpdReport() : uzkText(uzkBlocks(arr, p => sortOf(p.sort_id)), view, nowHM());
function rStat() {
  if (role() === 'mpd') {
    $('v-stat').innerHTML = shiftBar() + (pipes.length ? `<pre class="bg-white rounded-2xl p-4 shadow-sm whitespace-pre-wrap font-sans text-base border border-slate-200/80 dark:border-slate-800" style="user-select:text">${esc(mpdReport())}</pre>` + mb('share', 'Поделиться', 'bg-blue-600 text-white') + mb('copy', 'Копировать', 'bg-gray-300 dark:bg-slate-700 text-gray-800 dark:text-slate-200') : '<p class="text-center text-gray-400 py-8">Пока нет данных</p>');
    return;
  }

  const activePipes = getStatPipes();
  const limitVal = statLimit !== null ? statLimit : pipes.length;
  const ctrl = pipes.length ? `<div class="bg-white rounded-2xl p-3 shadow-sm flex items-center justify-between gap-2 border border-slate-200/80 dark:border-slate-800"><span class="text-sm font-semibold text-slate-700 dark:text-slate-200">Труб в отчёте УЗК:</span><div class="flex items-center gap-1.5"><input id="stat-limit" type="number" min="1" max="${pipes.length}" value="${limitVal}" class="w-20 border-2 p-1.5 rounded-xl text-center font-bold text-base font-num"><span class="text-xs text-gray-500 dark:text-slate-400">из ${pipes.length}</span>${statLimit !== null && statLimit < pipes.length ? `<button data-act="resetlimit" class="px-2 py-1 text-xs bg-gray-200 dark:bg-slate-700 rounded-lg font-semibold">сброс</button>` : ''}</div></div>` : '';

  $('v-stat').innerHTML = shiftBar() + ctrl + (pipes.length ? '<div id="rep-imgs" class="space-y-3"></div>' + mb('shareimg', '📷 Отправить картинку (как в Excel)', 'bg-blue-600 text-white') +
    `<pre class="bg-white rounded-2xl p-4 shadow-sm whitespace-pre-wrap font-sans text-sm border border-slate-200/80 dark:border-slate-800" style="user-select:text">${esc(reportText(activePipes))}</pre>` + mb('share', 'Поделиться текстом', 'bg-gray-300 dark:bg-slate-700 text-gray-800 dark:text-slate-200') + mb('copy', 'Копировать текст', 'bg-gray-300 dark:bg-slate-700 text-gray-800 dark:text-slate-200') : '<p class="text-center text-gray-400 py-8">Пока нет данных</p>');
  if (!pipes.length) return;

  const cap = `Отчёт · смена ${letter(view.shift_date, view.shift_type)} · ${sDate(view)}`;
  const box = $('rep-imgs');

  uzkBlocks(activePipes, p => sortOf(p.sort_id)).forEach(b => drawBlock(b, cap).then(bl => {
    if (!box || !box.isConnected) return;
    const i = document.createElement('img');
    i.src = URL.createObjectURL(bl);
    i.className = 'w-full rounded-2xl shadow-sm border border-slate-200/80 dark:border-slate-800';
    box.appendChild(i);
  }));
}
async function share(t, copyOnly) {
  if (!copyOnly && navigator.share) { try { await navigator.share({ text: t }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(t); toast('Скопировано'); } catch (e) { toast('Не удалось скопировать'); }
}

// ===== Архив =====
const pct = (a, b) => b ? Math.round(a / b * 1000) / 10 : 0;
const archChipCls = on =>
  'min-h-[42px] px-2 py-2 rounded-xl text-sm flex items-center justify-center whitespace-nowrap select-none transition-colors active:scale-95 ' +
  (on
    ? 'bg-blue-600 text-white font-bold shadow-sm'
    : 'bg-gray-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold');

function readArch() {
  if ($('a-from')) {
    arch.from = $('a-from').value;
    arch.to = $('a-to').value;
    arch.pl = $('a-pl').value.trim();
    if ($('a-sort')) arch.sort = $('a-sort').value;
  }
}

function updArchChips() {
  const v = $('v-arch');
  if (!v) return;
  v.querySelectorAll('[data-act="af"]').forEach(btn => {
    const on = arch[btn.dataset.k] === btn.dataset.v;
    btn.className = archChipCls(on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
}

async function archLoad() {
  if (role() !== 'admin' && ses.is_guest) return toast('Архив недоступен');
  readArch();
  const isAdm = role() === 'admin';
  const base = { p_from: arch.from, p_to: arch.to, p_plavka: arch.pl };
  let { data, error } = await db.rpc('archive_stats', Object.assign({}, base, {
    p_user_id: isAdm ? null : (ses.uid || null),
    p_admin_token: isAdm ? (ses.adm || null) : null
  }));
  if (error && (error.code === 'PGRST202' || /could not find the function/i.test(error.message || ''))) {
    ({ data, error } = await db.rpc('archive_stats', base));
  }
  if (error) return toast(error.message);
  arch.rows = (data || []).filter(r => !live(r.shift_date, r.shift_type));
  arch.det = null;
  rArch();
}

function rArchResults() {
  const box = $('a-res');
  if (!box) return;
  if (!arch.rows) {
    box.innerHTML = '<p class="text-center text-gray-400 py-4">Задайте фильтры и нажмите «Показать»</p>';
    return;
  }
  let rows = arch.rows.filter(r =>
    (!arch.letter || letter(r.shift_date, r.shift_type) === arch.letter) &&
    (!arch.type || r.shift_type === arch.type)
  );
  if (arch.sort === 'total') rows = rows.slice().sort((a, b) => b.total - a.total);
  else if (arch.sort === 'pct') rows = rows.slice().sort((a, b) => pct(b.bad, b.total) - pct(a.bad, a.total));
  const g = {};
  rows.forEach(r => {
    const l = letter(r.shift_date, r.shift_type);
    const x = g[l] = g[l] || { n: 0, t: 0, b: 0, z: 0 };
    x.n++; x.t += r.total; x.b += r.bad; x.z += r.zak;
  });
  const ks = Object.keys(g).sort();
  const mt = Math.max(...ks.map(k => g[k].t), 0);
  const mp = Math.max(...ks.map(k => pct(g[k].b, g[k].t)), 0);
  let h = ks.length
    ? `<div class="bg-white rounded-2xl p-4 shadow-sm overflow-x-auto border border-slate-200/80 dark:border-slate-800"><h3 class="font-bold mb-1">Сравнение смен (бригад)</h3><table class="w-full text-sm text-center"><tr class="text-gray-500 dark:text-slate-400 text-xs"><td>Смена</td><td>Смен</td><td>Подано</td><td>Брак</td><td>%</td><td>ЗАК</td></tr>` +
      ks.map(k => {
        const x = g[k], p = pct(x.b, x.t);
        return `<tr class="border-t"><td class="font-black">${k}</td><td>${x.n}</td><td class="font-num">${x.t}${x.t === mt && ks.length > 1 ? ' 🏆' : ''}</td><td class="font-num">${x.b}</td><td class="font-num">${p}${p === mp && mp > 0 && ks.length > 1 ? ' ⚠️' : ''}</td><td class="font-num">${x.z}</td></tr>`;
      }).join('') +
      '</table><div class="text-xs text-gray-500 dark:text-slate-400 mt-1">🏆 больше всего подано · ⚠️ выше % брака (УЗК: отсорт + минус)</div></div>'
    : '';
  h += rows.map(r => `<button type="button" data-act="aopen" data-id="${r.shift_id}" data-d="${r.shift_date}" data-t="${r.shift_type}" class="w-full text-left bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80 dark:border-slate-800"><div class="font-bold">${sTitle(r)}</div><div class="text-sm text-gray-600 dark:text-slate-300 font-num">подано ${r.total} · брак ${r.bad} (${pct(r.bad, r.total)}%) · S- ${r.minus} · ЗАК ${r.zak}</div></button>`).join('') || '<p class="text-center text-gray-400 py-4">Нет смен по фильтру</p>';
  box.innerHTML = h;
}

function rArch() {
  const v = $('v-arch');
  if (arch.det) return rArchDet(v);
  if (!$('a-res')) {
    const chip = (k, val, txt) => `<button type="button" data-act="af" data-k="${k}" data-v="${val}" aria-pressed="${arch[k] === val ? 'true' : 'false'}" class="${archChipCls(arch[k] === val)}">${txt}</button>`;
    v.innerHTML = `<div class="bg-white rounded-2xl p-4 shadow-sm space-y-3 border border-slate-200/80 dark:border-slate-800">` +
      `<div class="grid grid-cols-2 gap-2"><input id="a-from" type="date" value="${arch.from}" class="border-2 p-2 rounded-xl font-num"><input id="a-to" type="date" value="${arch.to}" class="border-2 p-2 rounded-xl font-num"></div>` +
      `<input id="a-pl" placeholder="Плавка (часть номера)" value="${esc(arch.pl)}" class="w-full border-2 p-2 rounded-xl font-num">` +
      `<div class="space-y-1"><div class="text-xs text-gray-500 dark:text-slate-400">Смена:</div><div class="grid grid-cols-5 gap-1.5">${chip('letter', '', 'Все')}${BR.slice().sort().map(l => chip('letter', l, l)).join('')}</div></div>` +
      `<div class="space-y-1"><div class="text-xs text-gray-500 dark:text-slate-400">Время:</div><div class="grid grid-cols-3 gap-1.5">${chip('type', '', 'Все')}${chip('type', 'D', '☀️ День')}${chip('type', 'N', '🌙 Ночь')}</div></div>` +
      `<div class="flex gap-2"><select id="a-sort" class="flex-1 border-2 p-2 rounded-xl font-num"><option value="date">Сортировка: по дате</option><option value="total">по количеству подано</option><option value="pct">по % брака</option></select></div>` +
      `${mb('aload', 'Показать', 'bg-blue-600 text-white')}</div><div id="a-res" class="space-y-3"></div>`;
    if ($('a-sort')) $('a-sort').value = arch.sort;
  } else {
    if ($('a-from') && $('a-from').value !== arch.from && document.activeElement !== $('a-from')) $('a-from').value = arch.from;
    if ($('a-to') && $('a-to').value !== arch.to && document.activeElement !== $('a-to')) $('a-to').value = arch.to;
    if ($('a-pl') && $('a-pl').value !== arch.pl && document.activeElement !== $('a-pl')) $('a-pl').value = arch.pl;
    if ($('a-sort') && $('a-sort').value !== arch.sort) $('a-sort').value = arch.sort;
    updArchChips();
  }
  rArchResults();
}

async function archOpen(id, d, t) {
  const a = await db.from('pipes').select('*, sortaments(plavka,diameter,wall,grade,tol,special)').eq('shift_id', id).order('seq');
  if (a.error) return toast(a.error.message);
  arch.det = { sh: { id, shift_date: d, shift_type: t }, rows: (a.data || []).map((p, i) => Object.assign(p, { seq: i + 1 })) }; arch.q = ''; rArch();
}

function rArchDet(v) {
  const { sh, rows } = arch.det, q = arch.q.toUpperCase();
  const f = rows.filter(p => !q || String(p.pipe_number || '').toUpperCase().includes(q) || [p.uzk_by, p.added_by, p.mpd1_by, p.mpd2_by].some(x => x && x.toUpperCase().includes(q)));
  const mr = (n, p) => `<div>МПД ${n}: <b>${esc(mLab(p['mpd' + n + '_val']))}</b> <span class="text-gray-500 dark:text-slate-400">— ${esc(p['mpd' + n + '_by'] || '—')} ${hhmm(p['mpd' + n + '_at'])}</span></div>`;
  v.innerHTML = `<div class="flex gap-2">${mb('aback', '‹ Назад', 'bg-gray-300 dark:bg-slate-700 text-gray-800 dark:text-slate-200 !py-2 !text-base')}${mb('ashare', 'Отчёт', 'bg-blue-600 text-white !py-2 !text-base')}${mb('ashareimg', '📷', 'bg-emerald-700 text-white !py-2 !text-base')}${role() === 'admin' ? mb('admshift', '🗑', 'bg-red-600 text-white !py-2 !text-base') : ''}</div><div class="font-bold px-1">${sTitle(sh)}</div>
    <input id="a-q" placeholder="Поиск: номер трубы или имя" value="${esc(arch.q)}" class="w-full border-2 p-2 rounded-xl font-num">` +
    f.map(p => { const s = p.sortaments || {}, sd = sNormDec(s.diameter), sw = sNormDec(s.wall), szTxt = (sd || sw) ? `${sd}×${sw}` : ''; return `<div class="bg-white rounded-xl p-3 shadow-sm border border-slate-200/80 dark:border-slate-800 text-sm"><div class="flex justify-between"><b class="font-num text-base">${p.seq}. ${esc(p.pipe_number)}${isTempPipe(p) ? ' <span class="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 font-bold">б/н</span>' : ''}</b><span class="text-gray-500 dark:text-slate-400 font-num">${esc((p.plavka || s.plavka) ? 'пл. ' + (p.plavka || s.plavka) : '')}${p.party ? ' п.' + esc(p.party) : ''}${p.kind ? ' · ' + ({ rep: 'повтор', probe: 'проба', repm: 'повтор МПД' }[p.kind]) : ''} ${esc(szTxt)}</span></div>
      <div>УЗК: <b>${esc(uLab(p))}</b>${p.uzk_minus != null ? ' · <b>' + esc(isOtk() ? 'S-' : 'S- ' + p.uzk_minus) + '</b>' : ''} <span class="text-gray-500 dark:text-slate-400">— ${esc(p.uzk_by || p.added_by || '—')} ${hhmm(p.uzk_at)}</span></div>${mr(1, p)}${mr(2, p)}</div>`; }).join('');
}

document.addEventListener('input', e => {
  if (e.target.id === 'a-q') {
    arch.q = e.target.value;
    const pos = e.target.selectionStart;
    rArchDet($('v-arch'));
    const n = $('a-q');
    if (n) { n.focus(); n.setSelectionRange(pos, pos); }
  }
});

document.addEventListener('change', e => {
  if (e.target.id === 'a-sort') {
    arch.sort = e.target.value;
    rArchResults();
  }
});
