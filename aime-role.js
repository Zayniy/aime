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
    let metDate = textOf(c.metDate);
    if (days !== null && days !== undefined && days !== '' && Number.isFinite(Number(days))) {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - (Math.max(1, Math.trunc(Number(days))) - 1));
      metDate = localDateKey(d);
    }
    return {
      id: typeof c.id === 'string' ? c.id : 'char_restored_' + i,
      name: typeof c.name === 'string' ? c.name : '未命名角色',
      avatar: textOf(c.avatar),
      createdAt: Number(c.createdAt) || Date.now(),
      englishName: textOf(c.englishName), zodiac: textOf(c.zodiac), birthday: textOf(c.birthday),
      height: textOf(c.height), age: textOf(c.age), identity: textOf(c.identity), personality: textOf(c.personality),
      original: textOf(c.original), metDate,
      daysBg: normalizeDaysBg(c.daysBg),
      ifLines: Array.isArray(c.ifLines) ? c.ifLines.filter(l => l && typeof l === 'object').map(normalizeIfLine) : [],
      stories: normalizeStories(c.stories),
    };
  }
  function readCharacters() {
    try {
      const raw = JSON.parse(localStorage.getItem('aime.characters.v1') || '[]');
      if (!Array.isArray(raw)) return [];
      const list = raw.filter(c => c && typeof c === 'object').map(normalizeCharacter);
      if (raw.some(c => c && Object.prototype.hasOwnProperty.call(c, 'daysOverride'))) writeCharacters(list);
      return list;
    } catch (_) { return []; }
  }
  function writeCharacters(list) {
    try { localStorage.setItem('aime.characters.v1', JSON.stringify(list)); return true; } catch (_) { return false; }
  }
  function firstImportField(obj, keys) {
    for (const key of keys) {
      const value = obj ? obj[key] : undefined;
      if ((typeof value === 'string' && value.trim()) || typeof value === 'number') return String(value).trim();
    }
    return '';
  }
  function importedRoleFromObject(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const name = firstImportField(raw, ['name', '角色名', '姓名', '名字', 'characterName']).slice(0, 30);
    if (!name) return null;
    const avatar = typeof raw.avatar === 'string' && raw.avatar.startsWith('data:image/') ? raw.avatar : '';
    const data = {
      id: newId('char'), createdAt: Date.now(), name, avatar,
      original: firstImportField(raw, ['original', '原设定', '设定', 'description', 'setting', '设定正文']),
      englishName: firstImportField(raw, ['englishName', '英文名', '英语名']),
      zodiac: firstImportField(raw, ['zodiac', '星座']),
      birthday: firstImportField(raw, ['birthday', '生日']),
      height: firstImportField(raw, ['height', '身高']),
      age: firstImportField(raw, ['age', '年龄']),
      identity: firstImportField(raw, ['identity', '身份', '身份关系', '身份 / 关系', 'occupation']),
      personality: firstImportField(raw, ['personality', '性格']),
      metDate: firstImportField(raw, ['metDate', '相识日']),
      ifLines: Array.isArray(raw.ifLines) ? raw.ifLines : [],
      stories: Array.isArray(raw.stories) ? raw.stories : [],
    };
    return normalizeCharacter(data);
  }
  function importedRoleFromText(text, fileName) {
    let clean = String(text || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
    if (!clean) return null;
    const lines = clean.split('\n');
    let name = '';
    const heading = /^#{1,3}\s+(.+?)\s*#*$/.exec(lines[0].trim());
    if (heading) { name = heading[1].trim(); lines.shift(); }
    const fieldKeys = {
      '姓名': 'name', '名字': 'name', '角色名': 'name', 'name': 'name',
      '英文名': 'englishName', '英语名': 'englishName', 'englishname': 'englishName',
      '年龄': 'age', 'age': 'age', '身份': 'identity', '身份关系': 'identity', '身份/关系': 'identity', 'occupation': 'identity',
      '性格': 'personality', 'personality': 'personality', '身高': 'height', 'height': 'height',
      '星座': 'zodiac', 'zodiac': 'zodiac', '生日': 'birthday', 'birthday': 'birthday',
    };
    const fields = {};
    for (const line of lines) {
      const match = /^\s*(?:[-*]\s*)?([^:：]{1,16})\s*[:：]\s*(.+?)\s*$/.exec(line);
      if (!match) continue;
      const key = fieldKeys[match[1].trim().toLowerCase()] || fieldKeys[match[1].trim()];
      if (key && match[2].trim()) fields[key] = match[2].trim();
    }
    if (fields.name) name = fields.name;
    if (!name) {
      const firstLine = (lines.find(line => line.trim()) || '').trim().replace(/^#+\s*/, '').slice(0, 30);
      name = /^[^:：]{1,24}$/.test(firstLine) ? firstLine : (String(fileName || '').replace(/\.(txt|md|markdown|json|docx)$/i, '').trim() || '导入的角色');
    }
    const original = lines.join('\n').trim();
    const data = { id: newId('char'), createdAt: Date.now(), name: name.slice(0, 30), original };
    ['englishName', 'age', 'identity', 'personality', 'height', 'zodiac', 'birthday'].forEach(key => { if (fields[key]) data[key] = fields[key].slice(0, key === 'personality' ? 60 : 40); });
    return normalizeCharacter(data);
  }
  function decodeRoleXml(value) {
    return String(value).replace(/&(#x[0-9a-f]+|#\d+|lt|gt|amp|quot|apos);/gi, (match, code) => {
      if (code[0] === '#') { const hex = code[1].toLowerCase() === 'x'; const point = parseInt(code.slice(hex ? 2 : 1), hex ? 16 : 10); try { return String.fromCodePoint(point); } catch (_) { return ''; } }
      return { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }[code.toLowerCase()] || match;
    });
  }
  async function readRoleDocxText(file) {
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer), dv = new DataView(buffer);
    let eocd = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65535); i--) { if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; } }
    if (eocd < 0) throw new Error('docx-invalid');
    const count = dv.getUint16(eocd + 10, true); let offset = dv.getUint32(eocd + 16, true); const decoder = new TextDecoder('utf-8'); let target = null;
    for (let i = 0; i < count; i++) {
      if (offset + 46 > bytes.length || dv.getUint32(offset, true) !== 0x02014b50) throw new Error('docx-invalid');
      const method = dv.getUint16(offset + 10, true), compSize = dv.getUint32(offset + 20, true), nameLen = dv.getUint16(offset + 28, true), extraLen = dv.getUint16(offset + 30, true), commentLen = dv.getUint16(offset + 32, true), localOffset = dv.getUint32(offset + 42, true);
      const name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLen)).replace(/\\/g, '/');
      if (name === 'word/document.xml') { target = { method, compSize, localOffset }; break; }
      offset += 46 + nameLen + extraLen + commentLen;
    }
    if (!target) throw new Error('docx-invalid');
    const local = target.localOffset; if (local + 30 > bytes.length || dv.getUint32(local, true) !== 0x04034b50) throw new Error('docx-invalid');
    const nameLen = dv.getUint16(local + 26, true), extraLen = dv.getUint16(local + 28, true), start = local + 30 + nameLen + extraLen;
    const raw = bytes.subarray(start, start + target.compSize); let xmlBytes;
    if (target.method === 0) xmlBytes = raw;
    else if (target.method === 8) {
      if (typeof DecompressionStream === 'undefined') throw new Error('docx-unavailable');
      xmlBytes = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    } else throw new Error('docx-invalid');
    const xml = decoder.decode(xmlBytes); let out = ''; const tokenRe = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>|<w:tab\b[^>]*\/>|<w:br\b[^>]*\/>|<w:cr\b[^>]*\/>|<\/w:p>/g; let m;
    while ((m = tokenRe.exec(xml))) {
      if (m[0] === '</w:p>') out += '\n';
      else if (m[0].startsWith('<w:t')) out += decodeRoleXml(m[1]);
      else if (m[0].startsWith('<w:tab')) out += '\t';
      else out += '\n';
    }
    out = out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    if (!out) throw new Error('docx-empty');
    return out;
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
      const importBtn = $('#rolesImportBtn');
      const importFile = $('#rolesImportFile');
      const detailBadge = $('#roleDetailBadge');
      const detailName = $('#roleDetailName');
      const daysCard = $('#roleDaysCard');
      const daysBgBtn = $('#roleDaysBgBtn');
      const daysCount = $('#roleDaysCount');
      const daysMeta = $('#roleDaysMeta');
      const infoBtn = $('#roleInfoBtn');
      const infoPreview = $('#roleInfoPreview');
      const addIfBtn = $('#roleAddIfBtn');
      const roleMoreBtn = $('#roleMoreBtn');
      const roleMoreMenu = $('#roleMoreMenu');
      const roleStoryMenu = $('#roleStoryMenu');
      const roleReaderMenu = $('#roleReaderMenu');
      const roleReaderEdit = $('#roleReaderEdit');
      const roleReaderDelete = $('#roleReaderDelete');
      const categoryTabs = $('#roleCategoryTabs');
      const bookShelf = $('#roleBookShelf');
      const addStoryBtn = $('#roleAddStoryBtn');
      const menuEditInfo = $('#roleMenuEditInfo');
      const menuEditCategory = $('#roleMenuEditCategory');
      const copyNovelBtn = $('#roleCopyNovelBtn');
      const copyLetterBtn = $('#roleCopyLetterBtn');
      const storyPasteBtn = $('#roleStoryPasteBtn');
      const badgeMenu = $('#roleBadgeMenu');
      const badgeMoveUp = $('#roleBadgeMoveUp');
      const badgeDelete = $('#roleBadgeDelete');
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
      const storyPasteTitle = $('#roleStoryPasteTitle');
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
      let activeCategory = 'original';
      let badgeMenuCharId = null;
      let badgePressTimer = 0;
      let badgePressOrigin = null;
      let badgePressCharId = '';
      let suppressBadgeClickId = '';
      let suppressBadgeClickTimer = 0;
      let storyActionCtx = null;
      let storyPressTimer = 0;
      let storyPressOrigin = null;
      let storyPressId = '';
      let suppressStoryClickId = '';
      let suppressStoryClickTimer = 0;

      function charById(id) { return characters.find(c => c.id === id) || null; }
      function closeMask(mask) { mask.classList.remove('show'); mask.setAttribute('aria-hidden', 'true'); }
      function hideAllMasks() { masks.forEach(closeMask); }
      function showMask(mask) { mask.classList.add('show'); mask.setAttribute('aria-hidden', 'false'); }
      function categorySource(id = activeCategory) {
        if (!detailChar) return null;
        if (id === 'original') return { id: 'original', kind: 'original', isOriginal: true, title: '原设定', doc: detailChar, stories: detailChar.stories || [] };
        const line = detailChar.ifLines.find(l => l.id === id);
        if (!line) return null;
        return { id: line.id, kind: 'if', isOriginal: false, title: line.title || '未命名 IF 线', doc: line, stories: line.stories || [] };
      }
      function ensureActiveCategory() {
        if (activeCategory !== 'original' && (!detailChar || !detailChar.ifLines.some(l => l.id === activeCategory))) activeCategory = 'original';
      }
      function renderCategoryTabs() {
        if (!detailChar) return;
        ensureActiveCategory();
        categoryTabs.textContent = '';
        const categories = [{ id: 'original', label: '原设定' }, ...detailChar.ifLines.map(l => ({ id: l.id, label: l.title || '未命名 IF 线' }))];
        categories.forEach(cat => {
          const b = makeEl('button', 'role-category-tab', cat.label); b.type = 'button'; b.dataset.categoryId = cat.id;
          b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(cat.id === activeCategory));
          b.addEventListener('click', () => { activeCategory = cat.id; closeRoleMenus(); renderCategoryTabs(); renderBookShelf(); });
          categoryTabs.append(b);
        });
        menuEditCategory.textContent = activeCategory === 'original' ? '查看原设定' : '查看当前设定';
      }
      function renderBookShelf() {
        if (!detailChar) return;
        ensureActiveCategory();
        const src = categorySource(activeCategory);
        bookShelf.textContent = '';
        if (!src || !src.stories.length) {
          bookShelf.append(makeEl('p', 'role-book-empty', '还没有故事'));
          return;
        }
        src.stories.forEach(story => {
          const b = makeEl('button', 'role-story-book'); b.type = 'button'; b.dataset.storyId = story.id;
          b.setAttribute('aria-label', '打开故事：' + story.title + '，长按可编辑或删除');
          const inner = makeEl('span', 'role-book-inner');
          const title = makeEl('span', 'role-book-title', story.title);
          const foot = makeEl('span', 'role-book-foot');
          const who = makeEl('span', 'role-book-who', story.userIdentity || '');
          const date = makeEl('span', 'role-book-date', formatDateNumeric(story.createdAt));
          foot.append(who, date); inner.append(title, foot); b.append(inner);
          b.addEventListener('click', e => {
            if (suppressStoryClickId === story.id) { suppressStoryClickId = ''; e.preventDefault(); e.stopPropagation(); return; }
            openStory(activeCategory, story.id);
          });
          wireStoryPress(b, activeCategory, story.id);
          bookShelf.append(b);
        });
      }
      function cancelStoryPress() {
        if (storyPressTimer) { clearTimeout(storyPressTimer); storyPressTimer = 0; }
        if (storyPressId) {
          const pressed = bookShelf.querySelector(`.role-story-book[data-story-id="${storyPressId}"]`);
          if (pressed) pressed.classList.remove('is-pressing');
        }
        storyPressOrigin = null;
        storyPressId = '';
      }
      function wireStoryPress(book, categoryId, storyId) {
        book.addEventListener('pointerdown', e => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          cancelStoryPress();
          storyPressId = storyId;
          storyPressOrigin = { x: e.clientX, y: e.clientY };
          book.classList.add('is-pressing');
          storyPressTimer = setTimeout(() => {
            storyPressTimer = 0;
            const sid = storyPressId;
            const point = storyPressOrigin || { x: innerWidth / 2, y: innerHeight / 2 };
            if (!sid) return;
            const pressed = bookShelf.querySelector(`.role-story-book[data-story-id="${sid}"]`);
            if (pressed) pressed.classList.remove('is-pressing');
            storyPressId = ''; storyPressOrigin = null;
            suppressStoryClickId = sid;
            clearTimeout(suppressStoryClickTimer);
            suppressStoryClickTimer = setTimeout(() => { suppressStoryClickId = ''; }, 900);
            try { if (navigator.vibrate) navigator.vibrate(10); } catch (_) {}
            openStoryActionMenuAtPoint(categoryId, sid, point);
          }, 2000);
        });
        book.addEventListener('pointermove', e => {
          if (!storyPressTimer || !storyPressOrigin) return;
          if (Math.hypot(e.clientX - storyPressOrigin.x, e.clientY - storyPressOrigin.y) > 10) cancelStoryPress();
        });
        ['pointerup', 'pointercancel', 'pointerleave'].forEach(kind => book.addEventListener(kind, cancelStoryPress));
        book.addEventListener('contextmenu', e => {
          e.preventDefault(); cancelStoryPress();
          suppressStoryClickId = storyId;
          clearTimeout(suppressStoryClickTimer);
          suppressStoryClickTimer = setTimeout(() => { suppressStoryClickId = ''; }, 900);
          openStoryActionMenuAtPoint(categoryId, storyId, { x: e.clientX, y: e.clientY });
        });
      }
      /* ---------- list ---------- */
      function cancelBadgePress() {
        if (badgePressTimer) { clearTimeout(badgePressTimer); badgePressTimer = 0; }
        if (badgePressCharId) {
          const item = rolesGrid.querySelector(`.role-badge-item[data-role-id="${badgePressCharId}"]`);
          if (item) item.classList.remove('is-pressing');
        }
        badgePressOrigin = null;
        badgePressCharId = '';
      }
      function wireBadgePress(btn, item, c) {
        btn.addEventListener('pointerdown', e => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          cancelBadgePress();
          badgePressCharId = c.id;
          badgePressOrigin = { x: e.clientX, y: e.clientY };
          item.classList.add('is-pressing');
          badgePressTimer = setTimeout(() => {
            badgePressTimer = 0;
            const cid = badgePressCharId;
            const point = badgePressOrigin || { x: innerWidth / 2, y: innerHeight / 2 };
            if (!cid) return;
            const pressed = rolesGrid.querySelector(`.role-badge-item[data-role-id="${cid}"]`);
            if (pressed) pressed.classList.remove('is-pressing');
            badgePressCharId = ''; badgePressOrigin = null;
            suppressBadgeClickId = cid;
            clearTimeout(suppressBadgeClickTimer);
            suppressBadgeClickTimer = setTimeout(() => { suppressBadgeClickId = ''; }, 900);
            try { if (navigator.vibrate) navigator.vibrate(10); } catch (_) {}
            openBadgeMenu(cid, point);
          }, 2000);
        });
        btn.addEventListener('pointermove', e => {
          if (!badgePressTimer || !badgePressOrigin) return;
          if (Math.hypot(e.clientX - badgePressOrigin.x, e.clientY - badgePressOrigin.y) > 10) cancelBadgePress();
        });
        ['pointerup', 'pointercancel', 'pointerleave'].forEach(kind => btn.addEventListener(kind, cancelBadgePress));
        btn.addEventListener('contextmenu', e => {
          e.preventDefault(); cancelBadgePress();
          suppressBadgeClickId = c.id;
          clearTimeout(suppressBadgeClickTimer);
          suppressBadgeClickTimer = setTimeout(() => { suppressBadgeClickId = ''; }, 900);
          openBadgeMenu(c.id, { x: e.clientX, y: e.clientY });
        });
        btn.addEventListener('click', e => {
          if (suppressBadgeClickId === c.id) { e.preventDefault(); e.stopPropagation(); suppressBadgeClickId = ''; return; }
          navigate('role/' + c.id);
        });
      }
      function renderRoles() {
        rolesGrid.textContent = '';
        rolesEmpty.hidden = characters.length > 0;
        rolesGrid.hidden = characters.length === 0;
        characters.forEach(c => {
          const item = makeEl('div', 'role-badge-item'); item.dataset.roleId = c.id;
          const btn = makeEl('button', 'role-badge-card'); btn.type = 'button'; btn.dataset.roleId = c.id;
          btn.setAttribute('aria-label', `${c.name}${daysShort(c) ? '，' + daysShort(c) : ''}，点开角色页面，长按可移动或删除`);
          const wrap = makeEl('span', 'role-badge-wrap');
          const face = makeEl('span', 'role-badge-face');
          paintAvatar(face, c.name, c.avatar, c.id);
          wrap.append(face);
          const nm = makeEl('span', 'role-badge-name', c.name);
          const meta = makeEl('span', 'role-badge-meta');
          meta.textContent = daysShort(c) || '点开这颗吧唧';
          btn.append(wrap, nm, meta);
          wireBadgePress(btn, item, c);
          item.append(btn);
          rolesGrid.append(item);
        });
      }
      async function enterList() {
        active = true; api.active = true; mode = 'list';
        hideAllMasks(); closeRoleMenus(); openPaperCtx = null;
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
        if (n === null) { daysCount.textContent = '—'; daysMeta.textContent = '未设置相识日'; }
        else { daysCount.textContent = `第 ${n} 天`; daysMeta.textContent = `相识日 ${c.metDate.replace(/-/g, '.')}`; }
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
        infoPreview.textContent = [c.englishName, c.age ? c.age + ' 岁' : '', c.identity].filter(x => x && String(x).trim()).join(' · ');
        renderCategoryTabs();
        renderBookShelf();
        renderFavorites();
      }
      async function enterDetail(id) {
        active = true; api.active = true; mode = 'detail';
        hideAllMasks(); closeRoleMenus(); openPaperCtx = null;
        characters = readCharacters();
        detailChar = charById(id);
        if (!detailChar) { showToast('这个角色找不到'); navigate('role', { replace: true }); return; }
        activeCategory = 'original';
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
      importBtn.addEventListener('click', () => importFile.click());
      importFile.addEventListener('change', async () => {
        const file = importFile.files && importFile.files[0]; importFile.value = '';
        if (!file) return;
        const isDocx = /\.docx$/i.test(file.name);
        if (/\.doc$/i.test(file.name)) { showToast('旧版 .doc 读不了，另存为 .docx 或 .txt 再导入'); return; }
        if (file.size > (isDocx ? 8 : 1) * 1024 * 1024) { showToast(isDocx ? 'Word 文件请选 8 MB 以内的' : '文件太大了，请选 1 MB 以内的角色文件'); return; }
        try {
          let text;
          if (isDocx) {
            try { text = await readRoleDocxText(file); }
            catch (err) { console.error('AIME role docx import failed', err); showToast('Word 文件里没有读到正文，换一个 .docx 或 .txt 试试'); return; }
          } else {
            text = await file.text();
          }
          let imported = [];
          if (/\.json$/i.test(file.name) || /json/i.test(file.type || '')) {
            const parsed = JSON.parse(text.replace(/^\uFEFF/, ''));
            const list = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.characters) ? parsed.characters : [parsed]);
            imported = list.map(importedRoleFromObject).filter(Boolean);
          } else {
            const role = importedRoleFromText(text, file.name);
            if (role) imported = [role];
          }
          if (!active) return;
          if (!imported.length) { showToast('这个文件里没有找到角色资料'); return; }
          imported = imported.slice(0, 20);
          if (imported.length > 1 && !window.confirm('这个文件里有 ' + imported.length + ' 位角色，全部导入到我的角色吗？')) return;
          const next = [...characters];
          imported.forEach(role => {
            const base = role.name.slice(0, 30);
            let name = base, n = 2;
            while (next.some(c => c.name === name)) {
              const suffix = '（' + n + '）';
              name = base.slice(0, Math.max(1, 30 - suffix.length)) + suffix;
              n++;
            }
            role.name = name;
            next.push(role);
          });
          if (!writeCharacters(next)) { showToast('角色没存下，浏览器本地空间可能满了'); return; }
          characters = next;
          renderRoles();
          showToast('已导入 ' + imported.length + ' 个角色');
        } catch (err) {
          console.error('AIME role import failed', err);
          showToast('这个文件读不出来，支持 .docx / .json / .txt / .md');
        }
      });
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
        const values = {
          name, avatar, englishName: editEnglish.value.trim(), zodiac: editZodiac.value.trim(), birthday: editBirthday.value.trim(),
          height: editHeight.value.trim(), age: editAge.value.trim(), identity: editIdentity.value.trim(), personality: editPersonality.value.trim(),
          metDate: editMetDate.value || '',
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
      daysBgBtn.addEventListener('click', () => { closeRoleMenus(); openDaysBgEditor(); });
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
      addIfBtn.addEventListener('click', () => { closeRoleMenus(); openIfEdit(null); });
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
        if (!wasEditing) activeCategory = savedLine.id;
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
        if (activeCategory === ifEditingId) activeCategory = 'original';
        closeIfEdit(); renderDetail(); showToast('IF 线已删除');
      });

      /* ---------- reader pages / prompts / stories ---------- */
      function closePaper() { closeMask(paperMask); openPaperCtx = null; closeRoleMenus(); }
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
      function showReaderView(kind, extra = {}) {
        if (!detailChar) return;
        syncPaperBackdrop();
        openPaperCtx = { kind, ...extra };
        paperEl.textContent = '';
        renderPaper();
        showMask(paperMask);
        paperEl.focus({ preventScroll: true });
        paperEl.scrollTop = 0;
        paperMask.scrollTop = 0;
      }
      function openProfile() { showReaderView('profile'); }
      function openStory(categoryId, storyId) {
        if (!detailChar) return;
        const src = categorySource(categoryId);
        if (!src || !src.stories.some(s => s.id === storyId)) return;
        activeCategory = src.id;
        showReaderView('story', { categoryId: src.id, storyId });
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
      function buildStoryPrompt(style = 'novel', src = categorySource(activeCategory)) {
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
      function readerTopline(backLabel) {
        const top = makeEl('div', 'role-reader-topline');
        const back = makeEl('button', 'corner-back role-reader-back', '← ' + backLabel); back.type = 'button';
        back.addEventListener('click', closePaper);
        top.append(back);
        return top;
      }
      function readerMoreButton() {
        const more = makeEl('button', 'role-icon-btn role-reader-more', '⋯'); more.type = 'button'; more.setAttribute('aria-label', '故事操作'); more.setAttribute('aria-haspopup', 'menu');
        more.addEventListener('click', e => {
          e.stopPropagation();
          if (!openPaperCtx || openPaperCtx.kind !== 'story') return;
          storyActionCtx = { categoryId: openPaperCtx.categoryId, storyId: openPaperCtx.storyId };
          toggleRoleMenu(roleReaderMenu, more);
        });
        return more;
      }
      function renderProfilePaper() {
        const c = detailChar;
        if (!c) return;
        paperEl.append(readerTopline('角色'));
        const article = makeEl('article', 'role-reader-article');
        paperEl.append(article);
        const h1 = makeEl('h1', 'role-reader-title', '基本信息'); h1.id = 'rolePaperHeading'; article.append(h1);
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
          article.append(grid);
        } else {
          article.append(makeEl('p', 'role-paper-empty', '还没有填写基本信息'));
        }
        const corner = makeEl('div', 'role-profile-editrow');
        const edit = makeEl('button', 'role-profile-edit', '编辑基本信息'); edit.type = 'button';
        edit.addEventListener('click', () => {
          const cid = c.id;
          closePaper();
          openEdit(cid, () => { if (detailChar && detailChar.id === cid) openProfile(); });
        });
        corner.append(edit); article.append(corner);
      }
      function openSettingView(categoryId = activeCategory) {
        if (!detailChar) return;
        const src = categorySource(categoryId);
        if (!src) return;
        activeCategory = src.id;
        renderCategoryTabs();
        renderBookShelf();
        showReaderView('setting', { categoryId: src.id });
      }
      function renderSettingPaper() {
        const src = categorySource(openPaperCtx && openPaperCtx.categoryId);
        if (!src || !detailChar) { closePaper(); return; }
        const cid = detailChar.id;
        const categoryId = src.id;
        paperEl.append(readerTopline('角色'));
        const article = makeEl('article', 'role-reader-article');
        paperEl.append(article);
        article.append(makeEl('span', 'role-reader-tag', src.isOriginal ? '原设定' : 'IF 线'));
        const h1 = makeEl('h1', 'role-reader-title', src.isOriginal ? '原设定' : src.title);
        h1.id = 'rolePaperHeading'; article.append(h1);
        const text = src.isOriginal ? (detailChar.original || '') : (src.doc.body || '');
        if (text.trim()) {
          const body = makeEl('div', 'role-reader-body');
          text.split(/\n\s*\n/).map(s => s.trim()).filter(Boolean).forEach(p => body.append(makeEl('p', '', p)));
          article.append(body);
        } else {
          article.append(makeEl('p', 'role-reader-empty', '还没有填写设定'));
        }
        const corner = makeEl('div', 'role-profile-editrow');
        const edit = makeEl('button', 'role-profile-edit', '编辑设定'); edit.type = 'button';
        edit.addEventListener('click', () => {
          const reopen = () => {
            if (!detailChar || detailChar.id !== cid) return;
            activeCategory = categoryId;
            renderDetail();
            openSettingView(categoryId);
          };
          closePaper();
          if (src.isOriginal) openOriginalEdit(reopen);
          else openIfEdit(categoryId, reopen);
        });
        corner.append(edit); article.append(corner);
      }
      function renderPaper() {
        if (!openPaperCtx || !detailChar) return;
        paperEl.textContent = '';
        if (openPaperCtx.kind === 'profile') { renderProfilePaper(); return; }
        if (openPaperCtx.kind === 'setting') { renderSettingPaper(); return; }
        if (openPaperCtx.kind === 'story') {
          const src = categorySource(openPaperCtx.categoryId);
          if (!src) { closePaper(); return; }
          renderStoryPaper(src);
          return;
        }
        closePaper();
      }
      function renderStoryPaper(src) {
        const story = src.stories.find(s => s.id === openPaperCtx.storyId);
        if (!story) { closePaper(); return; }
        const top = readerTopline(src.title);
        top.append(readerMoreButton());
        paperEl.append(top);
        const article = makeEl('article', 'role-reader-article');
        paperEl.append(article);
        article.append(makeEl('span', 'role-reader-tag', src.title));
        const h1 = makeEl('h1', 'role-reader-title', story.title); h1.id = 'rolePaperHeading'; article.append(h1);
        const d = new Date(story.createdAt);
        const dateLabel = Number.isNaN(d.getTime()) ? '' : `${d.getMonth() + 1}月${d.getDate()}日`;
        const meta = [story.userIdentity || '', dateLabel].filter(Boolean).join(' · ');
        if (meta) article.append(makeEl('p', 'role-reader-meta', meta));
        const bodyWrap = makeEl('div', 'role-reader-body');
        const paragraphs = story.body.split(/\n\s*\n/).map(s => s.trim()).filter(Boolean);
        if (paragraphs.length) {
          paragraphs.forEach(p => bodyWrap.append(makeEl('p', '', p)));
          article.append(bodyWrap);
        } else {
          article.append(makeEl('p', 'role-reader-empty', '（只写下了标题）'));
        }
      }
      function deleteCurrentStory() {
        const ctx = storyActionCtx;
        if (!detailChar || !ctx) return;
        const src = categorySource(ctx.categoryId);
        if (!src) return;
        const story = src.stories.find(s => s.id === ctx.storyId);
        if (!story || !window.confirm(`删除故事「${story.title}」？`)) { closeRoleMenus(); return; }
        const reading = openPaperCtx && openPaperCtx.kind === 'story' && openPaperCtx.categoryId === ctx.categoryId && openPaperCtx.storyId === ctx.storyId;
        const nextStories = src.stories.filter(s => s.id !== story.id);
        const updated = src.isOriginal
          ? { ...detailChar, stories: nextStories }
          : { ...detailChar, ifLines: detailChar.ifLines.map(l => l.id === src.id ? { ...l, stories: nextStories } : l) };
        const nextList = characters.map(c => c.id === updated.id ? updated : c);
        if (!writeCharacters(nextList)) { showToast('删除没保存，再试一次'); closeRoleMenus(); return; }
        characters = nextList; detailChar = updated;
        activeCategory = src.id;
        closeRoleMenus();
        if (reading) closePaper();
        renderDetail();
        showToast('故事已删除');
      }

      /* ---------- paste story ---------- */
      function openStoryPaste() {
        const src = categorySource(activeCategory); if (!src || !detailChar) return;
        pasteCtx = { charId: detailChar.id, categoryId: src.id };
        storyPasteTitle.textContent = '贴回故事';
        pasteContext.textContent = `贴到：${detailChar.name} · ${src.title}`;
        pasteIdentity.value = '';
        pasteText.value = '';
        showMask(pasteMask);
        setTimeout(() => pasteText.focus({ preventScroll: true }), 100);
      }
      function openStoryEditor(categoryId, storyId) {
        const src = categorySource(categoryId);
        if (!src || !detailChar) return;
        const story = src.stories.find(s => s.id === storyId);
        if (!story) return;
        pasteCtx = { charId: detailChar.id, categoryId: src.id, storyId: story.id, returnToStory: !!(openPaperCtx && openPaperCtx.kind === 'story' && openPaperCtx.storyId === story.id) };
        storyPasteTitle.textContent = '编辑故事';
        pasteContext.textContent = `编辑：${detailChar.name} · ${src.title}`;
        pasteIdentity.value = story.userIdentity || '';
        pasteText.value = story.title + '\n\n' + (story.body || '');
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
        const identity = pasteIdentity.value.trim().slice(0, 40);
        const editCtx = { ...pasteCtx };
        const editingExisting = !!editCtx.storyId && categorySource(editCtx.categoryId).stories.some(s => s.id === editCtx.storyId);
        const story = editingExisting
          ? { ...categorySource(editCtx.categoryId).stories.find(s => s.id === editCtx.storyId), title: parsed.title, body: parsed.body, userIdentity: identity, updatedAt: Date.now() }
          : { id: newId('story'), title: parsed.title, body: parsed.body, userIdentity: identity, createdAt: Date.now() };
        let updated;
        if (editCtx.categoryId === 'original') updated = { ...c, stories: editingExisting ? c.stories.map(s => s.id === story.id ? story : s) : [...c.stories, story] };
        else {
          const line = c.ifLines.find(l => l.id === editCtx.categoryId); if (!line) { showToast('找不到这条 IF 线'); closeStoryPaste(); return; }
          updated = { ...c, ifLines: c.ifLines.map(l => l.id === line.id ? { ...l, stories: editingExisting ? (l.stories || []).map(s => s.id === story.id ? story : s) : [...(l.stories || []), story] } : l) };
        }
        const nextList = characters.map(x => x.id === updated.id ? updated : x);
        if (!writeCharacters(nextList)) { showToast('故事没存下，浏览器本地空间可能满了'); return; }
        characters = nextList; detailChar = updated;
        activeCategory = editCtx.categoryId;
        closeStoryPaste();
        renderDetail();
        if (editCtx.returnToStory) openStory(editCtx.categoryId, story.id);
        showToast(editingExisting ? '故事已保存' : `故事已收进「${parsed.title}」`);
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

      /* ---------- menus & static actions ---------- */
      function closeRoleMenus() {
        roleMoreMenu.hidden = true;
        roleStoryMenu.hidden = true;
        roleReaderMenu.hidden = true;
        badgeMenu.hidden = true;
        badgeMenuCharId = null;
      }
      function toggleRoleMenu(menu, button) {
        const wasOpen = !menu.hidden;
        closeRoleMenus();
        if (wasOpen) return;
        menu.hidden = false;
        const r = button.getBoundingClientRect();
        menu.style.top = Math.round(r.bottom + 8) + 'px';
        menu.style.right = Math.max(12, Math.round(window.innerWidth - r.right)) + 'px';
      }
      function positionRoleMenuAt(menu, point) {
        const w = menu.offsetWidth || 218, h = menu.offsetHeight || 92;
        const margin = 12;
        let left = point.x - w / 2;
        left = Math.max(margin, Math.min(window.innerWidth - margin - w, left));
        let top = point.y + 14;
        if (top + h + margin > window.innerHeight) top = point.y - h - 14;
        top = Math.max(margin, Math.min(window.innerHeight - margin - h, top));
        menu.style.left = Math.round(left) + 'px';
        menu.style.top = Math.round(top) + 'px';
        menu.style.right = 'auto';
      }
      function openStoryActionMenuAtPoint(categoryId, storyId, point) {
        const src = categorySource(categoryId);
        if (!detailChar || !src || !src.stories.some(s => s.id === storyId)) return;
        storyActionCtx = { categoryId, storyId };
        closeRoleMenus();
        roleReaderMenu.hidden = false;
        positionRoleMenuAt(roleReaderMenu, point);
      }
      function openBadgeMenu(charId, point) {
        const i = characters.findIndex(c => c.id === charId);
        if (i < 0) return;
        badgeMenuCharId = charId;
        badgeMoveUp.disabled = i === 0;
        badgeMenu.hidden = false;
        const w = badgeMenu.offsetWidth || 190, h = badgeMenu.offsetHeight || 92;
        const margin = 12;
        let left = point.x - w / 2;
        left = Math.max(margin, Math.min(window.innerWidth - margin - w, left));
        let top = point.y + 14;
        if (top + h + margin > window.innerHeight) top = point.y - h - 14;
        top = Math.max(margin, Math.min(window.innerHeight - margin - h, top));
        badgeMenu.style.left = Math.round(left) + 'px';
        badgeMenu.style.top = Math.round(top) + 'px';
        badgeMenu.style.right = 'auto';
      }
      function moveBadgeUp() {
        const i = characters.findIndex(c => c.id === badgeMenuCharId);
        if (i <= 0) { closeRoleMenus(); return; }
        const next = characters.slice();
        const [item] = next.splice(i, 1); next.splice(i - 1, 0, item);
        if (!writeCharacters(next)) { showToast('排序没保存，再试一次'); closeRoleMenus(); return; }
        characters = next;
        closeRoleMenus(); renderRoles();
      }
      function deleteBadgeRole() {
        const i = characters.findIndex(c => c.id === badgeMenuCharId);
        if (i < 0) { closeRoleMenus(); return; }
        const c = characters[i];
        if (!window.confirm(`删除角色「${c.name}」？`)) { closeRoleMenus(); return; }
        const next = characters.filter(x => x.id !== c.id);
        if (!writeCharacters(next)) { showToast('删除没保存，再试一次'); closeRoleMenus(); return; }
        characters = next;
        try { if (localStorage.getItem('aime.moments.last-char.v1') === c.id) localStorage.removeItem('aime.moments.last-char.v1'); } catch (_) {}
        closeRoleMenus(); renderRoles(); showToast('角色已删除');
      }
      roleMoreBtn.addEventListener('click', e => { e.stopPropagation(); toggleRoleMenu(roleMoreMenu, e.currentTarget); });
      addStoryBtn.addEventListener('click', e => { e.stopPropagation(); toggleRoleMenu(roleStoryMenu, e.currentTarget); });
      infoBtn.addEventListener('click', openProfile);
      menuEditInfo.addEventListener('click', () => { closeRoleMenus(); if (detailChar) openEdit(detailChar.id); });
      menuEditCategory.addEventListener('click', () => {
        if (!detailChar) return;
        const id = activeCategory; closeRoleMenus();
        openSettingView(id);
      });
      copyNovelBtn.addEventListener('click', async () => {
        const src = categorySource(activeCategory); closeRoleMenus(); if (!src) return;
        const ok = await copyText(buildStoryPrompt('novel', src));
        showToast(ok ? '小说指令已复制' : '复制失败，请再试一次');
      });
      copyLetterBtn.addEventListener('click', async () => {
        const src = categorySource(activeCategory); closeRoleMenus(); if (!src) return;
        const ok = await copyText(buildStoryPrompt('letter', src));
        showToast(ok ? '来信指令已复制' : '复制失败，请再试一次');
      });
      storyPasteBtn.addEventListener('click', () => { closeRoleMenus(); openStoryPaste(); });
      roleReaderEdit.addEventListener('click', () => {
        const ctx = storyActionCtx;
        closeRoleMenus();
        if (!ctx || !detailChar) return;
        openStoryEditor(ctx.categoryId, ctx.storyId);
      });
      roleReaderDelete.addEventListener('click', deleteCurrentStory);
      badgeMoveUp.addEventListener('click', moveBadgeUp);
      badgeDelete.addEventListener('click', deleteBadgeRole);
      [roleMoreMenu, roleStoryMenu, roleReaderMenu, badgeMenu].forEach(menu => menu.addEventListener('click', e => e.stopPropagation()));
      document.addEventListener('click', closeRoleMenus);
      document.addEventListener('scroll', closeRoleMenus, true);
      document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' || !active) return;
        if (!roleMoreMenu.hidden || !roleStoryMenu.hidden || !roleReaderMenu.hidden || !badgeMenu.hidden) { closeRoleMenus(); return; }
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
        closeRoleMenus(); activeCategory = 'original';
      };
      return api;
    },
  };
})();
