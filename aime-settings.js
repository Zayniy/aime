/*
 * AIME · 设置中心
 * Splash, my ball, home and my space appearance all share one model.
 * Uploaded pictures are compressed and saved only in this browser.
 */
(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const HOME_SMALL = [
    ['zayniy', 'Zayniy', '左上角 · 你的公开页入口'],
    ['role', '角色', '右上角 · 角色吧唧列表'],
    ['settings', '设置', '左下角 · 外观设置中心'],
    ['game', '小游戏', '右下角 · 捏捏屋 · 合合罐'],
    ['more', '…（更多）', '最下方 · 待安排'],
  ];
  const SPACE_ORBS = [
    ['mood', '心情', '活页心情纸'],
    ['moments', '朋友圈', '我的朋友圈'],
    ['chat', '聊天', '本地聊天本'],
    ['universe', '爱宇宙', '小球的小空间'],
    ['letter', '信件', '信封和信纸'],
  ];

  function readFileAsDataURL(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = () => reject(new Error('file-read'));
      r.readAsDataURL(file);
    });
  }
  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('image-decode'));
      img.src = src;
    });
  }
  async function compressImage(file, { maxSide = 1600, quality = .8, square = false, preserveAlpha = false } = {}) {
    if (!file || !file.type || !file.type.startsWith('image/')) throw new Error('not-image');
    if (file.size > 25 * 1024 * 1024) throw new Error('too-big');
    const img = await loadImage(await readFileAsDataURL(file));
    if (!img.naturalWidth || !img.naturalHeight) throw new Error('empty-image');
    let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
    if (square) {
      const side = Math.min(sw, sh);
      sx = (sw - side) / 2; sy = (sh - side) / 2; sw = sh = side;
    }
    const scale = Math.min(1, maxSide / Math.max(sw, sh));
    const cw = Math.max(1, Math.round(sw * scale)), ch = Math.max(1, Math.round(sh * scale));
    const canvas = document.createElement('canvas'); canvas.width = cw; canvas.height = ch;
    const c = canvas.getContext('2d');
    if (!preserveAlpha) { c.fillStyle = '#FFFFFF'; c.fillRect(0, 0, cw, ch); }
    c.drawImage(img, sx, sy, sw, sh, 0, 0, cw, ch);
    return canvas.toDataURL(preserveAlpha ? 'image/webp' : 'image/jpeg', quality);
  }
  function imageError(err) { return err && err.message === 'too-big' ? '这张图太大了，换张小一点的吧' : '这张图片读不出来，换一张试试'; }

  /* ── 我的主题：整套外观（含文字、图片背景）存进本机 IndexedDB ── */
  const THEME_DB = 'aime-themes', THEME_DB_VERSION = 1, THEME_STORE = 'themes';
  const BACKUP_DBS = [
    { name: 'aime-chat', version: 1, stores: [
      { name: 'conversations', keyPath: 'id', indexes: [['updatedAt', 'updatedAt']] },
      { name: 'messages', keyPath: 'id', indexes: [['conversationId', 'conversationId'], ['createdAt', 'createdAt']] },
      { name: 'stickers', keyPath: 'id' },
    ] },
    { name: 'aime-role', version: 1, stores: [{ name: 'favorites', keyPath: 'charId' }] },
    { name: 'aime-universe', version: 1, stores: [{ name: 'state', keyPath: 'id' }] },
    { name: 'aime-story', version: 1, stores: [{ name: 'stories', keyPath: 'id' }] },
    { name: THEME_DB, version: THEME_DB_VERSION, stores: [{ name: THEME_STORE, keyPath: 'id' }] },
  ];
  let themeDbPromise = null;
  function ensureBackupSchema(db, def) {
    def.stores.forEach(s => {
      if (!db.objectStoreNames.contains(s.name)) {
        const store = db.createObjectStore(s.name, { keyPath: s.keyPath });
        (s.indexes || []).forEach(([name, keyPath, options]) => store.createIndex(name, keyPath, options || {}));
      }
    });
  }
  function openNamedDb(def) {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) { reject(new Error('indexeddb-unavailable')); return; }
      const req = indexedDB.open(def.name, def.version || 1);
      req.onupgradeneeded = () => { try { ensureBackupSchema(req.result, def); } catch (_) {} };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('indexeddb-open'));
      req.onblocked = () => reject(new Error('indexeddb-blocked'));
    });
  }
  function openThemeDb() {
    if (themeDbPromise) return themeDbPromise;
    themeDbPromise = openNamedDb(BACKUP_DBS.find(d => d.name === THEME_DB)).catch(err => { themeDbPromise = null; throw err; });
    return themeDbPromise;
  }
  function idbRequest(req) {
    return new Promise((resolve, reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error || new Error('indexeddb-request')); });
  }
  function idbTxDone(tx) {
    return new Promise((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error || new Error('indexeddb-transaction')); tx.onabort = () => reject(tx.error || new Error('indexeddb-abort')); });
  }
  function makeThemeId() { return 'theme_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7); }
  async function readThemeLibrary() {
    const db = await openThemeDb();
    const all = await idbRequest(db.transaction(THEME_STORE, 'readonly').objectStore(THEME_STORE).getAll());
    return Array.isArray(all) ? all.sort((a, b) => (Number(b.savedAt) || 0) - (Number(a.savedAt) || 0)) : [];
  }
  async function putThemeRecord(record) {
    const db = await openThemeDb(); const tx = db.transaction(THEME_STORE, 'readwrite'); tx.objectStore(THEME_STORE).put(record); await idbTxDone(tx);
  }
  async function removeThemeRecord(id) {
    const db = await openThemeDb(); const tx = db.transaction(THEME_STORE, 'readwrite'); tx.objectStore(THEME_STORE).delete(id); await idbTxDone(tx);
  }
  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = () => reject(r.error || new Error('blob-read')); r.readAsDataURL(blob); });
  }
  async function encodeBackupValue(value) {
    if (value instanceof Blob) return { __aimeBackupBlob: true, dataUrl: await blobToDataUrl(value) };
    if (value instanceof Date) return { __aimeBackupDate: true, value: value.toISOString() };
    if (Array.isArray(value)) { const out = []; for (const item of value) out.push(await encodeBackupValue(item)); return out; }
    if (value && typeof value === 'object') { const out = {}; for (const [k, v] of Object.entries(value)) out[k] = await encodeBackupValue(v); return out; }
    return value;
  }
  async function decodeBackupValue(value) {
    if (Array.isArray(value)) { const out = []; for (const item of value) out.push(await decodeBackupValue(item)); return out; }
    if (value && typeof value === 'object') {
      if (value.__aimeBackupBlob) { const res = await fetch(value.dataUrl); return res.blob(); }
      if (value.__aimeBackupDate) return new Date(value.value);
      const out = {}; for (const [k, v] of Object.entries(value)) out[k] = await decodeBackupValue(v); return out;
    }
    return value;
  }
  async function existingDatabaseNames() {
    if (typeof indexedDB.databases !== 'function') return null;
    try { return new Set((await indexedDB.databases()).map(d => d.name)); } catch (_) { return null; }
  }
  async function buildFullBackup() {
    const local = {};
    for (let i = 0; i < localStorage.length; i++) { const key = localStorage.key(i); if (key && key.startsWith('aime.')) local[key] = localStorage.getItem(key) || ''; }
    const existing = await existingDatabaseNames(); const databases = {};
    for (const def of BACKUP_DBS) {
      if (existing && !existing.has(def.name)) continue;
      let db = null;
      try {
        db = await openNamedDb(def); const stores = {};
        for (const store of def.stores) {
          if (!db.objectStoreNames.contains(store.name)) continue;
          const rows = await idbRequest(db.transaction(store.name, 'readonly').objectStore(store.name).getAll());
          const encoded = []; for (const row of rows) encoded.push(await encodeBackupValue(row)); stores[store.name] = encoded;
        }
        databases[def.name] = { stores };
      } catch (_) { /* skip a database that can't be read; other data still exports */ }
      finally { if (db) db.close(); }
    }
    return { app: 'aime', kind: 'backup', version: 1, exportedAt: new Date().toISOString(), localStorage: local, databases };
  }
  function backupFileName() {
    const d = new Date(), pad = n => String(n).padStart(2, '0');
    return 'AIME-backup-' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + '.json';
  }
  async function restoreDatabase(def, sourceStores) {
    const db = await openNamedDb(def); const stores = sourceStores && typeof sourceStores === 'object' ? sourceStores : {};
    for (const storeDef of def.stores) {
      if (!db.objectStoreNames.contains(storeDef.name)) continue;
      const rows = Array.isArray(stores[storeDef.name]) ? stores[storeDef.name] : [];
      const decoded = []; for (const row of rows) decoded.push(await decodeBackupValue(row));
      const tx = db.transaction(storeDef.name, 'readwrite'); const os = tx.objectStore(storeDef.name); os.clear();
      for (const row of decoded) { try { os.put(row); } catch (_) {} }
      await idbTxDone(tx);
    }
    db.close();
  }
  async function restoreFullBackup(backup) {
    const local = backup && backup.localStorage && typeof backup.localStorage === 'object' ? backup.localStorage : {};
    const remove = []; for (let i = 0; i < localStorage.length; i++) { const key = localStorage.key(i); if (key && key.startsWith('aime.')) remove.push(key); }
    remove.forEach(key => localStorage.removeItem(key));
    Object.entries(local).forEach(([key, value]) => { if (/^aime\./.test(key) && typeof value === 'string') localStorage.setItem(key, value); });
    const databases = backup.databases && typeof backup.databases === 'object' ? backup.databases : {};
    for (const def of BACKUP_DBS) await restoreDatabase(def, databases[def.name] && databases[def.name].stores);
  }

  window.AIMESettings = {
    create(ctx) {
      const { navigate, showToast, goBack, exitSite } = ctx;
      const view = $('#view-settings');
      const backBtn = $('#apeBack');
      const tabs = $$('#apeTabs button', view);
      const panels = $$('.ape-panel', view);
      const splashPreview = $('#apeSplashPreview');
      const splashBgColor = $('#apeSplashBgColor');
      const splashBgInput = $('#apeSplashBgInput');
      const splashBgClear = $('#apeSplashBgClear');
      const letterInputs = $$('#apeLetterInputs input[type="color"]', view);
      const unifyLetterColor = $('#apeUnifyLetterColor');
      const splashSubColor = $('#apeSplashSubColor');
      const resetSplash = $('#apeResetSplash');
      const commonBgColor = $('#apeCommonBgColor');
      const commonBgInput = $('#apeCommonBgInput');
      const commonBgClear = $('#apeCommonBgClear');
      const commonBgSummary = $('#apeCommonBgSummary');
      const settingsBgColor = $('#apeSettingsBgColor');
      const settingsBgInput = $('#apeSettingsBgInput');
      const settingsBgClear = $('#apeSettingsBgClear');
      const settingsBgFollowBtn = $('#apeSettingsBgFollowBtn');
      const settingsBgCustomBtn = $('#apeSettingsBgCustomBtn');
      const settingsBgFollowNote = $('#apeSettingsBgFollowNote');
      const settingsBgEditor = $('#apeSettingsBgEditor');
      const fontOptions = $$('#apeFontOptions .ape-font-option', view);
      const accentColor = $('#apeAccentColor');
      const textColor = $('#apeTextColor');
      const glassColor = $('#apeGlassColor');
      const contrastNote = $('#apeContrastNote');
      const accentDemoBtn = $('#apeAccentDemoBtn');
      const accentDemoTab = $('#apeAccentDemoTab');
      const resetGlobal = $('#apeResetGlobal');
      const mePreview = $('#apeMePreview');
      const meEditor = $('#apeMeEditor');
      const resetMe = $('#apeResetMe');
      const homeFollow = $('#apeHomeCenterFollowBtn');
      const homeCustom = $('#apeHomeCenterCustomBtn');
      const homeFollowNote = $('#apeHomeCenterFollowNote');
      const homeCenterEditor = $('#apeHomeCenterEditor');
      const homeBalls = $('#apeHomeBalls');
      const homeLabelColors = $('#apeHomeLabelColors');
      const homeBgColor = $('#apeHomeBgColor');
      const homeBgInput = $('#apeHomeBgInput');
      const homeBgClear = $('#apeHomeBgClear');
      const homeBgFollowBtn = $('#apeHomeBgFollowBtn');
      const homeBgCustomBtn = $('#apeHomeBgCustomBtn');
      const homeBgFollowNote = $('#apeHomeBgFollowNote');
      const homeBgEditor = $('#apeHomeBgEditor');
      const resetHome = $('#apeResetHome');
      const resetPositions = $('#apeResetPositions');
      const spaceFollow = $('#apeSpaceCenterFollowBtn');
      const spaceCustom = $('#apeSpaceCenterCustomBtn');
      const spaceFollowNote = $('#apeSpaceCenterFollowNote');
      const spaceCenterEditor = $('#apeSpaceCenterEditor');
      const spaceBalls = $('#apeSpaceBalls');
      const spaceLabelColors = $('#apeSpaceLabelColors');
      const spaceBgColor = $('#apeSpaceBgColor');
      const spaceBgInput = $('#apeSpaceBgInput');
      const spaceBgClear = $('#apeSpaceBgClear');
      const spaceBgFollowBtn = $('#apeSpaceBgFollowBtn');
      const spaceBgCustomBtn = $('#apeSpaceBgCustomBtn');
      const spaceBgFollowNote = $('#apeSpaceBgFollowNote');
      const spaceBgEditor = $('#apeSpaceBgEditor');
      const resetSpace = $('#apeResetSpace');
      const aiEndpointInput = $('#apeAiEndpoint');
      const aiKeyInput = $('#apeAiKey');
      const aiKeyToggle = $('#apeAiKeyToggle');
      const aiProvider = $('#apeAiProvider');
      const aiModelInput = $('#apeAiModel');
      const aiModelList = $('#apeAiModelList');
      const aiModelSelect = $('#apeAiModelSelect');
      const aiFetchModels = $('#apeAiFetchModels');
      const aiTestBtn = $('#apeAiTestBtn');
      const aiSaveBtn = $('#apeAiSaveBtn');
      const aiClearBtn = $('#apeAiClearBtn');
      const aiFillDeepSeek = $('#apeAiFillDeepSeek');
      const aiStatus = $('#apeAiStatus');
      const aiProfileSelect = $('#apeAiProfileSelect');
      const aiProfileNew = $('#apeAiProfileNew');
      const aiProfileDefault = $('#apeAiProfileDefault');
      const aiProfileDelete = $('#apeAiProfileDelete');
      const aiProfileName = $('#apeAiProfileName');
      const aiPriceIn = $('#apeAiPriceIn');
      const aiPriceOut = $('#apeAiPriceOut');
      const saveBtn = $('#apeSaveBtn');
      const saveStatus = $('#apeSaveStatus');
      const exitBtn = $('#apeExitBtn');
      const themeNameInput = $('#apeThemeName'), themeSaveBtn = $('#apeThemeSave'), themeListEl = $('#apeThemeList'), themeEmpty = $('#apeThemeEmpty'), themeResetBtn = $('#apeThemeReset');
      const backupExportBtn = $('#apeBackupExport'), backupImportInput = $('#apeBackupImport'), backupStatus = $('#apeBackupStatus');
      const themeResetConfirm = $('#apeThemeResetConfirm'), themeResetConfirmBtn = $('#apeThemeResetConfirmBtn'), themeResetCancelBtn = $('#apeThemeResetCancelBtn');
      const storageInfo = $('#apeStorageInfo'), storageRefresh = $('#apeStorageRefresh'), clearDataBtn = $('#apeClearDataBtn'), clearConfirm = $('#apeClearConfirm'), clearConfirmBtn = $('#apeClearConfirmBtn'), clearCancelBtn = $('#apeClearCancelBtn');
      const api = { active: false, enter() {}, leave() {} };

      let active = false;
      let draft = null;
      let dirty = false;
      let aiDirty = false;
      let aiProfileId = '';
      let activeTab = 'splash';
      let themeLibrary = [];
      const updaters = [];

      function markDirty() {
        dirty = true;
        updateStatus();
      }
      function updateStatus() {
        saveStatus.textContent = (dirty || aiDirty) ? '有改动，还没有保存' : '已保存';
        saveStatus.classList.toggle('is-dirty', dirty || aiDirty);
        saveBtn.disabled = !dirty && !aiDirty;
      }
      function backTarget() {
        const from = history.state && history.state.aimeFrom;
        return from === 'zayniy' ? 'zayniy' : 'home';
      }
      function showTab(tab) {
        activeTab = tab;
        tabs.forEach(btn => btn.setAttribute('aria-selected', btn.dataset.tab === tab ? 'true' : 'false'));
        panels.forEach(panel => { panel.hidden = panel.dataset.panel !== tab; });
        if (tab === 'usage') renderUsagePanel();
      }

      function setLookSwatch(el, look) {
        el.style.backgroundColor = look.color;
        if (look.image) el.style.backgroundImage = `url("${look.image}")`;
        else el.style.removeProperty('background-image');
      }
      function updateMePreview() {
        if (!draft) return;
        setLookSwatch(mePreview, draft.meBall);
      }
      function updateSplashPreview() {
        if (!draft) return;
        splashPreview.style.backgroundColor = draft.splash.bg;
        if (draft.splash.image) {
          splashPreview.style.backgroundImage = `url("${draft.splash.image}")`;
          splashPreview.style.backgroundSize = 'cover';
          splashPreview.style.backgroundPosition = 'center';
        } else {
          splashPreview.style.removeProperty('background-image');
          splashPreview.style.removeProperty('background-size');
          splashPreview.style.removeProperty('background-position');
        }
        $$('#apeSplashPreview .ape-preview-letters span', view).forEach((span, i) => { span.style.color = draft.splash.letters[i]; });
        $('.ape-preview-sub', view).style.color = draft.splash.subColor;
      }
      function updateThemeControls() {
        if (!draft) return;
        accentColor.value = draft.theme.accent;
        const info = window.AIMEAppearance.accentInfo(draft.theme.accent);
        accentDemoBtn.style.backgroundColor = draft.theme.accent;
        accentDemoBtn.style.color = info.ink;
        accentDemoTab.style.backgroundColor = draft.theme.accent;
        accentDemoTab.style.color = info.ink;
        textColor.value = draft.theme.text;
        glassColor.value = draft.theme.glass;
        const lum = value => {
          const parts = [1, 3, 5].map(i => parseInt(value.slice(i, i + 2), 16) / 255).map(c => c <= .03928 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4));
          return parts[0] * .2126 + parts[1] * .7152 + parts[2] * .0722;
        };
        const la = lum(draft.theme.text), lb = lum(draft.theme.glass);
        contrastNote.hidden = (Math.max(la, lb) + .05) / (Math.min(la, lb) + .05) >= 3;
        fontOptions.forEach(btn => btn.setAttribute('aria-pressed', btn.dataset.font === draft.theme.font ? 'true' : 'false'));
      }
      function updateBackgroundSummary() {
        if (!draft) return;
        const followers = [];
        if (draft.home.bg.follow) followers.push('主界面');
        if (draft.space.bg.follow) followers.push('我的空间');
        if (draft.settings.bg.follow) followers.push('设置页');
        commonBgSummary.textContent = followers.length
          ? `${followers.join('、')}正在跟随统一背景。`
          : '现在没有页面跟随统一背景。到「主界面」或「我的空间」里打开跟随，这里选的背景才会用上。';
      }
      function setAiStatus(text, tone = '') {
        aiStatus.textContent = text;
        aiStatus.classList.toggle('is-ok', tone === 'ok');
        aiStatus.classList.toggle('is-error', tone === 'error');
      }
      function setAiModelDatalist(models = []) {
        aiModelList.textContent = '';
        [...new Set(models)].forEach(id => {
          const o = document.createElement('option'); o.value = id; aiModelList.append(o);
        });
      }
      function findAiProviderByEndpoint(endpoint) {
        const target = String(endpoint || '').trim().replace(/\/+$/, '');
        const entries = Object.entries((window.AIMEAI && window.AIMEAI.PROVIDERS) || {});
        const found = entries.find(([key, p]) => key !== 'custom' && p.endpoint.replace(/\/+$/, '') === target);
        return found ? found[0] : 'custom';
      }
      function syncAiProviderFromInput() {
        if (!window.AIMEAI) return;
        const key = findAiProviderByEndpoint(aiEndpointInput.value);
        aiProvider.value = key;
        const p = window.AIMEAI.PROVIDERS[key];
        setAiModelDatalist(p ? p.models : []);
        aiModelInput.placeholder = p && p.models.length ? `例如 ${p.models[0]}` : '例如 deepseek-flash';
      }
      function applyAiProvider(key) {
        if (!window.AIMEAI) return;
        const p = window.AIMEAI.PROVIDERS[key] || window.AIMEAI.PROVIDERS.custom;
        aiProvider.value = key in window.AIMEAI.PROVIDERS ? key : 'custom';
        if (aiProvider.value === 'custom') { setAiModelDatalist([]); return; }
        aiEndpointInput.value = p.endpoint;
        aiModelInput.value = p.models.length ? p.models[0] : '';
        setAiModelDatalist(p.models);
        aiModelInput.placeholder = p.models.length ? `例如 ${p.models[0]}` : '填这个服务的模型名';
        aiModelSelect.hidden = true; aiModelSelect.textContent = '';
        aiFieldChanged();
        if (p.models.length) setAiStatus(`已填入 ${p.name} 的地址和常用模型。接着粘贴 API Key，再点「测试连接」。`);
        else setAiStatus(`已填入 ${p.name} 的地址。粘贴 Key 后点「从接口获取模型」，或手动填模型名。`);
      }
      function fillAiProfileFields(p) {
        aiProfileName.value = p ? p.name || '' : '';
        aiEndpointInput.value = p ? p.endpoint || '' : '';
        aiKeyInput.value = p ? p.apiKey || '' : '';
        aiModelInput.value = p ? p.model || '' : '';
        aiPriceIn.value = p && p.priceIn ? String(p.priceIn) : '';
        aiPriceOut.value = p && p.priceOut ? String(p.priceOut) : '';
        aiKeyInput.type = 'password'; aiKeyToggle.textContent = '显示';
      }
      function renderAiProfileSelect(selectedId) {
        const profiles = window.AIMEAI.listProfiles();
        aiProfileSelect.textContent = '';
        if (!profiles.length) { const o = document.createElement('option'); o.value = ''; o.textContent = '还没有保存的 AI 配置'; aiProfileSelect.append(o); return; }
        const def = window.AIMEAI.getDefaultProfileId();
        profiles.forEach(p => { const o = document.createElement('option'); o.value = p.id; o.textContent = p.name + (p.id === def ? '（默认）' : '') + ' · ' + (p.model || '未填模型'); aiProfileSelect.append(o); });
        aiProfileSelect.value = profiles.some(p => p.id === selectedId) ? selectedId : (def || profiles[0].id);
        renderAiAssignments();
      }
      function renderAiAssignments() {
        const profiles = window.AIMEAI.listProfiles(), a = window.AIMEAI.getAssignments();
        const map = { apeAiAssignChat: 'chat', apeAiAssignStory: 'story', apeAiAssignMemory: 'memory', apeAiAssignStudio: 'studio', apeAiAssignLetter: 'letter', apeAiAssignMood: 'mood', apeAiAssignMoments: 'moments', apeAiAssignJournal: 'journal' };
        Object.keys(map).forEach(id => {
          const sel = $('#' + id); if (!sel) return; const cur = a[map[id]] || ''; sel.textContent = '';
          const auto = document.createElement('option'); auto.value = ''; auto.textContent = '跟随默认配置'; sel.append(auto);
          profiles.forEach(p => { const o = document.createElement('option'); o.value = p.id; o.textContent = p.name + ' · ' + (p.model || '未填模型'); sel.append(o); });
          sel.value = profiles.some(p => p.id === cur) ? cur : '';
        });
      }
      function renderAiUsage() {
        const el = $('#apeAiUsage'); if (!el || !window.AIMEAI) return;
        const s = window.AIMEAI.usageSummary();
        el.textContent = s.calls ? ('累计调用 ' + s.calls + ' 次 · 输入 ' + s.input + ' tokens · 输出 ' + s.output + ' tokens · 缓存命中 ' + s.cached + ' tokens' + (s.cost ? ' · 估算 ¥' + s.cost.toFixed(2) : '')) : '还没有 AI 调用记录';
      }
      function renderUsagePanel() {
        const sumEl = $('#apeUsageSummary'), listEl = $('#apeUsageList'); if (!sumEl || !listEl || !window.AIMEAI) return;
        const range = $('#apeUsageRange').value, scene = $('#apeUsageScene').value;
        let cutoff = 0; const now = Date.now();
        if (range === 'today') { const d = new Date(); d.setHours(0, 0, 0, 0); cutoff = d.getTime(); }
        else if (range !== 'all') cutoff = now - Number(range) * 86400000;
        const all = window.AIMEAI.getUsage().filter(e => Number(e.ts) >= cutoff && (!scene || e.scene === scene));
        const profiles = new Map(window.AIMEAI.listProfiles().map(p => [p.id, p]));
        let input = 0, output = 0, cached = 0, cost = 0, ok = 0;
        all.forEach(e => {
          input += Number(e.inputTokens) || 0; output += Number(e.outputTokens) || 0; cached += Number(e.cacheTokens) || 0; if (e.ok !== false) ok++;
          const p = profiles.get(e.profileId); if (p) cost += ((Number(e.inputTokens) || 0) - (Number(e.cacheTokens) || 0)) / 1e6 * (Number(p.priceIn) || 0) + (Number(e.outputTokens) || 0) / 1e6 * (Number(p.priceOut) || 0);
        });
        const cacheRate = input ? (cached / input * 100).toFixed(1) + '%' : '—';
        const priced = profiles.size && [...profiles.values()].some(p => Number(p.priceIn) > 0 || Number(p.priceOut) > 0);
        sumEl.textContent = all.length ? ('调用 ' + all.length + ' 次 · 成功 ' + ok + ' · 输入 ' + input + ' · 输出 ' + output + ' · 缓存 ' + cached + ' tokens · 缓存率 ' + cacheRate + ' · ' + (priced ? '估算 ¥' + cost.toFixed(2) : '未填单价，不算费用')) : '这个范围内没有调用记录';
        listEl.textContent = '';
        [...all].reverse().slice(0, 200).forEach(e => {
          const row = document.createElement('div'); row.className = 'ape-usage-row';
          const main = document.createElement('div'); main.className = 'ape-usage-main';
        const title = document.createElement('strong'); title.textContent = ({ chat: '线上聊天', story: '线下剧情', memory: '记忆整理', studio: '设定工坊', inbox: '角色回应', test: '连接测试' }[e.scene] || e.scene || '其他') + ' · ' + (e.profileId ? (e.profileName || e.model || e.profileId) : '跟随默认');
          const time = document.createElement('small'); time.textContent = new Date(e.ts).toLocaleString() + ' · ' + (e.model || '未记模型');
          main.append(title, time);
          const tok = document.createElement('div'); tok.className = 'ape-usage-tokens'; tok.textContent = '输入 ' + (Number(e.inputTokens) || 0) + ' · 输出 ' + (Number(e.outputTokens) || 0) + ' · 缓存 ' + (Number(e.cacheTokens) || 0);
          row.append(main, tok); listEl.append(row);
        });
      }
      function loadAiFields(profileId) {
        if (!window.AIMEAI) return;
        const profiles = window.AIMEAI.listProfiles();
        const p = profiles.find(x => x.id === (profileId || aiProfileId)) || profiles.find(x => x.id === window.AIMEAI.getDefaultProfileId()) || profiles[0] || null;
        aiProfileId = p ? p.id : '';
        renderAiProfileSelect(aiProfileId);
        fillAiProfileFields(p);
        aiModelSelect.hidden = true; aiModelSelect.textContent = '';
        if (p) syncAiProviderFromInput(); else { aiProvider.value = 'custom'; setAiModelDatalist([]); }
        aiDirty = false;
        if (p && window.AIMEAI.isConfigured(p)) setAiStatus('正在使用「' + p.name + '」' + (p.id === window.AIMEAI.getDefaultProfileId() ? ' · 默认配置' : ''), 'ok');
        else setAiStatus('还没有配置');
        renderAiUsage();
      }
      function readAiFields() {
        return { endpoint: aiEndpointInput.value.trim(), apiKey: aiKeyInput.value.trim(), model: aiModelInput.value.trim() };
      }
      function aiValidationMessage(cfg) {
        if (!cfg.endpoint) return 'API 地址要填。';
        if (!/^https?:\/\//i.test(cfg.endpoint)) return 'API 地址要以 http:// 或 https:// 开头。';
        if (!cfg.model) return '模型名要填。';
        return '';
      }
      function saveAiFromUi() {
        if (!window.AIMEAI) return false;
        const cfg = readAiFields(); const bad = aiValidationMessage(cfg);
        if (bad) { setAiStatus(bad, 'error'); showToast(bad); return false; }
        try {
          const existing = aiProfileId ? window.AIMEAI.getProfile(aiProfileId) : null;
          const saved = window.AIMEAI.saveProfile({ id: existing ? existing.id : undefined, name: aiProfileName.value.trim() || cfg.model, ...cfg, priceIn: Number(aiPriceIn.value) || 0, priceOut: Number(aiPriceOut.value) || 0 });
          aiProfileId = saved.id; aiDirty = false;
          renderAiProfileSelect(aiProfileId);
          updateStatus();
          setAiStatus('已保存 AI 配置「' + saved.name + '」', 'ok');
          return true;
        } catch (err) {
          console.error(err); setAiStatus('没有保存下来：浏览器存储空间可能满了。', 'error'); return false;
        }
      }

      /*
       * makeBallRow() builds one reusable editor for a ball: swatch, arbitrary
       * colour, square picture upload and a clear-picture action.
       */
      function makeBallRow(parent, { label, sub, getLook, onChange }) {
        const row = document.createElement('div'); row.className = 'ape-ball-row';
        const swatch = document.createElement('div'); swatch.className = 'ape-ball-swatch'; swatch.setAttribute('aria-hidden', 'true');
        const info = document.createElement('div'); info.className = 'ape-ball-info';
        const name = document.createElement('span'); name.className = 'ape-ball-name'; name.textContent = label;
        const subEl = document.createElement('span'); subEl.className = 'ape-ball-sub'; subEl.textContent = sub || '';
        info.append(name); if (sub) info.append(subEl);
        const colorInput = document.createElement('input'); colorInput.type = 'color'; colorInput.className = 'ape-color-input';
        colorInput.setAttribute('aria-label', `${label}的颜色`);
        const fileLabel = document.createElement('label'); fileLabel.className = 'ape-file-button'; fileLabel.textContent = '换图';
        fileLabel.setAttribute('aria-label', `给${label}换图片`);
        const fileInput = document.createElement('input'); fileInput.type = 'file'; fileInput.accept = 'image/*'; fileInput.hidden = true;
        fileLabel.append(fileInput);
        const clearBtn = document.createElement('button'); clearBtn.type = 'button'; clearBtn.className = 'ape-ball-clear'; clearBtn.textContent = '清除'; clearBtn.setAttribute('aria-label', `清除${label}的图片`);
        row.append(swatch, info, colorInput, fileLabel, clearBtn);
        parent.append(row);

        const update = () => {
          if (!draft) return;
          const look = getLook(); if (!look) return;
          setLookSwatch(swatch, look);
          colorInput.value = look.color;
          clearBtn.hidden = !look.image;
        };
        updaters.push(update);

        colorInput.addEventListener('input', () => {
          if (!draft) return;
          const look = getLook(); if (!look) return;
          look.color = colorInput.value;
          setLookSwatch(swatch, look);
          markDirty();
          if (onChange) onChange();
        });
        fileInput.addEventListener('change', async (e) => {
          const f = e.target.files && e.target.files[0]; e.target.value = '';
          if (!f) return;
          try {
            const src = window.AIMECrop
              ? await window.AIMECrop.open(f, { title: `裁剪「${label}」图片` })
              : await compressImage(f, { maxSide: 460, square: true, quality: .85, preserveAlpha: true });
            if (!src) return;
            if (!draft || !active) return;
            const look = getLook(); if (!look) return;
            look.image = src;
            setLookSwatch(swatch, look);
            clearBtn.hidden = false;
            markDirty();
            if (onChange) onChange();
          } catch (err) { showToast(imageError(err)); }
        });
        clearBtn.addEventListener('click', () => {
          if (!draft) return;
          const look = getLook(); if (!look) return;
          look.image = '';
          setLookSwatch(swatch, look);
          clearBtn.hidden = true;
          markDirty();
          if (onChange) onChange();
        });
      }

      function buildEditors() {
        makeBallRow(meEditor, { label: '我的球', sub: '任意颜色，或者上传一张自己的图', getLook: () => draft && draft.meBall, onChange: updateMePreview });
        makeBallRow(homeCenterEditor, { label: '主界面 · 我的球', sub: '只替换这一页的中间球', getLook: () => draft && draft.home.center });
        makeBallRow(spaceCenterEditor, { label: '我的空间 · 我的球', sub: '只替换这一页的中间球', getLook: () => draft && draft.space.center });
        HOME_SMALL.forEach(([key, label, sub]) => {
          makeBallRow(homeBalls, { label, sub, getLook: () => draft && draft.home.small[key] });
        });
        SPACE_ORBS.forEach(([key, label, sub]) => {
          makeBallRow(spaceBalls, { label, sub, getLook: () => draft && draft.space.orbs[key] });
        });
      }
      function makeLabelColorRow(parent, { label, getLook }) {
        const row = document.createElement('div'); row.className = 'ape-label-color-row';
        const name = document.createElement('span'); name.className = 'ape-label-color-name'; name.textContent = `${label} 下面的小字`;
        const input = document.createElement('input'); input.type = 'color'; input.className = 'ape-color-input';
        input.setAttribute('aria-label', `${label}下面的小字颜色`);
        row.append(name, input); parent.append(row);
        const update = () => {
          if (!draft) return;
          const look = getLook(); if (look) input.value = look.label;
        };
        updaters.push(update);
        input.addEventListener('input', () => {
          if (!draft) return;
          const look = getLook(); if (!look) return;
          look.label = input.value;
          markDirty();
        });
      }
      function buildLabelEditors() {
        HOME_SMALL.forEach(([key, label]) => {
          makeLabelColorRow(homeLabelColors, { label, getLook: () => draft && draft.home.small[key] });
        });
        SPACE_ORBS.forEach(([key, label]) => {
          makeLabelColorRow(spaceLabelColors, { label, getLook: () => draft && draft.space.orbs[key] });
        });
      }

      function syncUiFromDraft() {
        if (!draft) return;
        splashBgColor.value = draft.splash.bg;
        splashBgClear.disabled = !draft.splash.image;
        letterInputs.forEach((input, i) => { input.value = draft.splash.letters[i]; });
        unifyLetterColor.value = draft.splash.letters[0];
        splashSubColor.value = draft.splash.subColor;
        updateSplashPreview();
        commonBgColor.value = draft.commonBg.color;
        commonBgClear.disabled = !draft.commonBg.image;
        settingsBgColor.value = draft.settings.bg.color;
        settingsBgClear.disabled = !draft.settings.bg.image;
        updateThemeControls();
        updaters.forEach(update => update());
        updateMePreview();
        homeBgColor.value = draft.home.bg.color;
        homeBgClear.disabled = !draft.home.bg.image;
        spaceBgColor.value = draft.space.bg.color;
        spaceBgClear.disabled = !draft.space.bg.image;

        const homeIsFollow = draft.home.center.follow !== false;
        homeFollow.setAttribute('aria-pressed', homeIsFollow ? 'true' : 'false');
        homeCustom.setAttribute('aria-pressed', homeIsFollow ? 'false' : 'true');
        homeFollowNote.hidden = !homeIsFollow;
        homeCenterEditor.hidden = homeIsFollow;
        const spaceIsFollow = draft.space.center.follow !== false;
        spaceFollow.setAttribute('aria-pressed', spaceIsFollow ? 'true' : 'false');
        spaceCustom.setAttribute('aria-pressed', spaceIsFollow ? 'false' : 'true');
        spaceFollowNote.hidden = !spaceIsFollow;
        spaceCenterEditor.hidden = spaceIsFollow;
        const homeBgIsFollow = draft.home.bg.follow !== false;
        homeBgFollowBtn.setAttribute('aria-pressed', homeBgIsFollow ? 'true' : 'false');
        homeBgCustomBtn.setAttribute('aria-pressed', homeBgIsFollow ? 'false' : 'true');
        homeBgFollowNote.hidden = !homeBgIsFollow;
        homeBgEditor.hidden = homeBgIsFollow;
        const spaceBgIsFollow = draft.space.bg.follow !== false;
        spaceBgFollowBtn.setAttribute('aria-pressed', spaceBgIsFollow ? 'true' : 'false');
        spaceBgCustomBtn.setAttribute('aria-pressed', spaceBgIsFollow ? 'false' : 'true');
        spaceBgFollowNote.hidden = !spaceBgIsFollow;
        spaceBgEditor.hidden = spaceBgIsFollow;
        const settingsBgIsFollow = draft.settings.bg.follow !== false;
        settingsBgFollowBtn.setAttribute('aria-pressed', settingsBgIsFollow ? 'true' : 'false');
        settingsBgCustomBtn.setAttribute('aria-pressed', settingsBgIsFollow ? 'false' : 'true');
        settingsBgFollowNote.hidden = !settingsBgIsFollow;
        settingsBgEditor.hidden = settingsBgIsFollow;
        updateBackgroundSummary();
        updateStatus();
      }

      /* splash */
      splashBgColor.addEventListener('input', () => {
        if (!draft) return;
        draft.splash.bg = splashBgColor.value;
        updateSplashPreview(); markDirty();
      });
      splashBgInput.addEventListener('change', async (e) => {
        const f = e.target.files && e.target.files[0]; e.target.value = '';
        if (!f) return;
        try {
          const src = await compressImage(f, { maxSide: 1600, quality: .8 });
          if (!draft || !active) return;
          draft.splash.image = src;
          splashBgClear.disabled = false;
          updateSplashPreview(); markDirty();
        } catch (err) { showToast(imageError(err)); }
      });
      splashBgClear.addEventListener('click', () => {
        if (!draft) return;
        draft.splash.image = '';
        splashBgClear.disabled = true;
        updateSplashPreview(); markDirty();
      });
      letterInputs.forEach(input => {
        input.addEventListener('input', () => {
          if (!draft) return;
          draft.splash.letters[Number(input.dataset.letterIndex)] = input.value;
          updateSplashPreview(); markDirty();
        });
      });
      unifyLetterColor.addEventListener('input', () => {
        if (!draft) return;
        draft.splash.letters = [unifyLetterColor.value, unifyLetterColor.value, unifyLetterColor.value, unifyLetterColor.value];
        syncUiFromDraft();
        markDirty();
      });
      splashSubColor.addEventListener('input', () => {
        if (!draft) return;
        draft.splash.subColor = splashSubColor.value;
        updateSplashPreview(); markDirty();
      });
      resetSplash.addEventListener('click', () => {
        if (!draft) return;
        draft.splash = window.AIMEAppearance.getDefaults().splash;
        syncUiFromDraft(); markDirty();
      });

      /* global: common background, main font and accent */
      fontOptions.forEach(btn => {
        btn.addEventListener('click', () => {
          if (!draft) return;
          draft.theme.font = btn.dataset.font;
          updateThemeControls();
          markDirty();
        });
      });
      accentColor.addEventListener('input', () => {
        if (!draft) return;
        draft.theme.accent = accentColor.value;
        updateThemeControls();
        markDirty();
      });
      textColor.addEventListener('input', () => {
        if (!draft) return;
        draft.theme.text = textColor.value;
        updateThemeControls();
        markDirty();
      });
      glassColor.addEventListener('input', () => {
        if (!draft) return;
        draft.theme.glass = glassColor.value;
        updateThemeControls();
        markDirty();
      });
      resetGlobal.addEventListener('click', () => {
        if (!draft) return;
        const defaults = window.AIMEAppearance.getDefaults();
        draft.commonBg = defaults.commonBg;
        draft.theme = defaults.theme;
        draft.settings.bg = defaults.settings.bg;
        syncUiFromDraft();
        markDirty();
      });

      /* my ball + centre follow toggles */
      resetMe.addEventListener('click', () => {
        if (!draft) return;
        draft.meBall = window.AIMEAppearance.getDefaults().meBall;
        syncUiFromDraft(); markDirty();
      });
      function setCenterMode(screen, follow) {
        if (!draft) return;
        const center = draft[screen].center;
        if (follow) center.follow = true;
        else if (center.follow !== false) {
          center.follow = false;
          center.color = draft.meBall.color;
          center.image = draft.meBall.image;
        }
        syncUiFromDraft(); markDirty();
      }
      homeFollow.addEventListener('click', () => setCenterMode('home', true));
      homeCustom.addEventListener('click', () => setCenterMode('home', false));
      spaceFollow.addEventListener('click', () => setCenterMode('space', true));
      spaceCustom.addEventListener('click', () => setCenterMode('space', false));
      resetHome.addEventListener('click', () => {
        if (!draft) return;
        draft.home = window.AIMEAppearance.getDefaults().home;
        syncUiFromDraft(); markDirty();
      });
      resetPositions.addEventListener('click', () => {
        window.dispatchEvent(new Event('aime:reset-home-positions'));
        showToast('小球已回到原位');
      });
      resetSpace.addEventListener('click', () => {
        if (!draft) return;
        draft.space = window.AIMEAppearance.getDefaults().space;
        syncUiFromDraft(); markDirty();
      });
      function aiFieldChanged() {
        aiDirty = true;
        setAiStatus('有改动，还没有保存');
        updateStatus();
      }
      [aiEndpointInput, aiKeyInput, aiModelInput].forEach(el => el.addEventListener('input', aiFieldChanged));
      aiEndpointInput.addEventListener('input', () => {
        syncAiProviderFromInput();
        aiModelSelect.hidden = true;
        aiModelSelect.textContent = '';
      });
      aiProvider.addEventListener('change', () => applyAiProvider(aiProvider.value));
      aiModelSelect.addEventListener('change', () => {
        if (!aiModelSelect.value) return;
        aiModelInput.value = aiModelSelect.value;
        aiModelSelect.hidden = true;
        aiFieldChanged();
        setAiStatus('模型已选为 ' + aiModelSelect.value + '。');
      });
      aiFillDeepSeek.addEventListener('click', () => {
        applyAiProvider('deepseek');
        aiKeyInput.focus({ preventScroll: true });
      });
      aiKeyToggle.addEventListener('click', () => {
        const show = aiKeyInput.type === 'password';
        aiKeyInput.type = show ? 'text' : 'password';
        aiKeyToggle.textContent = show ? '隐藏' : '显示';
      });
      aiProfileSelect.addEventListener('change', () => {
        if (!aiProfileSelect.value) return;
        if (aiDirty && !window.confirm('当前配置还有没保存的修改，切换会丢掉，继续吗？')) { renderAiProfileSelect(aiProfileId); return; }
        loadAiFields(aiProfileSelect.value);
      });
      aiProfileNew.addEventListener('click', () => {
        if (aiDirty && !window.confirm('当前配置还有没保存的修改，新建会丢掉，继续吗？')) return;
        aiProfileId = ''; aiProfileName.value = ''; fillAiProfileFields(null); aiKeyInput.type = 'password'; aiKeyToggle.textContent = '显示'; aiProvider.value = 'custom'; setAiModelDatalist([]); aiModelSelect.hidden = true; aiDirty = false;
        aiProfileSelect.value = ''; setAiStatus('新配置：填好名称、地址、Key 和模型后点「保存 AI 通道」。');
      });
      aiProfileDefault.addEventListener('click', () => {
        if (!aiProfileId) { showToast('先保存这条 AI 配置'); return; }
        try { window.AIMEAI.setDefaultProfile(aiProfileId); renderAiProfileSelect(aiProfileId); loadAiFields(aiProfileId); showToast('已设为默认 AI'); }
        catch (err) { console.error(err); showToast('没设成功'); }
      });
      aiProfileDelete.addEventListener('click', () => {
        if (!aiProfileId || !window.confirm('删除当前这条 AI 配置？')) return;
        try { window.AIMEAI.deleteProfile(aiProfileId); aiProfileId = ''; loadAiFields(); showToast('配置已删除'); }
        catch (err) { showToast('至少要保留一条 AI 配置'); }
      });
      [['apeAiAssignChat', 'chat'], ['apeAiAssignStory', 'story'], ['apeAiAssignMemory', 'memory'], ['apeAiAssignStudio', 'studio'], ['apeAiAssignLetter', 'letter'], ['apeAiAssignMood', 'mood'], ['apeAiAssignMoments', 'moments'], ['apeAiAssignJournal', 'journal']].forEach(([id, purpose]) => {
        const sel = $('#' + id); if (sel) sel.addEventListener('change', () => { window.AIMEAI.setAssignment(purpose, sel.value); setAiStatus(sel.value ? '默认用途已分配' : '这个用途跟随默认配置', 'ok'); });
      });
      $('#apeUsageRange').addEventListener('change', renderUsagePanel);
      $('#apeUsageScene').addEventListener('change', renderUsagePanel);
      $('#apeUsageRefresh').addEventListener('click', renderUsagePanel);
      $('#apeUsageClear').addEventListener('click', () => {
        if (!window.confirm('清空本机的 AI 调用记录？不会删除 AI 配置。')) return;
        window.AIMEAI.clearUsage(); renderUsagePanel(); renderAiUsage(); showToast('调用记录已清空');
      });
      aiSaveBtn.addEventListener('click', () => {
        if (!saveAiFromUi()) return;
        showToast('AI 通道已保存');
      });
      aiClearBtn.addEventListener('click', () => {
        if (!window.confirm('清空这个浏览器里的 AI 地址、Key 和模型名？')) return;
        try { window.AIMEAI.saveConfig({}); }
        catch (_) { showToast('没有清空成功，再试一次'); return; }
        loadAiFields();
        updateStatus();
        showToast('AI 通道已清空');
      });
      aiTestBtn.addEventListener('click', async () => {
        if (aiTestBtn.disabled) return;
        if (!window.AIMEAI) { setAiStatus('AI 通道脚本没有加载。', 'error'); return; }
        const cfg = readAiFields();
        const bad = aiValidationMessage(cfg);
        if (bad) { setAiStatus(bad, 'error'); showToast(bad); return; }
        aiTestBtn.disabled = true; aiTestBtn.textContent = '测试中…';
        setAiStatus('正在连接 API…');
        try {
          const reply = await window.AIMEAI.testConnection(cfg);
          setAiStatus('连接成功 · ' + reply.slice(0, 24), 'ok');
          showToast('AI 通道连通了');
        } catch (err) {
          console.error(err);
          const message = window.AIMEAI.describeError(err);
          setAiStatus(message, 'error');
          showToast('没连上：' + message);
        } finally {
          aiTestBtn.disabled = false; aiTestBtn.textContent = '测试连接';
        }
      });
      aiFetchModels.addEventListener('click', async () => {
        if (aiFetchModels.disabled) return;
        if (!window.AIMEAI) { setAiStatus('AI 通道脚本没有加载。', 'error'); return; }
        const cfg = readAiFields();
        if (!cfg.endpoint) { setAiStatus('先填 API 地址。', 'error'); showToast('先填 API 地址'); return; }
        if (!/^https?:\/\//i.test(cfg.endpoint)) { setAiStatus('API 地址要以 http:// 或 https:// 开头。', 'error'); return; }
        aiFetchModels.disabled = true; aiFetchModels.textContent = '读取中…（最多25秒）';
        setAiStatus('正在从接口读取模型列表…');
        try {
          const models = await window.AIMEAI.listModels(cfg);
          aiModelSelect.textContent = '';
          const placeholder = document.createElement('option'); placeholder.value = ''; placeholder.textContent = `选择一个模型（共 ${models.length} 个）`;
          aiModelSelect.append(placeholder);
          models.forEach(id => { const o = document.createElement('option'); o.value = id; o.textContent = id; aiModelSelect.append(o); });
          if (models.includes(aiModelInput.value.trim())) aiModelSelect.value = aiModelInput.value.trim();
          setAiModelDatalist(models);
          aiModelSelect.hidden = false;
          setAiStatus(`读取到 ${models.length} 个模型，从下面的下拉里选一个；也可以继续手动输入。`, 'ok');
        } catch (err) {
          console.error(err);
          const message = window.AIMEAI.describeError(err);
          setAiStatus(message, 'error');
          showToast('没读到模型：' + message);
        } finally {
          aiFetchModels.disabled = false; aiFetchModels.textContent = '从接口获取模型';
        }
      });

      /* backgrounds: colour or a full-screen picture */
      function bindBackgroundControls(getBg, colorInput, fileInput, clearBtn) {
        colorInput.addEventListener('input', () => {
          if (!draft) return;
          const bg = getBg(); if (!bg) return;
          bg.color = colorInput.value;
          markDirty();
        });
        fileInput.addEventListener('change', async (e) => {
          const f = e.target.files && e.target.files[0]; e.target.value = '';
          if (!f) return;
          try {
            const src = await compressImage(f, { maxSide: 1600, quality: .8 });
            if (!draft || !active) return;
            const bg = getBg(); if (!bg) return;
            bg.image = src;
            clearBtn.disabled = false;
            markDirty();
          } catch (err) { showToast(imageError(err)); }
        });
        clearBtn.addEventListener('click', () => {
          if (!draft) return;
          const bg = getBg(); if (!bg) return;
          bg.image = '';
          clearBtn.disabled = true;
          markDirty();
        });
      }
      bindBackgroundControls(() => draft && draft.home.bg, homeBgColor, homeBgInput, homeBgClear);
      bindBackgroundControls(() => draft && draft.space.bg, spaceBgColor, spaceBgInput, spaceBgClear);
      bindBackgroundControls(() => draft && draft.commonBg, commonBgColor, commonBgInput, commonBgClear);
      bindBackgroundControls(() => draft && draft.settings.bg, settingsBgColor, settingsBgInput, settingsBgClear);
      function setBackgroundMode(screen, follow) {
        if (!draft) return;
        const bg = draft[screen].bg;
        if (follow) bg.follow = true;
        else if (bg.follow !== false) {
          bg.follow = false;
          bg.color = draft.commonBg.color;
          bg.image = draft.commonBg.image;
        }
        syncUiFromDraft();
        markDirty();
      }
      homeBgFollowBtn.addEventListener('click', () => setBackgroundMode('home', true));
      homeBgCustomBtn.addEventListener('click', () => setBackgroundMode('home', false));
      spaceBgFollowBtn.addEventListener('click', () => setBackgroundMode('space', true));
      spaceBgCustomBtn.addEventListener('click', () => setBackgroundMode('space', false));
      settingsBgFollowBtn.addEventListener('click', () => setBackgroundMode('settings', true));
      settingsBgCustomBtn.addEventListener('click', () => setBackgroundMode('settings', false));

      /* 我的主题 */
      function renderThemeList() {
        themeListEl.replaceChildren();
        themeEmpty.hidden = themeLibrary.length > 0;
        themeLibrary.forEach(theme => {
          const item = document.createElement('div'); item.className = 'ape-theme-item'; item.dataset.themeId = theme.id;
          const main = document.createElement('div'); main.className = 'ape-theme-main';
          const swatch = document.createElement('span'); swatch.className = 'ape-theme-swatch';
          [theme.data && theme.data.commonBg && theme.data.commonBg.color, theme.data && theme.data.theme && theme.data.theme.accent, theme.data && theme.data.splash && theme.data.splash.bg].filter(Boolean).forEach(value => {
            const dot = document.createElement('i'); dot.style.background = value; swatch.append(dot);
          });
          const name = document.createElement('span'); name.className = 'ape-theme-name'; name.textContent = theme.name;
          main.append(swatch, name);
          const actions = document.createElement('div'); actions.className = 'ape-theme-actions';
          const use = document.createElement('button'); use.type = 'button'; use.className = 'ape-theme-use'; use.dataset.themeUse = theme.id; use.textContent = '使用';
          const del = document.createElement('button'); del.type = 'button'; del.className = 'ape-theme-delete'; del.dataset.themeDelete = theme.id; del.setAttribute('aria-label', '删除主题 ' + theme.name); del.textContent = '删除';
          actions.append(use, del); item.append(main, actions); themeListEl.append(item);
        });
      }
      async function loadThemeLibrary() {
        try { themeLibrary = await readThemeLibrary(); }
        catch (_) { themeLibrary = []; showToast('主题库没打开'); }
        renderThemeList();
      }
      async function saveThemeFromDraft() {
        if (!draft) return;
        const name = themeNameInput.value.trim().slice(0, 24);
        if (!name) { showToast('先给主题起个名字'); themeNameInput.focus(); return; }
        const previous = themeLibrary.find(t => t.name === name);
        if (!previous && themeLibrary.length >= 30) { showToast('主题已经很多啦'); return; }
        const record = { id: previous ? previous.id : makeThemeId(), name, savedAt: Date.now(), data: JSON.parse(JSON.stringify(draft)) };
        try { await putThemeRecord(record); themeNameInput.value = ''; await loadThemeLibrary(); showToast('已保存主题「' + name + '」'); }
        catch (_) { showToast('主题没存下，浏览器空间可能满了'); }
      }
      function applyThemeToSettings(model, name) {
        hideThemeResetConfirm();
        const result = window.AIMEAppearance.saveModel(model);
        if (!result.ok) { showToast('这个主题没套用成功，浏览器空间可能满了'); return false; }
        draft = result.model; dirty = false; syncUiFromDraft(); updateStatus(); showToast('已换到主题「' + name + '」');
        return true;
      }
      themeSaveBtn.addEventListener('click', saveThemeFromDraft);
      themeNameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); saveThemeFromDraft(); } });
      themeListEl.addEventListener('click', async (e) => {
        const use = e.target.closest('[data-theme-use]');
        if (use) {
          const theme = themeLibrary.find(t => t.id === use.dataset.themeUse); if (!theme) return;
          if (dirty && !window.confirm('当前有没保存的改动，换主题会覆盖它们，继续吗？')) return;
          applyThemeToSettings(theme.data, theme.name); return;
        }
        const del = e.target.closest('[data-theme-delete]');
        if (del) {
          const theme = themeLibrary.find(t => t.id === del.dataset.themeDelete); if (!theme) return;
          if (!window.confirm('删除主题「' + theme.name + '」？')) return;
          try { await removeThemeRecord(theme.id); await loadThemeLibrary(); showToast('已删除主题'); } catch (_) { showToast('删除没成功'); }
        }
      });
      function hideThemeResetConfirm() { themeResetConfirm.hidden = true; themeResetBtn.hidden = false; }
      themeResetBtn.addEventListener('click', () => { themeResetConfirm.hidden = false; themeResetBtn.hidden = true; });
      themeResetCancelBtn.addEventListener('click', hideThemeResetConfirm);
      themeResetConfirmBtn.addEventListener('click', () => {
        hideThemeResetConfirm(); if (!draft) return;
        applyThemeToSettings(window.AIMEAppearance.getDefaults(), '默认外观');
      });

      /* 保存与导入 */
      let backupBusy = false;
      function sizeText(bytes) {
        if (!Number.isFinite(bytes)) return '—';
        if (bytes < 1024) return Math.max(0, Math.round(bytes)) + ' B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
        if (bytes < 1024 * 1024 * 1024) return (bytes / 1024 / 1024).toFixed(1) + ' MB';
        return (bytes / 1024 / 1024 / 1024).toFixed(2) + ' GB';
      }
      async function updateStorageInfo() {
        if (!storageInfo) return;
        storageInfo.textContent = '正在读取…';
        try {
          let localBytes = 0;
          for (let i = 0; i < localStorage.length; i++) { const key = localStorage.key(i); if (key && key.startsWith('aime.')) localBytes += (key.length + (localStorage.getItem(key) || '').length) * 2; }
          let used = localBytes, quota = 0;
          if (navigator.storage && typeof navigator.storage.estimate === 'function') {
            const estimate = await navigator.storage.estimate();
            used = Number(estimate.usage) || localBytes; quota = Number(estimate.quota) || 0;
          }
          storageInfo.textContent = '本机占用约 ' + sizeText(used) + (quota ? ' / 可用约 ' + sizeText(quota) : '') + '（浏览器估算）';
        } catch (_) { storageInfo.textContent = '暂时读不到存储占用。'; }
      }
      storageRefresh.addEventListener('click', updateStorageInfo);
      clearDataBtn.addEventListener('click', () => { clearConfirm.hidden = false; clearDataBtn.hidden = true; });
      clearCancelBtn.addEventListener('click', () => { clearConfirm.hidden = true; clearDataBtn.hidden = false; });
      clearConfirmBtn.addEventListener('click', async () => {
        clearConfirmBtn.disabled = true; clearCancelBtn.disabled = true; clearConfirmBtn.textContent = '正在清空…';
        try {
          await restoreFullBackup({ localStorage: {}, databases: {} });
          backupStatus.textContent = '已清空全部数据，正在刷新…';
          setTimeout(() => { location.hash = '#/home'; location.reload(); }, 600);
        } catch (err) {
          console.error(err); clearConfirmBtn.disabled = false; clearCancelBtn.disabled = false; clearConfirmBtn.textContent = '确认清空';
          backupStatus.textContent = '清空没有完成，请再试一次。'; showToast('清空没有成功');
        }
      });
      backupExportBtn.addEventListener('click', async () => {
        if (backupBusy) return; backupBusy = true; backupExportBtn.disabled = true; backupStatus.textContent = '正在打包…';
        try {
          const packageData = await buildFullBackup();
          const blob = new Blob([JSON.stringify(packageData)], { type: 'application/json' });
          const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = backupFileName();
          document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
          backupStatus.textContent = '已导出完整备份。请只保存在自己的设备上。'; showToast('备份已导出');
        } catch (err) { console.error(err); backupStatus.textContent = '导出失败，请再试一次。'; showToast('导出没成功'); }
        finally { backupBusy = false; backupExportBtn.disabled = false; }
      });
      backupImportInput.addEventListener('change', async () => {
        const file = backupImportInput.files && backupImportInput.files[0]; backupImportInput.value = ''; if (!file) return;
        backupStatus.textContent = '正在读取备份…';
        let data = null;
        try { data = JSON.parse(await file.text()); } catch (_) { backupStatus.textContent = '这个文件不是 AIME 的备份。'; showToast('备份文件读不出来'); return; }
        if (!data || data.app !== 'aime' || data.kind !== 'backup' || data.version !== 1) { backupStatus.textContent = '这个文件不是 AIME 的备份。'; showToast('不是 AIME 的备份文件'); return; }
        if (!window.confirm('导入会覆盖这台浏览器里现有的 AIME 数据（外观、主题、角色、聊天、手账等），继续吗？')) { backupStatus.textContent = '没有导入。'; return; }
        backupImportInput.disabled = true; backupExportBtn.disabled = true; backupBusy = true;
        try {
          await restoreFullBackup(data); backupStatus.textContent = '导入成功，正在刷新…';
          setTimeout(() => window.location.reload(), 500);
        } catch (err) {
          console.error(err); backupStatus.textContent = '导入失败，数据没有完整写入。'; showToast('导入没成功');
          backupImportInput.disabled = false; backupExportBtn.disabled = false; backupBusy = false;
        }
      });

      /* tabs / back / save */
      tabs.forEach(btn => btn.addEventListener('click', () => {
        showTab(btn.dataset.tab);
        if (btn.dataset.tab !== 'themes') hideThemeResetConfirm();
        if (btn.dataset.tab !== 'backup') {
          clearConfirm.hidden = true; clearDataBtn.hidden = false;
          clearConfirmBtn.disabled = false; clearCancelBtn.disabled = false; clearConfirmBtn.textContent = '确认清空';
        } else updateStorageInfo();
      }));
      backBtn.addEventListener('click', () => {
        if ((dirty || aiDirty) && !window.confirm('设置有改动没有保存，确定离开吗？')) return;
        const target = backTarget();
        if (goBack) goBack(target); else navigate(target);
      });
      exitBtn.addEventListener('click', () => { if (exitSite) exitSite(); });
      saveBtn.addEventListener('click', () => {
        if (!draft) return;
        if (aiDirty && !saveAiFromUi()) return;
        if (dirty) {
          const result = window.AIMEAppearance.saveModel(draft);
          if (!result.ok) { showToast('外观没保存成功，浏览器空间可能满了，换张小一点的图试试'); return; }
          draft = result.model;
          dirty = false;
          syncUiFromDraft();
        }
        updateStatus();
        if (dirty === false) showToast('设置已保存');
      });
      document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' || !active) return;
        if (!dirty) { const target = backTarget(); if (goBack) goBack(target); else navigate(target); }
      });

      api.enter = () => {
        active = true; api.active = true;
        draft = window.AIMEAppearance.getModel();
        dirty = false;
        aiDirty = false;
        showTab('splash');
        syncUiFromDraft();
        loadAiFields();
        themeNameInput.value = '';
        themeLibrary = []; renderThemeList();
        themeResetConfirm.hidden = true; themeResetBtn.hidden = false;
        clearConfirm.hidden = true; clearDataBtn.hidden = false;
        clearConfirmBtn.disabled = false; clearCancelBtn.disabled = false; clearConfirmBtn.textContent = '确认清空';
        backupStatus.textContent = '把外观、主题、角色、聊天、手账等数据导出为一个文件。';
        backupImportInput.disabled = false; backupExportBtn.disabled = false; backupBusy = false;
        loadThemeLibrary();
        updateStorageInfo();
        updateStatus();
        view.scrollTop = 0;
        const target = backTarget();
        backBtn.textContent = target === 'zayniy' ? '← Zayniy' : '← 主界面';
        backBtn.setAttribute('aria-label', target === 'zayniy' ? '返回 Zayniy' : '返回主界面');
        document.title = 'AIME · 设置';
      };
      api.leave = () => {
        active = false; api.active = false;
        draft = null; dirty = false; aiDirty = false;
      };
      api.openTab = (tab) => {
        if (tabs.some(btn => btn.dataset.tab === tab)) showTab(tab);
      };

      buildEditors();
      buildLabelEditors();
      return api;
    },
  };
})();
