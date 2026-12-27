// ===== Все кнопки =====
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-tab]'); if (t) return setTab(t.dataset.tab);
  const b = e.target.closest('[data-act]'); if (!b) return; const d = b.dataset;
  switch (d.act) {
    case 'ws': { const { data, error } = await db.rpc('ws_join', { p_pass: $('w-pass').value }); if (error) return toast(error.message); if (data === 'none') return startWs(); if (data === 'wrong') return toast('Неверный пароль цеха'); ses = { ws: true }; saveS(); return toUsers(); }
    case 'users': return toUsers();
    case 'etalons': return typeof openEtalons === 'function' ? openEtalons() : toast('Модуль эталонов не загружен');
    case 'jdown': return window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
    case 'addend': { const last = pipes[pipes.length - 1]; if (!last) return; return insModal(last.id, { kind: last.kind || '' }); }
    case 'seltoggle': sel.on = true; sel.ids.clear(); sel.last = null; sel.range = false; selBar(); return rList();
    case 'selcancel': sel.on = false; sel.ids.clear(); selBar(); return rList();
    case 'selrange': sel.range = !sel.range; return selBar();
    case 'selbelow': { const j = pipes.findIndex(x => x.id === (sel.last || [...sel.ids][0])); if (j < 0) return toast('Сначала отметьте первую трубу'); const sid = pipes[j].sort_id; for (let k = j; k < pipes.length && pipes[k].sort_id === sid; k++) sel.ids.add(pipes[k].id); selBar(); return rList(); }
    case 'seldel': {
      if (!sel.ids.size) return toast('Ничего не выбрано'); if (!confirm('Удалить труб: ' + sel.ids.size + '? Нумерация ниже сдвинется.')) return;
      const ids = [...sel.ids], { error } = await db.rpc('delete_pipes', { p_ids: ids }); if (error) return toast(error.message);
      sel.on = false; sel.ids.clear(); selBar(); toast('Удалено: ' + ids.length); return collapseRows(ids, () => fetchAll());
    }
    case 'setfilter': listFilter = d.f; return rList();
    case 'bnmode': {
      bnMode = d.v === '1';
      if ($('kinds')) {
        if (bnMode) { curKind = ''; $('kinds').innerHTML = kindChips(''); }
        $('kinds').style.display = bnMode ? 'none' : 'flex';
      }
      $('f-nums-wrap').style.display = bnMode ? 'none' : 'block';
      $('f-bn-wrap').style.display = bnMode ? 'block' : 'none';
      $('f-btn-nums').className = `flex-1 py-2 rounded-lg ${bnMode ? 'text-slate-600 dark:text-slate-300' : 'bg-blue-600 text-white font-bold'}`;
      $('f-btn-bn').className = `flex-1 py-2 rounded-lg ${bnMode ? 'bg-blue-600 text-white font-bold' : 'text-slate-600 dark:text-slate-300'}`;
      updBnPrev();
      return;
    }
    case 'bncnt': $('f-bn-cnt').value = d.v; return updBnPrev();
    case 'rnopen': return rnOpen('batch');
    case 'selrename': return rnOpen('sel');
    case 'rnapply': return applyBatchRename();
    case 'toggletab':
      if (e.target.checked) delete hiddenTabs[d.k]; else hiddenTabs[d.k] = 1;
      saveHiddenTabs();
      navUpd();
      return;
    case 'tabswork':
      hiddenTabs = {};
      allTabsDef().forEach(([k]) => { if (!ALWAYS_TABS.has(k)) hiddenTabs[k] = 1; });
      saveHiddenTabs();
      navUpd();
      rSet();
      toast('Оставлены только Список и Опции');
      return;
    case 'tabsall':
      hiddenTabs = {};
      saveHiddenTabs();
      navUpd();
      rSet();
      toast('Все вкладки показаны');
      return;
    case 'togglecompact':
      navCompact = e.target.checked;
      localStorage.setItem('navCompact', navCompact ? '1' : '0');
      navUpd();
      return;
    case 'kind': {
      curKind = d.k;
      $('kinds').innerHTML = kindChips(curKind);
      if (['rep', 'repm', 'probe'].includes(curKind)) {
        if ($('f-sel') && $('f-nums') && $('f-xp')) {
          const nums = expand($('f-nums').value);
          if (nums.length === 1) {
            const info = await lookupPrimaryPipeGlobal(nums[0], $('f-sel').value, curKind === 'probe');
            if (info) {
              $('f-xp').value = info.plavka;
              $('f-xa').value = info.party;
              toast(`Подтянуты плавка (${info.plavka}) и партия (${info.party}) ${info.infoStr}`);
            }
          }
        }
        if ($('i-num') && $('i-pl')) {
          const modalBtn = document.querySelector('[data-act="insgo"]');
          const insAfterId = modalBtn ? modalBtn.dataset.id : null;
          const basePipe = pipes.find(x => x.id === insAfterId);
          if (basePipe) {
            const nums = expand($('i-num').value);
            if (nums.length === 1) {
              const info = await lookupPrimaryPipeGlobal(nums[0], basePipe.sort_id, curKind === 'probe');
              if (info) {
                $('i-pl').value = info.plavka;
                $('i-pa').value = info.party;
                toast(`Подтянуты плавка (${info.plavka}) и партия (${info.party}) ${info.infoStr}`);
              }
            }
          }
        }
      }
      return;
    }
    case 'esave': { const v = $('e-num').value.trim().toUpperCase(); if (!v) return; if (!['rep', 'repm', 'probe'].includes(curKind) && pipes.some(x => x.id !== d.id && x.pipe_number === v && !['rep', 'repm', 'probe'].includes(x.kind))) return toast('Такой номер уже есть.'); patch(d.id, { pipe_number: v, kind: curKind || null, plavka: $('e-pl').value.trim() || null, party: $('e-pa').value.trim() || null }); return closeM(); }
    case 'insform': return insModal(d.id);
    case 'insgo': {
      const p = pipes.find(x => x.id === d.id), nums = expand($('i-num').value); if (!p || !nums.length) return toast('Введите номер трубы');
      const s = sortOf(p.sort_id) || {}, pl = $('i-pl').value.trim(), pa = $('i-pa').value.trim(), kind = curKind;
      const have = new Set(pipes.map(x => x.pipe_number)), fresh = ['rep', 'repm', 'probe'].includes(kind) ? nums : nums.filter(n => !have.has(n)); if (!fresh.length) return toast('Эти номера уже есть в смене.');
      let last = null, done = 0;
      for (let i = 0; i < fresh.length; i++) {
        const { data, error } = await db.rpc('insert_pipe', { p_shift: view.id, p_sort: p.sort_id, p_after: p.seq + i, p_number: fresh[i], p_plavka: pl === (s.plavka || '') ? '' : pl, p_party: pa === (s.party || '') ? '' : pa, p_kind: kind, p_by: ses.name });
        if (error) { toast(/duplicate|unique/i.test(error.message) ? 'Такой номер уже есть.' : error.message); break; } last = data; done++;
      }
      if (done) { closeM(); toast('Вставлено: ' + done + ' шт.'); } await fetchAll(); return;
    }
    case 'acc': look.acc = d.v; saveLook(); applyLook(); return rSet();
    case 'wp': if (d.v === 'photo' && !localStorage.getItem('wpimg')) return toast('Сначала выберите фото кнопкой ниже'); look.wp = d.v; saveLook(); applyLook(); return rSet();
    case 'cmode': cal.mode = d.v; return rCal(true);
    case 'ckind': cal.kind = d.v; return rCal(true);
    case 'cprev': case 'cnext': { const [y, m] = cal.m.split('-').map(Number), n = new Date(Date.UTC(y, m - 1 + (d.act === 'cnext' ? 1 : -1)), 1); cal.m = n.toISOString().slice(0, 7); cal.fresh = false; return rCal(); }
    case 'nsend': {
      const text = $('n-text').value.trim(); if (!text && !cal.file) return; let photo = null;
      if (cal.file) { try { const blob = await shrink(cal.file, 1000, .72), path = `${cal.day}/${crypto.randomUUID()}.jpg`; const { error } = await db.storage.from('daynotes').upload(path, blob, { contentType: 'image/jpeg' }); if (error) return toast('Фото не загрузилось: ' + error.message); photo = path; } catch (er) { return toast('Не удалось обработать фото'); } }
      const { error } = await db.from('day_notes').insert({ day: cal.day, user_id: ses.uid, name: ses.name, avatar: ses.avatar, text, photo }); if (error) return toast(error.message);
      cal.notes[cal.day] = (cal.notes[cal.day] || 0) + 1; rCal(true); return calDay(cal.day);
    }
    case 'ndel': { await db.from('day_notes').delete().eq('id', d.id); if (d.p) db.storage.from('daynotes').remove([d.p]); cal.notes[cal.day] = Math.max(0, (cal.notes[cal.day] || 1) - 1); rCal(true); return calDay(cal.day); }
    case 'admform': return startUI('adm');
    case 'admback': return toUsers();
    case 'admlogin': return doAdminLogin();
    case 'admfirst': {
      const a = $('af-new').value; if (a.length < 4 || a === 'admin') return toast('Минимум 4 символа и не «admin»'); if (a !== $('af-new2').value) return toast('Пароли не совпадают');
      const { data, error } = await db.rpc('admin_set_pass', { p_old: st.admOld, p_new: a }); if (error) return toast(error.message); if (!data) return toast('Не удалось сменить пароль');
      lockModal = false; closeM(); toast('Пароль администратора изменён'); const { data: ex } = await db.rpc('ws_exists'); if (!ex) wsModal(); return;
    }
    case 'admwsform': return wsModal();
    case 'admws': { if (await admRpc('admin_ws_set', { p_new: $('a-ws').value })) { closeM(); toast('Пароль цеха сохранён'); if (tab === 'admin') rAdmin(); } return; }
    case 'admpass': { const { data, error } = await db.rpc('admin_set_pass', { p_old: $('ap-old').value, p_new: $('ap-new').value }); if (error) return toast(error.message); return toast(data ? 'Пароль администратора изменён' : 'Неверный текущий пароль'); }
    case 'uzkmode': localStorage.setItem('uzkMode', d.v); sel.on = false; sel.ids.clear(); selBar(); return setTab(tab === 'sort' && d.v === 'view' ? 'list' : tab);
    case 'admarch': case 'admarchall': {
      const all = d.act === 'admarchall', d0 = all ? null : $('ar-before').value; if (!all && !d0) return toast('Выберите дату');
      if (!confirm(all ? 'Удалить ВЕСЬ архив смен?' : 'Удалить из архива все смены раньше ' + fd(d0) + '?')) return;
      const { data, error } = await db.rpc('admin_clear_archive', { p_token: ses.adm, p_before: d0 }); if (error) return toast(error.message);
      if (data < 0) return toast('Сессия администратора устарела'); arch.rows = null; arch.det = null; return toast('Удалено смен: ' + data);
    }
    case 'admshift': { if (!confirm('Удалить эту смену из архива?')) return; if (await admRpc('admin_delete_shift', { p_id: arch.det.sh.id })) { arch.det = null; arch.rows = null; toast('Смена удалена'); rArch(); } return; }
    case 'admrel': { if (await admRpc('admin_release_user', { p_id: d.id })) toast('Вход для этой учётки освобождён'); return; }
    case 'admapprove': { if (await admRpc('admin_approve_user', { p_id: d.id, p_approved: true })) { toast('Пользователь утверждён'); rAdmin(); } return; }
    case 'grole':
      window._gRole = d.r;
      return rSet();
    case 'mkgust': {
      const gn = ($('g-name') && $('g-name').value || '').trim();
      const gr = window._gRole || 'mpd';
      const { data, error } = await db.rpc('create_app_invite', {
        p_kind: 'guest', p_role: gr, p_guest_name: gn || null,
        p_admin_token: ses.adm || null, p_creator_id: ses.uid || null, p_creator_sid: SID
      });
      if (error) return toast(error.message);
      if (!data || !data.ok) return toast('Не удалось создать приглашение: ' + ((data && data.error) || 'ошибка'));
      if ($('g-name')) $('g-name').value = '';
      return inviteShareModal(data);
    }
    case 'admmkinv': {
      const { data, error } = await db.rpc('create_app_invite', {
        p_kind: 'member', p_role: d.r, p_guest_name: null,
        p_admin_token: ses.adm, p_creator_id: null, p_creator_sid: null
      });
      if (error) return toast(error.message);
      if (!data || !data.ok) return toast('Не удалось создать инвайт: ' + ((data && data.error) || 'ошибка'));
      rAdmin();
      return inviteShareModal(data);
    }
    case 'admrevinv': {
      if (await admRpc('admin_revoke_app_invite', { p_id: d.id })) { toast('Приглашение отозвано'); rAdmin(); }
      return;
    }
    case 'invshare': {
      if (navigator.share) { try { await navigator.share({ title: d.t, text: d.t + '\n' + d.u }); return; } catch (er) { if (er.name === 'AbortError') return; } }
      return share(d.u, true);
    }
    case 'invcopy': return share(d.u, true);
    case 'invav': {
      st.nm = ($('inv-name') && $('inv-name').value) || '';
      st.av = d.a;
      return startUI('invite');
    }
    case 'invredeem': {
      const iv = st.inv || {};
      const nm = iv.kind === 'member' ? (($('inv-name') && $('inv-name').value) || '').trim() : (iv.guest_name || '');
      if (iv.kind === 'member' && nm.length < 2) return toast('Имя — минимум 2 символа');
      const { data, error } = await db.rpc('redeem_app_invite', {
        p_token: st.invTok, p_name: nm, p_avatar: st.av, p_sid: SID
      });
      if (error) return toast(error.message);
      if (!data || !data.ok) {
        const em = { name_taken: 'Такое имя уже занято', name_reserved: 'Это имя зарезервировано', expired: 'Срок ссылки истёк', used: 'Ссылка уже использована', revoked: 'Приглашение отозвано', bad_name: 'Имя должно быть от 2 до 30 символов' }[data && data.error] || 'Ошибка входа';
        return toast(em);
      }
      try { history.replaceState(null, '', location.pathname); } catch (er) {}
      if (data.approved === false) {
        toast('Заявка отправлена! Вашу учётку утвердит администратор.');
        return toUsers();
      }
      ses = { ws: true, uid: data.user_id, name: data.name, avatar: data.avatar, role: data.role, pin: false, is_guest: !!data.is_guest };
      saveS();
      return enter();
    }
    case 'admedit': return admEditModal(d.id);
    case 'admrole': {
      admEditRole = d.r;
      const box = $('ae-roles');
      if (box) box.innerHTML = Object.keys(ROLES).map(r => `<button data-act="admrole" data-r="${r}" class="py-2.5 rounded-xl font-bold ${r === admEditRole ? 'bg-blue-600 text-white' : 'bg-gray-200 dark:bg-slate-700 text-gray-700 dark:text-slate-200'}">${ROLES[r]}</button>`).join('');
      return;
    }
    case 'admeditsave': {
      const name = ($('ae-name') && $('ae-name').value || '').trim();
      if (name.length < 2) return toast('Имя — минимум 2 символа');
      const { data, error } = await db.rpc('admin_update_user', { p_token: ses.adm, p_id: d.id, p_name: name, p_role: admEditRole });
      if (error) return toast(error.message);
      if (data === 'bad_token') return toast('Сессия администратора устарела — войдите заново');
      if (data === 'name_taken') return toast('Такое имя уже занято');
      if (data === 'name_reserved') return toast('Это имя зарезервировано');
      if (data !== 'ok') return toast('Не удалось сохранить: ' + data);
      closeM();
      toast('Сохранено');
      return rAdmin();
    }
    case 'pushon': return pushEnable();
    case 'pushoff': return pushOff();
    case 'pushtest': { const r = await sendPush([ses.role], '🔔 Проверка', 'Если вы видите это — уведомления работают', { onlyUser: ses.uid, tag: 'test' }); return toast(r.error ? 'Ошибка: ' + r.error : r.sent ? 'Отправлено, ждите уведомление' : !r.subs ? 'Подписка не найдена' : 'Не доставлено'); }
    case 'banner': return sendBanner(d.i, d.t);
    case 'bannercustom': { const t = $('b-text').value.trim(); if (!t) return toast('Введите текст'); $('b-text').value = ''; return sendBanner('📣', t); }
    case 'brakx': $('brak').classList.add('hidden'); return;
    case 'admdel': { if (!confirm('Удалить эту учётную запись?')) return; if (await admRpc('admin_delete_user', { p_id: d.id })) { toast('Учётная запись удалена'); rAdmin(); } return; }
    case 'admreset': { if (await admRpc('admin_reset_pin', { p_id: d.id })) { toast('Пароль учётки сброшен'); rAdmin(); } return; }
    case 'admclear': { if (!confirm('Удалить всю переписку в чате?')) return; if (await admRpc('admin_clear_chat', {})) { msgs = []; toast('Чат очищен'); } return; }
    case 'delme': return modal('<h3 class="font-bold text-center text-lg">Удалить учётную запись «' + esc(ses.name) + '»?</h3>' + (ses.pin ? inp('d-pin', 'Пароль учётки', 'type="password"') : '') + mb('delmego', 'Удалить навсегда', 'bg-red-600 text-white') + mb('close', 'Отмена', 'text-gray-500'));
    case 'delmego': { const { data, error } = await db.rpc('delete_user', { p_id: ses.uid, p_pin: $('d-pin') ? $('d-pin').value : '' }); if (error) return toast(error.message); if (!data) return toast('Неверный пароль учётки'); closeM(); toast('Учётная запись удалена'); return logout(); }
    case 'newuser': st.nm = ''; return startUI('new');
    case 'av': st.nm = $('n-name').value; st.av = d.a; return startUI('new');
    case 'create': { const name = $('n-name').value.trim(); if (name.length < 2) return toast('Имя — минимум 2 символа'); if (st.users.some(u => normName(u.name) === normName(name)) || ['admin', 'администратор', 'трубоша', 'бот', 'bot'].includes(normName(name))) return toast('Такое имя уже есть'); const { data, error } = await db.rpc('register_user', { p_name: name, p_avatar: st.av }); if (error) return toast(/name_taken/.test(error.message) ? 'Такое имя уже есть' : error.message); st.pick = { id: data, name, avatar: st.av, has_pin: false }; return startUI('role'); }
    case 'pick': { const u = st.users.find(x => x.id === d.id); if (u && u.approved === false) return toast('Учётная запись ожидает подтверждения администратора'); st.pick = u; return startUI('role'); }
    case 'role': st.role = d.r; { const pin = $('l-pin') && $('l-pin').value; startUI('role'); if (pin) $('l-pin').value = pin; return; }
    case 'login': return doLogin();
    case 'logout': return logout();
    case 'theme': return setTheme({ auto: 'day', day: 'night', night: 'auto' }[theme]);
    case 'themeset': return setTheme(d.v);
    case 'online': return onlineModal();
    case 'vs': view = d.id === cur.id ? cur : grace; return fetchAll();
    case 'close': if (lockModal) return; return closeM();
    case 'alertx': return hideAlert();
    case 'alerttest': return showAlert('', true);
    case 'mpdset': setMpd(d.id, d.c, d.v); return closeM();
    case 'uzkt': { const p = pipes.find(x => x.id === d.id), c0 = p.uzk_def === 'N' ? '' : p.uzk_def, nw = L.filter(l => c0.includes(l) !== (l === d.l)).join(''); await setUzk(d.id, { uzk_def: nw || 'N' }); return uzkModal(d.id); }
    case 'uzkset': setUzk(d.id, { uzk_def: 'N' }); return closeM();
    case 'minsave': { const v = parseFloat($('m-val').value.replace(',', '.')); if (!(v > 0)) return toast('Введите толщину числом'); setUzk(d.id, { uzk_minus: v }); return closeM(); }
    case 'minreset': setUzk(d.id, { uzk_minus: null }); return closeM();
    case 'edel': { if (!confirm('Удалить трубу? Нумерация ниже сдвинется.')) return; closeM(); const { error } = await db.rpc('delete_pipe', { p_id: d.id }); if (error) return toast(error.message); return collapseRows([d.id], () => fetchAll()); }
    case 'mpdnext': return scrollToNextMpd();
    case 'sortform': return sortForm(d.next);
    case 'sortsave': return sortSave();
    case 'sortdel': { if (!confirm('Удалить сортамент вместе со всеми его трубами?')) return; const { error } = await db.rpc('delete_sortament', { p_id: d.id }); if (error) return toast(error.message); return fetchAll(); }
    case 'resetlimit': statLimit = null; return rStat();
    case 'shareimg': return shareImgs(getStatPipes(), p => sortOf(p.sort_id), view, nowHM());
    case 'share': return share(reportText(getStatPipes()), false);
    case 'copy': return share(reportText(getStatPipes()), true);
    case 'af': readArch(); arch[d.k] = d.v; return rArch();
    case 'aload': return archLoad();
    case 'aopen': return archOpen(d.id, d.d, d.t);
    case 'aback': arch.det = null; return rArch();
    case 'ashare': return share(uzkText(uzkBlocks(arch.det.rows, p => p.sortaments), arch.det.sh, arch.det.sh.shift_type === 'D' ? '19:00' : '07:00'), false);
    case 'ashareimg': return shareImgs(arch.det.rows, p => p.sortaments, arch.det.sh, arch.det.sh.shift_type === 'D' ? '19:00' : '07:00');
    case 'send': return sendMsg();
    case 'msgdel': {
      if (!confirm('Удалить сообщение?')) return;
      const { error } = await db.from('messages').delete().eq('id', d.id);
      if (error) return toast(error.message);
      msgs = msgs.filter(m => m.id !== d.id);
      return rChat();
    }
    case 'pin': return pinModal();
    case 'pinsave': { const { data, error } = await db.rpc('set_pin', { p_id: ses.uid, p_new: $('p-new').value, p_old: $('p-old') ? $('p-old').value : '' }); if (error) return toast(error.message); if (!data) return toast('Неверный текущий пароль'); ses.pin = !!$('p-new').value; saveS(); closeM(); toast(ses.pin ? 'Пароль установлен' : 'Пароль убран'); return render(true); }
  }
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'chat-in') sendMsg(); });
$('modal').addEventListener('click', e => { if (e.target.id === 'modal' && !lockModal) closeM(); });

