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
  const EMOJIS = ['😊', '🥺', '😭', '😤', '🥰', '😴', '🌙', '✨', '🌧️', '☕', '🫧', '💗', '👍', '🙈', '🤍', '🌷'];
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
      appearance: {
        bg: typeof appearance.bg === 'string' ? appearance.bg : '',
        bgOpacity: Math.max(0, Math.min(100, Number(appearance.bgOpacity ?? 100))),
        meColor: typeof appearance.meColor === 'string' ? appearance.meColor : DEFAULT_APPEARANCE.meColor,
        otherColor: typeof appearance.otherColor === 'string' ? appearance.otherColor : DEFAULT_APPEARANCE.otherColor,
        shape: appearance.shape === 'square' ? 'square' : 'round',
      },
      replyMode: c.replyMode === 'api' ? 'role' : (['manual', 'role', 'direct', 'relay'].includes(c.replyMode) ? c.replyMode : 'manual'),
      aiCharId: typeof c.aiCharId === 'string' ? c.aiCharId : '',
      aiScenarioId: typeof c.aiScenarioId === 'string' ? c.aiScenarioId : '',
      aiIncludeHistory: c.aiIncludeHistory !== false,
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
      const modeRoleBtn = $('#chatModeRole');
      const modeDirectBtn = $('#chatModeDirect');
      const modeRelayBtn = $('#chatModeRelay');
      const modeNote = $('#chatModeNote');
      const aiReplyField = $('#chatAiReplyField');
      const aiReplyAs = $('#chatAiReplyAs');
      const aiScenarioField = $('#chatAiScenarioField');
      const aiScenario = $('#chatAiScenario');
      const aiHistoryRow = $('#chatAiHistoryRow');
      const aiIncludeHistory = $('#chatAiIncludeHistory');
      const aiSeeBox = $('#chatAiSeeBox');
      const aiSeeSummary = $('#chatAiSeeSummary');
      const aiSeeToggle = $('#chatAiSeeToggle');
      const aiSeePreview = $('#chatAiSeePreview');
      const relayBox = $('#chatRelayBox');
      const relayCopy = $('#chatRelayCopy');
      const relayPaste = $('#chatRelayPaste');
      const relayPasteMask = $('#chatRelayPasteMask');
      const relayPasteForm = $('#chatRelayPasteForm');
      const relayPasteClose = $('#chatRelayPasteClose');
      const relayPasteCancel = $('#chatRelayPasteCancel');
      const relayPasteText = $('#chatRelayPasteText');
      const relayPasteNote = $('#chatRelayPasteNote');
      const senderPrefix = $('#chatSenderPrefix');
      const senderSuffix = $('#chatSenderSuffix');
      const stickerBtn = $('#chatStickerBtn');
      const plusBtn = $('#chatPlusBtn');
      const plusMenu = $('#chatPlusMenu');
      const pickImageBtn = $('#chatPickImageBtn');
      const pickCodeBtn = $('#chatPickCodeBtn');
      const pickPeekBtn = $('#chatPickPeekBtn');
      const imageInput = $('#chatImageInput');
      const stickerInput = $('#chatStickerInput');
      const stickerPanel = $('#chatStickerPanel');
      const stickerClose = $('#chatStickerClose');
      const stickerAddBtn = $('#chatStickerAddBtn');
      const stickerBase = $('#chatStickerBase');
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
      const settingsShapeRound = $('#chatShapeRound');
      const settingsShapeSquare = $('#chatShapeSquare');
      const settingsSave = $('#chatSettingsSave');
      const settingsDelete = $('#chatSettingsDelete');
      const msgMenuMask = $('#chatMsgMenuMask');
      const msgMenuClose = $('#chatMsgMenuClose');
      const msgMenuCancel = $('#chatMsgMenuCancel');
      const msgMenuTitle = $('#chatMsgMenuTitle');
      const msgQuote = $('#chatMsgActionQuote');
      const msgCopy = $('#chatMsgActionCopy');
      const msgSticker = $('#chatMsgActionSticker');
      const msgPeek = $('#chatMsgActionPeek');
      const msgDelete = $('#chatMsgActionDelete');
      const sheets = $$('.chat-sheet-mask', view);
      const api = { active: false, enterList() {}, enterRoom() {}, enterCharacter() {}, leave() {} };

      let active = false;
      let mode = 'list';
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
      let roleOnSaved = null;
      let settingsDraft = null;
      let stickers = [];
      let stickerBaseBuilt = false;
      let queuedRender = false;

      /* shared local data (same keys as the Moments module) */
      function loadMe() {
        try {
          const raw = JSON.parse(localStorage.getItem('aime.moments.v1') || 'null');
          const p = raw && typeof raw.profile === 'object' ? raw.profile : {};
          const fallbackAvatar = window.AIME_DEFAULT_AVATAR || './me-avatar.jpg';
          return { name: typeof p.name === 'string' && p.name.trim() ? p.name.trim() : '我', avatar: typeof p.avatar === 'string' && p.avatar.trim() ? p.avatar : fallbackAvatar };
        } catch (_) { return { name: '我', avatar: window.AIME_DEFAULT_AVATAR || './me-avatar.jpg' }; }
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
        else if (conv.lastSender === 'ai') who = 'AI：';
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
        listEmpty.hidden = conversations.length > 0;
        conversations.forEach(conv => {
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
      function renderRoomHeader() {
        if (!currentConv) return;
        paintConversationAvatar(roomAvatar, currentConv);
        roomTitle.textContent = conversationTitle(currentConv);
        roomSub.textContent = roomSubtitle();
      }
      function applyRoomAppearance() {
        if (!currentConv) return;
        const a = currentConv.appearance;
        room.style.setProperty('--bubble-me', a.meColor);
        room.style.setProperty('--bubble-other', a.otherColor);
        room.style.setProperty('--bubble-me-text', contrastColor(a.meColor));
        room.style.setProperty('--bubble-other-text', contrastColor(a.otherColor));
        room.style.setProperty('--bubble-radius', a.shape === 'square' ? '5px' : '19px');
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
      function buildBubble(msg) {
        let bubble;
        if (msg.type === 'code') {
          bubble = document.createElement('div'); bubble.className = 'chat-bubble code';
          if (msg.replyTo) bubble.append(quoteButton(msg.replyTo));
          const top = document.createElement('div'); top.className = 'chat-code-top';
          top.append(copyCodeButton(msg.text || ''));
          const pre = document.createElement('pre'); pre.textContent = msg.text || '';
          bubble.append(top, pre);
        } else if (msg.type === 'image') {
          bubble = document.createElement('div'); bubble.className = 'chat-bubble media';
          if (msg.replyTo) bubble.append(quoteButton(msg.replyTo));
          const img = document.createElement('img'); img.src = msg.image || ''; img.alt = '聊天图片'; img.loading = 'lazy';
          bubble.append(img);
        } else if (msg.type === 'sticker') {
          bubble = document.createElement('div'); bubble.className = 'chat-bubble sticker-bubble';
          if (msg.replyTo) bubble.append(quoteButton(msg.replyTo));
          const img = document.createElement('img'); img.src = msg.stickerSrc || ''; img.alt = '表情包'; img.loading = 'lazy';
          bubble.append(img);
        } else {
          bubble = document.createElement('div'); bubble.className = 'chat-bubble';
          if (msg.replyTo) bubble.append(quoteButton(msg.replyTo));
          const txt = document.createElement('span'); txt.className = 'chat-bubble-text'; txt.textContent = msg.text || '';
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
      function buildMessageElement(msg) {
        const wrap = document.createElement('article');
        wrap.id = 'chat-msg-' + msg.id;
        if (msg.type === 'system' || msg.sender === 'system') {
          wrap.className = 'chat-msg is-system';
          const line = document.createElement('div'); line.className = 'chat-system-line'; line.textContent = msg.text || '';
          wrap.append(line);
          return wrap;
        }
        const mine = isMeMessage(msg);
        wrap.className = 'chat-msg ' + (mine ? 'me' : 'char');
        wrap.dataset.mid = msg.id;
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
        if (currentConv.kind === 'group' && !mine) {
          const nim = document.createElement('div'); nim.className = 'chat-msg-name'; nim.textContent = displayName; body.append(nim);
        }
        const row = document.createElement('div'); row.className = 'chat-msg-bubble-row';
        const bubble = buildBubble(msg);
        const menuBtn = document.createElement('button'); menuBtn.type = 'button'; menuBtn.className = 'chat-msg-menu'; menuBtn.textContent = '⋯'; menuBtn.setAttribute('aria-label', '消息操作');
        menuBtn.addEventListener('click', (e) => { e.stopPropagation(); openMessageMenu(msg.id); });
        row.append(bubble, menuBtn);
        const tm = document.createElement('div'); tm.className = 'chat-msg-time'; tm.textContent = timeLabel(msg.createdAt);
        body.append(row, tm);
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
          messagesEl.append(buildMessageElement(msg));
        });
        if (aiPending) {
          const pending = document.createElement('div');
          pending.className = 'chat-ai-pending';
          pending.setAttribute('role', 'status');
          pending.textContent = `正在请 ${aiPending.name || charName(aiPending.charId, '角色')} 用 API 回复`;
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
        if (currentSender !== 'me' && !currentConv.charIds.includes(currentSender)) currentSender = 'me';
        senderSelect.value = currentSender;
        aiReplyAs.textContent = '';
        currentConv.charIds.forEach(id => {
          const c = charById(id); if (!c) return;
          const o = document.createElement('option'); o.value = id; o.textContent = c.name; aiReplyAs.append(o);
        });
        if ((replyMode === 'role' || replyMode === 'relay') && currentConv.charIds.includes(currentSender)) aiReplyAs.value = currentSender;
        renderAiScenarioOptions();
        syncModeUi();
      }
      function renderAiScenarioOptions() {
        if (!currentConv) return;
        aiScenario.textContent = '';
        const c = currentConv.charIds.includes(currentSender) ? charById(currentSender) : null;
        const ifs = c && Array.isArray(c.ifLines) ? c.ifLines : [];
        const original = document.createElement('option'); original.value = ''; original.textContent = ifs.length ? '原设定' : '原设定（没有 IF 线）';
        aiScenario.append(original);
        ifs.forEach((line, index) => {
          const option = document.createElement('option');
          option.value = line.id || ('if_restored_' + index);
          option.textContent = 'IF 线 · ' + (line.title || ('IF 线 ' + (index + 1)));
          aiScenario.append(option);
        });
        if (!currentConv.charIds.includes(currentSender)) { aiScenario.value = ''; return; }
        let scenarioId = currentConv.aiScenarioId || '';
        if (scenarioId && !ifs.some(line => line.id === scenarioId)) scenarioId = '';
        currentConv.aiScenarioId = scenarioId;
        aiScenario.value = scenarioId;
      }
      function updateComposerText() {
        if (codeMode) input.placeholder = '粘贴代码…';
        else if (replyMode === 'role') input.placeholder = '说点什么…（按设定回复）';
        else if (replyMode === 'direct') input.placeholder = '说点什么…（直聊 AI）';
        else if (replyMode === 'relay') input.placeholder = '说点什么…（之后复制给外部 AI）';
        else input.placeholder = currentSender === 'me' ? `以${me.name}的身份说点什么…` : `以${senderNameChoice()}的身份说点什么…`;
      }
      function syncModeUi() {
        modeManualBtn.setAttribute('aria-pressed', replyMode === 'manual' ? 'true' : 'false');
        modeRoleBtn.setAttribute('aria-pressed', replyMode === 'role' ? 'true' : 'false');
        modeDirectBtn.setAttribute('aria-pressed', replyMode === 'direct' ? 'true' : 'false');
        modeRelayBtn.setAttribute('aria-pressed', replyMode === 'relay' ? 'true' : 'false');
        senderPrefix.textContent = '以';
        senderSuffix.textContent = '的身份发送';
        senderSelect.setAttribute('aria-label', '选择这条消息的发送身份');
        const notes = {
          manual: '手写：你自己写你和我，不调用 AI。',
          role: '按设定演：会把这个角色的资料、当前选中的设定和聊天记录发给 API；没选中的 IF 线和故事回顾不会发送。',
          direct: '直聊 AI：不套角色资料，直接和 AI 聊天。会发送最近聊天记录和你的名字。',
          relay: '外部接力：不自动调用 API。复制接力指令到别的 AI，再把回答贴回来；它会作为所选角色的新消息。',
        };
        modeNote.textContent = notes[replyMode] || notes.manual;
        const needsRole = replyMode === 'role' || replyMode === 'relay';
        aiReplyField.hidden = !needsRole;
        aiScenarioField.hidden = !needsRole;
        aiHistoryRow.hidden = replyMode === 'manual';
        aiSeeBox.hidden = replyMode === 'manual';
        relayBox.hidden = replyMode !== 'relay';
        if (currentConv) aiIncludeHistory.checked = currentConv.aiIncludeHistory !== false;
        composer.classList.toggle('api-mode', replyMode !== 'manual');
        if (replyMode !== 'manual') updateAiSeeSummary();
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
        modeRoleBtn.disabled = aiBusy;
        modeDirectBtn.disabled = aiBusy;
        modeRelayBtn.disabled = aiBusy;
        senderSelect.disabled = aiBusy;
        aiReplyAs.disabled = aiBusy;
        aiScenario.disabled = aiBusy;
        aiIncludeHistory.disabled = aiBusy;
      }
      async function setReplyMode(nextMode) {
        if (!currentConv || aiBusy || nextMode === replyMode) return;
        if (!['manual', 'role', 'direct', 'relay'].includes(nextMode)) return;
        if ((nextMode === 'role' || nextMode === 'direct') && (!window.AIMEAI || !window.AIMEAI.isConfigured())) {
          showToast('还没有配置 API 通道。先去 设置 → AI 填好地址、Key 和模型名。');
          return;
        }
        if ((nextMode === 'role' || nextMode === 'relay') && !currentConv.charIds.length) { showToast('这段聊天里还没有角色。'); return; }
        replyMode = nextMode;
        aiMode = replyMode === 'role' || replyMode === 'direct';
        if (replyMode === 'role' || replyMode === 'relay') {
          if (!currentConv.charIds.includes(currentSender)) currentSender = currentConv.charIds[0];
          renderAiScenarioOptions();
        } else currentSender = 'me';
        if (replyMode !== 'manual') setCodeMode(false);
        currentConv.replyMode = replyMode;
        currentConv.aiCharId = (replyMode === 'role' || replyMode === 'relay') ? currentSender : '';
        try { await dbPut('conversations', currentConv); }
        catch (err) { console.error(err); }
        renderSenderOptions();
        syncModeUi();
        const labels = { manual: '手写', role: '按设定', direct: '直聊 AI', relay: '外部接力' };
        showToast('已切到「' + labels[replyMode] + '」');
        input.focus({ preventScroll: true });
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
      }
      function companionDays(c) {
        if (c && c.daysOverride !== null && c.daysOverride !== undefined && c.daysOverride !== '') {
          const n = Number(c.daysOverride);
          if (Number.isFinite(n)) return Math.max(0, Math.trunc(n));
        }
        const m = c && typeof c.metDate === 'string' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(c.metDate) : null;
        if (!m) return null;
        const start = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
        if (start.getFullYear() !== Number(m[1]) || start.getMonth() !== Number(m[2]) - 1 || start.getDate() !== Number(m[3])) return null;
        const now = new Date();
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        return Math.max(1, Math.floor((today - start) / 86400000) + 1);
      }
      function currentScenario(c) {
        const ifLines = c && Array.isArray(c.ifLines) ? c.ifLines : [];
        const scenarioId = currentConv && currentConv.aiScenarioId ? currentConv.aiScenarioId : '';
        if (scenarioId) {
          const line = ifLines.find(x => x.id === scenarioId);
          if (line) return { kind: 'if', title: line.title || '未命名 IF 线', body: line.body || '' };
        }
        return { kind: 'original', title: '原设定', body: c && typeof c.original === 'string' ? c.original : '' };
      }
      function buildCharacterSystemPrompt(replyCharId) {
        const c = charById(replyCharId) || { name: '角色' };
        const scenario = currentScenario(c);
        const facts = [];
        const add = (label, value) => {
          if (typeof value === 'string' && value.trim()) facts.push(label + '：' + value.trim());
        };
        add('姓名', c.name); add('英文名', c.englishName); add('星座', c.zodiac); add('生日', c.birthday);
        add('身高', c.height); add('年龄', c.age); add('性格', c.personality);
        add('相识日', c.metDate);
        const days = companionDays(c);
        if (days !== null) add('相伴天数', '第 ' + days + ' 天');
        if (scenario.kind === 'if') {
          add('当前采用的 IF 线「' + scenario.title + '」', scenario.body);
        } else {
          add('身份／关系', c.identity);
          add('原设定', c.original);
        }
        const profileBudget = 14000;
        const fullProfile = facts.join('\n');
        const profile = fullProfile.length > profileBudget ? fullProfile.slice(0, profileBudget) + '\n（角色资料较长，后面没有放入的部分已截断）' : fullProfile;
        const inGroup = currentConv.kind === 'group';
        const groupNote = inGroup
          ? `这是群聊，成员有：${currentConv.charIds.map(id => charName(id, '角色')).join('、')}。你这次只以「${c.name}」的身份发言，其他角色的消息只作为上下文，不要替他们回复。`
          : `这是你和「${me.name}」的私聊。`;
        return [
          `你正在进行沉浸式的角色扮演，扮演「${c.name}」。你就是这个角色，不要自称 AI、助手或模型。`,
          `请始终保持角色的年龄、身份、性格、经历、说话习惯和与人相处的方式，用第一人称直接回复对方的最后一条消息。当前采用的世界线是「${scenario.kind === 'if' ? 'IF线 · ' + scenario.title : '原设定'}」，只按这一条来演，不要带入别的 IF 线。把角色资料当作已经成立的设定，不要逐条复述，也不要凭空添加矛盾的新设定；若有冲突，以最近对话里明确发生的事为准。`,
          '只输出角色发出的聊天正文；不要写姓名前缀、分析过程、规则复述或“以下是回复”之类的说明，不要替对方说话。',
          groupNote,
          facts.length ? '\n【角色与当前设定】\n' + profile : '',
        ].join('\n');
      }
      function buildDirectSystemPrompt() {
        return [
          `你正在和「${me.name}」直接聊天。这段对话不扮演任何角色，也不使用角色设定。`,
          '像自然的聊天对象一样回应，保持真诚和平等；可以有自己的想法和情绪，不必反复强调自己是 AI，被直接问到时坦诚回答即可。',
          '只输出你要发送的聊天正文；不要写分析过程、规则复述或“以下是回复”。',
        ].join('\n');
      }
      function buildHistoryMessages(includeHistory = true, group = false) {
        const history = [];
        const source = includeHistory ? currentMessages : currentMessages.slice(-1);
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
          history.unshift({ role: m.sender === 'me' ? 'user' : 'assistant', content });
          total += content.length;
        }
        return history;
      }
      function buildAiMessages(replyCharId, mode = replyMode, includeHistory = currentConv ? currentConv.aiIncludeHistory !== false : true) {
        const system = mode === 'direct' ? buildDirectSystemPrompt() : buildCharacterSystemPrompt(replyCharId);
        return [{ role: 'system', content: system }, ...buildHistoryMessages(includeHistory, currentConv && currentConv.kind === 'group')];
      }
      function buildRelayPrompt() {
        if (!currentConv) return '';
        const c = charById(currentSender) || { name: '角色' };
        const context = buildAiMessages(currentSender, 'role', currentConv.aiIncludeHistory !== false);
        const system = context[0].content;
        const transcript = context.slice(1).map(m => (m.role === 'user' ? '【' + me.name + '】' : '【' + c.name + '】') + '\n' + m.content).join('\n\n');
        return [
          '我想请你接手这段角色聊天，继续扮演「' + c.name + '」。请先读完下面的角色设定和最近聊天，再只输出「' + c.name + '」接下来要发的一条聊天消息。不要解释这段指令，也不要替对方说话。',
          '',
          '【角色与当前设定】',
          system,
          '',
          '【最近聊天】',
          transcript || '（还没有之前的聊天）',
          '',
          '请以「' + c.name + '」的身份直接回复最后一条消息，只输出回复正文。',
        ].join('\n');
      }
      function updateAiSeeSummary() {
        if (!currentConv || replyMode === 'manual') return;
        aiSeeBox.hidden = false;
        const includeHistory = currentConv.aiIncludeHistory !== false;
        const historyCountText = context => {
          const history = context.slice(1);
          const chars = history.reduce((sum, m) => sum + String(m.content || '').length, 0);
          return includeHistory ? `最近 ${history.length} 条聊天（约 ${chars} 字）` : '只发送你下一条消息';
        };
        if (replyMode === 'role') {
          const c = charById(currentSender) || {};
          const scenario = currentScenario(c);
          const scenarioLabel = scenario.kind === 'if' ? 'IF 线「' + scenario.title + '」' : '原设定';
          const context = buildAiMessages(currentSender, 'role', includeHistory);
          aiSeeSummary.textContent = '将发送：' + (c.name || '角色') + ' 的基础资料 + ' + scenarioLabel + ' + ' + historyCountText(context) + '。其它 IF 线、故事回顾、别的聊天都不会发送。';
        } else if (replyMode === 'direct') {
          const context = buildAiMessages('', 'direct', includeHistory);
          aiSeeSummary.textContent = '将发送：直聊 AI（不套角色设定）+ ' + historyCountText(context) + ' + 你的名字。别的聊天、朋友圈和页面不会发送。';
        } else if (replyMode === 'relay') {
          aiSeeSummary.textContent = '外部接力：复制的指令里有角色设定、当前选择的 ' + (currentScenario(charById(currentSender) || {}).title || '原设定') + ' 和' + (includeHistory ? '最近的聊天' : '你下一条消息') + '；不会自动调用 API。';
        }
        if (!aiSeePreview.hidden) updateAiSeePreview();
      }
      function updateAiSeePreview() {
        if (!currentConv || replyMode === 'manual') return;
        let text = '';
        if (replyMode === 'relay') text = buildRelayPrompt();
        else {
          const context = buildAiMessages(replyMode === 'role' ? currentSender : '', replyMode, currentConv.aiIncludeHistory !== false);
          const assistantName = replyMode === 'direct' ? 'AI' : charName(currentSender, '角色');
          text = context.map((m, i) => {
            if (i === 0) return '【系统说明 / 角色设定】\n' + m.content;
            return '【' + (m.role === 'user' ? '你' : assistantName) + '】\n' + m.content;
          }).join('\n\n');
        }
        aiSeePreview.textContent = text;
      }
      async function generateAiReply() {
        if (!currentConv || !aiMode || aiBusy) return;
        if (!window.AIMEAI || !window.AIMEAI.isConfigured()) {
          showToast('API 通道还没有配置好。到 设置 → AI 填好地址、Key 和模型名。');
          return;
        }
        const isDirect = replyMode === 'direct';
        const replyCharId = isDirect ? '' : (currentConv.charIds.includes(currentSender) ? currentSender : currentConv.charIds[0]);
        const c = isDirect ? null : charById(replyCharId);
        if (!isDirect && !c) { showToast('先选一个要回复的角色。'); return; }
        const convId = currentConv.id;
        const seq = ++aiRequestSeq;
        aiBusy = true; aiPending = { charId: replyCharId, name: isDirect ? 'AI' : c.name };
        renderMessages(); updateSendBtn();
        try {
          const messages = buildAiMessages(replyCharId, replyMode, currentConv.aiIncludeHistory !== false);
          const raw = await window.AIMEAI.requestReply({ messages, temperature: 0.88, maxTokens: 900 });
          if (seq !== aiRequestSeq || !active || mode !== 'room' || !currentConv || currentConv.id !== convId) return;
          let text = raw.trim();
          if (isDirect) {
            await appendMessage({
              id: newId('msg'), conversationId: convId, sender: 'ai', charId: '', senderName: 'AI', senderAvatar: '',
              type: 'text', text, replyTo: null, createdAt: Date.now(), via: 'ai',
            });
          } else {
            const namePrefix = new RegExp('^' + c.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*[：:]\\s*');
            text = text.replace(namePrefix, '');
            if (!text) text = raw.trim();
            await appendMessage({
              id: newId('msg'), conversationId: convId, sender: 'char', charId: replyCharId,
              senderName: c.name, senderAvatar: c.avatar || '', type: 'text', text,
              replyTo: null, createdAt: Date.now(), via: 'ai',
            });
          }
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
        if (replyMode !== 'manual' && codeMode) { showToast('AI 模式只接文字消息；要发代码气泡，先切回手写。'); return; }
        if ((replyMode === 'role' || replyMode === 'direct') && (!window.AIMEAI || !window.AIMEAI.isConfigured())) {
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
          if (replyMode === 'role' || replyMode === 'direct') await generateAiReply();
          else if (replyMode === 'relay') showToast('已发出。到 聊天设置 → 复制接力指令，再把外部回复贴回来。');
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
          const storedMode = currentConv.replyMode || 'manual';
          const canApi = !!(window.AIMEAI && window.AIMEAI.isConfigured());
          replyMode = (storedMode === 'role' || storedMode === 'direct') && !canApi ? 'manual' : storedMode;
          aiMode = replyMode === 'role' || replyMode === 'direct';
          currentSender = (replyMode === 'role' || replyMode === 'relay')
            ? (currentConv.charIds.includes(currentConv.aiCharId) ? currentConv.aiCharId : (currentConv.charIds[0] || 'me'))
            : 'me';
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
        msgSticker.hidden = msg.type !== 'image';
        msgPeek.hidden = msg.sender !== 'char';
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
      function buildStickerBase() {
        if (stickerBaseBuilt) return;
        stickerBaseBuilt = true;
        EMOJIS.forEach(e => {
          const b = document.createElement('button'); b.type = 'button'; b.textContent = e; b.setAttribute('aria-label', '插入表情 ' + e);
          b.addEventListener('click', () => {
            input.value += e; updateSendBtn(); autoGrowInput(); input.focus({ preventScroll: true });
          });
          stickerBase.append(b);
        });
      }
      async function renderStickerPanel() {
        buildStickerBase();
        stickerGrid.textContent = '';
        try { stickers = await dbGetAll('stickers'); } catch (_) { stickers = []; }
        stickers.sort((a, b) => (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0));
        if (!stickers.length) {
          const e = document.createElement('div'); e.className = 'chat-sticker-empty'; e.textContent = '还没有自己的表情。点上面「添加表情」，图片会保存在这个浏览器里。';
          stickerGrid.append(e); return;
        }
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
      input.addEventListener('input', () => { autoGrowInput(); updateSendBtn(); });
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); sendTextMessage(); }
      });
      sendBtn.addEventListener('click', sendTextMessage);
      modeManualBtn.addEventListener('click', () => setReplyMode('manual'));
      modeRoleBtn.addEventListener('click', () => setReplyMode('role'));
      modeDirectBtn.addEventListener('click', () => setReplyMode('direct'));
      modeRelayBtn.addEventListener('click', () => setReplyMode('relay'));
      senderSelect.addEventListener('change', () => {
        currentSender = senderSelect.value;
        updateComposerText();
        input.focus({ preventScroll: true });
      });
      aiReplyAs.addEventListener('change', () => {
        if ((replyMode !== 'role' && replyMode !== 'relay') || !currentConv) return;
        currentSender = aiReplyAs.value;
        currentConv.aiCharId = currentSender;
        currentConv.aiScenarioId = '';
        renderAiScenarioOptions();
        senderSelect.value = currentSender;
        dbPut('conversations', currentConv).catch(err => console.error(err));
        updateComposerText();
        updateAiSeeSummary();
      });
      aiScenario.addEventListener('change', () => {
        if (!currentConv) return;
        currentConv.aiScenarioId = aiScenario.value;
        dbPut('conversations', currentConv).catch(err => console.error(err));
        updateAiSeeSummary();
      });
      aiIncludeHistory.addEventListener('change', () => {
        if (!currentConv) return;
        currentConv.aiIncludeHistory = aiIncludeHistory.checked;
        dbPut('conversations', currentConv).catch(err => console.error(err));
        updateAiSeeSummary();
        showToast(aiIncludeHistory.checked ? '之后的回复会带上之前的聊天' : '之后的回复只发送你新发的内容');
      });
      aiSeeToggle.addEventListener('click', () => {
        const willOpen = aiSeePreview.hidden;
        aiSeePreview.hidden = !willOpen;
        aiSeeToggle.textContent = willOpen ? '收起' : '查看';
        if (willOpen) updateAiSeePreview();
      });
      relayCopy.addEventListener('click', async () => {
        if (!currentConv || replyMode !== 'relay') return;
        const ok = await copyText(buildRelayPrompt());
        showToast(ok ? '接力指令已复制，去别的 AI 软件粘贴吧' : '复制失败，再试一次');
      });
      relayPaste.addEventListener('click', () => {
        if (!currentConv || replyMode !== 'relay') return;
        const c = charById(currentSender);
        if (!c) { showToast('先选一个要回复的角色'); return; }
        relayPasteNote.textContent = '贴回来会以「' + c.name + '」的身份发进这段聊天。';
        relayPasteText.value = '';
        relayPasteMask.classList.add('show');
        relayPasteMask.setAttribute('aria-hidden', 'false');
        setTimeout(() => relayPasteText.focus({ preventScroll: true }), 80);
      });
      function closeRelayPaste() {
        relayPasteMask.classList.remove('show');
        relayPasteMask.setAttribute('aria-hidden', 'true');
        relayPasteText.value = '';
      }
      relayPasteClose.addEventListener('click', closeRelayPaste);
      relayPasteCancel.addEventListener('click', closeRelayPaste);
      relayPasteMask.addEventListener('click', (e) => { if (e.target === relayPasteMask) closeRelayPaste(); });
      relayPasteForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!currentConv || replyMode !== 'relay') return;
        const text = relayPasteText.value.trim();
        if (!text) { showToast('先贴回外部 AI 的回复'); relayPasteText.focus(); return; }
        const c = charById(currentSender);
        if (!c) { showToast('先选一个要回复的角色'); return; }
        try {
          await appendMessage({
            id: newId('msg'), conversationId: currentConv.id, sender: 'char', charId: c.id,
            senderName: c.name, senderAvatar: c.avatar || '', type: 'text', text,
            replyTo: null, createdAt: Date.now(), via: 'relay',
          });
          closeRelayPaste();
          showToast('已以 ' + c.name + ' 的身份贴回聊天');
        } catch (err) { console.error(err); showToast('没贴上，再试一次'); }
      });
      quoteCancel.addEventListener('click', clearQuote);
      codeOff.addEventListener('click', () => { setCodeMode(false); input.focus({ preventScroll: true }); });
      stickerBtn.addEventListener('click', (e) => { e.stopPropagation(); toggleStickerPanel(); });
      stickerClose.addEventListener('click', () => { stickerPanel.hidden = true; stickerBtn.classList.remove('is-on'); });
      plusBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const willOpen = plusMenu.hidden;
        stickerPanel.hidden = true; stickerBtn.classList.remove('is-on');
        plusMenu.hidden = !willOpen; plusBtn.classList.toggle('is-on', willOpen);
        if (willOpen) {
          const c = currentConv && currentConv.kind === 'dm' ? charById(currentConv.charIds[0]) : null;
          pickPeekBtn.hidden = !c;
        }
      });
      pickImageBtn.addEventListener('click', () => { plusMenu.hidden = true; plusBtn.classList.remove('is-on'); imageInput.click(); });
      pickCodeBtn.addEventListener('click', () => { plusMenu.hidden = true; plusBtn.classList.remove('is-on'); setCodeMode(true); input.focus({ preventScroll: true }); });
      pickPeekBtn.addEventListener('click', () => {
        plusMenu.hidden = true; plusBtn.classList.remove('is-on');
        if (currentConv && currentConv.kind === 'dm') peek(currentConv.charIds[0]);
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
      }
      function openRoleEditor(roleId = null, onSaved = null) {
        refreshSharedPeople();
        const role = roleId ? charById(roleId) : null;
        roleEditingId = role ? role.id : null;
        roleDraftAvatar = role ? role.avatar : '';
        roleOnSaved = onSaved;
        roleTitle.textContent = role ? '编辑角色' : '新建角色';
        roleNameInput.value = role ? role.name : '';
        renderRoleDraft();
        roleMask.classList.add('show'); roleMask.setAttribute('aria-hidden', 'false');
        setTimeout(() => roleNameInput.focus({ preventScroll: true }), 110);
      }
      function closeRoleEditor() {
        roleMask.classList.remove('show'); roleMask.setAttribute('aria-hidden', 'true');
        roleEditingId = null; roleDraftAvatar = ''; roleOnSaved = null;
      }
      roleNameInput.addEventListener('input', renderRoleDraft);
      roleAvatarInput.addEventListener('change', async (e) => {
        const f = e.target.files && e.target.files[0]; e.target.value = '';
        if (!f) return;
        try { roleDraftAvatar = await compressImage(f, { maxSide: 256, square: true, quality: .86, preserveAlpha: true }); renderRoleDraft(); }
        catch (err) { showToast(imageError(err)); }
      });
      roleAvatarClear.addEventListener('click', () => { roleDraftAvatar = ''; renderRoleDraft(); });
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
      function syncShapeButtons() {
        const shape = settingsDraft ? settingsDraft.shape : 'round';
        settingsShapeRound.setAttribute('aria-pressed', shape === 'round' ? 'true' : 'false');
        settingsShapeSquare.setAttribute('aria-pressed', shape === 'square' ? 'true' : 'false');
      }
      function openSettings() {
        if (!currentConv) return;
        const a = currentConv.appearance;
        refreshSharedPeople();
        settingsDraft = {
          groupTitle: currentConv.title || '', subtitle: currentConv.subtitle || '', groupAvatar: currentConv.avatar || '',
          bg: a.bg || '', bgOpacity: a.bgOpacity ?? 100, meColor: a.meColor || DEFAULT_APPEARANCE.meColor, otherColor: a.otherColor || DEFAULT_APPEARANCE.otherColor, shape: a.shape === 'square' ? 'square' : 'round',
        };
        const isGroup = currentConv.kind === 'group';
        settingsRoleSection.hidden = isGroup;
        settingsGroupSection.hidden = !isGroup;
        settingsTitleLabel.textContent = isGroup ? '群名' : '备注角色名';
        settingsGroupTitle.placeholder = isGroup ? '给群聊起个名字' : '留空就显示角色名';
        settingsGroupTitle.value = settingsDraft.groupTitle;
        settingsSubtitle.value = settingsDraft.subtitle;
        if (isGroup) {
          paintSettingsGroupPreview();
        } else refreshSettingsRoleCard();
        settingsBgOpacity.value = String(Math.max(0, Math.min(100, Number(settingsDraft.bgOpacity) || 0)));
        settingsBgOpacityOut.textContent = settingsBgOpacity.value + '%';
        settingsMeColor.value = /^#[0-9a-f]{6}$/i.test(settingsDraft.meColor) ? settingsDraft.meColor : DEFAULT_APPEARANCE.meColor;
        settingsOtherColor.value = /^#[0-9a-f]{6}$/i.test(settingsDraft.otherColor) ? settingsDraft.otherColor : DEFAULT_APPEARANCE.otherColor;
        paintSettingsBgPreview(); syncShapeButtons(); syncModeUi();
        openSheet(settingsMask); settingsClose.focus({ preventScroll: true });
      }
      function closeSettings() { closeSheet(settingsMask); settingsDraft = null; }
      function attachSettingsListeners() {
        settingsClose.addEventListener('click', closeSettings);
        settingsMask.addEventListener('click', (e) => { if (e.target === settingsMask) closeSettings(); });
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
        settingsMeColor.addEventListener('input', () => { if (settingsDraft) settingsDraft.meColor = settingsMeColor.value; });
        settingsOtherColor.addEventListener('input', () => { if (settingsDraft) settingsDraft.otherColor = settingsOtherColor.value; });
        settingsShapeRound.addEventListener('click', () => { if (settingsDraft) { settingsDraft.shape = 'round'; syncShapeButtons(); } });
        settingsShapeSquare.addEventListener('click', () => { if (settingsDraft) { settingsDraft.shape = 'square'; syncShapeButtons(); } });
        settingsGroupAvatarInput.addEventListener('change', async (e) => {
          const f = e.target.files && e.target.files[0]; e.target.value = '';
          if (!f || !settingsDraft) return;
          try { settingsDraft.groupAvatar = await compressImage(f, { maxSide: 256, square: true, quality: .85, preserveAlpha: true }); paintSettingsGroupPreview(); }
          catch (err) { showToast(imageError(err)); }
        });
        settingsGroupAvatarClear.addEventListener('click', () => { if (settingsDraft) { settingsDraft.groupAvatar = ''; paintSettingsGroupPreview(); } });
        settingsEditRole.addEventListener('click', () => { if (currentConv && currentConv.kind === 'dm') openRoleEditor(currentConv.charIds[0], null); });
        settingsForm.addEventListener('submit', async (e) => {
          e.preventDefault();
          if (!settingsDraft || !currentConv) return;
          const before = JSON.parse(JSON.stringify(currentConv));
          if (currentConv.kind === 'group') {
            currentConv.title = settingsGroupTitle.value.trim() || '群聊';
            currentConv.avatar = settingsDraft.groupAvatar || '';
          } else currentConv.title = settingsGroupTitle.value.trim();
          currentConv.subtitle = settingsSubtitle.value.trim();
          currentConv.appearance = {
            bg: settingsDraft.bg || '', bgOpacity: Math.max(0, Math.min(100, Number(settingsDraft.bgOpacity) || 0)),
            meColor: settingsDraft.meColor, otherColor: settingsDraft.otherColor, shape: settingsDraft.shape === 'square' ? 'square' : 'round',
          };
          try { await dbPut('conversations', currentConv); }
          catch (err) { console.error(err); currentConv = before; showToast('设置没保存，再试一次'); return; }
          closeSettings(); applyRoomAppearance(); renderRoomHeader(); renderSenderOptions(); syncModeUi();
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

      /* character Moments landing (first pass) */
      const characterView = $('#view-character');
      const characterAvatar = $('#characterAvatar');
      const characterName = $('#characterName');
      const characterFeed = $('#characterFeed');
      const characterBack = $('#characterBack');
      let characterId = '';
      async function enterCharacter(id) {
        if (!characterView) return;
        active = true; api.active = true; mode = 'character';
        hideAllSheets(); closePanels(); refreshSharedPeople();
        characterId = id;
        const c = charById(id);
        const from = history.state && history.state.aimeFrom;
        const returnTo = from && from.startsWith('chat') ? from : 'chat';
        characterFeed.textContent = '';
        if (!c) {
          characterName.textContent = '找不到这个角色';
          characterAvatar.textContent = '·';
          if (characterBack) characterBack.href = '#/' + returnTo;
          return;
        }
        paintAvatar(characterAvatar, c.name, c.avatar, c.id);
        characterName.textContent = c.name;
        if (characterBack) characterBack.href = '#/' + returnTo;
        const header = document.createElement('div'); header.className = 'character-empty-feed';
        const line1 = document.createElement('strong'); line1.textContent = 'TA 自己的朋友圈还在准备中';
        const line2 = document.createElement('p'); line2.textContent = '先把 TA 在你朋友圈里留下的评论收在这里。完整角色朋友圈下一轮补上。';
        header.append(line1, line2); characterFeed.append(header);
        try {
          const raw = JSON.parse(localStorage.getItem('aime.moments.v1') || 'null');
          const comments = [];
          if (raw && Array.isArray(raw.posts)) raw.posts.forEach(post => (post.comments || []).forEach(cm => { if (cm.charId === id) comments.push({ post, cm }); }));
          if (comments.length) {
            const title = document.createElement('h2'); title.className = 'character-feed-title'; title.textContent = 'TA 在我朋友圈里的评论'; characterFeed.append(title);
            comments.reverse().forEach(({ post, cm }) => {
              const item = document.createElement('article'); item.className = 'character-comment-card';
              const quot = document.createElement('p'); quot.className = 'character-post-quote'; quot.textContent = post.text || '（一条图片朋友圈）';
              const txt = document.createElement('p'); txt.className = 'character-comment-text'; txt.textContent = cm.text;
              item.append(quot, txt); characterFeed.append(item);
            });
          } else {
            const none = document.createElement('p'); none.className = 'character-feed-empty'; none.textContent = 'TA 还没有在你朋友圈里留下评论。'; characterFeed.append(none);
          }
        } catch (_) {}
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
        quote = null; quoteBar.hidden = true;
        currentConv = null; currentMessages = []; currentSender = 'me';
        input.value = ''; input.style.height = ''; setCodeMode(false); updateSendBtn();
      };
      return api;
    },
  };
})();
