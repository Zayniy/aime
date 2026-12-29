/*
 * AIME · 聊天
 * A local roleplay chat book. Manual by default; each room may also use the
 * tester's own OpenAI-compatible API from the browser ("API 代答").
 * Conversations, messages and stickers live in browser IndexedDB.
 * The user's name/avatar come from Moments; characters come from
 * the same `aime.characters.v1` library that Moment comments use.
 */
(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const DB_NAME = 'aime-chat';
  const DB_VERSION = 1;
  const AVATAR_BG = ['#E5F2FC', '#FFE4EB', '#FFF2C6', '#E1F3E8', '#ECE6FC', '#F9E8D9'];
  const DEFAULT_APPEARANCE = { bg: '', bgOpacity: 100, meColor: '#D7EDFF', otherColor: '#FFF2D9', shape: 'round' };
  let dbPromise = null;

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) { reject(new Error('indexeddb-unavailable')); return; }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('conversations')) {
          const s = db.createObjectStore('conversations', { keyPath: 'id' });
          s.createIndex('updatedAt', 'updatedAt');
        }
        if (!db.objectStoreNames.contains('messages')) {
          const s = db.createObjectStore('messages', { keyPath: 'id' });
          s.createIndex('conversationId', 'conversationId');
          s.createIndex('createdAt', 'createdAt');
        }
        if (!db.objectStoreNames.contains('stickers')) db.createObjectStore('stickers', { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => { dbPromise = null; reject(req.error || new Error('indexeddb-open')); };
      req.onblocked = () => reject(new Error('indexeddb-blocked'));
    });
    return dbPromise;
  }

  async function dbGetAll(store) {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const req = db.transaction(store, 'readonly').objectStore(store).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  async function dbGet(store, key) {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const req = db.transaction(store, 'readonly').objectStore(store).get(key);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function dbPut(store, value) {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite');
      tx.oncomplete = () => resolve(value);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('transaction-aborted'));
      tx.objectStore(store).put(value);
    });
  }

  async function dbDelete(store, key) {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('transaction-aborted'));
      tx.objectStore(store).delete(key);
    });
  }

  async function dbMessagesFor(conversationId) {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const req = db.transaction('messages', 'readonly').objectStore('messages').index('conversationId').getAll(conversationId);
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  function newId(prefix) {
    return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function pad(n) { return String(n).padStart(2, '0'); }
  function startOfDay(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); }
  function sameDay(a, b) { return startOfDay(new Date(a)) === startOfDay(new Date(b)); }
  function timeLabel(ts) { const d = new Date(ts); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; }
  function dateLabel(ts) {
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return '';
    const now = new Date();
    const day = startOfDay(d), today = startOfDay(now);
    if (day === today) return '今天';
    if (day === today - 86400000) return '昨天';
    if (d.getFullYear() === now.getFullYear()) return `${d.getMonth() + 1}月${d.getDate()}日`;
    return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
  }
  function listTimeLabel(ts) {
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return '';
    const now = new Date();
    if (sameDay(d, now)) return timeLabel(ts);
    if (d.getFullYear() === now.getFullYear()) return `${d.getMonth() + 1}月${d.getDate()}日`;
    return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
  }
  function avatarColorFor(value) {
    const s = String(value || 'aime'); let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return AVATAR_BG[h % AVATAR_BG.length];
  }
  function initialOf(name) { return String(name || '我').trim().charAt(0) || '我'; }
  function paintAvatar(el, name, avatar, seed) {
    if (avatar) {
      el.style.backgroundImage = `url("${avatar}")`;
      el.style.backgroundColor = '#E5F2FC';
      el.textContent = '';
    } else {
      el.style.backgroundImage = 'none';
      el.style.backgroundColor = avatarColorFor(seed || name || 'a');
      el.textContent = initialOf(name);
    }
  }
  function contrastColor(hex) {
    const m = /^#([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return '#3F3F3F';
    const n = parseInt(m[1], 16);
    const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    return lum > 150 ? '#36434A' : '#FFFFFF';
  }
  const BUBBLE_CSS_PROPS = new Set([
    'background', 'background-color', 'background-image', 'background-size', 'background-position', 'background-repeat',
    'border', 'border-color', 'border-style', 'border-width', 'border-top', 'border-right', 'border-bottom', 'border-left',
    'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color',
    'border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width',
    'border-top-style', 'border-right-style', 'border-bottom-style', 'border-left-style',
    'border-radius', 'border-top-left-radius', 'border-top-right-radius', 'border-bottom-left-radius', 'border-bottom-right-radius',
    'box-shadow', 'color', 'font-family', 'font-size', 'font-style', 'font-weight', 'line-height', 'letter-spacing',
    'padding', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'text-shadow',
    'backdrop-filter', '-webkit-backdrop-filter',
  ]);
  function sanitizeBubbleCss(input) {
    const raw = String(input || '');
    const clean = raw.replace(/\/\*[\s\S]*?\*\//g, '');
    if (!clean.trim()) return { ok: true, css: '' };
    if (clean.length > 12000) return { ok: false, error: 'CSS 太长了' };
    if (/@|url\s*\(|expression\s*\(|javascript:|behavior\s*:|-moz-binding|<\s*\/?\s*[a-z]/i.test(clean)) {
      return { ok: false, error: 'CSS 里有不允许的内容' };
    }
    let pos = 0; const rules = [];
    while (pos < clean.length) {
      while (pos < clean.length && /\s/.test(clean[pos])) pos++;
      if (pos >= clean.length) break;
      const open = clean.indexOf('{', pos);
      const close = open < 0 ? -1 : clean.indexOf('}', open + 1);
      if (open < 0 || close < 0) return { ok: false, error: 'CSS 格式不完整' };
      const inner = clean.slice(open + 1, close);
      if (inner.includes('{') || inner.includes('}')) return { ok: false, error: '只写 .bubble-me 和 .bubble-other 的样式' };
      const selectors = clean.slice(pos, open).split(',').map(s => s.trim()).filter(Boolean);
      if (!selectors.length || selectors.some(s => s !== '.bubble-me' && s !== '.bubble-other')) {
        return { ok: false, error: '只允许 .bubble-me 和 .bubble-other' };
      }
      const decls = [];
      for (const part of inner.split(';')) {
        const d = part.trim(); if (!d) continue;
        const colon = d.indexOf(':');
        if (colon < 1) return { ok: false, error: 'CSS 格式不正确' };
        const prop = d.slice(0, colon).trim().toLowerCase();
        const val = d.slice(colon + 1).trim();
        if (!BUBBLE_CSS_PROPS.has(prop) || !val) return { ok: false, error: '只能写气泡的背景、边框、圆角、字色、阴影、字体等外观' };
        if (/url\s*\(|expression\s*\(|javascript:|\bimage-set\s*\(|\battr\s*\(|@/i.test(val) || val.length > 300) return { ok: false, error: 'CSS 里有不允许的内容' };
        decls.push(prop + ': ' + val);
      }
      if (!decls.length) return { ok: false, error: '这段 CSS 没有样式' };
      for (const sel of new Set(selectors)) rules.push(sel + '{' + decls.join('; ') + ';}');
      pos = close + 1;
    }
    if (!rules.length) return { ok: false, error: '没有可用的样式' };
    return { ok: true, css: rules.join('\n') };
  }
  function scopeBubbleCss(css, root) {
    return String(css || '').replace(/\.bubble-(me|other)\s*\{/g, (_, side) => root + ' .bubble-' + side + '{');
  }
  function readFileAsDataURL(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = () => reject(new Error('file-read'));
      r.readAsDataURL(file);
    });
  }
  function loadImageEl(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('image-decode'));
      img.src = src;
    });
  }
  async function compressImage(file, { maxSide = 1000, square = false, quality = .8, preserveAlpha = false } = {}) {
    if (!file || !file.type || !file.type.startsWith('image/')) throw new Error('not-image');
    if (file.size > 20 * 1024 * 1024) throw new Error('too-big');
    const img = await loadImageEl(await readFileAsDataURL(file));
    if (!img.naturalWidth || !img.naturalHeight) throw new Error('empty-image');
    let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
    if (square) {
      const side = Math.min(sw, sh);
      sx = (sw - side) / 2; sy = (sh - side) / 2; sw = sh = side;
    }
    const scale = Math.min(1, maxSide / Math.max(sw, sh));
    const cw = Math.max(1, Math.round(sw * scale)), ch = Math.max(1, Math.round(sh * scale));
    const canvas = document.createElement('canvas');
    canvas.width = cw; canvas.height = ch;
    const c = canvas.getContext('2d');
    if (!preserveAlpha) { c.fillStyle = '#FFFFFF'; c.fillRect(0, 0, cw, ch); }
    c.drawImage(img, sx, sy, sw, sh, 0, 0, cw, ch);
    return canvas.toDataURL(preserveAlpha ? 'image/webp' : 'image/jpeg', quality);
  }
  function imageError(err) { return err && err.message === 'too-big' ? '这张图太大了，换张小一点的吧' : '这张图片读不出来，换一张试试'; }
  function decodeXmlEntities(value) {
    return String(value).replace(/&(#x[0-9a-f]+|#\d+|lt|gt|amp|quot|apos);/gi, (match, code) => {
      if (code[0] === '#') {
        const hex = code[1].toLowerCase() === 'x';
        const point = parseInt(code.slice(hex ? 2 : 1), hex ? 16 : 10);
        try { return String.fromCodePoint(point); } catch (_) { return ''; }
      }
      return { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }[code.toLowerCase()] || match;
    });
  }
  async function inflateRaw(bytes) {
    if (typeof DecompressionStream === 'undefined') throw new Error('docx-unavailable');
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  async function readDocxText(file) {
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer), dv = new DataView(buffer);
    let eocd = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65535); i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('docx-invalid');
    const count = dv.getUint16(eocd + 10, true);
    let offset = dv.getUint32(eocd + 16, true);
    const decoder = new TextDecoder('utf-8');
    let target = null;
    for (let i = 0; i < count; i++) {
      if (offset + 46 > bytes.length || dv.getUint32(offset, true) !== 0x02014b50) throw new Error('docx-invalid');
      const method = dv.getUint16(offset + 10, true);
      const compSize = dv.getUint32(offset + 20, true);
      const nameLen = dv.getUint16(offset + 28, true);
      const extraLen = dv.getUint16(offset + 30, true);
      const commentLen = dv.getUint16(offset + 32, true);
      const localOffset = dv.getUint32(offset + 42, true);
      const name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLen)).replace(/\\/g, '/');
      if (name === 'word/document.xml') { target = { method, compSize, localOffset }; break; }
      offset += 46 + nameLen + extraLen + commentLen;
    }
    if (!target) throw new Error('docx-invalid');
    const local = target.localOffset;
    if (local + 30 > bytes.length || dv.getUint32(local, true) !== 0x04034b50) throw new Error('docx-invalid');
    const nameLen = dv.getUint16(local + 26, true), extraLen = dv.getUint16(local + 28, true);
    const start = local + 30 + nameLen + extraLen;
    const raw = bytes.subarray(start, start + target.compSize);
    let xmlBytes;
    if (target.method === 0) xmlBytes = raw;
    else if (target.method === 8) xmlBytes = await inflateRaw(raw);
    else throw new Error('docx-invalid');
    const xml = decoder.decode(xmlBytes);
    let out = '';
    const tokenRe = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>|<w:tab\b[^>]*\/>|<w:br\b[^>]*\/>|<w:cr\b[^>]*\/>|<\/w:p>/g;
    let m;
    while ((m = tokenRe.exec(xml))) {
      const token = m[0];
      if (token === '</w:p>') out += '\n';
      else if (token.startsWith('<w:t')) out += decodeXmlEntities(m[1]);
      else if (token.startsWith('<w:tab')) out += '\t';
      else out += '\n';
    }
    out = out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    if (!out) throw new Error('docx-empty');
    return out;
  }

  function normalizeConversation(c) {
    const appearance = c && typeof c.appearance === 'object' ? c.appearance : {};
    return {
      id: c.id,
      kind: c.kind === 'group' ? 'group' : 'dm',
      title: typeof c.title === 'string' ? c.title : '',
      subtitle: typeof c.subtitle === 'string' ? c.subtitle : '',
      charIds: Array.isArray(c.charIds) ? c.charIds.filter(x => typeof x === 'string') : [],
      avatar: typeof c.avatar === 'string' ? c.avatar : '',
      createdAt: Number(c.createdAt) || Date.now(),
      updatedAt: Number(c.updatedAt) || Number(c.createdAt) || Date.now(),
      lastPreview: typeof c.lastPreview === 'string' ? c.lastPreview : '',
      lastSender: typeof c.lastSender === 'string' ? c.lastSender : '',
      appearance: normalizeChatAppearance(appearance),
      replyMode: ['api', 'role', 'direct'].includes(c.replyMode) ? 'api' : 'manual',
      aiSetting: typeof c.aiSetting === 'string' ? c.aiSetting : '',
      aiIncludeHistory: c.aiIncludeHistory !== false,
      aiUseRole: c.aiUseRole !== false,
      linkedStoryId: typeof c.linkedStoryId === 'string' ? c.linkedStoryId : '',
    };
  }

  function normalizeChatAppearance(appearance = {}) {
    const bubbleStyle = ['round', 'square', 'line', 'glass', 'custom'].includes(appearance.bubbleStyle)
      ? appearance.bubbleStyle
      : (appearance.shape === 'square' ? 'square' : 'round');
    return {
      bg: typeof appearance.bg === 'string' ? appearance.bg : '',
      bgOpacity: Math.max(0, Math.min(100, Number(appearance.bgOpacity ?? 100))),
      meColor: typeof appearance.meColor === 'string' ? appearance.meColor : DEFAULT_APPEARANCE.meColor,
      otherColor: typeof appearance.otherColor === 'string' ? appearance.otherColor : DEFAULT_APPEARANCE.otherColor,
      shape: appearance.shape === 'square' ? 'square' : 'round',
      bubbleStyle,
      bubbleLayout: 'long',
      bubbleCss: typeof appearance.bubbleCss === 'string' ? appearance.bubbleCss : '',
      bubbleCssName: typeof appearance.bubbleCssName === 'string' ? appearance.bubbleCssName : '',
    };
  }

  window.AIMEChat = {
    create(ctx) {
      const { navigate, showToast, goBack } = ctx;
      const view = $('#view-chat');
      const shell = $('#chatShell');
      const listPane = $('#chatListPane');
      const listScroll = $('.chat-list-scroll', listPane);
      const listEl = $('#chatConversationList');
      const listEmpty = $('#chatListEmpty');
      const chatKindSwitch = $('#chatKindSwitch');
      const meAvatarEl = $('#chatMeAvatar');
      const meNameEl = $('#chatMeName');
      const meProfileBtn = $('#chatMeProfileBtn');
      const newBtn = $('#chatNewOpen');
      const emptyNewBtn = $('#chatEmptyNewBtn');
      const roleLibraryBtn = $('#chatRoleLibraryOpen');
      const room = $('#chatRoom');
      const roomBg = $('#chatRoomBg');
      const roomBack = $('#chatRoomBack');
      const roomAvatar = $('#chatRoomAvatar');
      const roomTitle = $('#chatRoomTitle');
      const roomSub = $('#chatRoomSubtitle');
      const roomMenu = $('#chatRoomMenu');
      const roomModeSwitch = $('#chatRoomModeSwitch');
      const lineMemoryBar = $('#chatLineMemoryBar');
      const lineMemoryStatus = $('#chatMemoryStatus');
      const lineMemoryNowBtn = $('#chatMemoryNowBtn');
      const messagesEl = $('#chatMessages');
      const composer = $('#chatComposer');
      const quoteBar = $('#chatQuoteBar');
      const quoteName = $('#chatQuoteName');
      const quotePreview = $('#chatQuotePreview');
      const quoteCancel = $('#chatQuoteCancel');
      const codeHint = $('#chatCodeHint');
      const codeOff = $('#chatCodeOff');
      const senderSelect = $('#chatSenderSelect');
      const input = $('#chatInput');
      const sendBtn = $('#chatSendBtn');
      const modeManualBtn = $('#chatModeManual');
      const modeApiBtn = $('#chatModeApi');
      const chatApiSettings = $('#chatApiSettings');
      const aiSettingInput = $('#chatAiSetting');
      const aiSettingCount = $('#chatAiSettingCount');
      const aiSettingExpand = $('#chatAiSettingExpand');
      const aiSettingImport = $('#chatAiSettingImport');
      const aiSettingFile = $('#chatAiSettingFile');
      const aiSettingFullMask = $('#chatAiSettingFullMask');
      const aiSettingFullText = $('#chatAiSettingFullText');
      const aiSettingFullBack = $('#chatAiSettingFullBack');
      const aiSettingFullDone = $('#chatAiSettingFullDone');
      const aiSettingFullCount = $('#chatAiSettingFullCount');
      const aiSettingFullImport = $('#chatAiSettingFullImport');
      const aiHistoryRow = $('#chatAiHistoryRow');
      const aiIncludeHistory = $('#chatAiIncludeHistory');
      const aiUseRoleRow = $('#chatAiUseRoleRow');
      const aiUseRole = $('#chatAiUseRole');
      const aiSeeOpen = $('#chatAiSeeOpen');
      const aiSeeMask = $('#chatAiSeeMask');
      const aiSeeBack = $('#chatAiSeeBack');
      const aiSeeCaption = $('#chatAiSeeCaption');
      const aiSeeBody = $('#chatAiSeeBody');
      const senderPrefix = $('#chatSenderPrefix');
      const senderSuffix = $('#chatSenderSuffix');
      const stickerBtn = $('#chatStickerBtn');
      const plusBtn = $('#chatPlusBtn');
      const plusMenu = $('#chatPlusMenu');
      const pickImageBtn = $('#chatPickImageBtn');
      const pickPeekBtn = $('#chatPickPeekBtn');
      const imageInput = $('#chatImageInput');
      const stickerInput = $('#chatStickerInput');
      const stickerPanel = $('#chatStickerPanel');
      const stickerClose = $('#chatStickerClose');
      const stickerAddBtn = $('#chatStickerAddBtn');
      const stickerGrid = $('#chatStickerGrid');
      const newMask = $('#chatNewMask');
      const newForm = $('#chatNewForm');
      const newClose = $('#chatNewClose');
      const newCancel = $('#chatNewCancel');
      const newTypeDm = $('#chatNewTypeDm');
      const newTypeGroup = $('#chatNewTypeGroup');
      const newDmPane = $('#chatNewDmPane');
      const newGroupPane = $('#chatNewGroupPane');
      const newDmList = $('#chatNewDmList');
      const newGroupList = $('#chatNewGroupList');
      const newDmNew = $('#chatNewDmNewRole');
      const newGroupNew = $('#chatNewGroupNewRole');
      const newGroupTitle = $('#chatNewGroupTitle');
      const newSubmit = $('#chatNewSubmit');
      const rolesMask = $('#chatRolesMask');
      const rolesClose = $('#chatRolesClose');
      const rolesList = $('#chatRolesList');
      const rolesNewBtn = $('#chatRolesNewBtn');
      const roleMask = $('#chatRoleEditorMask');
      const roleForm = $('#chatRoleEditorForm');
      const roleClose = $('#chatRoleEditorClose');
      const roleCancel = $('#chatRoleEditorCancel');
      const roleTitle = $('#chatRoleEditorTitle');
      const roleAvatarPreview = $('#chatRoleAvatarPreview');
      const roleAvatarInput = $('#chatRoleAvatarInput');
      const roleAvatarClear = $('#chatRoleAvatarClear');
      const roleCoverRow = $('#chatRoleCoverRow');
      const roleCoverPreview = $('#chatRoleCoverPreview');
      const roleCoverInput = $('#chatRoleCoverInput');
      const roleCoverClear = $('#chatRoleCoverClear');
      const roleNameInput = $('#chatRoleNameInput');
      const roleSave = $('#chatRoleEditorSave');
      const settingsMask = $('#chatSettingsMask');
      const settingsForm = $('#chatSettingsForm');
      const settingsClose = $('#chatSettingsClose');
      const settingsRoleSection = $('#chatSettingsRoleSection');
      const settingsGroupSection = $('#chatSettingsGroupSection');
      const settingsRoleAvatar = $('#chatSettingsRoleAvatar');
      const settingsRoleName = $('#chatSettingsRoleName');
      const settingsEditRole = $('#chatSettingsEditRole');
      const settingsGroupTitle = $('#chatSettingsGroupTitle');
      const settingsTitleLabel = $('#chatSettingsTitleLabel');
      const settingsSubtitle = $('#chatSettingsSubtitle');
      const settingsGroupAvatarPreview = $('#chatSettingsGroupAvatarPreview');
      const settingsGroupAvatarInput = $('#chatSettingsGroupAvatarInput');
      const settingsGroupAvatarClear = $('#chatSettingsGroupAvatarClear');
      const settingsBgPreview = $('#chatSettingsBgPreview');
      const settingsBgInput = $('#chatSettingsBgInput');
      const settingsBgClear = $('#chatSettingsBgClear');
      const settingsBgOpacity = $('#chatSettingsBgOpacity');
      const settingsBgOpacityOut = $('#chatSettingsBgOpacityOut');
      const settingsMeColor = $('#chatSettingsMeColor');
      const settingsOtherColor = $('#chatSettingsOtherColor');
      const settingsBubbleLayoutLong = $('#chatBubbleLayoutLong');
      const settingsBubbleLayoutSplit = $('#chatBubbleLayoutSplit');
      const settingsBubbleStyles = $$('.chat-bubble-style', settingsMask);
      const bubbleCssOpen = $('#chatBubbleCssOpen');
      const bubbleCssMask = $('#chatBubbleCssMask');
      const bubbleCssForm = $('#chatBubbleCssForm');
      const bubbleCssClose = $('#chatBubbleCssClose');
      const bubbleCssCancel = $('#chatBubbleCssCancel');
      const bubbleCssName = $('#chatBubbleCssName');
      const bubbleCssCode = $('#chatBubbleCssCode');
      const bubbleCssPreview = $('#chatBubbleCssPreview');
      const settingsSave = $('#chatSettingsSave');
      const settingsDelete = $('#chatSettingsDelete');
      const msgMenuMask = $('#chatMsgMenuMask');
      const msgMenuClose = $('#chatMsgMenuClose');
      const msgMenuCancel = $('#chatMsgMenuCancel');
      const msgMenuTitle = $('#chatMsgMenuTitle');
      const msgQuote = $('#chatMsgActionQuote');
      const msgCopy = $('#chatMsgActionCopy');
      const msgAiSee = $('#chatMsgActionAiSee');
      const msgSticker = $('#chatMsgActionSticker');
      const msgPeek = $('#chatMsgActionPeek');
      const msgDelete = $('#chatMsgActionDelete');
      const sheets = $$('.chat-sheet-mask', view);
      const api = { active: false, enterList() {}, enterRoom() {}, enterCharacter() {}, leave() {} };

      let active = false;
      let mode = 'list';
      let listKind = 'dm';
      let me = { name: '我', avatar: '' };
      let characters = [];
      let conversations = [];
      let currentConv = null;
      let currentMessages = [];
      let currentSender = 'me';
      let replyMode = 'manual';
      let aiMode = false;
      let aiBusy = false;
      let aiRequestSeq = 0;
      let aiPending = null;
      let codeMode = false;
      let quote = null;
      let messageMenuId = null;
      let newChatType = 'dm';
      let newDmSelected = '';
      let newGroupSelected = new Set();
      let roleEditingId = null;
      let roleDraftAvatar = '';
      let roleDraftCover = '';
      let roleEditCoverEnabled = false;
      let roleOnSaved = null;
      let settingsDraft = null;
      let stickers = [];
      let queuedRender = false;
      let memoryBarSeq = 0;
      let lineMemorySwitchBusy = false;

      /* shared local data (same keys as the Moments module) */
      function loadMe() {
        try {
          const raw = JSON.parse(localStorage.getItem('aime.moments.v1') || 'null');
          const p = raw && typeof raw.profile === 'object' ? raw.profile : {};
          const avatar = typeof p.avatar === 'string' && !/(?:^|\/)(?:images\/)?me-avatar\.jpg(?:[?#].*)?$/i.test(p.avatar) ? p.avatar : '';
          return { name: typeof p.name === 'string' && p.name.trim() ? p.name.trim() : '我', avatar };
        } catch (_) { return { name: '我', avatar: '' }; }
      }
      function loadCharacters() {
        try {
          const raw = JSON.parse(localStorage.getItem('aime.characters.v1') || '[]');
          if (!Array.isArray(raw)) return [];
          return raw.filter(c => c && typeof c.id === 'string' && typeof c.name === 'string')
            .map(c => ({ ...c, id: c.id, name: c.name, avatar: typeof c.avatar === 'string' ? c.avatar : '', createdAt: Number(c.createdAt) || Date.now() }));
        } catch (_) { return []; }
      }
      function writeCharacters() {
        try { localStorage.setItem('aime.characters.v1', JSON.stringify(characters)); return true; }
        catch (_) { return false; }
      }
      function charById(id) { return characters.find(c => c.id === id) || null; }
      function charName(id, fallback) { const c = charById(id); return c ? c.name : (fallback || '角色'); }
      function charAvatar(id, fallback) { const c = charById(id); return c ? c.avatar : (fallback || ''); }
      function autoAiRole(conv = currentConv) {
        return conv && conv.kind === 'dm' ? charById(conv.charIds[0]) : null;
      }
      function conversationTitle(conv) {
        const custom = conv && typeof conv.title === 'string' ? conv.title.trim() : '';
        if (custom) return custom;
        return conv && conv.kind === 'group' ? '群聊' : charName(conv && conv.charIds ? conv.charIds[0] : '', '聊天');
      }
      function refreshSharedPeople() { me = loadMe(); characters = loadCharacters(); }
      function applyMeUI() {
        meNameEl.textContent = me.name;
        paintAvatar(meAvatarEl, me.name, me.avatar, 'me');
      }

      function paintConversationAvatar(el, conv) {
        el.textContent = '';
        el.style.backgroundImage = '';
        el.style.backgroundColor = '';
        if (conv.avatar) {
          el.style.backgroundImage = `url("${conv.avatar}")`;
          return;
        }
        const members = (conv.charIds || []).map(charById).filter(Boolean);
        if (!members.length) {
          el.style.backgroundColor = '#E8F2EE';
          el.textContent = conv.kind === 'group' ? '群' : '·';
          return;
        }
        if (conv.kind === 'dm') {
          paintAvatar(el, members[0].name, members[0].avatar, members[0].id);
          return;
        }
        const mini = document.createElement('div');
        mini.className = 'chat-group-mini';
        members.slice(0, 4).forEach(m => {
          const s = document.createElement('span');
          if (m.avatar) s.style.backgroundImage = `url("${m.avatar}")`;
          else { s.textContent = initialOf(m.name); s.style.backgroundColor = avatarColorFor(m.id); }
          mini.append(s);
        });
        el.append(mini);
      }

      function closeSheet(mask) {
        if (!mask) return;
        mask.classList.remove('show');
        mask.setAttribute('aria-hidden', 'true');
      }
      function hideAllSheets() {
        sheets.forEach(closeSheet);
        messageMenuId = null;
      }
      function openSheet(mask) {
        hideAllSheets();
        mask.classList.add('show');
        mask.setAttribute('aria-hidden', 'false');
      }

      function previewOf(msg) {
        if (!msg) return '';
        if (msg.type === 'system') return msg.text || '';
        if (msg.type === 'image') return '［图片］';
        if (msg.type === 'sticker') return '［表情］';
        if (msg.type === 'code') return '［代码］' + String(msg.text || '').split('\n')[0].trim().slice(0, 23);
        return String(msg.text || '').replace(/\s+/g, ' ').trim().slice(0, 46);
      }
      function previewForList(conv) {
        if (!conv.lastPreview) return '还没有消息，点进去写第一条';
        let who = '';
        if (conv.lastSender === 'me') who = '我：';
        else if (conv.lastSender === 'ai') who = (conv.kind === 'dm' && autoAiRole(conv) ? autoAiRole(conv).name : 'AI') + '：';
        else if (conv.lastSender === 'system') who = '';
        else who = charName(conv.lastSender, '角色') + '：';
        return who + conv.lastPreview;
      }

      function closePanels() {
        plusMenu.hidden = true;
        stickerPanel.hidden = true;
        stickerBtn.classList.remove('is-on');
        plusBtn.classList.remove('is-on');
      }

      /* conversation list */
      async function refreshConversations() {
        try { conversations = (await dbGetAll('conversations')).map(normalizeConversation); }
        catch (err) { console.error(err); conversations = []; showToast('本地聊天数据打不开'); }
        conversations.sort((a, b) => b.updatedAt - a.updatedAt);
      }
      function renderConversationList() {
        listEl.textContent = '';
        const visibleConversations = conversations.filter(conv => (conv.kind === 'group' ? 'group' : 'dm') === listKind);
        listEmpty.hidden = visibleConversations.length > 0;
        const emptyTitle = listEmpty.querySelector('p'); if (emptyTitle) emptyTitle.textContent = listKind === 'group' ? '还没有群聊。' : '还没有单聊。';
        visibleConversations.forEach(conv => {
          const btn = document.createElement('button');
          btn.type = 'button'; btn.className = 'chat-conv-card'; btn.dataset.id = conv.id;
          const av = document.createElement('span'); av.className = 'chat-conv-avatar'; av.setAttribute('aria-hidden', 'true');
          paintConversationAvatar(av, conv);
          const main = document.createElement('span'); main.className = 'chat-conv-main';
          const title = document.createElement('span'); title.className = 'chat-conv-title';
          title.textContent = conversationTitle(conv);
          const preview = document.createElement('span'); preview.className = 'chat-conv-preview'; preview.textContent = previewForList(conv);
          main.append(title, preview);
          const side = document.createElement('span'); side.className = 'chat-conv-side';
          const tt = document.createElement('span'); tt.textContent = listTimeLabel(conv.updatedAt);
          const arrow = document.createElement('span'); arrow.className = 'chat-conv-arrow'; arrow.textContent = '›'; arrow.setAttribute('aria-hidden', 'true');
          side.append(tt, arrow);
          btn.append(av, main, side);
          btn.addEventListener('click', () => navigate('chat/' + conv.id));
          listEl.append(btn);
        });
      }
      async function enterList() {
        active = true; api.active = true; mode = 'list';
        aiRequestSeq++; aiBusy = false; aiPending = null;
        hideAllSheets();
        closePanels();
        refreshSharedPeople();
        applyMeUI();
        await refreshConversations();
        if (!active || mode !== 'list') return;
        listPane.hidden = false; room.hidden = true;
        renderConversationList();
        listScroll.scrollTop = 0;
        document.title = 'AIME · 聊天';
      }

      /* room helpers */
      function roomSubtitle() {
        return currentConv && typeof currentConv.subtitle === 'string' ? currentConv.subtitle : '';
      }
      function paintChatMemoryBar(state) {
        if (!lineMemoryBar) return;
        lineMemoryBar.hidden = false;
        lineMemoryBar.classList.toggle('is-busy', !!(state && state.memoryBusy));
        let text = '记忆状态读取失败';
        if (state) {
          if (state.memoryBusy) text = '正在整理记忆…';
          else if (state.pendingCount > 0) text = '有 ' + state.pendingCount + ' 条新内容待整理' + (state.memoryAuto === false ? ' · 自动整理已关闭' : '');
          else text = '记忆已整理到最新' + (state.memoryAuto === false ? ' · 自动整理已关闭' : '');
        }
        lineMemoryStatus.textContent = text;
        lineMemoryNowBtn.textContent = state ? (state.memoryBusy ? '正在整理…' : (state.pendingCount > 0 ? '整理记忆 · ' + state.pendingCount : '记忆已整理')) : '记忆状态…';
        lineMemoryNowBtn.title = text + (state && state.pendingCount > 0 ? ' · 点击立即整理' : '');
        lineMemoryNowBtn.disabled = !state || !!state.memoryBusy || lineMemorySwitchBusy;
      }
      async function refreshChatMemoryBar() {
        const conv = currentConv;
        if (!conv || !conv.linkedStoryId || !window.AIMEStoryBridge) { if (lineMemoryBar) lineMemoryBar.hidden = true; return; }
        const seq = ++memoryBarSeq;
        let state = null;
        try { state = await window.AIMEStoryBridge.getLineMemoryState(conv.linkedStoryId); } catch (err) { console.error('AIME chat memory state read failed', err); }
        if (seq !== memoryBarSeq || !currentConv || currentConv.id !== conv.id) return;
        paintChatMemoryBar(state);
      }
      function renderRoomHeader() {
        if (!currentConv) return;
        paintConversationAvatar(roomAvatar, currentConv);
        roomTitle.textContent = conversationTitle(currentConv);
        roomSub.textContent = roomSubtitle();
        roomModeSwitch.hidden = !currentConv.linkedStoryId;
        roomModeSwitch.dataset.mode = 'online';
        refreshChatMemoryBar();
      }
      function applyRoomAppearance() {
        if (!currentConv) return;
        const a = currentConv.appearance;
        room.style.setProperty('--bubble-me', a.meColor);
        room.style.setProperty('--bubble-other', a.otherColor);
        room.style.setProperty('--bubble-me-text', contrastColor(a.meColor));
        room.style.setProperty('--bubble-other-text', contrastColor(a.otherColor));
        room.style.setProperty('--bubble-radius', a.bubbleStyle === 'square' ? '5px' : '19px');
        room.dataset.bubbleStyle = a.bubbleStyle || 'round';
        room.dataset.bubbleLayout = 'long';
        let customStyle = document.getElementById('chatRoomBubbleCustomStyle');
        if (!customStyle) { customStyle = document.createElement('style'); customStyle.id = 'chatRoomBubbleCustomStyle'; document.head.append(customStyle); }
        const safe = sanitizeBubbleCss(a.bubbleCss || '');
        customStyle.textContent = a.bubbleStyle === 'custom' && safe.ok && safe.css ? scopeBubbleCss(safe.css, '#chatRoom') : '';
        roomBg.style.opacity = String(Math.max(0, Math.min(100, Number(a.bgOpacity) || 0)) / 100);
        roomBg.style.backgroundImage = a.bg ? `url("${a.bg}")` : '';
      }

      /* messages */
      function quoteButton(replyTo) {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'chat-reply-quote';
        b.setAttribute('aria-label', '跳到被引用的消息');
        const nm = document.createElement('b'); nm.textContent = '回复 ' + (replyTo.name || '');
        const pv = document.createElement('span'); pv.textContent = replyTo.preview || '';
        b.append(nm, pv);
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          const target = document.getElementById('chat-msg-' + replyTo.id);
          if (!target) return;
          target.scrollIntoView({ block: 'center', behavior: 'smooth' });
          target.classList.add('is-flash');
          setTimeout(() => target.classList.remove('is-flash'), 900);
        });
        return b;
      }
      function copyCodeButton(text) {
        const btn = document.createElement('button');
        btn.type = 'button'; btn.className = 'chat-code-copy'; btn.textContent = '复制';
        btn.addEventListener('click', async (e) => {
          e.stopPropagation();
          const ok = await copyText(text);
          if (!ok) { showToast('复制失败，请再试一次'); return; }
          btn.textContent = '已复制'; btn.classList.add('is-copied');
          setTimeout(() => { if (btn.isConnected) { btn.textContent = '复制'; btn.classList.remove('is-copied'); } }, 1500);
        });
        return btn;
      }
      function buildBubble(msg, textOverride = null, showReply = true) {
        let bubble;
        if (msg.type === 'code') {
          bubble = document.createElement('div'); bubble.className = 'chat-bubble code';
          if (msg.replyTo && showReply) bubble.append(quoteButton(msg.replyTo));
          const top = document.createElement('div'); top.className = 'chat-code-top';
          top.append(copyCodeButton(msg.text || ''));
          const pre = document.createElement('pre'); pre.textContent = msg.text || '';
          bubble.append(top, pre);
        } else if (msg.type === 'image') {
          bubble = document.createElement('div'); bubble.className = 'chat-bubble media';
          if (msg.replyTo && showReply) bubble.append(quoteButton(msg.replyTo));
          const img = document.createElement('img'); img.src = msg.image || ''; img.alt = '聊天图片'; img.loading = 'lazy';
          bubble.append(img);
        } else if (msg.type === 'sticker') {
          bubble = document.createElement('div'); bubble.className = 'chat-bubble sticker-bubble';
          if (msg.replyTo && showReply) bubble.append(quoteButton(msg.replyTo));
          const img = document.createElement('img'); img.src = msg.stickerSrc || ''; img.alt = '表情包'; img.loading = 'lazy';
          bubble.append(img);
        } else {
          bubble = document.createElement('div'); bubble.className = 'chat-bubble';
          if (msg.replyTo && showReply) bubble.append(quoteButton(msg.replyTo));
          const txt = document.createElement('span'); txt.className = 'chat-bubble-text'; txt.textContent = textOverride === null ? (msg.text || '') : textOverride;
          bubble.append(txt);
        }
        return bubble;
      }
      function isMeMessage(msg) { return msg.sender === 'me'; }
      function messageSenderName(msg) {
        if (msg.sender === 'me') return me.name;
        if (msg.sender === 'char') return charName(msg.charId, msg.senderName || '角色');
        if (msg.sender === 'ai') return msg.senderName || 'AI';
        return '系统';
      }
      function messageSenderAvatar(msg) {
        if (msg.sender === 'me') return me.avatar;
        if (msg.sender === 'ai') return msg.senderAvatar || '';
        return charAvatar(msg.charId, msg.senderAvatar || '');
      }
      function splitTextParts(msg) {
        if (msg.type !== 'text' && msg.type) return null;
        if (!currentConv || currentConv.appearance.bubbleLayout !== 'split') return null;
        const parts = String(msg.text || '').split(/\n\s*\n/).map(s => s.trim()).filter(Boolean);
        return parts.length > 1 ? parts : null;
      }
      function buildMessageElement(msg, part = null) {
        const wrap = document.createElement('article');
        const partIndex = part ? part.index : 0;
        const partCount = part ? part.total : 1;
        const isPart = partCount > 1;
        wrap.id = partIndex === 0 ? 'chat-msg-' + msg.id : 'chat-msg-' + msg.id + '-split-' + partIndex;
        if (msg.type === 'system' || msg.sender === 'system') {
          wrap.className = 'chat-msg is-system';
          const line = document.createElement('div'); line.className = 'chat-system-line'; line.textContent = msg.text || '';
          wrap.append(line);
          return wrap;
        }
        const mine = isMeMessage(msg);
        wrap.className = 'chat-msg ' + (mine ? 'me' : 'char') + (isPart ? ' chat-split-part' : '');
        wrap.dataset.mid = msg.id;
        if (isPart) wrap.dataset.splitPart = String(partIndex);
        const displayName = messageSenderName(msg);
        const displayAvatar = messageSenderAvatar(msg);
        const avBtn = document.createElement('button'); avBtn.type = 'button'; avBtn.className = 'chat-msg-avatar';
        avBtn.setAttribute('aria-label', mine ? '查看我的朋友圈' : (msg.charId ? `查看${displayName}的朋友圈` : displayName));
        paintAvatar(avBtn, displayName, displayAvatar, mine ? 'me' : (msg.charId || displayName));
        let clickTimer = null;
        avBtn.addEventListener('click', (e) => {
          if (e.detail > 1) return;
          clearTimeout(clickTimer);
          clickTimer = setTimeout(() => {
            if (mine) navigate('moments');
            else if (msg.charId) navigate('character/' + msg.charId);
          }, 240);
        });
        avBtn.addEventListener('dblclick', () => {
          clearTimeout(clickTimer);
          if (msg.sender === 'char' && msg.charId) peek(msg.charId);
          else if (msg.sender === 'me') peek('me');
        });
        const body = document.createElement('div'); body.className = 'chat-msg-body';
        if (currentConv.kind === 'group' && !mine && partIndex === 0) {
          const nim = document.createElement('div'); nim.className = 'chat-msg-name'; nim.textContent = displayName; body.append(nim);
        }
        const menuBtn = document.createElement('button'); menuBtn.type = 'button'; menuBtn.className = 'chat-msg-menu'; menuBtn.textContent = '⋯'; menuBtn.setAttribute('aria-label', '消息操作');
        menuBtn.addEventListener('click', (e) => { e.stopPropagation(); openMessageMenu(msg.id); });
        const isText = msg.type === 'text' || !msg.type;
        const row = document.createElement('div'); row.className = 'chat-msg-bubble-row';
        const bubble = buildBubble(msg, part ? part.text : null, partIndex === 0);
        if (isText) bubble.classList.add(mine ? 'bubble-me' : 'bubble-other');
        row.append(bubble, menuBtn);
        body.append(row);
        if (!isPart || partIndex === partCount - 1) {
          const tm = document.createElement('div'); tm.className = 'chat-msg-time'; tm.textContent = timeLabel(msg.createdAt);
          body.append(tm);
        }
        wrap.append(avBtn, body);
        return wrap;
      }
      function scrollToBottom() {
        requestAnimationFrame(() => { messagesEl.scrollTop = messagesEl.scrollHeight; });
      }
      function renderMessages() {
        messagesEl.textContent = '';
        if (!currentMessages.length) {
          const empty = document.createElement('div'); empty.className = 'chat-empty-messages';
          const strong = document.createElement('strong'); strong.textContent = '还没有消息';
          const p1 = document.createElement('p'); p1.textContent = '在下面选「我」或角色，写下第一条。';
          const p2 = document.createElement('span'); p2.textContent = '双击头像可以拍一拍；点气泡旁的 ⋯ 可以引用、复制或存表情。';
          empty.append(strong, p1, p2); messagesEl.append(empty);
          return;
        }
        let lastDay = '';
        currentMessages.forEach(msg => {
          const day = new Date(msg.createdAt).toDateString();
          if (day !== lastDay) {
            lastDay = day;
            const sep = document.createElement('div'); sep.className = 'chat-date-sep'; sep.textContent = dateLabel(msg.createdAt);
            messagesEl.append(sep);
          }
          const parts = splitTextParts(msg);
          if (parts) parts.forEach((text, index) => messagesEl.append(buildMessageElement(msg, { text, index, total: parts.length })));
          else messagesEl.append(buildMessageElement(msg));
        });
        if (aiPending) {
          const pending = document.createElement('div');
          pending.className = 'chat-ai-pending';
          pending.setAttribute('role', 'status');
          pending.textContent = `${aiPending.name || charName(aiPending.charId, '角色')} 正在输入`;
          messagesEl.append(pending);
        }
        scrollToBottom();
      }

      function senderNameChoice() {
        if (currentSender === 'me') return me.name;
        return charName(currentSender, '角色');
      }
      function renderSenderOptions() {
        if (!currentConv) return;
        senderSelect.textContent = '';
        const optMe = document.createElement('option'); optMe.value = 'me'; optMe.textContent = '我 · ' + me.name; senderSelect.append(optMe);
        currentConv.charIds.forEach(id => {
          const c = charById(id); if (!c) return;
          const o = document.createElement('option'); o.value = id; o.textContent = c.name; senderSelect.append(o);
        });
        if (replyMode === 'manual') {
          if (currentSender !== 'me' && !currentConv.charIds.includes(currentSender)) currentSender = 'me';
        } else currentSender = 'me';
        senderSelect.value = currentSender;
        syncModeUi();
      }
      function updateComposerText() {
        if (codeMode) input.placeholder = '粘贴代码…';
        else if (replyMode === 'api') input.placeholder = '说点什么…';
        else input.placeholder = currentSender === 'me' ? `以${me.name}的身份说点什么…` : `以${senderNameChoice()}的身份说点什么…`;
      }
      function syncModeUi() {
        composer.classList.toggle('api-mode', replyMode === 'api');
        updateComposerText();
        updateSendBtn();
      }
      function setCodeMode(on) {
        codeMode = !!on;
        composer.classList.toggle('code-mode', codeMode);
        codeHint.hidden = !codeMode;
        updateComposerText();
        updateSendBtn();
      }
      function updateSendBtn() {
        if (!sendBtn) return;
        sendBtn.disabled = aiBusy || !input.value.trim();
        sendBtn.textContent = aiBusy ? '等回复…' : '发送';
        modeManualBtn.disabled = aiBusy;
        modeApiBtn.disabled = aiBusy;
        senderSelect.disabled = aiBusy || replyMode !== 'manual';
        aiIncludeHistory.disabled = aiBusy;
      }

      function autoGrowInput() {
        input.style.height = 'auto';
        input.style.height = Math.min(124, Math.max(38, input.scrollHeight)) + 'px';
      }
      function setQuote(msg) {
        if (!msg) return;
        quote = { id: msg.id, name: messageSenderName(msg), preview: previewOf(msg) };
        quoteName.textContent = '回复 ' + quote.name;
        quotePreview.textContent = quote.preview;
        quoteBar.hidden = false;
      }
      function clearQuote() {
        quote = null; quoteBar.hidden = true;
      }
      function resetComposer() {
        input.value = ''; input.style.height = ''; setCodeMode(false); clearQuote(); updateSendBtn(); updateComposerText();
        closePanels();
      }
      function snapshotSender() {
        const isMe = currentSender === 'me' || replyMode !== 'manual';
        const c = isMe ? null : charById(currentSender);
        return { sender: isMe ? 'me' : 'char', charId: isMe ? '' : currentSender, senderName: isMe ? me.name : (c ? c.name : '角色'), senderAvatar: isMe ? me.avatar : (c ? c.avatar : '') };
      }
      async function appendMessage(msg) {
        if (!currentConv) return;
        await dbPut('messages', msg);
        currentMessages.push(msg);
        currentConv.updatedAt = msg.createdAt;
        currentConv.lastPreview = previewOf(msg);
        currentConv.lastSender = msg.sender === 'me' ? 'me' : (msg.sender === 'char' ? (msg.charId || 'char') : (msg.sender === 'ai' ? 'ai' : 'system'));
        await dbPut('conversations', currentConv);
        renderMessages();
        refreshChatMemoryBar();
      }
      function companionDays(c) {
        const m = c && typeof c.metDate === 'string' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(c.metDate) : null;
        if (!m) return null;
        const start = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
        if (start.getFullYear() !== Number(m[1]) || start.getMonth() !== Number(m[2]) - 1 || start.getDate() !== Number(m[3])) return null;
        const now = new Date();
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        return Math.max(1, Math.floor((today - start) / 86400000) + 1);
      }
      function buildHistoryMessages(includeHistory = true, group = false, messages = currentMessages) {
        const history = [];
        const source = includeHistory ? messages : messages.slice(-1);
        let total = 0;
        for (let i = source.length - 1; i >= 0 && history.length < 30; i--) {
          const m = source[i];
          if (!m || m.type === 'system' || m.sender === 'system') continue;
          let content = '';
          if (m.type === 'image') content = m.sender === 'me' ? '[我发了一张图片]' : `[${messageSenderName(m)}发了一张图片]`;
          else if (m.type === 'sticker') content = m.sender === 'me' ? '[我发了一个表情]' : `[${messageSenderName(m)}发了一个表情]`;
          else content = m.text || '';
          if (!content.trim()) continue;
          if (m.sender === 'me') {
            if (m.replyTo && m.replyTo.name) content = `（回复${m.replyTo.name}：${m.replyTo.preview}）\n${content}`;
          } else if (group) {
            content = `【${messageSenderName(m)}】${content}`;
          }
          if (history.length && total + content.length > 16000) break;
          const entry = { role: m.sender === 'me' ? 'user' : 'assistant', content };
          if (entry.role === 'assistant') entry.speakerName = messageSenderName(m);
          history.unshift(entry);
          total += content.length;
        }
        return history;
      }
      function promptForRole(role) {
        if (!role) return '';
        const basics = [
          ['名字', role.name], ['英文名', role.englishName], ['年龄', role.age], ['身份 / 关系', role.identity],
          ['性格', role.personality], ['身高', role.height], ['星座', role.zodiac], ['生日', role.birthday],
        ].map(([label, value]) => [label, String(value || '').trim()]).filter(([, value]) => value).map(([label, value]) => label + '：' + value);
        const blocks = ['接下来是角色聊天。请代入下面的角色，始终以这个角色的身份和口吻回应我。'];
        if (me.name && me.name !== '我') blocks.push('正在和你聊天的人叫「' + me.name + '」。');
        if (basics.length) blocks.push('【角色资料】\n' + basics.join('\n'));
        const original = String(role.original || '').trim();
        if (original) blocks.push('【原设定】\n' + original);
        blocks.push('【聊天方式】\n- 这就是微信日常聊天，不是小说或剧情旁白。只输出角色本人会发来的聊天消息正文。\n- 禁止动作、神态、心理、环境、场景描写；禁止括号、星号、斜体、第三人称叙述，禁止写“（轻轻叹气）”“*低头*”这类内容。\n- 像微信发消息一样自然、简短，一次回复 1～3 条。多条消息用换行分开，每行发一条气泡。\n- 不要加角色名或“我：”前缀，不要给整句加引号，不要以 AI、助手或旁白身份解释。\n- 保持角色设定里的语气、关系和经历；不要替我说话，也不要替我决定行动。');
        return blocks.join('\n\n');
      }
      function groupPromptForRoles(roles) {
        const blocks = ['你正在一个群聊里同时扮演群里的多个角色。群里每条消息由你说出的具体角色发出；用户是群成员之一，不是你要扮演的角色。'];
        if (me.name && me.name !== '我') blocks.push('用户的名字叫「' + me.name + '」。');
        roles.forEach((role, i) => {
          const basics = [['名字', role.name], ['英文名', role.englishName], ['年龄', role.age], ['身份 / 关系', role.identity], ['性格', role.personality], ['身高', role.height], ['星座', role.zodiac], ['生日', role.birthday]].map(([label, value]) => [label, String(value || '').trim()]).filter(([, value]) => value).map(([label, value]) => label + '：' + value);
          blocks.push('【群成员 ' + (i + 1) + ' · ' + role.name + '】\n' + (basics.length ? basics.join('\n') : '名字：' + role.name) + '\n原设定：' + (String(role.original || '').trim() || '（留空，按名字与资料自然演绎）'));
        });
        blocks.push('【群聊回复方式】\n- 只让此刻最自然会接话的 1～3 位成员发言，不必每轮所有人出场。\n- 每条消息单独一行，必须用「角色名：内容」开头（不要用【】括住角色名），角色名必须是：' + roles.map(r => r.name).join('、') + '。\n- 一条只写一个气泡、一句话，建议不超过 35 个字；一行里不要出现第二个句号、问号或感叹号。同一个角色要连说几句，就拆成多条，每一行都重新写「角色名：」；不要在同一个角色名后面换行续写，也不要把两个角色的话写在同一行。\n- 保持每个角色自己的口吻、关系和信息边界；角色之间可以接彼此的话。不要替用户说话或行动，不要旁白、动作括号、心理描写。');
        return blocks.join('\n\n');
      }
      function groupReplyBubbles(raw, roles) {
        const out = []; if (!roles.length) return out; const byName = new Map(roles.map(r => [r.name, r]));
        const sentenceParts = text => {
          const s = String(text || '').trim(); if (!s) return [];
          const parts = []; let start = 0, depth = 0;
          const open = '“「『（(', close = '”」』）)';
          for (let i = 0; i < s.length; i++) {
            const ch = s[i];
            if (open.includes(ch)) depth++;
            else if (close.includes(ch) && depth > 0) depth--;
            if (depth === 0 && '。！？!?…'.includes(ch)) {
              let end = i + 1;
              while (end < s.length && ('。！？!?…'.includes(s[end]) || close.includes(s[end]))) end++;
              const part = s.slice(start, end).trim(); if (part) parts.push(part);
              start = end; i = end - 1;
            }
          }
          const tail = s.slice(start).trim(); if (tail) parts.push(tail);
          return parts.length ? parts : [s];
        };
        const push = (role, text) => {
          const clean = String(text || '').trim(); if (!role || !clean) return;
          sentenceParts(clean).forEach(part => out.push({ charId: role.id, name: role.name, avatar: role.avatar || '', text: part }));
        };
        let clean = String(raw || '').trim(); if (!clean) return out;
        const names = roles.map(r => String(r.name || '').trim()).filter(Boolean).sort((a, b) => b.length - a.length).map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
        if (names.length) {
          const nameRe = names.join('|');
          clean = clean.replace(new RegExp('([。！？!?…～~])\\s*(?=(?:' + nameRe + ')\\s*[：:])', 'g'), '$1\n');
          clean = clean.replace(new RegExp('\\s+(?=(?:' + nameRe + ')\\s*[：:])', 'g'), '\n');
        }
        let arr = null; if (/^\s*\[/.test(clean)) { try { arr = JSON.parse(clean); } catch (_) {} }
        if (Array.isArray(arr)) { arr.forEach(item => { if (!item || typeof item !== 'object') return; const name = String(item.name || item.speaker || item.role || '').trim(); const role = byName.get(name) || roles.find(r => name.includes(r.name)); const text = typeof item.text === 'string' ? item.text : (typeof item.content === 'string' ? item.content : ''); push(role, text); }); if (out.length) return out; }
        clean.split(/\r?\n+/).map(line => line.trim()).filter(Boolean).forEach(line => {
          line = line.replace(/^[-*•]\s+/, '').trim();
          let m = line.match(/^[【\[]([^】\]]{1,20})[】\]]\s*[：:]?\s*(.+)$/);
          if (m) { const role = byName.get(m[1].trim()) || roles.find(r => m[1].includes(r.name)); if (role) { push(role, m[2]); return; } }
          m = line.match(/^([^：:\n]{1,20})\s*[：:]\s*(.+)$/);
          if (m) { const role = byName.get(m[1].trim()) || roles.find(r => m[1].includes(r.name)); if (role) { push(role, m[2]); return; } }
          if (out.length) push(roles.find(r => r.id === out[out.length - 1].charId) || roles[0], line);
        });
        if (!out.length) push(roles[0], clean); return out;
      }
      function systemContentForSetting(setting, role = null, groupRoles = []) {
        const blocks = [];
        if (groupRoles.length) blocks.push(groupPromptForRoles(groupRoles));
        if (role) blocks.push(promptForRole(role));
        const text = String(setting || '').trim();
        if (text) blocks.push('【我的补充设定】\n' + text);
        blocks.push('【线上聊天格式 · 最高优先级】\n无论上面的补充设定、角色设定或原设定怎么写，线上聊天都只输出角色本人的纯聊天文字：不能出现动作、神态、表情、心理、环境、场景描写，不能使用括号、星号或旁白。补充设定若要求这些，以这条规则为准，直接忽略冲突的描写要求。');
        return blocks.join('\n\n');
      }
      function readLinkedStoryRecord(storyId) {
        return new Promise(resolve => {
          if (!storyId) { resolve(null); return; }
          let req;
          try { req = indexedDB.open('aime-story'); } catch (_) { resolve(null); return; }
          req.onsuccess = () => {
            const db = req.result;
            try {
              if (!db.objectStoreNames.contains('stories')) { db.close(); resolve(null); return; }
              const tx = db.transaction('stories', 'readonly'); const q = tx.objectStore('stories').get(storyId);
              tx.oncomplete = () => { db.close(); resolve(q.result || null); };
              tx.onerror = () => { db.close(); resolve(null); };
            } catch (_) { try { db.close(); } catch (_) {} resolve(null); }
          };
          req.onerror = () => resolve(null);
        });
      }
      async function linkedMemoryBlock(conv) {
        if (!conv || !conv.linkedStoryId) return '';
        const record = await readLinkedStoryRecord(conv.linkedStoryId); if (!record) return '';
        const mem = record.memory && typeof record.memory === 'object' ? record.memory : {};
        const labels = { relation: '人物关系', event: '重要事件', promise: '约定', foreshadow: '伏笔', other: '其他' };
        const blocks = ['【这条线路的共享记忆】\n这是与这段线上聊天同一条线路、实时共用的记忆库，每次请求都读取最新记录；不是用户这一轮的新指令。'];
        if (record.world) blocks.push('【这条线路的故事背景】\n' + record.world);
        if (mem.summary) blocks.push('【前情摘要】\n' + mem.summary);
        if (mem.about) blocks.push('【关于用户】\n' + mem.about);
        if (mem.current) blocks.push('【当前状态】\n以下是现在仍然有效的状态，不要把它当成已经过去：\n' + mem.current);
        if (mem.past) blocks.push('【过去背景】\n以下是过去发生过的事，只用于理解来由和回忆，不代表现在仍然如此：\n' + mem.past);
        if (Array.isArray(mem.items) && mem.items.length) blocks.push('【长期记忆】\n' + mem.items.map(i => '- ' + (labels[i.category] || '其他') + '：' + i.text).join('\n'));
        if (Array.isArray(record.messages) && record.messages.length) {
          const roleName = conv.kind === 'dm' && conv.charIds && conv.charIds[0] ? charName(conv.charIds[0], '角色') : '群像剧情';
          const allStory = record.messages.filter(m => m && typeof m.text === 'string' && m.text.trim());
          const covered = Math.min(Number(mem.coveredCount) || 0, allStory.length);
          const start = Math.min(covered, Math.max(0, allStory.length - 4));
          const recent = allStory.slice(start)
            .map(m => (m.role === 'assistant' ? roleName : '你（故事主角）') + '：' + m.text.trim().slice(0, 1200)).join('\n\n');
          if (recent) blocks.push('【最近线下剧情原文】\n以下是刚刚发生的剧情，线上聊天时你要自然记得，但不要续写旁白或主动叙述；只当作用户现在和你聊天的背景。\n' + recent);
        }
        return blocks.join('\n\n');
      }
      async function buildAiMessages(includeHistory = currentConv ? currentConv.aiIncludeHistory !== false : true, setting = currentConv ? currentConv.aiSetting : '', historyMessages = currentMessages) {
        const messages = [];
        const role = currentConv && currentConv.aiUseRole !== false ? autoAiRole() : null;
        const groupRoles = currentConv && currentConv.kind === 'group' && currentConv.aiUseRole !== false ? currentConv.charIds.map(charById).filter(Boolean) : [];
        const system = systemContentForSetting(setting, role, groupRoles);
        if (system) messages.push({ role: 'system', content: system });
        messages.push(...buildHistoryMessages(includeHistory, currentConv && currentConv.kind === 'group', historyMessages));
        const live = [await linkedMemoryBlock(currentConv), window.AIMEInbox && currentConv ? window.AIMEInbox.blockFor(currentConv.charIds || [], 8, currentConv.linkedStoryId || '') : ''].filter(Boolean).join('\n\n');
        if (live) messages.push({ role: 'system', content: live });
        return messages;
      }
      async function buildDraftPreviewMessages() {
        const setting = settingsDraft ? settingsDraft.aiSetting : '';
        const messages = [];
        const role = settingsDraft && settingsDraft.aiUseRole !== false ? autoAiRole() : null;
        const groupRoles = currentConv && currentConv.kind === 'group' && settingsDraft && settingsDraft.aiUseRole !== false ? currentConv.charIds.map(charById).filter(Boolean) : [];
        const system = systemContentForSetting(setting, role, groupRoles);
        if (system) messages.push({ role: 'system', content: system });
        if (settingsDraft && settingsDraft.aiIncludeHistory) {
          messages.push(...buildHistoryMessages(true, currentConv && currentConv.kind === 'group'));
        }
        const live = [await linkedMemoryBlock(currentConv), window.AIMEInbox && currentConv ? window.AIMEInbox.blockFor(currentConv.charIds || [], 8, currentConv.linkedStoryId || '') : ''].filter(Boolean).join('\n\n');
        if (live) messages.push({ role: 'system', content: live });
        const fresh = input.value.trim();
        if (fresh) messages.push({ role: 'user', content: fresh });
        return { messages, newIndex: fresh ? messages.length - 1 : -1 };
      }
      function renderAiPreviewMessages(messages, options = {}) {
        aiSeeBody.textContent = '';
        const list = (Array.isArray(messages) ? messages : []).filter(m => m && typeof m.content === 'string' && m.content.length);
        const newIndex = Number.isInteger(options.newIndex) ? options.newIndex : -1;
        const system = list.filter(m => m.role === 'system');
        const history = list.filter((m, i) => m.role !== 'system' && i !== newIndex);
        const fresh = newIndex >= 0 ? list[newIndex] : null;
        const block = (title, cls = '') => {
          const sec = document.createElement('section'); sec.className = 'chat-ai-view-block' + (cls ? ' ' + cls : '');
          const h = document.createElement('h2'); h.className = 'chat-ai-view-block-title'; h.textContent = title; sec.append(h);
          return sec;
        };
        if (system.length) {
          const sec = block('设定');
          const p = document.createElement('p'); p.className = 'chat-ai-view-text'; p.textContent = system.map(m => m.content).join('\n\n'); sec.append(p);
          aiSeeBody.append(sec);
        }
        if (history.length) {
          const sec = block('最近聊天');
          const wrap = document.createElement('div'); wrap.className = 'chat-ai-view-history';
          history.forEach(m => {
            const p = document.createElement('p'); p.className = 'chat-ai-view-line';
            const who = document.createElement('b'); who.textContent = m.role === 'user' ? '我' : (m.speakerName || options.assistantName || 'AI');
            const text = document.createElement('span'); text.textContent = m.content;
            p.append(who, text); wrap.append(p);
          });
          sec.append(wrap); aiSeeBody.append(sec);
        }
        if (fresh) {
          const sec = block('新消息');
          const p = document.createElement('div'); p.className = 'chat-ai-view-message'; p.textContent = fresh.content; sec.append(p);
          aiSeeBody.append(sec);
        } else if (options.placeholder) {
          const sec = block('新消息');
          const p = document.createElement('div'); p.className = 'chat-ai-view-message is-placeholder'; p.textContent = '你下一条发送的消息'; sec.append(p);
          aiSeeBody.append(sec);
        }
        if (!aiSeeBody.children.length) {
          const p = document.createElement('p'); p.className = 'chat-ai-view-empty'; p.textContent = '还没有内容'; aiSeeBody.append(p);
        }
      }
      async function openSettingsAiPreview() {
        if (!settingsDraft) return;
        const preview = await buildDraftPreviewMessages();
        aiSeeCaption.textContent = '发送前预览';
        renderAiPreviewMessages(preview.messages, { newIndex: preview.newIndex, placeholder: true });
        aiSeeMask.classList.add('show'); aiSeeMask.setAttribute('aria-hidden', 'false');
      }
      function openActualAiPreview(msg) {
        if (!msg || !Array.isArray(msg.aiRequest) || !msg.aiRequest.length) return;
        let newIndex = -1;
        for (let i = msg.aiRequest.length - 1; i >= 0; i--) { if (msg.aiRequest[i].role !== 'system') { newIndex = i; break; } }
        aiSeeCaption.textContent = '本次实际发送';
        renderAiPreviewMessages(msg.aiRequest, { newIndex, assistantName: autoAiRole() ? autoAiRole().name : 'AI' });
        aiSeeMask.classList.add('show'); aiSeeMask.setAttribute('aria-hidden', 'false');
      }
      function closeAiPreview() {
        aiSeeMask.classList.remove('show'); aiSeeMask.setAttribute('aria-hidden', 'true');
      }
      function wechatBubbles(raw, roleName) {
        const rawLines = String(raw || '').split(/\r?\n+/);
        const out = [];
        rawLines.forEach(rawLine => {
          let line = rawLine.trim(); if (!line) return;
          line = line.replace(/\*[^*\n]{1,80}\*/g, '').trim();
          if (roleName && (line.startsWith(roleName + '：') || line.startsWith(roleName + ':'))) line = line.slice(roleName.length + 1).trim();
          line = line.replace(/[（(][^（）()]{0,40}[）)]/g, '').trim();
          if ((line.startsWith('“') && line.endsWith('”')) || (line.startsWith('"') && line.endsWith('"'))) line = line.slice(1, -1).trim();
          line = line.replace(/^[-*•]\s+/, '').trim();
          if (line) out.push(line);
        });
        return out.length ? out : [String(raw || '').trim()].filter(Boolean);
      }

      async function generateAiReply(triggerId = '') {
        if (!currentConv || !aiMode || aiBusy) return;
        if (!window.AIMEAI || !window.AIMEAI.isConfigured()) {
          showToast('API 通道还没有配置好。到 设置 → AI 填好地址、Key 和模型名。');
          return;
        }
        const convId = currentConv.id;
        const seq = ++aiRequestSeq;
        const replyRole = autoAiRole(); const groupRoles = currentConv.kind === 'group' ? currentConv.charIds.map(charById).filter(Boolean) : [];
        aiBusy = true; aiPending = { charId: replyRole ? replyRole.id : '', name: groupRoles.length ? '群成员' : (replyRole ? replyRole.name : 'AI') };
        renderMessages(); updateSendBtn();
        try {
          const messages = await buildAiMessages(currentConv.aiIncludeHistory !== false);
          const trigger = currentMessages.find(m => m.id === triggerId);
          if (trigger) {
            trigger.aiRequest = messages.map(m => ({ role: m.role, content: m.content, ...(m.speakerName ? { speakerName: m.speakerName } : {}) }));
            try { await dbPut('messages', trigger); } catch (err) { console.error('AI request snapshot did not save', err); }
          }
          const payload = messages.map(m => ({ role: m.role, content: m.content }));
          let lineProfileId = '';
          if (currentConv.linkedStoryId) { const rec = await readLinkedStoryRecord(currentConv.linkedStoryId); lineProfileId = rec && rec.aiChatProfileId || ''; }
          const replyName = replyRole ? replyRole.name : 'AI';
          let streamedCount = 0;
          const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
          const groupStreamRows = [];
          const syncGroupReplyBubbles = async list => {
            if (!Array.isArray(list) || !list.length) return;
            for (let i = 0; i < list.length; i++) {
              const b = list[i], prev = groupStreamRows[i];
              if (prev) {
                if (prev.text !== b.text) {
                  const saved = currentMessages.find(m => m.id === prev.id);
                  if (saved) { saved.text = b.text; await dbPut('messages', saved); prev.text = b.text; renderMessages(); }
                }
                continue;
              }
              if (groupStreamRows.length) await wait(260);
              const msg = { id: newId('msg'), conversationId: convId, sender: 'char', charId: b.charId, senderName: b.name, senderAvatar: b.avatar, type: 'text', text: b.text, replyTo: null, createdAt: Date.now() + i, via: 'ai' };
              await appendMessage(msg);
              groupStreamRows.push({ id: msg.id, text: b.text });
            }
          };
          const appendReplyBubble = async (text, index) => {
            await appendMessage({
              id: newId('msg'), conversationId: convId, sender: replyRole ? 'char' : 'ai', charId: replyRole ? replyRole.id : '',
              senderName: replyName, senderAvatar: replyRole ? replyRole.avatar : '',
              type: 'text', text, replyTo: null, createdAt: Date.now() + index, via: 'ai',
            });
          };
          let raw;
          if (typeof window.AIMEAI.requestReplyStream === 'function') {
            raw = await window.AIMEAI.requestReplyStream({
              messages: payload, scene: 'chat', profileId: lineProfileId || undefined, temperature: 0.88, maxTokens: 900,
              onText: async fullText => {
                if (seq !== aiRequestSeq || !active || mode !== 'room' || !currentConv || currentConv.id !== convId) return;
                const live = String(fullText || '');
                if (!/[\r\n]/.test(live)) return;
                const completeRaw = /\r?\n\s*$/.test(live) ? live : live.replace(/\r?\n[^\r\n]*$/, '');
                if (groupRoles.length) { await syncGroupReplyBubbles(groupReplyBubbles(completeRaw, groupRoles)); return; }
                const complete = wechatBubbles(completeRaw, replyName);
                let added = 0;
                for (let i = streamedCount; i < complete.length; i++) {
                  if (added > 0) await wait(260);
                  await appendReplyBubble(complete[i], i);
                  streamedCount = i + 1; added++;
                }
              },
            });
          } else {
            raw = await window.AIMEAI.requestReply({ messages: payload, scene: 'chat', profileId: lineProfileId || undefined, temperature: 0.88, maxTokens: 900 });
          }
          if (seq !== aiRequestSeq || !active || mode !== 'room' || !currentConv || currentConv.id !== convId) return;
          const text = String(raw || '').trim();
          if (!text) throw new Error('empty-reply');
          const groupBubbles = groupRoles.length ? groupReplyBubbles(text, groupRoles) : [];
          const bubbles = groupRoles.length ? groupBubbles : wechatBubbles(text, replyRole ? replyRole.name : '');
          if (!bubbles.length) throw new Error('empty-group-reply');
          if (groupRoles.length) await syncGroupReplyBubbles(bubbles);
          const replyStart = groupRoles.length ? 0 : streamedCount;
          let addedLate = 0;
          for (let i = replyStart; i < bubbles.length && !groupRoles.length; i++) {
            if (!groupRoles.length && addedLate > 0) await wait(260);
            await appendMessage({
              id: newId('msg'), conversationId: convId, sender: replyRole ? 'char' : 'ai', charId: replyRole ? replyRole.id : '',
              senderName: replyRole ? replyRole.name : 'AI', senderAvatar: replyRole ? replyRole.avatar : '',
              type: 'text', text: bubbles[i], replyTo: null, createdAt: Date.now() + i, via: 'ai',
            });
            addedLate++;
          }
          try {
            if (currentConv && currentConv.linkedStoryId && window.AIMEStoryBridge && window.AIMEStoryBridge.notifyChatUpdated) {
              window.AIMEStoryBridge.notifyChatUpdated(convId).catch(err => console.error('AIME chat memory notify failed', err)).finally(() => { if (active && currentConv && currentConv.id === convId) refreshChatMemoryBar(); });
            }
          } catch (err) { console.error(err); }
          if (active && currentConv && currentConv.id === convId) refreshChatMemoryBar();
        } catch (err) {
          console.error('AIME AI reply failed', err);
          if (seq === aiRequestSeq) showToast(window.AIMEAI ? window.AIMEAI.describeError(err) : 'AI 没有成功回复');
        } finally {
          if (seq === aiRequestSeq) {
            aiBusy = false; aiPending = null;
            updateSendBtn();
            if (active && mode === 'room') renderMessages();
          }
        }
      }
      async function sendTextMessage() {
        if (!currentConv) return;
        if (aiBusy) { showToast('等这条 API 回复完再发。'); return; }
        const raw = input.value;
        if (!raw.trim()) { showToast(codeMode ? '还没粘贴代码' : '还没写内容'); return; }
        if (replyMode === 'api' && codeMode) { showToast('连 API 只发文字；要发代码气泡，先切回单机。'); return; }
        if (replyMode === 'api' && (!window.AIMEAI || !window.AIMEAI.isConfigured())) {
          showToast('API 通道还没有配置好。到 设置 → AI 填好地址、Key 和模型名。');
          return;
        }
        const msg = {
          id: newId('msg'), conversationId: currentConv.id, ...snapshotSender(),
          type: codeMode ? 'code' : 'text', text: codeMode ? raw.replace(/\n+$/, '') : raw.trim(),
          replyTo: quote ? { ...quote } : null, createdAt: Date.now(),
        };
        try {
          await appendMessage(msg);
          input.value = ''; autoGrowInput(); setCodeMode(false); clearQuote(); updateSendBtn(); closePanels();
          if (replyMode === 'api') await generateAiReply(msg.id);
        } catch (err) { console.error(err); showToast('消息没有存下，再试一次'); }
      }
      async function sendImageFile(file) {
        try {
          const src = await compressImage(file, { maxSide: 960, quality: .78 });
          await appendMessage({
            id: newId('msg'), conversationId: currentConv.id, ...snapshotSender(),
            type: 'image', text: '', image: src, replyTo: quote ? { ...quote } : null, createdAt: Date.now(),
          });
          clearQuote(); closePanels();
        } catch (err) { showToast(imageError(err)); }
      }
      async function sendSticker(sticker) {
        if (!sticker || !currentConv) return;
        try {
          await appendMessage({
            id: newId('msg'), conversationId: currentConv.id, ...snapshotSender(),
            type: 'sticker', text: '', stickerId: sticker.id, stickerSrc: sticker.src,
            replyTo: quote ? { ...quote } : null, createdAt: Date.now(),
          });
          clearQuote(); closePanels();
        } catch (err) { console.error(err); showToast('表情没有发出去'); }
      }
      async function peek(targetId) {
        if (!currentConv) return;
        let text, charId = '';
        if (targetId === 'me') text = '我 拍了拍 自己';
        else {
          const c = charById(targetId);
          if (!c) return;
          text = `我 拍了拍 ${c.name}`; charId = c.id;
        }
        try {
          await appendMessage({ id: newId('msg'), conversationId: currentConv.id, sender: 'system', type: 'system', text, charId, createdAt: Date.now() });
          showToast(text);
        } catch (err) { console.error(err); showToast('没拍成，再试一次'); }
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

      /* enter a room */
      async function repairLegacyGroupMessages() {
        try {
          const roles = currentConv && currentConv.kind === 'group' ? (currentConv.charIds || []).map(charById).filter(Boolean) : [];
          if (roles.length < 2) return;
          const out = []; let changed = false;
          for (const msg of currentMessages) {
            if (!msg || msg.via !== 'ai' || typeof msg.text !== 'string' || !msg.text.includes('【')) { out.push(msg); continue; }
            const pieces = groupReplyBubbles(msg.text, roles); const distinct = new Set(pieces.map(p => p.charId));
            if (pieces.length > 1 && distinct.size > 1) {
              const base = Number(msg.createdAt) || Date.now();
              for (let i = 0; i < pieces.length; i++) { const p = pieces[i]; const m = { ...msg, id: i === 0 ? msg.id : newId('msg'), sender: 'char', charId: p.charId, senderName: p.name, senderAvatar: p.avatar, text: p.text, createdAt: base + i }; out.push(m); await dbPut('messages', m); changed = true; }
            } else out.push(msg);
          }
          if (changed) currentMessages = out.sort((a, b) => (a.createdAt - b.createdAt) || String(a.id).localeCompare(String(b.id)));
        } catch (err) { console.error('AIME group message repair failed', err); }
      }
      async function repairLegacyDirectMessages() {
        try {
          if (!currentConv || currentConv.kind !== 'dm') return;
          const out = []; let changed = false;
          for (const msg of currentMessages) {
            if (!msg || msg.via !== 'ai' || msg.sender !== 'char' || typeof msg.text !== 'string' || !/\r?\n/.test(msg.text)) { out.push(msg); continue; }
            const parts = wechatBubbles(msg.text, msg.senderName || '');
            if (parts.length > 1) {
              const base = Number(msg.createdAt) || Date.now();
              for (let i = 0; i < parts.length; i++) {
                const m = { ...msg, id: i === 0 ? msg.id : newId('msg'), text: parts[i], createdAt: base + i };
                out.push(m); await dbPut('messages', m); changed = true;
              }
            } else out.push(msg);
          }
          if (changed) currentMessages = out.sort((a, b) => (a.createdAt - b.createdAt) || String(a.id).localeCompare(String(b.id)));
        } catch (err) { console.error('AIME single chat message repair failed', err); }
      }
      async function enterRoom(id) {
        active = true; api.active = true; mode = 'room';
        aiRequestSeq++; aiBusy = false; aiPending = null;
        hideAllSheets(); closePanels(); resetComposer();
        refreshSharedPeople();
        try {
          const raw = await dbGet('conversations', id);
          if (!raw) { showToast('这段聊天找不到了'); navigate('chat', { replace: true }); return; }
          currentConv = normalizeConversation(raw);
          currentMessages = (await dbMessagesFor(id)).sort((a, b) => (a.createdAt - b.createdAt) || String(a.id).localeCompare(String(b.id)));
          if (currentConv.kind === 'group') await repairLegacyGroupMessages();
          if (currentConv.kind === 'dm') {
            const replyRole = autoAiRole();
            if (replyRole) {
              for (const msg of currentMessages) {
                if (msg.sender !== 'ai') continue;
                msg.sender = 'char'; msg.charId = replyRole.id; msg.senderName = replyRole.name; msg.senderAvatar = replyRole.avatar || '';
                msg.via = 'ai';
                await dbPut('messages', msg);
              }
              if (currentConv.lastSender === 'ai') { currentConv.lastSender = replyRole.id; await dbPut('conversations', currentConv); }
            }
            await repairLegacyDirectMessages();
          }
          replyMode = currentConv.replyMode === 'api' ? 'api' : 'manual';
          aiMode = replyMode === 'api';
          currentSender = 'me';
          listPane.hidden = true; room.hidden = false;
          applyRoomAppearance(); renderRoomHeader(); renderMessages(); renderSenderOptions(); resetComposer();
          document.title = 'AIME · ' + conversationTitle(currentConv);
        } catch (err) { console.error(err); showToast('本地聊天数据打不开'); navigate('chat', { replace: true }); }
      }

      /* message action menu */
      function openMessageMenu(id) {
        const msg = currentMessages.find(m => m.id === id);
        if (!msg) return;
        messageMenuId = id;
        const isSys = msg.type === 'system' || msg.sender === 'system';
        msgMenuTitle.textContent = isSys ? '系统消息' : (msg.sender === 'me' ? '我的消息' : messageSenderName(msg) + ' 的消息');
        msgQuote.hidden = isSys;
        msgCopy.hidden = !(msg.type === 'text' || msg.type === 'code');
        msgAiSee.hidden = !(Array.isArray(msg.aiRequest) && msg.aiRequest.length);
        msgSticker.hidden = msg.type !== 'image';
        msgPeek.hidden = !(msg.sender === 'char' && msg.charId);
        msgDelete.hidden = false;
        msgMenuMask.classList.add('show'); msgMenuMask.setAttribute('aria-hidden', 'false');
        msgMenuClose.focus({ preventScroll: true });
      }
      function closeMessageMenu() { closeSheet(msgMenuMask); messageMenuId = null; }
      msgMenuMask.addEventListener('click', (e) => { if (e.target === msgMenuMask) closeMessageMenu(); });
      msgMenuClose.addEventListener('click', closeMessageMenu);
      msgMenuCancel.addEventListener('click', closeMessageMenu);
      msgQuote.addEventListener('click', () => {
        const msg = currentMessages.find(m => m.id === messageMenuId); if (!msg) return;
        closeMessageMenu(); setQuote(msg); input.focus({ preventScroll: true });
      });
      msgCopy.addEventListener('click', async () => {
        const msg = currentMessages.find(m => m.id === messageMenuId); if (!msg) return;
        const ok = await copyText(msg.text || '');
        closeMessageMenu(); showToast(ok ? '文字已复制' : '复制失败，请再试一次');
      });
      msgAiSee.addEventListener('click', () => {
        const msg = currentMessages.find(m => m.id === messageMenuId); if (!msg) return;
        closeMessageMenu(); openActualAiPreview(msg);
      });
      msgSticker.addEventListener('click', async () => {
        const msg = currentMessages.find(m => m.id === messageMenuId); if (!msg || !msg.image) return;
        closeMessageMenu();
        try {
          const all = await dbGetAll('stickers');
          if (all.some(s => s.src === msg.image)) { showToast('这张图已经在表情包里了'); return; }
          await dbPut('stickers', { id: newId('sticker'), src: msg.image, name: '聊天图片', source: 'user', createdAt: Date.now() });
          showToast('已存进表情包');
        } catch (err) { console.error(err); showToast('表情没有存下'); }
      });
      msgPeek.addEventListener('click', () => {
        const msg = currentMessages.find(m => m.id === messageMenuId); if (!msg) return;
        closeMessageMenu(); if (msg.charId) peek(msg.charId);
      });
      msgDelete.addEventListener('click', async () => {
        const msg = currentMessages.find(m => m.id === messageMenuId); if (!msg) return;
        closeMessageMenu();
        if (!window.confirm('删除这条消息？')) return;
        try {
          await dbDelete('messages', msg.id);
          currentMessages = currentMessages.filter(m => m.id !== msg.id);
          const last = currentMessages[currentMessages.length - 1];
          currentConv.updatedAt = last ? last.createdAt : currentConv.createdAt;
          currentConv.lastPreview = last ? previewOf(last) : '';
          currentConv.lastSender = last ? (last.sender === 'me' ? 'me' : (last.sender === 'char' ? (last.charId || 'char') : (last.sender === 'ai' ? 'ai' : 'system'))) : '';
          await dbPut('conversations', currentConv);
          renderMessages(); showToast('消息已删除');
        } catch (err) { console.error(err); showToast('删除失败，再试一次'); }
      });

      /* sticker panel */
      async function renderStickerPanel() {
        stickerGrid.textContent = '';
        try { stickers = await dbGetAll('stickers'); } catch (_) { stickers = []; }
        stickers.sort((a, b) => (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0));
        if (!stickers.length) return;
        stickers.forEach(st => {
          const b = document.createElement('button'); b.type = 'button'; b.title = '发送表情'; b.setAttribute('aria-label', '发送表情包');
          const img = document.createElement('img'); img.src = st.src; img.alt = '';
          b.append(img); b.addEventListener('click', () => sendSticker(st));
          stickerGrid.append(b);
        });
      }
      async function toggleStickerPanel(force) {
        const willOpen = force === true ? true : stickerPanel.hidden;
        if (!willOpen) { stickerPanel.hidden = true; stickerBtn.classList.remove('is-on'); return; }
        plusMenu.hidden = true; plusBtn.classList.remove('is-on');
        stickerPanel.hidden = false; stickerBtn.classList.add('is-on');
        await renderStickerPanel();
      }

      /* composer events */
      meProfileBtn.addEventListener('click', () => navigate('moments'));
      roomBack.addEventListener('click', () => goBack('chat'));
      roomMenu.addEventListener('click', () => openSettings());
      lineMemoryNowBtn.addEventListener('click', async () => {
        const conv = currentConv; if (!conv || !conv.linkedStoryId || lineMemorySwitchBusy) return;
        if (!window.AIMEStoryBridge || !window.AIMEStoryBridge.summarizeLineNow) return;
        lineMemoryNowBtn.disabled = true; lineMemoryBar.classList.add('is-busy'); lineMemoryStatus.textContent = '正在整理记忆…'; lineMemoryNowBtn.textContent = '正在整理…';
        const result = await window.AIMEStoryBridge.summarizeLineNow(conv.linkedStoryId);
        if (!active || !currentConv || currentConv.id !== conv.id) return;
        await refreshChatMemoryBar();
        if (result.status === 'error' || result.status === 'missing') { lineMemoryStatus.textContent = '整理失败，再点一次'; lineMemoryNowBtn.textContent = '整理失败，再点'; lineMemoryNowBtn.disabled = false; }
      });
      roomModeSwitch.addEventListener('click', async e => {
        const btn = e.target.closest('[data-mode]'); if (!btn || btn.dataset.mode !== 'story') return;
        if (!currentConv || !currentConv.linkedStoryId || lineMemorySwitchBusy) return;
        if (aiBusy) { showToast('等这条回复写完再切换，记忆会更完整'); return; }
        const convId = currentConv.id, storyId = currentConv.linkedStoryId;
        lineMemorySwitchBusy = true; btn.disabled = true;
        lineMemoryStatus.textContent = '正在整理记忆…'; lineMemoryNowBtn.textContent = '正在整理…'; lineMemoryNowBtn.disabled = true; lineMemoryBar.classList.add('is-busy');
        try {
          if (window.AIMEStoryBridge && window.AIMEStoryBridge.prepareMemoryForSwitch) await window.AIMEStoryBridge.prepareMemoryForSwitch(storyId);
        } catch (err) { console.error('AIME chat memory before switch failed', err); }
        finally { lineMemorySwitchBusy = false; btn.disabled = false; }
        if (active && currentConv && currentConv.id === convId) navigate('story/' + storyId);
      });
      chatKindSwitch.addEventListener('click', e => {
        const btn = e.target.closest('[data-chat-kind]'); if (!btn) return;
        listKind = btn.dataset.chatKind === 'group' ? 'group' : 'dm';
        chatKindSwitch.dataset.mode = listKind;
        $$('[data-chat-kind]', chatKindSwitch).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.chatKind === listKind)));
        renderConversationList();
      });
      $('#chatStoriesOpen').addEventListener('click', () => navigate('story'));
      input.addEventListener('input', () => { autoGrowInput(); updateSendBtn(); });
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); sendTextMessage(); }
      });
      sendBtn.addEventListener('click', sendTextMessage);
      senderSelect.addEventListener('change', () => {
        if (replyMode !== 'manual') return;
        currentSender = senderSelect.value;
        updateComposerText();
        input.focus({ preventScroll: true });
      });
      quoteCancel.addEventListener('click', clearQuote);
      codeOff.addEventListener('click', () => { setCodeMode(false); input.focus({ preventScroll: true }); });
      stickerBtn.addEventListener('click', (e) => { e.stopPropagation(); toggleStickerPanel(); });
      stickerClose.addEventListener('click', () => { stickerPanel.hidden = true; stickerBtn.classList.remove('is-on'); });
      function composerPeekTarget() {
        if (!currentConv) return '';
        if (currentConv.charIds.includes(currentSender)) return currentSender;
        return currentConv.charIds.find(id => charById(id)) || '';
      }
      plusBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const willOpen = plusMenu.hidden;
        stickerPanel.hidden = true; stickerBtn.classList.remove('is-on');
        plusMenu.hidden = !willOpen; plusBtn.classList.toggle('is-on', willOpen);
        if (willOpen) {
          const target = composerPeekTarget();
          pickPeekBtn.hidden = !target;
          pickPeekBtn.dataset.target = target || '';
        }
      });
      pickImageBtn.addEventListener('click', () => { plusMenu.hidden = true; plusBtn.classList.remove('is-on'); imageInput.click(); });
      pickPeekBtn.addEventListener('click', () => {
        plusMenu.hidden = true; plusBtn.classList.remove('is-on');
        const target = pickPeekBtn.dataset.target || composerPeekTarget();
        if (target) peek(target);
      });
      imageInput.addEventListener('change', async (e) => {
        const files = [...(e.target.files || [])]; e.target.value = '';
        if (!files.length) return;
        if (files.length > 4) showToast('一次最多发 4 张图片');
        for (const f of files.slice(0, 4)) await sendImageFile(f);
      });
      stickerAddBtn.addEventListener('click', () => stickerInput.click());
      stickerInput.addEventListener('change', async (e) => {
        const files = [...(e.target.files || [])]; e.target.value = '';
        if (!files.length) return;
        let count = 0;
        for (const f of files.slice(0, 20)) {
          try {
            const src = await compressImage(f, { maxSide: 320, quality: .86, preserveAlpha: true });
            await dbPut('stickers', { id: newId('sticker'), src, name: (f.name || '表情').slice(0, 16), source: 'user', createdAt: Date.now() });
            count++;
          } catch (err) { showToast(imageError(err)); }
        }
        await renderStickerPanel();
        if (count) showToast(`已存好 ${count} 个表情`);
      });
      document.addEventListener('click', (e) => {
        if (!active || mode !== 'room') return;
        if (plusMenu.hidden && stickerPanel.hidden) return;
        if (composer.contains(e.target)) return;
        closePanels();
      });
      document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' || !active) return;
        if (aiSeeMask.classList.contains('show')) { closeAiPreview(); return; }
        if (aiSettingFullMask.classList.contains('show')) { closeAiSettingEditor(); return; }
        if (bubbleCssMask.classList.contains('show')) { closeBubbleCssEditor(); return; }
        if (sheets.some(s => s.classList.contains('show')) || msgMenuMask.classList.contains('show')) { hideAllSheets(); closeMessageMenu(); return; }
        if (currentConv) closePanels();
      });
      /* new chat sheet */
      function roleChoice(role, selected, onToggle, multi = false) {
        const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'chat-choice';
        btn.setAttribute('aria-pressed', selected ? 'true' : 'false');
        const av = document.createElement('span'); av.className = 'chat-choice-avatar'; av.setAttribute('aria-hidden', 'true');
        paintAvatar(av, role.name, role.avatar, role.id);
        const nm = document.createElement('span'); nm.className = 'chat-choice-name'; nm.textContent = role.name;
        const tick = document.createElement('span'); tick.className = 'chat-choice-tick'; tick.textContent = '✓';
        btn.append(av, nm, tick); btn.addEventListener('click', () => onToggle(role));
        return btn;
      }
      function choiceEmpty(text) { const e = document.createElement('div'); e.className = 'chat-choice-empty'; e.textContent = text; return e; }
      function renderNewChatChoices() {
        newDmList.textContent = ''; newGroupList.textContent = '';
        if (!characters.length) {
          newDmList.append(choiceEmpty('还没有角色。点下面「新建角色」，建好后就能开始单聊。'));
          newGroupList.append(choiceEmpty('还没有角色。先新建角色，再来建群。'));
          return;
        }
        characters.forEach(role => {
          newDmList.append(roleChoice(role, newDmSelected === role.id, (r) => {
            newDmSelected = r.id; renderNewChatChoices();
          }));
          newGroupList.append(roleChoice(role, newGroupSelected.has(role.id), (r) => {
            if (newGroupSelected.has(r.id)) newGroupSelected.delete(r.id); else newGroupSelected.add(r.id);
            renderNewChatChoices();
          }, true));
        });
      }
      function setNewChatType(type) {
        newChatType = type === 'group' ? 'group' : 'dm';
        newDmPane.hidden = newChatType !== 'dm';
        newGroupPane.hidden = newChatType !== 'group';
        newTypeDm.setAttribute('aria-pressed', newChatType === 'dm' ? 'true' : 'false');
        newTypeGroup.setAttribute('aria-pressed', newChatType === 'group' ? 'true' : 'false');
        newSubmit.textContent = newChatType === 'dm' ? '开始聊天' : '创建群聊';
      }
      function openNewChat() {
        refreshSharedPeople();
        newChatType = 'dm'; newDmSelected = ''; newGroupSelected = new Set();
        newGroupTitle.value = '';
        setNewChatType('dm'); renderNewChatChoices();
        openSheet(newMask);
        newClose.focus({ preventScroll: true });
      }
      function closeNewChat() { closeSheet(newMask); }
      newTypeDm.addEventListener('click', () => setNewChatType('dm'));
      newTypeGroup.addEventListener('click', () => setNewChatType('group'));
      newClose.addEventListener('click', closeNewChat);
      newCancel.addEventListener('click', closeNewChat);
      newMask.addEventListener('click', (e) => { if (e.target === newMask) closeNewChat(); });
      newBtn.addEventListener('click', openNewChat);
      emptyNewBtn.addEventListener('click', openNewChat);
      newDmNew.addEventListener('click', () => openRoleEditor(null, (role) => { newDmSelected = role.id; renderNewChatChoices(); }));
      newGroupNew.addEventListener('click', () => openRoleEditor(null, (role) => { newGroupSelected.add(role.id); renderNewChatChoices(); }));
      newForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (newChatType === 'dm') {
          const role = charById(newDmSelected);
          if (!role) { showToast('先选一个角色'); return; }
          const existing = conversations.find(c => c.kind === 'dm' && c.charIds.length === 1 && c.charIds[0] === role.id);
          if (existing) { closeNewChat(); navigate('chat/' + existing.id); return; }
          const now = Date.now();
          const conv = normalizeConversation({ id: newId('conv'), kind: 'dm', charIds: [role.id], createdAt: now, updatedAt: now, appearance: { ...DEFAULT_APPEARANCE } });
          try { await dbPut('conversations', conv); } catch (err) { console.error(err); showToast('聊天没有建成，再试一次'); return; }
          closeNewChat(); navigate('chat/' + conv.id); return;
        }
        const ids = [...newGroupSelected].filter(id => charById(id));
        if (ids.length < 2) { showToast('群聊至少要选 2 个角色'); return; }
        const now = Date.now();
        const conv = normalizeConversation({ id: newId('conv'), kind: 'group', title: newGroupTitle.value.trim() || '群聊', charIds: ids, createdAt: now, updatedAt: now, appearance: { ...DEFAULT_APPEARANCE } });
        try { await dbPut('conversations', conv); } catch (err) { console.error(err); showToast('群聊没有建成，再试一次'); return; }
        closeNewChat(); navigate('chat/' + conv.id);
      });

      /* character library + role editor */
      function renderRoleLibrary() {
        rolesList.textContent = '';
        if (!characters.length) { rolesList.append(choiceEmpty('还没有角色。点下面「新建角色」开始。')); return; }
        characters.forEach(role => {
          const row = document.createElement('div'); row.className = 'chat-role-row';
          const av = document.createElement('div'); av.className = 'chat-role-avatar'; av.setAttribute('aria-hidden', 'true');
          paintAvatar(av, role.name, role.avatar, role.id);
          const nm = document.createElement('div'); nm.className = 'chat-role-name'; nm.textContent = role.name;
          const edit = document.createElement('button'); edit.type = 'button'; edit.className = 'chat-role-edit-btn'; edit.textContent = '编辑';
          edit.addEventListener('click', () => openRoleEditor(role.id, null));
          row.append(av, nm, edit); rolesList.append(row);
        });
      }
      function openRoleLibrary() { refreshSharedPeople(); renderRoleLibrary(); openSheet(rolesMask); rolesClose.focus({ preventScroll: true }); }
      roleLibraryBtn.addEventListener('click', openRoleLibrary);
      rolesClose.addEventListener('click', () => closeSheet(rolesMask));
      rolesMask.addEventListener('click', (e) => { if (e.target === rolesMask) closeSheet(rolesMask); });
      rolesNewBtn.addEventListener('click', () => openRoleEditor(null, null));

      function renderRoleDraft() {
        paintAvatar(roleAvatarPreview, roleNameInput.value.trim() || '＋', roleDraftAvatar, roleEditingId || 'new-role');
        if (roleCoverPreview) { roleCoverPreview.style.backgroundImage = roleDraftCover ? `url("${roleDraftCover}")` : ''; roleCoverPreview.classList.toggle('has-image', !!roleDraftCover); }
        if (roleCoverClear) roleCoverClear.hidden = !roleDraftCover;
      }
      function openRoleEditor(roleId = null, onSaved = null, showCover = false) {
        refreshSharedPeople();
        if (roleMask && roleMask.parentElement !== document.body) document.body.appendChild(roleMask);
        const role = roleId ? charById(roleId) : null;
        roleEditingId = role ? role.id : null;
        roleDraftAvatar = role ? role.avatar : '';
        roleEditCoverEnabled = !!showCover && !!roleId && !!characterMoment;
        roleDraftCover = roleEditCoverEnabled ? (characterMoment.cover || '') : '';
        if (roleCoverRow) roleCoverRow.hidden = !roleEditCoverEnabled;
        if (roleCoverInput) roleCoverInput.value = '';
        roleOnSaved = onSaved;
        roleTitle.textContent = role ? '编辑角色' : '新建角色';
        roleNameInput.value = role ? role.name : '';
        renderRoleDraft();
        roleMask.classList.add('show'); roleMask.setAttribute('aria-hidden', 'false');
        setTimeout(() => roleNameInput.focus({ preventScroll: true }), 110);
      }
      function closeRoleEditor() {
        roleMask.classList.remove('show'); roleMask.setAttribute('aria-hidden', 'true');
        roleEditingId = null; roleDraftAvatar = ''; roleDraftCover = ''; roleEditCoverEnabled = false; roleOnSaved = null;
      }
      roleNameInput.addEventListener('input', renderRoleDraft);
      roleAvatarInput.addEventListener('change', async (e) => {
        const f = e.target.files && e.target.files[0]; e.target.value = '';
        if (!f) return;
        try { roleDraftAvatar = await compressImage(f, { maxSide: 256, square: true, quality: .86, preserveAlpha: true }); renderRoleDraft(); }
        catch (err) { showToast(imageError(err)); }
      });
      roleAvatarClear.addEventListener('click', () => { roleDraftAvatar = ''; renderRoleDraft(); });
      if (roleCoverInput) roleCoverInput.addEventListener('change', async e => {
        const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f || !roleEditCoverEnabled) return;
        try { roleDraftCover = await compressImage(f, { maxSide: 1100, quality: .76 }); renderRoleDraft(); }
        catch (err) { showToast(imageError(err)); }
      });
      if (roleCoverClear) roleCoverClear.addEventListener('click', () => { roleDraftCover = ''; renderRoleDraft(); });
      roleClose.addEventListener('click', closeRoleEditor);
      roleCancel.addEventListener('click', closeRoleEditor);
      roleMask.addEventListener('click', (e) => { if (e.target === roleMask) closeRoleEditor(); });
      roleForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = roleNameInput.value.trim();
        if (!name) { showToast('先给角色起个名字'); roleNameInput.focus(); return; }
        const duplicate = characters.find(c => c.name === name && c.id !== roleEditingId);
        if (duplicate) { showToast('已经有同名角色了，换个名字或直接选它'); roleNameInput.focus(); return; }
        const wasNew = !roleEditingId;
        let role;
        if (roleEditingId) {
          role = charById(roleEditingId);
          if (!role) { showToast('找不到这个角色'); closeRoleEditor(); return; }
          const old = { ...role };
          role.name = name; role.avatar = roleDraftAvatar;
          if (!writeCharacters()) { Object.assign(role, old); showToast('角色没存下，再试一次'); return; }
        } else {
          role = { id: newId('char'), name, avatar: roleDraftAvatar, createdAt: Date.now() };
          characters.push(role);
          if (!writeCharacters()) { characters.pop(); showToast('角色没存下，再试一次'); return; }
        }
        const applyCover = roleEditCoverEnabled && characterId === role.id && characterMoment;
        const nextCover = roleDraftCover;
        if (applyCover) { characterMoment.cover = nextCover || ''; saveCharacterMoment(); paintCharacterCover(); }
        const cb = roleOnSaved;
        closeRoleEditor();
        showToast(wasNew ? '角色已存进角色库' : '角色资料已更新');
        refreshSharedPeople();
        afterCharacterChange();
        if (cb) cb(role);
      });
      function afterCharacterChange() {
        if (newMask.classList.contains('show')) { refreshSharedPeople(); renderNewChatChoices(); }
        if (rolesMask.classList.contains('show')) { refreshSharedPeople(); renderRoleLibrary(); }
        if (currentConv) {
          renderRoomHeader(); renderMessages(); renderSenderOptions();
          if (settingsMask.classList.contains('show')) refreshSettingsRoleCard();
        }
        if (mode === 'character' && characterId) renderCharacterPage();
        if (mode === 'list') renderConversationList();
      }

      /* settings */
      function refreshSettingsRoleCard() {
        if (!currentConv || !currentConv.charIds.length) return;
        const c = charById(currentConv.charIds[0]);
        if (!c) { settingsRoleName.textContent = '角色已不在角色库'; paintAvatar(settingsRoleAvatar, '角', '', 'missing'); return; }
        paintAvatar(settingsRoleAvatar, c.name, c.avatar, c.id);
        settingsRoleName.textContent = c.name;
      }
      function paintSettingsBgPreview() {
        settingsBgPreview.style.backgroundImage = settingsDraft && settingsDraft.bg ? `url("${settingsDraft.bg}")` : '';
      }
      function paintSettingsGroupPreview() {
        paintConversationAvatar(settingsGroupAvatarPreview, { kind: 'group', avatar: settingsDraft ? settingsDraft.groupAvatar : '', charIds: currentConv ? currentConv.charIds : [] });
      }
      function updateAiSettingCounts() {
        const n = [...String(settingsDraft ? settingsDraft.aiSetting : '')].length;
        aiSettingCount.textContent = n + ' 字';
        aiSettingFullCount.textContent = n + ' 字';
      }
      function syncPreviewColors() {
        if (!settingsDraft) return;
        [settingsMask, bubbleCssMask].forEach(root => {
          root.style.setProperty('--preview-bubble-me', settingsDraft.meColor);
          root.style.setProperty('--preview-bubble-other', settingsDraft.otherColor);
          root.style.setProperty('--preview-bubble-me-text', contrastColor(settingsDraft.meColor));
          root.style.setProperty('--preview-bubble-other-text', contrastColor(settingsDraft.otherColor));
        });
      }
      function syncSettingsUi() {
        if (!settingsDraft) return;
        const api = settingsDraft.replyMode === 'api';
        modeManualBtn.setAttribute('aria-pressed', String(!api));
        modeApiBtn.setAttribute('aria-pressed', String(api));
        chatApiSettings.hidden = !api;
        aiSettingInput.value = settingsDraft.aiSetting;
        aiSettingFullText.value = settingsDraft.aiSetting;
        aiIncludeHistory.checked = settingsDraft.aiIncludeHistory !== false;
        const contextRole = autoAiRole();
        aiUseRoleRow.hidden = !contextRole;
        aiUseRole.checked = settingsDraft.aiUseRole !== false;
        aiUseRole.disabled = aiBusy || !contextRole;
        updateAiSettingCounts();
        settingsBubbleLayoutLong.setAttribute('aria-pressed', String(settingsDraft.bubbleLayout !== 'split'));
        settingsBubbleLayoutSplit.setAttribute('aria-pressed', String(settingsDraft.bubbleLayout === 'split'));
        settingsBubbleStyles.forEach(button => button.setAttribute('aria-pressed', String(settingsDraft.bubbleStyle === button.dataset.bubbleStyle)));
        const isCustom = settingsDraft.bubbleStyle === 'custom';
        bubbleCssOpen.classList.toggle('is-active', isCustom);
        bubbleCssOpen.textContent = isCustom && settingsDraft.bubbleCssName.trim() ? '编辑自定义 CSS · ' + settingsDraft.bubbleCssName.trim() : (isCustom ? '编辑自定义 CSS' : '＋ 导入气泡 CSS');
        syncPreviewColors();
      }
      function openSettings() {
        if (!currentConv) return;
        const a = currentConv.appearance;
        refreshSharedPeople();
        settingsDraft = {
          groupTitle: currentConv.title || '', subtitle: currentConv.subtitle || '', groupAvatar: currentConv.avatar || '',
          replyMode: replyMode === 'api' ? 'api' : 'manual', aiSetting: currentConv.aiSetting || '', aiIncludeHistory: currentConv.aiIncludeHistory !== false, aiUseRole: currentConv.aiUseRole !== false,
          bg: a.bg || '', bgOpacity: a.bgOpacity ?? 100, meColor: a.meColor || DEFAULT_APPEARANCE.meColor, otherColor: a.otherColor || DEFAULT_APPEARANCE.otherColor,
          bubbleStyle: a.bubbleStyle || 'round', bubbleLayout: a.bubbleLayout === 'split' ? 'split' : 'long', bubbleCss: a.bubbleCss || '', bubbleCssName: a.bubbleCssName || '',
        };
        const isGroup = currentConv.kind === 'group';
        settingsRoleSection.hidden = isGroup;
        settingsGroupSection.hidden = !isGroup;
        const toStory = $('#chatToStoryBtn');
        if (toStory) { toStory.hidden = false; toStory.textContent = currentConv.linkedStoryId ? '进入已绑定剧情 →' : (isGroup ? '新建群像剧情并绑定 →' : '新建剧情并绑定 →'); }
        const studioOpen = $('#chatStudioOpen');
        if (studioOpen) studioOpen.hidden = !currentConv.linkedStoryId;
        settingsTitleLabel.textContent = isGroup ? '群名' : '备注角色名';
        settingsGroupTitle.placeholder = isGroup ? '给群聊起个名字' : '留空就显示角色名';
        settingsGroupTitle.value = settingsDraft.groupTitle;
        settingsSubtitle.value = settingsDraft.subtitle;
        if (isGroup) paintSettingsGroupPreview(); else refreshSettingsRoleCard();
        settingsBgOpacity.value = String(Math.max(0, Math.min(100, Number(settingsDraft.bgOpacity) || 0)));
        settingsBgOpacityOut.textContent = settingsBgOpacity.value + '%';
        settingsMeColor.value = /^#[0-9a-f]{6}$/i.test(settingsDraft.meColor) ? settingsDraft.meColor : DEFAULT_APPEARANCE.meColor;
        settingsOtherColor.value = /^#[0-9a-f]{6}$/i.test(settingsDraft.otherColor) ? settingsDraft.otherColor : DEFAULT_APPEARANCE.otherColor;
        paintSettingsBgPreview(); syncSettingsUi();
        openSheet(settingsMask); settingsClose.focus({ preventScroll: true });
      }
      function closeSettings() {
        closeAiSettingEditor(); closeBubbleCssEditor(); closeAiPreview(); closeSheet(settingsMask); settingsDraft = null;
      }
      function openAiSettingEditor() {
        if (!settingsDraft) return;
        aiSettingFullText.value = settingsDraft.aiSetting;
        updateAiSettingCounts();
        aiSettingFullMask.classList.add('show'); aiSettingFullMask.setAttribute('aria-hidden', 'false');
        setTimeout(() => aiSettingFullText.focus({ preventScroll: true }), 80);
      }
      function closeAiSettingEditor() {
        aiSettingFullMask.classList.remove('show'); aiSettingFullMask.setAttribute('aria-hidden', 'true');
      }
      function openBubbleCssEditor() {
        if (!settingsDraft) return;
        bubbleCssName.value = settingsDraft.bubbleCssName || '';
        bubbleCssCode.value = settingsDraft.bubbleCss || '';
        updateBubbleCssPreview();
        bubbleCssMask.classList.add('show'); bubbleCssMask.setAttribute('aria-hidden', 'false');
      }
      function closeBubbleCssEditor() {
        bubbleCssMask.classList.remove('show'); bubbleCssMask.setAttribute('aria-hidden', 'true');
        const previewStyle = document.getElementById('chatBubbleCssPreviewStyle');
        if (previewStyle) previewStyle.textContent = '';
      }
      function updateBubbleCssPreview() {
        let previewStyle = document.getElementById('chatBubbleCssPreviewStyle');
        if (!previewStyle) { previewStyle = document.createElement('style'); previewStyle.id = 'chatBubbleCssPreviewStyle'; document.head.append(previewStyle); }
        const checked = sanitizeBubbleCss(bubbleCssCode.value);
        previewStyle.textContent = checked.ok && checked.css ? scopeBubbleCss(checked.css, '#chatBubbleCssPreview') : '';
      }
      async function importAiSettingFile(file) {
        if (!file || !settingsDraft) return;
        const name = (file.name || '').toLowerCase();
        try {
          let text = '';
          if (name.endsWith('.docx')) text = await readDocxText(file);
          else if (/\.(txt|md|markdown)$/i.test(name) || (file.type || '').startsWith('text/')) text = await file.text();
          else throw new Error('unsupported');
          text = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
          if (!text) { showToast('这个文件里没有读到文字'); return; }
          if (settingsDraft.aiSetting.trim() && !window.confirm('用这个文件的内容替换现在的设定？')) return;
          settingsDraft.aiSetting = text;
          aiSettingInput.value = text; aiSettingFullText.value = text;
          updateAiSettingCounts();
          showToast('已导入，共 ' + [...text].length + ' 字');
        } catch (err) {
          console.error(err);
          showToast(err && err.message === 'docx-empty' ? 'Word 文件里没有读到文字' : '这个文件读不出来');
        }
      }
      function attachSettingsListeners() {
        settingsClose.addEventListener('click', closeSettings);
        settingsMask.addEventListener('click', (e) => { if (e.target === settingsMask) closeSettings(); });
        modeManualBtn.addEventListener('click', () => { if (settingsDraft) { settingsDraft.replyMode = 'manual'; syncSettingsUi(); } });
        modeApiBtn.addEventListener('click', () => { if (settingsDraft) { settingsDraft.replyMode = 'api'; syncSettingsUi(); } });
        aiIncludeHistory.addEventListener('change', () => { if (settingsDraft) settingsDraft.aiIncludeHistory = aiIncludeHistory.checked; });
        aiUseRole.addEventListener('change', () => { if (settingsDraft) settingsDraft.aiUseRole = aiUseRole.checked; });
        aiSeeOpen.addEventListener('click', openSettingsAiPreview);
        aiSeeBack.addEventListener('click', closeAiPreview);
        aiSeeMask.addEventListener('click', e => { if (e.target === aiSeeMask) closeAiPreview(); });
        aiSettingInput.addEventListener('input', () => {
          if (!settingsDraft) return;
          settingsDraft.aiSetting = aiSettingInput.value;
          aiSettingFullText.value = settingsDraft.aiSetting;
          updateAiSettingCounts();
        });
        aiSettingFullText.addEventListener('input', () => {
          if (!settingsDraft) return;
          settingsDraft.aiSetting = aiSettingFullText.value;
          aiSettingInput.value = settingsDraft.aiSetting;
          updateAiSettingCounts();
        });
        aiSettingExpand.addEventListener('click', openAiSettingEditor);
        aiSettingFullBack.addEventListener('click', closeAiSettingEditor);
        aiSettingFullDone.addEventListener('click', closeAiSettingEditor);
        [aiSettingImport, aiSettingFullImport].forEach(button => button.addEventListener('click', () => aiSettingFile.click()));
        aiSettingFile.addEventListener('change', async e => {
          const file = e.target.files && e.target.files[0]; e.target.value = '';
          await importAiSettingFile(file);
        });
        settingsBubbleLayoutLong.addEventListener('click', () => { if (settingsDraft) { settingsDraft.bubbleLayout = 'long'; syncSettingsUi(); } });
        settingsBubbleLayoutSplit.addEventListener('click', () => { if (settingsDraft) { settingsDraft.bubbleLayout = 'split'; syncSettingsUi(); } });
        settingsBubbleStyles.forEach(button => button.addEventListener('click', () => {
          if (settingsDraft) { settingsDraft.bubbleStyle = button.dataset.bubbleStyle; syncSettingsUi(); }
        }));
        bubbleCssOpen.addEventListener('click', openBubbleCssEditor);
        bubbleCssClose.addEventListener('click', closeBubbleCssEditor);
        bubbleCssCancel.addEventListener('click', closeBubbleCssEditor);
        bubbleCssMask.addEventListener('click', e => { if (e.target === bubbleCssMask) closeBubbleCssEditor(); });
        bubbleCssCode.addEventListener('input', updateBubbleCssPreview);
        bubbleCssForm.addEventListener('submit', e => {
          e.preventDefault();
          if (!settingsDraft) return;
          const checked = sanitizeBubbleCss(bubbleCssCode.value);
          if (!checked.ok) { showToast(checked.error); bubbleCssCode.focus(); return; }
          if (!checked.css) { showToast('先写气泡 CSS'); bubbleCssCode.focus(); return; }
          settingsDraft.bubbleStyle = 'custom';
          settingsDraft.bubbleCss = checked.css;
          settingsDraft.bubbleCssName = bubbleCssName.value.trim().slice(0, 24) || '自定义';
          closeBubbleCssEditor(); syncSettingsUi();
          showToast('气泡 CSS 已应用，保存聊天设置后生效');
        });
        settingsBgInput.addEventListener('change', async (e) => {
          const f = e.target.files && e.target.files[0]; e.target.value = '';
          if (!f || !settingsDraft) return;
          try { settingsDraft.bg = await compressImage(f, { maxSide: 1200, quality: .78 }); paintSettingsBgPreview(); }
          catch (err) { showToast(imageError(err)); }
        });
        settingsBgClear.addEventListener('click', () => { if (settingsDraft) { settingsDraft.bg = ''; paintSettingsBgPreview(); } });
        settingsBgOpacity.addEventListener('input', () => {
          if (!settingsDraft) return;
          settingsDraft.bgOpacity = Number(settingsBgOpacity.value);
          settingsBgOpacityOut.textContent = settingsBgOpacity.value + '%';
        });
        settingsMeColor.addEventListener('input', () => { if (settingsDraft) { settingsDraft.meColor = settingsMeColor.value; syncPreviewColors(); } });
        settingsOtherColor.addEventListener('input', () => { if (settingsDraft) { settingsDraft.otherColor = settingsOtherColor.value; syncPreviewColors(); } });
        settingsGroupAvatarInput.addEventListener('change', async (e) => {
          const f = e.target.files && e.target.files[0]; e.target.value = '';
          if (!f || !settingsDraft) return;
          try { settingsDraft.groupAvatar = await compressImage(f, { maxSide: 256, square: true, quality: .85, preserveAlpha: true }); paintSettingsGroupPreview(); }
          catch (err) { showToast(imageError(err)); }
        });
        settingsGroupAvatarClear.addEventListener('click', () => { if (settingsDraft) { settingsDraft.groupAvatar = ''; paintSettingsGroupPreview(); } });
      settingsEditRole.addEventListener('click', () => { if (currentConv && currentConv.kind === 'dm') openRoleEditor(currentConv.charIds[0], null); });
      $('#chatToStoryBtn').addEventListener('click', () => {
        if (!currentConv) return;
        if (!Array.isArray(currentConv.charIds) || !currentConv.charIds.length) { showToast('这个聊天没有可以绑定的角色'); return; }
        if (currentConv.linkedStoryId) { closeSettings(); navigate('story/' + currentConv.linkedStoryId); return; }
        try { sessionStorage.setItem('aime.story.fromChat', currentConv.id); } catch (_) {}
        closeSettings(); navigate('story');
      });
      $('#chatStudioOpen').addEventListener('click', () => {
        if (!currentConv || !currentConv.linkedStoryId) return;
        try { sessionStorage.setItem('aime.studio.open', JSON.stringify({ kind: 'story', id: currentConv.linkedStoryId })); } catch (_) {}
        closeSettings(); navigate('more');
      });
        settingsForm.addEventListener('submit', async (e) => {
          e.preventDefault();
          if (!settingsDraft || !currentConv) return;
          const before = JSON.parse(JSON.stringify(currentConv));
          if (currentConv.kind === 'group') {
            currentConv.title = settingsGroupTitle.value.trim() || '群聊';
            currentConv.avatar = settingsDraft.groupAvatar || '';
          } else currentConv.title = settingsGroupTitle.value.trim();
          currentConv.subtitle = settingsSubtitle.value.trim();
          currentConv.replyMode = settingsDraft.replyMode === 'api' ? 'api' : 'manual';
          currentConv.aiSetting = settingsDraft.aiSetting;
          currentConv.aiIncludeHistory = settingsDraft.aiIncludeHistory !== false;
          currentConv.aiUseRole = settingsDraft.aiUseRole !== false;
          currentConv.appearance = normalizeChatAppearance({
            bg: settingsDraft.bg || '', bgOpacity: settingsDraft.bgOpacity,
            meColor: settingsDraft.meColor, otherColor: settingsDraft.otherColor,
            shape: settingsDraft.bubbleStyle === 'square' ? 'square' : 'round',
            bubbleStyle: settingsDraft.bubbleStyle, bubbleLayout: settingsDraft.bubbleLayout,
            bubbleCss: settingsDraft.bubbleCss || '', bubbleCssName: settingsDraft.bubbleCssName || '',
          });
          try { await dbPut('conversations', currentConv); }
          catch (err) { console.error(err); currentConv = before; showToast('设置没保存，再试一次'); return; }
          replyMode = currentConv.replyMode;
          aiMode = replyMode === 'api';
          closeSettings();
          await applyRoomAppearance(); renderRoomHeader(); renderMessages(); renderSenderOptions();
          document.title = 'AIME · ' + conversationTitle(currentConv);
          showToast('聊天设置已保存');
        });
        settingsDelete.addEventListener('click', async () => {
          if (!currentConv) return;
          if (!window.confirm('删除这段聊天和里面的全部消息？')) return;
          const convId = currentConv.id;
          try {
            const list = await dbMessagesFor(convId);
            for (const m of list) await dbDelete('messages', m.id);
            await dbDelete('conversations', convId);
          } catch (err) { console.error(err); showToast('删除失败，再试一次'); return; }
          closeSettings(); currentConv = null; navigate('chat', { replace: true }); showToast('聊天已删除');
        });
      }
      attachSettingsListeners();


      /* character Moments: editable per-character feed */
      const characterView = $('#view-character');
      const characterAvatar = $('#characterAvatar');
      const characterName = $('#characterName');
      const characterFeed = $('#characterFeed');
      const characterBack = $('#characterBack');
      const characterCover = $('#characterCover');
      const characterCoverInput = $('#characterCoverInput');
      const characterCoverClear = $('#characterCoverClear');
      const characterBgBtn = $('#characterBgBtn');
      const characterEditProfile = $('#characterEditProfile');
      const characterEmpty = $('#characterEmpty');
      const characterAdd = $('#characterAdd');
      const characterEmptyAdd = $('#characterEmptyAdd');
      const characterCommentsSection = $('#characterCommentsSection');
      const characterComments = $('#characterComments');
      const characterMomentMask = $('#characterMomentMask');
      const characterMomentForm = $('#characterMomentForm');
      const characterMomentTitle = $('#characterMomentTitle');
      const characterMomentText = $('#characterMomentText');
      const characterMomentImages = $('#characterMomentImages');
      const characterMomentImageInput = $('#characterMomentImageInput');
      const characterMomentClose = $('#characterMomentClose');
      const characterMomentCancel = $('#characterMomentCancel');
      const characterMomentSubmit = $('#characterMomentSubmit');
      const characterMomentAi = $('#characterMomentAi');
      const CHARACTER_MOMENTS_KEY = 'aime.characterMoments.v1';
      let characterId = '';
      let characterMoment = null;
      let characterMomentEditingId = null;
      let characterMomentDraftImages = [];

      function normalizeCharacterMomentData(raw) {
        const base = { cover: '', bgColor: '#FFFFFF', bgImage: '', posts: [] };
        if (!raw || typeof raw !== 'object') return base;
        base.cover = typeof raw.cover === 'string' ? raw.cover : '';
        base.bgColor = typeof raw.bgColor === 'string' && /^#[0-9a-f]{6}$/i.test(raw.bgColor) ? raw.bgColor : '#FFFFFF';
        base.bgImage = typeof raw.bgImage === 'string' ? raw.bgImage : '';
        base.posts = (Array.isArray(raw.posts) ? raw.posts : []).filter(p => p && typeof p === 'object').map((post, index) => ({
          id: typeof post.id === 'string' ? post.id : 'mpost_restored_' + index,
          text: typeof post.text === 'string' ? post.text : '',
          images: Array.isArray(post.images) ? post.images.filter(src => typeof src === 'string').slice(0, 4) : [],
          createdAt: Number(post.createdAt) || Date.now(),
          updatedAt: Number(post.updatedAt) || 0,
          comments: Array.isArray(post.comments) ? post.comments.slice(0, 100).filter(cm => cm && typeof cm === 'object' && typeof cm.text === 'string').map((cm, ci) => ({
            id: typeof cm.id === 'string' && cm.id ? cm.id : 'ccm_restored_' + index + '_' + ci,
            charId: typeof cm.charId === 'string' ? cm.charId : '',
            name: typeof cm.name === 'string' ? cm.name : '角色',
            avatar: typeof cm.avatar === 'string' ? cm.avatar : '',
            text: cm.text,
            createdAt: Number(cm.createdAt) || Date.now(),
            byMe: cm.byMe === true,
            replyToId: typeof cm.replyToId === 'string' ? cm.replyToId : '',
            replyToName: typeof cm.replyToName === 'string' ? cm.replyToName : '',
            storyId: typeof cm.storyId === 'string' ? cm.storyId : '',
          })) : [],
        }));
        return base;
      }
      function loadCharacterMoment(id) {
        try {
          const all = JSON.parse(localStorage.getItem(CHARACTER_MOMENTS_KEY) || '{}');
          return normalizeCharacterMomentData(all && typeof all === 'object' ? all[id] : null);
        } catch (_) { return normalizeCharacterMomentData(null); }
      }
      function saveCharacterMoment() {
        if (!characterId || !characterMoment) return false;
        try {
          let all = JSON.parse(localStorage.getItem(CHARACTER_MOMENTS_KEY) || '{}');
          if (!all || typeof all !== 'object' || Array.isArray(all)) all = {};
          all[characterId] = characterMoment;
          localStorage.setItem(CHARACTER_MOMENTS_KEY, JSON.stringify(all));
          return true;
        } catch (_) {
          showToast('朋友圈没能保存，浏览器空间可能不够了');
          return false;
        }
      }
      function characterMomentTime(ts) {
        const d = new Date(ts); if (Number.isNaN(d.getTime())) return '';
        const p = n => String(n).padStart(2, '0');
        return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
      }
      function applyCharacterBackground() {
        if (!characterView || !characterMoment) return;
        characterView.style.backgroundColor = characterMoment.bgColor || '#FFFFFF';
        characterView.style.backgroundImage = characterMoment.bgImage ? `url("${characterMoment.bgImage}")` : 'none';
        characterView.style.backgroundSize = 'cover';
        characterView.style.backgroundPosition = 'center';
        characterView.style.backgroundRepeat = 'no-repeat';
        characterView.classList.toggle('has-bg-image', !!characterMoment.bgImage);
      }
      function paintCharacterCover() {
        if (!characterMoment) return;
        characterCover.style.backgroundImage = characterMoment.cover ? `url("${characterMoment.cover}")` : '';
        characterCover.classList.toggle('has-cover', !!characterMoment.cover);
        if (characterCoverClear) characterCoverClear.hidden = true;
        const coverPick = characterCover.querySelector('.character-cover-pick'); if (coverPick) coverPick.hidden = true;
      }
      function renderCharacterComments() {
        characterComments.textContent = '';
        characterCommentsSection.hidden = true;
        try {
          const raw = JSON.parse(localStorage.getItem('aime.moments.v1') || 'null');
          const comments = [];
          if (raw && Array.isArray(raw.posts)) raw.posts.forEach(post => (post.comments || []).forEach(cm => { if (cm && cm.charId === characterId) comments.push({ post, cm }); }));
          if (!comments.length) return;
          characterCommentsSection.hidden = false;
          comments.reverse().forEach(({ post, cm }) => {
            const item = document.createElement('article'); item.className = 'character-comment-card';
            const quot = document.createElement('p'); quot.className = 'character-post-quote'; quot.textContent = post.text || '（一条图片朋友圈）';
            const txt = document.createElement('p'); txt.className = 'character-comment-text'; txt.textContent = cm.text;
            item.append(quot, txt); characterComments.append(item);
          });
        } catch (_) {}
      }
      function bindMomentLongPressDelete(card, onDelete) {
        let timer = null, startX = 0, startY = 0, lastPrompt = 0;
        const cancelTimer = () => { if (timer) { clearTimeout(timer); timer = null; } };
        const trigger = () => { const now = Date.now(); if (now - lastPrompt < 900) return; lastPrompt = now; cancelTimer(); onDelete(); };
        const isControl = target => !!(target && target.closest && target.closest('button, a, input, textarea, select, label, [role="button"], .moment-actions, .moment-comments, .character-comment-box'));
        card.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button !== 0) return; if (isControl(e.target)) return; cancelTimer(); startX = e.clientX; startY = e.clientY; timer = setTimeout(trigger, 620); });
        card.addEventListener('pointermove', e => { if (timer && (Math.abs(e.clientX - startX) > 10 || Math.abs(e.clientY - startY) > 10)) cancelTimer(); });
        card.addEventListener('pointerup', cancelTimer); card.addEventListener('pointercancel', cancelTimer); card.addEventListener('pointerleave', cancelTimer);
        card.addEventListener('contextmenu', e => { if (isControl(e.target)) return; e.preventDefault(); trigger(); });
      }
      function buildCharacterMomentCard(c, post) {
        const article = document.createElement('article'); article.className = 'moment-card'; article.dataset.id = post.id;
        const head = document.createElement('div'); head.className = 'moment-head';
        const av = document.createElement('div'); av.className = 'moment-avatar';
        paintAvatar(av, c.name, c.avatar, c.id);
        const meta = document.createElement('div'); meta.className = 'moment-meta';
        const nm = document.createElement('div'); nm.className = 'moment-name'; nm.textContent = c.name;
        const tm = document.createElement('div'); tm.className = 'moment-time'; tm.textContent = characterMomentTime(post.createdAt) + (post.updatedAt ? ' · 已编辑' : '');
        meta.append(nm, tm); head.append(av, meta); article.append(head);
        if (post.text.trim()) { const p = document.createElement('p'); p.className = 'moment-text'; p.textContent = post.text.trim(); article.append(p); }
        if (post.images.length) {
          const photos = document.createElement('div'); photos.className = 'moment-photos photos-' + Math.min(4, post.images.length);
          post.images.forEach((src, index) => {
            const cell = document.createElement('div'); cell.className = 'moment-photo';
            const img = document.createElement('img'); img.src = src; img.alt = `角色朋友圈配图 ${index + 1}`; img.loading = 'lazy';
            cell.append(img); photos.append(cell);
          });
          article.append(photos);
        }
        const actions = document.createElement('div'); actions.className = 'moment-actions';
        const edit = document.createElement('button'); edit.type = 'button'; edit.className = 'moment-action'; edit.textContent = '编辑';
        edit.addEventListener('click', () => openCharacterMomentComposer(post.id));
        const del = document.createElement('button'); del.type = 'button'; del.className = 'moment-action character-moment-delete'; del.textContent = '删除';
        del.addEventListener('click', () => {
          if (!characterId || !characterMoment || !window.confirm('删除这条角色朋友圈？')) return;
          characterMoment.posts = characterMoment.posts.filter(item => item.id !== post.id);
          if (saveCharacterMoment()) { renderCharacterPage(); showToast('朋友圈已删除'); }
        });
        const commentBtn = document.createElement('button'); commentBtn.type = 'button'; commentBtn.className = 'moment-action'; commentBtn.textContent = '评论';
        commentBtn.addEventListener('click', () => openCharacterCommentBox(post, null));
        actions.append(edit, del, commentBtn); article.append(actions);
        if (post.comments.length) {
          const comments = document.createElement('div'); comments.className = 'moment-comments';
          post.comments.forEach(cm => {
            const live = cm.charId ? charById(cm.charId) : null; const cname = cm.byMe ? (cm.name || '我') : ((live ? live.name : cm.name) || '角色');
            const row = document.createElement('div'); row.className = 'moment-comment' + (cm.replyToName ? ' is-reply' : '') + (cm.byMe ? ' is-me' : '');
            const line = document.createElement('div'); line.className = 'moment-comment-line';
            const nameEl = document.createElement('span'); nameEl.className = 'moment-comment-name'; nameEl.textContent = (cname + (cm.replyToName ? ' 回复 ' + cm.replyToName : '')) + '：';
            const textEl = document.createElement('span'); textEl.className = 'moment-comment-text'; textEl.textContent = cm.text;
            line.append(nameEl, textEl);
            if (!cm.byMe) { const rb = document.createElement('button'); rb.type = 'button'; rb.className = 'moment-reply-btn'; rb.textContent = '回复'; rb.addEventListener('click', () => openCharacterCommentBox(post, cm)); line.append(rb); }
            row.append(line); comments.append(row);
          });
          article.append(comments);
        }
        bindMomentLongPressDelete(article, () => {
          if (!characterId || !characterMoment || !window.confirm('删除这条角色朋友圈？')) return;
          characterMoment.posts = characterMoment.posts.filter(item => item.id !== post.id);
          if (saveCharacterMoment()) { renderCharacterPage(); showToast('朋友圈已删除'); }
        });
        return article;
      }
      function characterMomentMe() { try { const d = JSON.parse(localStorage.getItem('aime.moments.v1') || 'null'); const p = d && d.profile ? d.profile : {}; return { name: typeof p.name === 'string' && p.name.trim() ? p.name.trim() : '我', avatar: typeof p.avatar === 'string' ? p.avatar : '' }; } catch (_) { return { name: '我', avatar: '' }; } }
      function closeCharacterCommentBoxes() { characterFeed.querySelectorAll('.character-comment-box').forEach(el => el.remove()); }
      function openCharacterCommentBox(post, target) {
        const article = [...characterFeed.querySelectorAll('.moment-card')].find(el => el.dataset.id === post.id); if (!article) return;
        closeCharacterCommentBoxes();
        const form = document.createElement('form'); form.className = 'character-comment-box';
        if (target) { const hint = document.createElement('div'); hint.className = 'character-comment-replying'; hint.textContent = '回复 ' + (target.name || '角色'); form.append(hint); }
        const ta = document.createElement('textarea'); ta.rows = 2; ta.maxLength = 1000; ta.placeholder = target ? ('回复 ' + (target.name || '角色') + '…') : '写评论…';
        const bar = document.createElement('div'); bar.className = 'character-comment-box-actions';
        const cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'letter-secondary'; cancel.textContent = '取消'; cancel.addEventListener('click', () => form.remove());
        const send = document.createElement('button'); send.type = 'submit'; send.className = 'letter-primary'; send.textContent = target ? '发送回复' : '发送评论';
        bar.append(cancel, send); form.append(ta, bar); article.append(form); setTimeout(() => ta.focus(), 60);
        form.addEventListener('submit', ev => {
          ev.preventDefault(); const text = ta.value.trim(); if (!text) { showToast('写点内容再发送'); ta.focus(); return; }
          const me = characterMomentMe(); const cm = { id: newId('cm'), charId: '', name: me.name, avatar: me.avatar, text, createdAt: Date.now(), byMe: true, ...(target ? { replyToId: target.id, replyToName: target.name || '角色' } : {}) };
          post.comments.push(cm); if (!saveCharacterMoment()) { post.comments.pop(); return; }
          renderCharacterPage(); if (target || characterId) generateCharacterCommentFollowUp(post, cm, target).catch(err => console.error('AIME character comment followup failed', err));
        });
      }
      async function generateCharacterCommentFollowUp(post, userComment, target) {
        if (!window.AIMEAI || !window.AIMEAI.isConfigured()) return;
        const targetRoleId = (target && target.charId) || characterId || '';
        let raw = null; try { raw = JSON.parse(localStorage.getItem('aime.characters.v1') || '[]').find(r => r && r.id === targetRoleId); } catch (_) {}
        const role = charById(targetRoleId) || (raw ? { id: raw.id, name: raw.name, avatar: raw.avatar || '' } : null); if (!role) return;
        const selectedStoryId = (target && target.storyId) || ''; let memory = ''; let memoryStoryId = '';
        try {
          const stories = await new Promise(resolve => { const req = indexedDB.open('aime-story'); req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains('stories')) req.result.createObjectStore('stories', { keyPath: 'id' }); }; req.onsuccess = () => { const db = req.result; if (!db.objectStoreNames.contains('stories')) { db.close(); resolve([]); return; } const tx = db.transaction('stories', 'readonly'); const q = tx.objectStore('stories').getAll(); tx.oncomplete = () => { db.close(); resolve(q.result || []); }; tx.onerror = () => { db.close(); resolve([]); }; }; req.onerror = () => resolve([]); });
          const line = selectedStoryId ? stories.find(st => st && st.id === selectedStoryId) : null;
          if (line) { memoryStoryId = line.id; const m = line.memory || {}; if (line.title) memory += '\n当前线路：' + line.title; if (m.summary) memory += '\n前情摘要：' + m.summary; if (m.about) memory += '\n关于用户：' + m.about; if (m.current) memory += '\n当前状态：' + m.current; if (m.past) memory += '\n过去背景：' + m.past; if (Array.isArray(m.items) && m.items.length) memory += '\n长期记忆：' + m.items.slice(-12).map(i => i.text).join('；'); const recent = (line.messages || []).slice(-3).map(m => (m.role === 'assistant' ? role.name : '用户') + '：' + m.text).join('\n'); if (recent) memory += '\n最近剧情：\n' + recent.slice(0, 1200); }
        } catch (_) {}
        const thread = post.comments.slice(-10).map(cm => (cm.byMe ? (cm.name || '用户') : cm.name || '角色') + (cm.replyToName ? ' 回复 ' + cm.replyToName : '') + '：' + cm.text).join('\n');
        const system = '你是「' + role.name + '」。你正在自己的朋友圈评论区回复用户。请严格按照角色身份、性格、原设定和这条线路的实时记忆说话。只看你能知道的信息，不写旁白、动作、括号或场景描写。回复要短，一到两句，直接写评论正文。\n' + [raw && raw.identity ? '身份：' + raw.identity : '', raw && raw.personality ? '性格：' + raw.personality : '', raw && raw.original ? '原设定：' + String(raw.original).slice(0, 1800) : ''].filter(Boolean).join('\n') + memory + '\n\n【朋友圈正文】\n' + (post.text.trim() || '（只有图片，没有配文字）') + '\n\n【评论区】\n' + thread;
        const reply = (await window.AIMEAI.requestReply({ messages: [{ role: 'system', content: system }, { role: 'user', content: '请回复我。' }], scene: 'moments', temperature: 0.84, maxTokens: 300 })).trim(); if (!reply) return;
        const latest = characterMoment.posts.find(p => p.id === post.id); if (!latest || !latest.comments.some(cm => cm.id === userComment.id)) return;
        latest.comments.push({ id: newId('cm'), charId: role.id, name: role.name, avatar: role.avatar || '', text: reply, createdAt: Date.now(), replyToId: userComment.id, replyToName: userComment.name || '我', storyId: selectedStoryId });
        saveCharacterMoment(); renderCharacterPage();
        if (memoryStoryId && window.AIMEInbox && window.AIMEInbox.appendLineMemory) { const clip = t => String(t || '').replace(/\s+/g, ' ').trim().slice(0, 180); window.AIMEInbox.appendLineMemory(memoryStoryId, '【朋友圈评论】在' + role.name + '的朋友圈「' + clip(post.text || '（图片动态）') + '」下，' + (userComment.name || '用户') + '说：「' + clip(userComment.text) + '」；' + role.name + '回复：「' + clip(reply) + '」', { category: 'event' }).catch(err => console.error('AIME character comment memory failed', err)); }
      }
      async function recordCharacterMomentMemory(role, post) {
        if (!role || !window.AIMEInbox || !window.AIMEInbox.appendLineMemory) return;
        try { const stories = await new Promise(resolve => { const req = indexedDB.open('aime-story'); req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains('stories')) req.result.createObjectStore('stories', { keyPath: 'id' }); }; req.onsuccess = () => { const db = req.result; if (!db.objectStoreNames.contains('stories')) { db.close(); resolve([]); return; } const tx = db.transaction('stories', 'readonly'); const q = tx.objectStore('stories').getAll(); tx.oncomplete = () => { db.close(); resolve(q.result || []); }; tx.onerror = () => { db.close(); resolve([]); }; }; req.onerror = () => resolve([]); }); const line = stories.filter(st => st && st.roleId === role.id).sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0))[0]; if (!line) return; await window.AIMEInbox.appendLineMemory(line.id, '【朋友圈】' + role.name + '发了：「' + String(post.text || '（图片动态）').replace(/\s+/g, ' ').trim().slice(0, 420) + '」', { category: 'event' }); } catch (err) { console.error('AIME character moment memory write failed', err); }
      }
      function renderCharacterPage() {
        if (!characterId || !characterView) return;
        const c = charById(characterId);
        if (!c) {
          characterName.textContent = '找不到这个角色'; characterAvatar.textContent = '·';
          characterFeed.textContent = ''; characterEmpty.classList.add('is-hidden'); characterCommentsSection.hidden = true;
          return;
        }
        paintAvatar(characterAvatar, c.name, c.avatar, c.id);
        characterName.textContent = c.name;
        characterFeed.textContent = '';
        characterMoment.posts.forEach(post => characterFeed.append(buildCharacterMomentCard(c, post)));
        characterEmpty.classList.toggle('is-hidden', characterMoment.posts.length > 0);
        paintCharacterCover();
        applyCharacterBackground();
        renderCharacterComments();
      }
      function renderCharacterMomentDraftImages() {
        characterMomentImages.textContent = '';
        characterMomentDraftImages.forEach((src, index) => {
          const cell = document.createElement('div'); cell.className = 'moment-photo-item';
          const img = document.createElement('img'); img.src = src; img.alt = `朋友圈配图 ${index + 1}`;
          const rm = document.createElement('button'); rm.type = 'button'; rm.className = 'moment-photo-rm'; rm.textContent = '×'; rm.setAttribute('aria-label', '移除这张图片');
          rm.addEventListener('click', () => { characterMomentDraftImages.splice(index, 1); renderCharacterMomentDraftImages(); });
          cell.append(img, rm); characterMomentImages.append(cell);
        });
      }
      function openCharacterMomentComposer(postId = null) {
        if (!characterId || !characterMoment) return;
        const post = postId ? characterMoment.posts.find(p => p.id === postId) : null;
        characterMomentEditingId = post ? post.id : null;
        characterMomentDraftImages = post ? post.images.slice() : [];
        characterMomentTitle.textContent = post ? '编辑角色朋友圈' : '发一条角色朋友圈';
        characterMomentText.value = post ? post.text : '';
        characterMomentSubmit.textContent = post ? '保存' : '发出去';
        renderCharacterMomentDraftImages();
        characterMomentMask.classList.add('show'); characterMomentMask.setAttribute('aria-hidden', 'false');
        setTimeout(() => characterMomentText.focus({ preventScroll: true }), 80);
      }
      function closeCharacterMomentComposer() {
        characterMomentMask.classList.remove('show'); characterMomentMask.setAttribute('aria-hidden', 'true');
        characterMomentEditingId = null; characterMomentDraftImages = [];
      }
      characterAdd.addEventListener('click', () => openCharacterMomentComposer());
      characterEmptyAdd.addEventListener('click', () => openCharacterMomentComposer());
      characterMomentClose.addEventListener('click', closeCharacterMomentComposer);
      characterMomentCancel.addEventListener('click', closeCharacterMomentComposer);
      characterMomentMask.addEventListener('click', e => { if (e.target === characterMomentMask) closeCharacterMomentComposer(); });
      characterMomentImageInput.addEventListener('change', async e => {
        const files = [...(e.target.files || [])]; e.target.value = '';
        for (const file of files) {
          if (characterMomentDraftImages.length >= 4) { showToast('最多 4 张图片'); break; }
          try { characterMomentDraftImages.push(await compressImage(file, { maxSide: 760, quality: .74 })); }
          catch (err) { showToast(imageError(err)); }
        }
        renderCharacterMomentDraftImages();
      });
      characterMomentForm.addEventListener('submit', e => {
        e.preventDefault();
        if (!characterId || !characterMoment) return;
        const text = characterMomentText.value.trim();
        if (!text && !characterMomentDraftImages.length) { showToast('写点什么，或者放张图片'); characterMomentText.focus(); return; }
        const images = characterMomentDraftImages.slice();
        let newPost = null;
        if (characterMomentEditingId) {
          const post = characterMoment.posts.find(p => p.id === characterMomentEditingId);
          if (!post) { closeCharacterMomentComposer(); return; }
          post.text = text; post.images = images; post.updatedAt = Date.now();
        } else {
          newPost = { id: newId('mpost'), text, images, createdAt: Date.now(), comments: [] };
          characterMoment.posts.unshift(newPost);
        }
        if (!saveCharacterMoment()) return;
        const wasEdit = !!characterMomentEditingId;
        closeCharacterMomentComposer(); renderCharacterPage();
        showToast(wasEdit ? '朋友圈已更新' : '已发出去');
        if (newPost) recordCharacterMomentMemory(charById(characterId), newPost).catch(err => console.error('AIME character moment memory write failed', err));
      });
      let characterMomentAiBusy = false;
      async function generateCharacterMomentDraft() {
        const role = charById(characterId); if (!role) return;
        if (characterMomentAiBusy) return;
        if (!window.AIMEAI || !window.AIMEAI.isConfigured()) { showToast('先到 设置 → AI 配好模型'); return; }
        let rawRole = null; try { rawRole = JSON.parse(localStorage.getItem('aime.characters.v1') || '[]').find(r => r.id === role.id); } catch (_) {}
        let memory = '';
        try { const stories = await new Promise(resolve => { const req = indexedDB.open('aime-story'); req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains('stories')) req.result.createObjectStore('stories', { keyPath: 'id' }); }; req.onsuccess = () => { const db = req.result; if (!db.objectStoreNames.contains('stories')) { db.close(); resolve([]); return; } const tx = db.transaction('stories', 'readonly'); const q = tx.objectStore('stories').getAll(); tx.oncomplete = () => { db.close(); resolve(q.result || []); }; tx.onerror = () => { db.close(); resolve([]); }; }; req.onerror = () => resolve([]); }); const line = stories.filter(st => st.roleId === role.id).sort((a,b)=>(Number(b.updatedAt)||0)-(Number(a.updatedAt)||0))[0]; if (line && line.memory) { if (line.memory.summary) memory += '\n前情摘要：' + line.memory.summary; if (Array.isArray(line.memory.items)) memory += '\n长期记忆：' + line.memory.items.slice(-8).map(i => i.text).join('；'); } } catch (_) {}
        characterMomentAiBusy = true; characterMomentAi.disabled = true; showToast(role.name + ' 正在写朋友圈草稿…');
        try {
          const system = '你是「' + role.name + '」。请以角色本人身份，写一条发在自己朋友圈里的短动态。像微信朋友圈一样自然、简短、有生活感，40到100字；可以是心情、刚发生的事或一句想说的话。不要旁白，不要动作括号，不要写标题或解释。\n' + [rawRole && rawRole.identity ? '身份：' + rawRole.identity : '', rawRole && rawRole.personality ? '性格：' + rawRole.personality : '', rawRole && rawRole.original ? '原设定：' + String(rawRole.original).slice(0,1800) : ''].filter(Boolean).join('\n') + memory;
          const text = (await window.AIMEAI.requestReply({ messages: [{ role: 'system', content: system }, { role: 'user', content: '请写一条你的朋友圈。' }], scene: 'moments', temperature: 0.9, maxTokens: 320 })).trim();
          if (text) { characterMomentText.value = text; characterMomentText.dispatchEvent(new Event('input', { bubbles: true })); showToast('已写一版，可以修改后发布'); characterMomentText.focus(); }
        } catch (err) { console.error('AIME character moment draft failed', err); showToast(window.AIMEAI ? window.AIMEAI.describeError(err) : '角色朋友圈草稿生成失败'); }
        finally { characterMomentAiBusy = false; characterMomentAi.disabled = false; }
      }
      characterMomentAi.addEventListener('click', generateCharacterMomentDraft);
      characterEditProfile.addEventListener('click', () => { if (characterId) openRoleEditor(characterId, null, true); });
      characterCoverInput.addEventListener('change', async e => {
        const file = e.target.files && e.target.files[0]; e.target.value = '';
        if (!file || !characterMoment) return;
        try {
          characterMoment.cover = await compressImage(file, { maxSide: 1100, quality: .76 });
          if (saveCharacterMoment()) { paintCharacterCover(); showToast('封面已换'); }
        } catch (err) { showToast(imageError(err)); }
      });
      characterCoverClear.addEventListener('click', () => {
        if (!characterMoment || !characterMoment.cover) return;
        characterMoment.cover = ''; if (saveCharacterMoment()) { paintCharacterCover(); showToast('已去掉封面'); }
      });
      characterBgBtn.addEventListener('click', () => {
        if (!characterMoment || !characterId) return;
        if (!window.AIMEPageBg || typeof window.AIMEPageBg.openCharacter !== 'function') { showToast('页面背景功能还没准备好'); return; }
        window.AIMEPageBg.openCharacter({
          color: characterMoment.bgColor || '#FFFFFF', image: characterMoment.bgImage || '',
          onSave: bg => {
            characterMoment.bgColor = bg.color; characterMoment.bgImage = bg.image;
            if (!saveCharacterMoment()) return false;
            applyCharacterBackground(); return true;
          },
        });
      });
      document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && active && characterMomentMask.classList.contains('show')) closeCharacterMomentComposer();
      });
      async function enterCharacter(id) {
        if (!characterView) return;
        active = true; api.active = true; mode = 'character';
        hideAllSheets(); closePanels(); refreshSharedPeople();
        closeCharacterMomentComposer();
        characterId = id;
        const c = charById(id);
        const from = history.state && history.state.aimeFrom;
        const returnTo = from && from.startsWith('chat') ? from : 'chat';
        if (characterBack) characterBack.href = '#/' + returnTo;
        characterMoment = loadCharacterMoment(id);
        if (!c) {
          characterName.textContent = '找不到这个角色'; characterAvatar.textContent = '·';
          characterFeed.textContent = ''; characterEmpty.classList.add('is-hidden'); characterCommentsSection.hidden = true;
          return;
        }
        renderCharacterPage();
        document.title = 'AIME · ' + c.name;
      }
      if (characterView) document.title = 'AIME · 角色';


      api.enterList = enterList;
      api.enterRoom = enterRoom;
      api.enterCharacter = enterCharacter;
      api.leave = () => {
        active = false; api.active = false; mode = 'list';
        aiRequestSeq++; aiBusy = false; aiPending = null; aiMode = false; replyMode = 'manual';
        hideAllSheets(); closePanels();
        closeCharacterMomentComposer();
        quote = null; quoteBar.hidden = true;
        currentConv = null; currentMessages = []; currentSender = 'me';
        input.value = ''; input.style.height = ''; setCodeMode(false); updateSendBtn();
      };
      return api;
    },
  };
})();