// ===== Старт =====
async function init() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  applyTheme();
  if (typeof layoutVars === 'function') layoutVars();
  await initCacheDB();
  syncArchiveCache();
  const c = window.APP_CONFIG || {};
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(c.url || '') || (c.key || '').length < 20) { setStatus('Нет ключей', 'bg-red-600'); return; }
  db = window.supabase.createClient(c.url, c.key);
  setStatus('Готово', 'bg-emerald-700');
  alertInit();
  window.addEventListener('resize', layoutVars);
  window.addEventListener('pagehide', flushAll); document.addEventListener('visibilitychange', () => { if (document.hidden) flushAll(); });
  
  window.addEventListener('online', () => { 
    updQueueBadge();
    flushPendingQ();
    syncArchiveCache();
    if (ses.uid && view) fetchAll(); 
  });
  window.addEventListener('offline', updQueueBadge);

  const invParam = new URLSearchParams(location.search).get('invite');
  if (invParam) {
    st.invTok = invParam;
    const { data, error } = await db.rpc('check_app_invite', { p_token: invParam });
    st.inv = error ? { ok: false, error: 'not_found' } : (data || { ok: false, error: 'not_found' });
    startUI('invite');
  } else if (ses.uid) enter(); else toUsers();
  document.addEventListener('visibilitychange', () => { if (!document.hidden && ses.uid && cur) { heartbeat(); rollover(); fetchAll(); loadMsgs(); } });
}
try { init(); } catch (e) { setStatus('ОШИБКА', 'bg-red-600'); showErr(e.message); }
