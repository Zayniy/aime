/*
 * AIME · 我的角色
 * Badge-like character shelf + one character's notes, IF lines, stories and favourites.
 * Character identity lives in the shared `aime.characters.v1` store.
 * Screenshots live in browser-local IndexedDB. No network calls.
 */
(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const DB_NAME = 'aime-role';
  const DB_VERSION = 1;
  const AVATAR_BG = ['#DDE8E3', '#EBDCD3', '#DCE4EB', '#EAE0D0', '#E5E0EB', '#E2E8D8'];
  let dbPromise = null;

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) { reject(new Error('indexeddb-unavailable')); return; }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains('favorites')) req.result.createObjectStore('favorites', { keyPath: 'charId' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => { dbPromise = null; reject(req.error || new Error('indexeddb-open')); };
    });
    return dbPromise;
  }
  async function favGet(charId) {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const r = db.transaction('favorites', 'readonly').objectStore('favorites').get(charId);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
  }
  async function favPut(charId, items) {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('favorites', 'readwrite');
      tx.oncomplete = () => resolve(items);
      tx.onerror = () => reject(tx.error || new Error('transaction-failed'));
      tx.onabort = () => reject(tx.error || new Error('transaction-aborted'));
      tx.objectStore('favorites').put({ charId, items });
    });
  }

  function newId(prefix) { return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7); }
  function textOf(v) { return typeof v === 'string' ? v : ''; }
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
  async function compressImage(file, { maxSide = 1500, quality = .82, square = false, preserveAlpha = false } = {}) {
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
  function colorFor(value) {
    const s = String(value || 'aime'); let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return AVATAR_BG[h % AVATAR_BG.length];
  }
  function paintAvatar(el, name, avatar, seed) {
    if (avatar) { el.style.backgroundImage = `url("${avatar}")`; el.style.backgroundColor = '#E1E8E4'; el.textContent = ''; }
    else { el.style.backgroundImage = 'none'; el.style.backgroundColor = colorFor(seed || name); el.textContent = (String(name || '角').trim().charAt(0) || '角'); }
  }
  function normalizeStories(list) {
    if (!Array.isArray(list)) return [];
    return list.filter(s => s && typeof s === 'object' && typeof s.title === 'string' && typeof s.body === 'string').map(s => ({
      id: typeof s.id === 'string' ? s.id : newId('story'), title: s.title, body: s.body,
      userIdentity: textOf(s.userIdentity).trim().slice(0, 40),
      createdAt: Number(s.createdAt) || Date.now(),
    }));
  }
  function normalizeDaysBg(raw) {
    const bg = raw && typeof raw === 'object' ? raw : {};
    return {
      color: /^#[0-9a-f]{6}$/i.test(bg.color || '') ? bg.color.toLowerCase() : '#FFFFFF',
      image: typeof bg.image === 'string' && bg.image.startsWith('data:image/') ? bg.image : '',
    };
  }
  function normalizeIfLine(line, i) {
    return {
      id: typeof line.id === 'string' ? line.id : 'if_restored_' + i,
      title: textOf(line.title), body: textOf(line.body),
      createdAt: Number(line.createdAt) || Date.now(), updatedAt: Number(line.updatedAt) || Number(line.createdAt) || Date.now(),
      stories: normalizeStories(line.stories),
    };
  }
  function normalizeCharacter(raw, i = 0) {
    const c = raw && typeof raw === 'object' ? raw : {};
    const days = c.daysOverride;
    return {
      id: typeof c.id === 'string' ? c.id : 'char_restored_' + i,
      name: typeof c.name === 'string' ? c.name : '未命名角色',
      avatar: textOf(c.avatar),
      createdAt: Number(c.createdAt) || Date.now(),
      englishName: textOf(c.englishName), zodiac: textOf(c.zodiac), birthday: textOf(c.birthday),
      height: textOf(c.height), age: textOf(c.age), identity: textOf(c.identity), personality: textOf(c.personality),
      original: textOf(c.original), metDate: textOf(c.metDate),
      daysBg: normalizeDaysBg(c.daysBg),
      daysOverride: days === null || days === undefined || days === '' ? null : (Number.isFinite(Number(days)) ? Math.max(0, Math.trunc(Number(days))) : null),
      ifLines: Array.isArray(c.ifLines) ? c.ifLines.filter(l => l && typeof l === 'object').map(normalizeIfLine) : [],
      stories: normalizeStories(c.stories),
    };
  }
  function readCharacters() {
    try {
      const raw = JSON.parse(localStorage.getItem('aime.characters.v1') || '[]');
      return Array.isArray(raw) ? raw.filter(c => c && typeof c === 'object').map(normalizeCharacter) : [];
    } catch (_) { return []; }
  }
  function writeCharacters(list) {
    try { localStorage.setItem('aime.characters.v1', JSON.stringify(list)); return true; } catch (_) { return false; }
  }
  function localDateKey(date) {
    const pad = n => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }
  function parseDateOnly(value) {
    if (!value || typeof value !== 'string') return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value); if (!m) return null;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    if (d.getFullYear() !== Number(m[1]) || d.getMonth() !== Number(m[2]) - 1 || d.getDate() !== Number(m[3])) return null;
    return d;
  }
  function formatDateCN(value) {
    const d = parseDateOnly(value); if (!d) return '';
    return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
  }
  function formatDateNumeric(ts) {
    const d = new Date(ts); if (Number.isNaN(d.getTime())) return '';
    const p = n => String(n).padStart(2, '0');
    return `${p(d.getMonth() + 1)}.${p(d.getDate())}`;
  }
  function daysNumber(c) {
    if (c.daysOverride !== null && c.daysOverride !== undefined) return c.daysOverride;
    const start = parseDateOnly(c.metDate); if (!start) return null;
    const now = new Date(); const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.max(1, Math.floor((today - start) / 86400000) + 1);
  }
  function hexLuminance(value) {
    const m = /^#([0-9a-f]{6})$/i.exec(String(value || ''));
    if (!m) return 1;
    const n = parseInt(m[1], 16);
    const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  }
  function imageLuminance(src) {
    return new Promise(resolve => {
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas'); canvas.width = 24; canvas.height = 24;
          const ctx = canvas.getContext('2d'); ctx.drawImage(img, 0, 0, 24, 24);
          const d = ctx.getImageData(0, 0, 24, 24).data;
          let sum = 0, weight = 0;
          for (let i = 0; i < d.length; i += 4) {
            const a = d[i + 3] / 255;
            sum += (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) * a;
            weight += a;
          }
          resolve(weight ? sum / weight / 255 : .5);
        } catch (_) { resolve(.5); }
      };
      img.onerror = () => resolve(.5);
      img.src = src;
    });
  }
  function daysShort(c) { const n = daysNumber(c); return n === null ? '' : `相伴第 ${n} 天`; }
  function shortText(text, max) { return String(text || '').replace(/\s+/g, ' ').trim().slice(0, max); }
  function previewStoryText(raw) {
    let text = String(raw || '').trim();
    text = text.replace(/^```[^\n]*\n?/, '').replace(/\n?```\s*$/, '').trim();
    const lines = text.split(/\r?\n/);
    let title = (lines.shift() || '').trim();
    title = title.replace(/^#{1,4}\s*/, '').replace(/^(?:标题|题目|Title)\s*[:：]\s*/i, '').trim();
    title = title.replace(/^\*+|\*+$/g, '').replace(/^["“”'‘’「」]+|["“”'‘’「」]+$/g, '').trim();
    let body = lines.join('\n').trim();
    body = body.replace(/^(?:\*{0,2})(?:正文|故事正文|正文如下|以下为正文)(?:\*{0,2})\s*[:：]?\s*\n?/, '').trim();
    return { title: title || '未命名故事', body };
  }
  function makeEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  window.AIMERole = {
    create(ctx) {
      const { navigate, showToast } = ctx;
      const listView = $('#view-roles');
      const detailView = $('#view-role-detail');
      const rolesGrid = $('#rolesGrid');
      const rolesEmpty = $('#rolesEmpty');
      const createBtn = $('#rolesCreateBtn');
      const emptyCreateBtn = $('#rolesEmptyCreateBtn');
      const detailBadge = $('#roleDetailBadge');
      const detailName = $('#roleDetailName');
      const daysCard = $('#roleDaysCard');
      const daysBgBtn = $('#roleDaysBgBtn');
      const daysCount = $('#roleDaysCount');
      const daysMeta = $('#roleDaysMeta');
      const infoBtn = $('#roleInfoBtn');
      const infoPreview = $('#roleInfoPreview');
      const originalNote = $('#roleOriginalNote');
      const originalNoteTitle = $('#roleOriginalNoteTitle');
      const originalPreview = $('#roleOriginalPreview');
      const originalStoryCount = $('#roleOriginalStoryCount');
      const addIfBtn = $('#roleAddIfBtn');
      const ifList = $('#roleIfList');
      const ifEmpty = $('#roleIfEmpty');
      const addFavoriteBtn = $('#roleAddFavoriteBtn');
      const favoriteInput = $('#roleFavoriteInput');
      const favoritesGrid = $('#roleFavoritesGrid');
      const favoritesEmpty = $('#roleFavoritesEmpty');
      const editMask = $('#roleEditMask');
      const editForm = $('#roleEditForm');
      const editTitle = $('#roleEditTitle');
      const editClose = $('#roleEditClose');
      const editCancel = $('#roleEditCancel');
      const editAvatarPreview = $('#roleEditAvatarPreview');
      const editAvatarInput = $('#roleEditAvatarInput');
      const editAvatarClear = $('#roleEditAvatarClear');
      const editName = $('#roleEditName');
      const editEnglish = $('#roleEditEnglish');
      const editZodiac = $('#roleEditZodiac');
      const editBirthday = $('#roleEditBirthday');
      const editHeight = $('#roleEditHeight');
      const editAge = $('#roleEditAge');
      const editIdentity = $('#roleEditIdentity');
      const editPersonality = $('#roleEditPersonality');
      const editMetDate = $('#roleEditMetDate');
      const editDaysOverride = $('#roleEditDaysOverride');
      const daysBgMask = $('#roleDaysBgMask');
      const daysBgForm = $('#roleDaysBgForm');
      const daysBgClose = $('#roleDaysBgClose');
      const daysBgCancel = $('#roleDaysBgCancel');
      const daysBgPreview = $('#roleDaysBgPreview');
      const daysBgPreviewCount = $('#roleDaysBgPreviewCount');
      const daysBgColor = $('#roleDaysBgColor');
      const daysBgImage = $('#roleDaysBgImage');
      const daysBgImageNote = $('#roleDaysBgImageNote');
      const daysBgClear = $('#roleDaysBgClear');
      const daysBgReset = $('#roleDaysBgReset');
      const originalMask = $('#roleOriginalMask');
      const originalForm = $('#roleOriginalForm');
      const originalClose = $('#roleOriginalClose');
      const originalCancel = $('#roleOriginalCancel');
      const originalText = $('#roleOriginalText');
      const ifMask = $('#roleIfMask');
      const ifForm = $('#roleIfForm');
      const ifFormTitle = $('#roleIfFormTitle');
      const ifClose = $('#roleIfClose');
      const ifCancel = $('#roleIfCancel');
      const ifDelete = $('#roleIfDelete');
      const ifTitleInput = $('#roleIfTitleInput');
      const ifBodyInput = $('#roleIfBodyInput');
      const paperMask = $('#rolePaperMask');
      const paperEl = $('#rolePaper');
      const pasteMask = $('#roleStoryPasteMask');
      const pasteForm = $('#roleStoryPasteForm');
      const pasteContext = $('#roleStoryPasteContext');
      const pasteText = $('#roleStoryPasteText');
      const pasteIdentity = $('#roleStoryPasteIdentity');
      const pasteClose = $('#roleStoryPasteClose');
      const pasteCancel = $('#roleStoryPasteCancel');
      const favoriteViewerMask = $('#roleFavoriteViewerMask');
      const favoriteViewerImg = $('#roleFavoriteViewerImg');
      const favoriteViewerDate = $('#roleFavoriteViewerDate');
      const favoriteViewerDelete = $('#roleFavoriteViewerDelete');
      const favoriteViewerClose = $('#roleFavoriteViewerClose');
      // These overlays belong to both views, so keep them outside the (sometimes hidden)
      // character-detail section. Otherwise a form opened from the shelf cannot be seen.
      const overlayNodes = $$('.role-sheet-mask, .role-paper-mask, .role-viewer-mask', detailView);
      overlayNodes.forEach(mask => document.body.appendChild(mask));
      const masks = overlayNodes.concat($$('.role-sheet-mask', listView));
      const api = { active: false, enterList() {}, enterDetail() {}, leave() {} };

      let active = false;
      let mode = 'list';
      let characters = [];
      let detailChar = null;
      let favorites = [];
      let favoritesCharId = '';
      let openPaperCtx = null;
      let pasteCtx = null;
      let favoriteViewerItem = null;
      let editCharId = null;
      let editOnSaved = null;
      let editDraftAvatar = '';
      let ifEditingId = null;
      let ifOnSaved = null;
      let daysBgDraft = null;
      let daysBgImageToken = 0;
      let daysLookToken = 0;
      let originalOnSaved = null;

      function charById(id) { return characters.find(c => c.id === id) || null; }
      function closeMask(mask) { mask.classList.remove('show'); mask.setAttribute('aria-hidden', 'true'); }
      function hideAllMasks() { masks.forEach(closeMask); }
      function showMask(mask) { mask.classList.add('show'); mask.setAttribute('aria-hidden', 'false'); }
      function sourceFromCtx(ctxx) {
        if (!ctxx || !detailChar) return null;
        if (ctxx.kind === 'original') return { doc: detailChar, stories: detailChar.stories || [], title: '原设定', kicker: 'ORIGINAL', isOriginal: true };
        const line = detailChar.ifLines.find(l => l.id === ctxx.ifId);
        if (!line) return null;
        return { doc: line, stories: line.stories || [], title: line.title || '未命名 IF 线', kicker: 'IF LINE', isOriginal: false };
      }

      /* ---------- list ---------- */
      function renderRoles() {
        rolesGrid.textContent = '';
        rolesEmpty.hidden = characters.length > 0;
        rolesGrid.hidden = characters.length === 0;
        characters.forEach(c => {
          const btn = makeEl('button', 'role-badge-card'); btn.type = 'button'; btn.dataset.roleId = c.id;
          btn.setAttribute('aria-label', `${c.name}${daysShort(c) ? '，' + daysShort(c) : ''}，点开角色页面`);
          const wrap = makeEl('span', 'role-badge-wrap');
          const face = makeEl('span', 'role-badge-face');
          paintAvatar(face, c.name, c.avatar, c.id);
          wrap.append(face);
          const nm = makeEl('span', 'role-badge-name', c.name);
          const meta = makeEl('span', 'role-badge-meta');
          meta.textContent = daysShort(c) || '点开这颗吧唧';
          btn.append(wrap, nm, meta);
          btn.addEventListener('click', () => navigate('role/' + c.id));
          rolesGrid.append(btn);
        });
      }
      async function enterList() {
        active = true; api.active = true; mode = 'list';
        hideAllMasks(); openPaperCtx = null;
        characters = readCharacters();
        detailChar = null; favorites = [];
        renderRoles();
        listView.scrollTop = 0;
        document.title = 'AIME · 角色';
      }

      /* ---------- detail ---------- */
      function renderFavorites() {
        favoritesGrid.textContent = '';
        favoritesEmpty.hidden = favorites.length > 0;
        favoritesGrid.hidden = favorites.length === 0;
        favorites.forEach(item => {
          const btn = makeEl('button', 'role-fav-item'); btn.type = 'button'; btn.dataset.favId = item.id;
          btn.setAttribute('aria-label', '查看收藏截图');
          const img = document.createElement('img'); img.src = item.image; img.alt = '收藏的截图'; img.loading = 'lazy';
          btn.append(img);
          btn.addEventListener('click', () => openFavoriteViewer(item));
          favoritesGrid.append(btn);
        });
      }
      function renderDetail() {
        if (!detailChar) return;
        const c = detailChar;
        document.title = 'AIME · ' + c.name;
        paintAvatar(detailBadge, c.name, c.avatar, c.id);
        detailName.textContent = c.name;
        const n = daysNumber(c);
        if (n === null) { daysCount.textContent = '—'; daysMeta.textContent = '还没有填相识日'; }
        else { daysCount.textContent = `第 ${n} 天`; daysMeta.textContent = c.daysOverride !== null && c.daysOverride !== undefined ? '手动设定天数' : `${formatDateCN(c.metDate)} 开始`; }
        const daysBg = c.daysBg || { color: '#FFFFFF', image: '' };
        const lookToken = ++daysLookToken;
        const customColor = daysBg.color && daysBg.color.toLowerCase() !== '#ffffff' ? daysBg.color : '';
        if (daysBg.image || customColor) daysCard.style.backgroundColor = daysBg.color || '#FFFFFF';
        else daysCard.style.removeProperty('background-color');
        daysCard.classList.toggle('is-dark-bg', false);
        if (daysBg.image) {
          daysCard.style.backgroundImage = `url("${daysBg.image}")`;
          daysCard.style.backgroundSize = 'cover';
          daysCard.style.backgroundPosition = 'center';
          daysCard.style.backgroundRepeat = 'no-repeat';
          imageLuminance(daysBg.image).then(lum => {
            if (lookToken !== daysLookToken || !detailChar || detailChar.daysBg.image !== daysBg.image) return;
            daysCard.classList.toggle('is-dark-bg', lum < .52);
          });
        } else {
          daysCard.style.removeProperty('background-image');
          daysCard.style.removeProperty('background-size');
          daysCard.style.removeProperty('background-position');
          daysCard.style.removeProperty('background-repeat');
          daysCard.classList.toggle('is-dark-bg', !!customColor && hexLuminance(customColor) < .52);
        }
        daysCard.classList.toggle('has-bg-image', !!daysBg.image);
        infoPreview.textContent = [c.englishName, c.age ? c.age + ' 岁' : '', c.identity].filter(x => x && String(x).trim()).join(' · ') || '点开查看完整资料';
        originalNoteTitle.textContent = c.name;
        originalPreview.textContent = c.original.trim() || '还没有写下原设定正文。点开这本故事本补上。';
        originalStoryCount.textContent = c.stories.length ? `有 ${c.stories.length} 篇故事` : '还没有故事';
        ifList.textContent = '';
        ifEmpty.hidden = c.ifLines.length > 0;
        c.ifLines.forEach((line, idx) => {
          const note = makeEl('button', 'role-if-note'); note.type = 'button'; note.dataset.ifId = line.id;
          note.setAttribute('aria-label', `IF 线：${line.title || '未命名 IF 线'}，点开这张纸`);
          note.append(makeEl('span', 'role-note-kicker', 'IF LINE'));
          note.append(makeEl('span', 'role-if-title', line.title || '未命名 IF 线'));
          note.append(makeEl('span', 'role-if-preview', line.body.trim() || '还没有写这条 IF 线的内容。点开这张纸，把它写完。'));
          const foot = makeEl('span', 'role-if-foot');
          foot.append(makeEl('span', '', `IF ${String(idx + 1).padStart(2, '0')}`));
          foot.append(makeEl('span', '', `${line.stories.length ? '有 ' + line.stories.length + ' 篇故事' : '还没有故事'} · →`));
          note.append(foot);
          note.addEventListener('click', () => openPaper('if', line.id));
          ifList.append(note);
        });
        renderFavorites();
      }
      async function enterDetail(id) {
        active = true; api.active = true; mode = 'detail';
        hideAllMasks(); openPaperCtx = null;
        characters = readCharacters();
        detailChar = charById(id);
        if (!detailChar) { showToast('这个角色找不到'); navigate('role', { replace: true }); return; }
        favorites = []; favoritesCharId = id;
        renderDetail();
        detailView.scrollTop = 0;
        try {
          const rec = await favGet(id);
          if (active && mode === 'detail' && favoritesCharId === id && detailChar && detailChar.id === id) {
            favorites = rec && Array.isArray(rec.items) ? rec.items.filter(x => x && typeof x.image === 'string') : [];
            renderFavorites();
          }
        } catch (err) { console.error(err); if (active) showToast('收藏图片暂时读不出来'); }
      }

      /* ---------- edit character ---------- */
      function fillEditForm(c) {
        editName.value = c ? c.name : '';
        editEnglish.value = c ? c.englishName : '';
        editZodiac.value = c ? c.zodiac : '';
        editBirthday.value = c ? c.birthday : '';
        editHeight.value = c ? c.height : '';
        editAge.value = c ? c.age : '';
        editIdentity.value = c ? c.identity : '';
        editPersonality.value = c ? c.personality : '';
        editMetDate.value = c && parseDateOnly(c.metDate) ? c.metDate : '';
        editDaysOverride.value = c && c.daysOverride !== null && c.daysOverride !== undefined ? String(c.daysOverride) : '';
        paintAvatar(editAvatarPreview, c ? c.name : '＋', editDraftAvatar, c ? c.id : 'new-role');
      }
      function openEdit(charId = null, onSaved = null) {
        hideAllMasks();
        const c = charId ? charById(charId) : null;
        editCharId = c ? c.id : null;
        editOnSaved = onSaved;
        editDraftAvatar = c ? c.avatar : '';
        editTitle.textContent = c ? '编辑基本信息' : '新建角色';
        fillEditForm(c);
        showMask(editMask);
        setTimeout(() => editName.focus({ preventScroll: true }), 110);
      }
      function closeEdit() { closeMask(editMask); editCharId = null; editOnSaved = null; }
      createBtn.addEventListener('click', () => openEdit(null));
      emptyCreateBtn.addEventListener('click', () => openEdit(null));
      editClose.addEventListener('click', closeEdit);
      editCancel.addEventListener('click', closeEdit);
      editMask.addEventListener('click', (e) => { if (e.target === editMask) closeEdit(); });
      editName.addEventListener('input', () => { paintAvatar(editAvatarPreview, editName.value.trim() || '＋', editDraftAvatar, editCharId || 'new-role'); });
      editAvatarInput.addEventListener('change', async (e) => {
        const f = e.target.files && e.target.files[0]; e.target.value = '';
        if (!f) return;
        try { editDraftAvatar = await compressImage(f, { maxSide: 300, square: true, quality: .86, preserveAlpha: true }); paintAvatar(editAvatarPreview, editName.value.trim() || '＋', editDraftAvatar, editCharId || 'new-role'); }
        catch (err) { showToast(imageError(err)); }
      });
      editAvatarClear.addEventListener('click', () => { editDraftAvatar = ''; paintAvatar(editAvatarPreview, editName.value.trim() || '＋', '', editCharId || 'new-role'); });
      editForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = editName.value.trim();
        if (!name) { showToast('先给角色起个名字'); editName.focus(); return; }
        if (characters.some(c => c.name === name && c.id !== editCharId)) { showToast('已经有同名角色了，换个名字吧'); editName.focus(); return; }
        const avatar = editDraftAvatar || '';
        const dInput = editDaysOverride.value.trim();
        let dOverride = null;
        if (dInput !== '') {
          const n = Number(dInput);
          if (!Number.isFinite(n) || n < 0) { showToast('相伴天数要填 0 或更大的数字'); editDaysOverride.focus(); return; }
          dOverride = Math.trunc(n);
        }
        const values = {
          name, avatar, englishName: editEnglish.value.trim(), zodiac: editZodiac.value.trim(), birthday: editBirthday.value.trim(),
          height: editHeight.value.trim(), age: editAge.value.trim(), identity: editIdentity.value.trim(), personality: editPersonality.value.trim(),
          metDate: editMetDate.value || '', daysOverride: dOverride,
        };
        let nextChar, nextList;
        if (editCharId) {
          const old = charById(editCharId); if (!old) { showToast('这个角色找不到'); closeEdit(); return; }
          nextChar = { ...old, ...values };
          nextList = characters.map(c => c.id === old.id ? nextChar : c);
        } else {
          nextChar = normalizeCharacter({ ...values, id: newId('char'), createdAt: Date.now(), ifLines: [], stories: [] });
          nextList = [...characters, nextChar];
        }
        if (!writeCharacters(nextList)) { showToast('角色没存下，浏览器本地空间可能满了'); return; }
        const isNew = !editCharId;
        characters = nextList;
        if (detailChar && detailChar.id === nextChar.id) detailChar = nextChar;
        const cb = editOnSaved;
        closeEdit();
        if (isNew) { showToast('角色已建好，可以继续写 TA 的故事'); navigate('role/' + nextChar.id); return; }
        renderDetail();
        showToast('资料已保存');
        if (cb) cb(nextChar);
      });

      /* ---------- original setting text (separate from basic info) ---------- */
      function openOriginalEdit(onSaved = null) {
        if (!detailChar) return;
        hideAllMasks();
        originalOnSaved = onSaved;
        originalText.value = detailChar.original || '';
        showMask(originalMask);
        setTimeout(() => originalText.focus({ preventScroll: true }), 100);
      }
      function closeOriginalEdit() {
        closeMask(originalMask);
        originalOnSaved = null;
      }
      originalClose.addEventListener('click', closeOriginalEdit);
      originalCancel.addEventListener('click', closeOriginalEdit);
      originalMask.addEventListener('click', (e) => { if (e.target === originalMask) closeOriginalEdit(); });
      originalForm.addEventListener('submit', (e) => {
        e.preventDefault();
        if (!detailChar) return;
        const nextChar = { ...detailChar, original: originalText.value.trim() };
        const nextList = characters.map(c => c.id === nextChar.id ? nextChar : c);
        if (!writeCharacters(nextList)) { showToast('原设定没存下，浏览器本地空间可能满了'); return; }
        characters = nextList;
        detailChar = nextChar;
        const cb = originalOnSaved;
        closeOriginalEdit();
        renderDetail();
        showToast('原设定已保存');
        if (cb) cb(nextChar);
      });

      /* ---------- days card background ---------- */
      function syncDaysBgUi() {
        if (!daysBgDraft) return;
        daysBgColor.value = daysBgDraft.color;
        daysBgPreview.style.backgroundColor = daysBgDraft.color;
        daysBgPreview.style.backgroundImage = daysBgDraft.image ? `url("${daysBgDraft.image}")` : 'none';
        daysBgImageNote.textContent = daysBgDraft.image ? '已选图片，会铺满方卡' : '还没有选图片';
        daysBgClear.disabled = !daysBgDraft.image;
        daysBgPreviewCount.textContent = daysCount.textContent;
      }
      function openDaysBgEditor() {
        if (!detailChar) return;
        hideAllMasks();
        const bg = detailChar.daysBg || { color: '#FFFFFF', image: '' };
        daysBgDraft = { color: bg.color, image: bg.image };
        syncDaysBgUi();
        showMask(daysBgMask);
        setTimeout(() => daysBgColor.focus({ preventScroll: true }), 100);
      }
      function closeDaysBgEditor() {
        daysBgImageToken++;
        daysBgImage.value = '';
        daysBgDraft = null;
        closeMask(daysBgMask);
      }
      daysBgBtn.addEventListener('click', openDaysBgEditor);
      daysBgClose.addEventListener('click', closeDaysBgEditor);
      daysBgCancel.addEventListener('click', closeDaysBgEditor);
      daysBgMask.addEventListener('click', (e) => { if (e.target === daysBgMask) closeDaysBgEditor(); });
      daysBgColor.addEventListener('input', () => {
        if (!daysBgDraft) return;
        daysBgDraft.color = daysBgColor.value;
        syncDaysBgUi();
      });
      daysBgImage.addEventListener('change', async () => {
        const f = daysBgImage.files && daysBgImage.files[0];
        if (!f || !daysBgDraft) return;
        const token = ++daysBgImageToken;
        daysBgImageNote.textContent = '正在处理图片…';
        try {
          const src = await compressImage(f, { maxSide: 1600, quality: .8 });
          if (token !== daysBgImageToken || !daysBgDraft) return;
          daysBgImage.value = '';
          daysBgDraft.image = src;
          syncDaysBgUi();
        } catch (err) {
          if (token !== daysBgImageToken) return;
          daysBgImage.value = '';
          daysBgImageNote.textContent = '这张图片没读出来，换一张试试';
          showToast(imageError(err));
        }
      });
      daysBgClear.addEventListener('click', () => {
        if (!daysBgDraft) return;
        daysBgImageToken++;
        daysBgDraft.image = '';
        syncDaysBgUi();
      });
      daysBgReset.addEventListener('click', () => {
        if (!daysBgDraft) return;
        daysBgImageToken++;
        daysBgDraft = { color: '#FFFFFF', image: '' };
        syncDaysBgUi();
      });
      daysBgForm.addEventListener('submit', (e) => {
        e.preventDefault();
        if (!daysBgDraft || !detailChar) return;
        const nextChar = { ...detailChar, daysBg: normalizeDaysBg(daysBgDraft) };
        const nextList = characters.map(c => c.id === nextChar.id ? nextChar : c);
        if (!writeCharacters(nextList)) { showToast('背景没存下，浏览器本地空间可能满了，换张小一点的图片试试'); return; }
        characters = nextList;
        detailChar = nextChar;
        closeDaysBgEditor();
        renderDetail();
        showToast('相伴天数卡背景已保存');
      });

      /* ---------- IF lines ---------- */
      function openIfEdit(ifId = null, onSaved = null) {
        if (!detailChar) return;
        hideAllMasks();
        const line = ifId ? detailChar.ifLines.find(l => l.id === ifId) : null;
        if (ifId && !line) return;
        ifEditingId = line ? line.id : null;
        ifOnSaved = onSaved;
        ifFormTitle.textContent = line ? '编辑 IF 线' : '新建 IF 线';
        ifTitleInput.value = line ? line.title : '';
        ifBodyInput.value = line ? line.body : '';
        ifDelete.hidden = !line;
        showMask(ifMask);
        setTimeout(() => ifTitleInput.focus({ preventScroll: true }), 110);
      }
      function closeIfEdit() { closeMask(ifMask); ifEditingId = null; ifOnSaved = null; }
      addIfBtn.addEventListener('click', () => openIfEdit(null));
      ifClose.addEventListener('click', closeIfEdit);
      ifCancel.addEventListener('click', closeIfEdit);
      ifMask.addEventListener('click', (e) => { if (e.target === ifMask) closeIfEdit(); });
      ifForm.addEventListener('submit', (e) => {
        e.preventDefault();
        if (!detailChar) return;
        const title = ifTitleInput.value.trim();
        const body = ifBodyInput.value.trim();
        if (!title) { showToast('先给这条 IF 线起个标题'); ifTitleInput.focus(); return; }
        let nextChar, savedLine;
        if (ifEditingId) {
          const line = detailChar.ifLines.find(l => l.id === ifEditingId); if (!line) { showToast('这条 IF 线找不到'); closeIfEdit(); return; }
          savedLine = { ...line, title, body, updatedAt: Date.now() };
          nextChar = { ...detailChar, ifLines: detailChar.ifLines.map(l => l.id === line.id ? savedLine : l) };
        } else {
          savedLine = { id: newId('if'), title, body, createdAt: Date.now(), updatedAt: Date.now(), stories: [] };
          nextChar = { ...detailChar, ifLines: [...detailChar.ifLines, savedLine] };
        }
        const nextList = characters.map(c => c.id === nextChar.id ? nextChar : c);
        if (!writeCharacters(nextList)) { showToast('IF 线没存下，再试一次'); return; }
        const wasEditing = !!ifEditingId;
        characters = nextList; detailChar = nextChar;
        const cb = ifOnSaved;
        closeIfEdit(); renderDetail();
        showToast(wasEditing ? 'IF 线已保存' : '新的 IF 线已写下');
        if (cb) cb(savedLine);
      });
      ifDelete.addEventListener('click', () => {
        if (!detailChar || !ifEditingId) return;
        if (!window.confirm('删除这条 IF 线？里面的故事也会一起删掉。')) return;
        const nextChar = { ...detailChar, ifLines: detailChar.ifLines.filter(l => l.id !== ifEditingId) };
        const nextList = characters.map(c => c.id === nextChar.id ? nextChar : c);
        if (!writeCharacters(nextList)) { showToast('删除没保存，再试一次'); return; }
        characters = nextList; detailChar = nextChar;
        closeIfEdit(); renderDetail(); showToast('IF 线已删除');
      });

      /* ---------- paper / prompts / stories ---------- */
      function closePaper() { closeMask(paperMask); openPaperCtx = null; }
      function syncPaperBackdrop() {
        if (!detailView) return;
        const s = detailView.style;
        if (s.backgroundColor) paperMask.style.backgroundColor = s.backgroundColor;
        else paperMask.style.removeProperty('background-color');
        if (s.backgroundImage && s.backgroundImage !== 'none') {
          paperMask.style.backgroundImage = s.backgroundImage;
          paperMask.style.backgroundSize = s.backgroundSize || 'cover';
          paperMask.style.backgroundPosition = s.backgroundPosition || 'center';
          paperMask.style.backgroundRepeat = s.backgroundRepeat || 'no-repeat';
        } else {
          paperMask.style.removeProperty('background-image');
          paperMask.style.removeProperty('background-size');
          paperMask.style.removeProperty('background-position');
          paperMask.style.removeProperty('background-repeat');
        }
      }
      function openPaper(kind, ifId = null) {
        if (!detailChar) return;
        const temp = { kind, ifId: kind === 'original' || kind === 'profile' ? null : ifId, view: 'doc', storyId: null };
        if (kind !== 'profile' && !sourceFromCtx(temp)) return;
        syncPaperBackdrop();
        openPaperCtx = temp;
        renderPaper();
        showMask(paperMask);
        paperEl.focus({ preventScroll: true });
        paperEl.scrollTop = 0;
      }
      function storyHeroineName() {
        try {
          const raw = JSON.parse(localStorage.getItem('aime.moments.v1') || 'null');
          const name = raw && raw.profile && typeof raw.profile.name === 'string' ? raw.profile.name.trim() : '';
          if (name && name !== '我') return name;
        } catch (_) {}
        return '用户';
      }
      function promptFormatTail(style) {
        const body = style === 'letter'
          ? '空一行后写正文。正文必须是一封「角色」写给女主的信，有称呼、正文、落款和日期；不要写成分析、总结或清单，不要把信写成全知视角。'
          : '空一行后写正文。正文用第三人称、全知视角写成小说：女主是用户，男主是角色；写出场景、动作、神态、对话、心理和环境氛围，细节展开写，不要写成大纲、总结或流水账。不要用“我”来叙述女主，也不要写成女主的回忆。';
        return [
          '请按下面的格式输出：',
          '第一行只写一个标题（不要加“标题：”或 #）。',
          body,
          '以我们实际聊过的剧情、关系和细节为准，不要把没发生过的重要情节写成事实。',
        ];
      }
      function buildStoryPrompt(style = 'novel') {
        const src = sourceFromCtx(openPaperCtx);
        if (!src || !detailChar) return '';
        const c = detailChar;
        const heroine = storyHeroineName();
        const bookTitle = src.isOriginal ? '原设定' : `IF 线「${src.title || '未命名 IF 线'}」`;
        const task = style === 'letter'
          ? `请以「${c.name}」的第一人称，写一封给${heroine}的信，回忆你们之间发生过的故事。`
          : `请以第三人称全知视角，把${heroine}（女主）和「${c.name}」（男主）之间发生过的故事写成一篇详细的中文小说。`;
        const lines = [task, '', '【角色与当前设定】'];
        if (src.isOriginal) {
          const fields = [];
          if (c.name) fields.push(`姓名：${c.name}`);
          if (c.englishName) fields.push(`英文名：${c.englishName}`);
          if (c.zodiac) fields.push(`星座：${c.zodiac}`);
          if (c.birthday) fields.push(`生日：${c.birthday}`);
          if (c.height) fields.push(`身高：${c.height}`);
          if (c.age) fields.push(`年龄：${c.age}`);
          if (c.identity) fields.push(`身份／关系：${c.identity}`);
          if (c.personality) fields.push(`性格：${c.personality}`);
          if (fields.length) lines.push(fields.join('\n'));
          lines.push('', '【原设定正文】', c.original.trim() || '（还没有填写原设定正文）');
        } else {
          lines.push(`角色名：${c.name}`, '', `【${bookTitle}的设定】`, src.doc.body.trim() || '（还没有填写这条 IF 线的设定）');
        }
        lines.push('', `这本故事集：${bookTitle}`, '', ...promptFormatTail(style));
        return lines.join('\n');
      }
      async function copyText(text) {
        if (navigator.clipboard && window.isSecureContext) {
          try { await navigator.clipboard.writeText(text); return true; } catch (_) {}
        }
        try {
          const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.left = '-9999px';
          document.body.append(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); return ok;
        } catch (_) { return false; }
      }
      function addPaperTopline(paper, kickerText) {
        const top = makeEl('div', 'role-paper-topline');
        const kicker = makeEl('div', 'role-paper-kicker', kickerText);
        const close = makeEl('button', 'role-paper-close', '×'); close.type = 'button'; close.setAttribute('aria-label', '收起这张纸');
        close.addEventListener('click', closePaper);
        top.append(kicker, close); paper.append(top);
      }
      function renderProfilePaper() {
        const c = detailChar;
        if (!c) return;
        addPaperTopline(paperEl, 'AIME · PROFILE');
        const h2 = makeEl('h2', '', '基本信息'); h2.id = 'rolePaperHeading'; paperEl.append(h2);
        paperEl.append(makeEl('p', 'role-paper-sub', c.name + (c.englishName ? ' · ' + c.englishName : '')));
        const rows = [
          ['姓名', c.name], ['英文名', c.englishName], ['星座', c.zodiac], ['生日', c.birthday],
          ['身高', c.height], ['年龄', c.age], ['身份／关系', c.identity], ['性格', c.personality],
        ].filter(([, value]) => value && String(value).trim());
        if (rows.length) {
          const grid = makeEl('div', 'role-paper-fields');
          rows.forEach(([label, value]) => {
            const field = makeEl('div', 'role-paper-field');
            field.append(makeEl('span', '', label), makeEl('strong', '', value));
            grid.append(field);
          });
          paperEl.append(grid);
        } else {
          paperEl.append(makeEl('p', 'role-paper-empty', '还没有填写基本信息。点右下角的「编辑基本信息」补上。'));
        }
        const corner = makeEl('div', 'role-profile-editrow');
        const edit = makeEl('button', 'role-profile-edit', '编辑基本信息'); edit.type = 'button';
        edit.addEventListener('click', () => {
          const cid = c.id;
          closePaper();
          openEdit(cid, () => { if (detailChar && detailChar.id === cid) openPaper('profile'); });
        });
        corner.append(edit); paperEl.append(corner);
        paperEl.append(makeEl('p', 'role-paper-note', '这张资料纸只读；点右下角的编辑才会进入表单。相伴天数在角色页的方形卡里。'));
      }
      function renderPaper() {
        if (!openPaperCtx || !detailChar) return;
        paperEl.textContent = '';
        if (openPaperCtx.kind === 'profile') { renderProfilePaper(); return; }
        const src = sourceFromCtx(openPaperCtx);
        if (!src) { closePaper(); return; }
        if (openPaperCtx.view === 'story') { renderStoryPaper(src); return; }
        addPaperTopline(paperEl, src.isOriginal ? 'AIME · ORIGINAL SETTING' : 'AIME · IF LINE');
        const h2 = makeEl('h2', '', src.isOriginal ? '原设定' : src.title); h2.id = 'rolePaperHeading'; paperEl.append(h2);
        const sub = makeEl('p', 'role-paper-sub', src.isOriginal
          ? `${detailChar.name}${detailChar.englishName ? ' · ' + detailChar.englishName : ''}`
          : `${detailChar.name} 的 IF 线`); paperEl.append(sub);

        if (src.isOriginal) {
          paperEl.append(makeEl('div', 'role-paper-section-title', '原设定正文'));
          if (detailChar.original.trim()) paperEl.append(makeEl('p', 'role-paper-text', detailChar.original));
          else paperEl.append(makeEl('p', 'role-paper-empty', '还没有写下原设定正文。点「编辑原设定」可以补充。'));
        } else {
          if (src.doc.body.trim()) paperEl.append(makeEl('p', 'role-paper-text', src.doc.body));
          else paperEl.append(makeEl('p', 'role-paper-empty', '还没有写这条 IF 线的内容。点「编辑 IF 线」把它写完。'));
        }
        paperEl.append(document.createElement('hr'));
        paperEl.append(makeEl('div', 'role-paper-section-title', `故事集${src.stories.length ? ' · ' + src.stories.length : ''}`));
        if (src.stories.length) {
          const list = makeEl('div', 'role-paper-stories');
          src.stories.forEach(story => {
            const item = makeEl('button', 'role-paper-story-item'); item.type = 'button'; item.dataset.storyId = story.id;
            item.append(makeEl('strong', '', story.title), makeEl('span', '', formatDateNumeric(story.createdAt) + (story.userIdentity ? ' · 我是：' + story.userIdentity : '')));
            if (story.body.trim()) item.append(makeEl('p', '', shortText(story.body, 76)));
            item.addEventListener('click', () => { openPaperCtx.view = 'story'; openPaperCtx.storyId = story.id; renderPaper(); paperEl.scrollTop = 0; });
            list.append(item);
          });
          paperEl.append(list);
        } else {
          paperEl.append(makeEl('p', 'role-paper-empty', '这本故事集还没有故事。复制下面的「小说指令」或「来信指令」去聊天，再把 AI 写好的故事贴回来。'));
        }
        const actions = makeEl('div', 'role-paper-actions');
        const edit = makeEl('button', 'role-paper-btn', src.isOriginal ? '编辑原设定' : '编辑 IF 线'); edit.type = 'button';
        edit.addEventListener('click', () => {
          const cid = detailChar.id;
          if (src.isOriginal) { closePaper(); openOriginalEdit(() => { if (detailChar && detailChar.id === cid) openPaper('original'); }); }
          else { const iid = src.doc.id; closePaper(); openIfEdit(iid, (line) => { if (detailChar && detailChar.id === cid && line) openPaper('if', line.id); }); }
        });
        const copyNovel = makeEl('button', 'role-paper-btn is-primary', '复制小说指令'); copyNovel.type = 'button';
        copyNovel.addEventListener('click', async () => {
          const ok = await copyText(buildStoryPrompt('novel'));
          showToast(ok ? '小说指令已复制，去发给正在扮演 TA 的对话吧' : '复制失败，请再点一次试试');
        });
        const copyLetter = makeEl('button', 'role-paper-btn', '复制来信指令'); copyLetter.type = 'button';
        copyLetter.addEventListener('click', async () => {
          const ok = await copyText(buildStoryPrompt('letter'));
          showToast(ok ? '来信指令已复制，去发给正在扮演 TA 的对话吧' : '复制失败，请再点一次试试');
        });
        const paste = makeEl('button', 'role-paper-btn', '贴回故事'); paste.type = 'button';
        paste.addEventListener('click', openStoryPaste);
        actions.append(edit, copyNovel, copyLetter, paste);
        paperEl.append(actions);
        paperEl.append(makeEl('p', 'role-paper-note', '小说指令会要求 AI 用第三人称写；来信指令会以角色第一人称写信。故事只保存在这个浏览器里。'));
      }
      function renderStoryPaper(src) {
        const story = src.stories.find(s => s.id === openPaperCtx.storyId);
        if (!story) { openPaperCtx.view = 'doc'; openPaperCtx.storyId = null; renderPaper(); return; }
        addPaperTopline(paperEl, 'AIME · STORY');
        const h2 = makeEl('h2', '', story.title); h2.id = 'rolePaperHeading'; paperEl.append(h2);
        paperEl.append(makeEl('p', 'role-paper-sub', `${src.title} · ${formatDateNumeric(story.createdAt)}`));
        if (story.userIdentity) paperEl.append(makeEl('p', 'role-story-here', `这一篇里我是：${story.userIdentity}`));
        paperEl.append(makeEl('div', 'role-paper-story-text', story.body || '（只写下了标题。）'));
        const actions = makeEl('div', 'role-paper-actions');
        const back = makeEl('button', 'role-paper-btn', '← 回到这张纸'); back.type = 'button';
        back.addEventListener('click', () => { openPaperCtx.view = 'doc'; openPaperCtx.storyId = null; renderPaper(); paperEl.scrollTop = 0; });
        const del = makeEl('button', 'role-paper-btn is-danger', '删除这则故事'); del.type = 'button';
        del.addEventListener('click', () => {
          if (!detailChar || !openPaperCtx || !window.confirm('删除这则故事？')) return;
          const cur = sourceFromCtx(openPaperCtx); if (!cur) return;
          const nextStories = cur.stories.filter(s => s.id !== story.id);
          const nextChar = detailChar;
          const updated = cur.isOriginal ? { ...nextChar, stories: nextStories } : { ...nextChar, ifLines: nextChar.ifLines.map(l => l.id === cur.doc.id ? { ...l, stories: nextStories } : l) };
          const nextList = characters.map(c => c.id === updated.id ? updated : c);
          if (!writeCharacters(nextList)) { showToast('删除没保存，再试一次'); return; }
          characters = nextList; detailChar = updated;
          openPaperCtx.view = 'doc'; openPaperCtx.storyId = null; renderPaper(); renderDetail();
          showToast('故事已删除');
        });
        actions.append(back, del); paperEl.append(actions);
      }
      paperMask.addEventListener('click', (e) => { if (e.target === paperMask) closePaper(); });

      /* ---------- paste story ---------- */
      function openStoryPaste() {
        const src = sourceFromCtx(openPaperCtx); if (!src || !detailChar) return;
        pasteCtx = { charId: detailChar.id, kind: openPaperCtx.kind, ifId: openPaperCtx.ifId };
        pasteContext.textContent = `贴到：${detailChar.name} · ${src.title}`;
        pasteIdentity.value = '';
        pasteText.value = '';
        showMask(pasteMask);
        setTimeout(() => pasteText.focus({ preventScroll: true }), 100);
      }
      function closeStoryPaste() { closeMask(pasteMask); pasteCtx = null; }
      pasteClose.addEventListener('click', closeStoryPaste);
      pasteCancel.addEventListener('click', closeStoryPaste);
      pasteMask.addEventListener('click', (e) => { if (e.target === pasteMask) closeStoryPaste(); });
      pasteForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const raw = pasteText.value.trim();
        if (!raw) { showToast('先把 AI 写的故事贴进来'); pasteText.focus(); return; }
        if (!pasteCtx) return;
        const c = charById(pasteCtx.charId); if (!c) { showToast('找不到这个角色'); closeStoryPaste(); return; }
        const parsed = previewStoryText(raw);
        const story = { id: newId('story'), title: parsed.title, body: parsed.body, userIdentity: pasteIdentity.value.trim().slice(0, 40), createdAt: Date.now() };
        let updated;
        if (pasteCtx.kind === 'original') updated = { ...c, stories: [...c.stories, story] };
        else {
          const line = c.ifLines.find(l => l.id === pasteCtx.ifId); if (!line) { showToast('找不到这条 IF 线'); closeStoryPaste(); return; }
          updated = { ...c, ifLines: c.ifLines.map(l => l.id === line.id ? { ...l, stories: [...(l.stories || []), story] } : l) };
        }
        const nextList = characters.map(x => x.id === updated.id ? updated : x);
        if (!writeCharacters(nextList)) { showToast('故事没存下，浏览器本地空间可能满了'); return; }
        characters = nextList; detailChar = updated;
        closeStoryPaste();
        if (openPaperCtx) { openPaperCtx.view = 'doc'; openPaperCtx.storyId = null; renderPaper(); }
        renderDetail();
        showToast(`故事已收进「${parsed.title}」`);
      });

      /* ---------- favorites ---------- */
      function openFavoriteViewer(item) {
        favoriteViewerItem = item;
        favoriteViewerImg.src = item.image;
        favoriteViewerDate.textContent = formatDateCN(localDateKey(new Date(item.createdAt))) || formatDateNumeric(item.createdAt);
        showMask(favoriteViewerMask);
      }
      function closeFavoriteViewer() { closeMask(favoriteViewerMask); favoriteViewerItem = null; }
      favoriteViewerClose.addEventListener('click', closeFavoriteViewer);
      favoriteViewerMask.addEventListener('click', (e) => { if (e.target === favoriteViewerMask) closeFavoriteViewer(); });
      favoriteViewerDelete.addEventListener('click', async () => {
        if (!favoriteViewerItem || !detailChar || !window.confirm('删除这张收藏截图？')) return;
        const cid = detailChar.id;
        const next = favorites.filter(x => x.id !== favoriteViewerItem.id);
        try { await favPut(cid, next); }
        catch (err) { console.error(err); showToast('删除没保存，再试一次'); return; }
        if (detailChar && detailChar.id === cid) { favorites = next; renderFavorites(); }
        closeFavoriteViewer(); showToast('收藏已删除');
      });
      addFavoriteBtn.addEventListener('click', () => favoriteInput.click());
      favoriteInput.addEventListener('change', async (e) => {
        const files = [...(e.target.files || [])]; e.target.value = '';
        if (!files.length || !detailChar) return;
        const cid = detailChar.id;
        const base = favorites.slice(); const added = [];
        for (const f of files.slice(0, 20)) {
          try { added.push({ id: newId('fav'), image: await compressImage(f, { maxSide: 1600, quality: .83 }), createdAt: Date.now() }); }
          catch (err) { showToast(imageError(err)); }
        }
        if (!added.length) return;
        const next = [...base, ...added];
        try { await favPut(cid, next); }
        catch (err) { console.error(err); showToast('收藏图片没存下，再试一次'); return; }
        if (detailChar && detailChar.id === cid) { favorites = next; renderFavorites(); }
        showToast(`已收藏 ${added.length} 张截图`);
      });

      /* ---------- static actions ---------- */
      infoBtn.addEventListener('click', () => openPaper('profile'));
      originalNote.addEventListener('click', () => openPaper('original'));
      document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' || !active) return;
        if (favoriteViewerMask.classList.contains('show')) { closeFavoriteViewer(); return; }
        if (pasteMask.classList.contains('show')) { closeStoryPaste(); return; }
        if (paperMask.classList.contains('show')) { closePaper(); return; }
        if (daysBgMask.classList.contains('show')) { closeDaysBgEditor(); return; }
        if (originalMask.classList.contains('show')) { closeOriginalEdit(); return; }
        if (editMask.classList.contains('show')) { closeEdit(); return; }
        if (ifMask.classList.contains('show')) { closeIfEdit(); return; }
      });

      api.enterList = enterList;
      api.enterDetail = enterDetail;
      api.leave = () => {
        active = false; api.active = false; mode = 'list';
        hideAllMasks(); openPaperCtx = null; pasteCtx = null; favoriteViewerItem = null;
        editCharId = null; ifEditingId = null; ifOnSaved = null; editOnSaved = null; originalOnSaved = null;
        daysBgDraft = null; daysBgImageToken++;
      };
      return api;
    },
  };
})();
