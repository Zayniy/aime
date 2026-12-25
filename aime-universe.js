/*
 * AIME · 爱宇宙
 * Four quiet pages: 小星球 / 同频 / 痛板墙 / 手账本.
 * Everything stays in this browser. No network, no online AI.
 */
(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const DB_NAME = 'aime-universe';
  const DB_VERSION = 1;
  const MAX_CHARS = 6;
  const MAX_JOURNAL_PAGES = 30;
  const MAX_JOURNAL_PHOTOS = 3;
  const MAX_BOARDS = 30;
  let dbPromise = null;

  const BG_PRESETS = {
    mist: { name: '雾光', css: 'radial-gradient(ellipse at 82% 12%, rgba(255,247,224,.92) 0%, rgba(255,247,224,0) 40%), radial-gradient(ellipse at 12% 88%, rgba(190,219,214,.62) 0%, rgba(190,219,214,0) 45%), linear-gradient(155deg,#E5EFEC 0%,#F5ECE7 48%,#EFEAF5 100%)' },
    peach: { name: '奶杏', css: 'radial-gradient(ellipse at 79% 13%, rgba(255,249,226,.96) 0%, rgba(255,249,226,0) 38%), radial-gradient(ellipse at 18% 86%, rgba(247,210,192,.55) 0%, rgba(247,210,192,0) 46%), linear-gradient(155deg,#F9EDDF 0%,#F5E2DF 52%,#EEE7EF 100%)' },
    sky: { name: '月蓝', css: 'radial-gradient(ellipse at 80% 12%, rgba(255,251,235,.9) 0%, rgba(255,251,235,0) 40%), radial-gradient(ellipse at 12% 86%, rgba(194,216,241,.55) 0%, rgba(194,216,241,0) 45%), linear-gradient(155deg,#E7F0F8 0%,#EDF0F7 52%,#F4ECF0 100%)' },
    lilac: { name: '丁香', css: 'radial-gradient(ellipse at 81% 12%, rgba(255,241,235,.92) 0%, rgba(255,241,235,0) 39%), radial-gradient(ellipse at 15% 86%, rgba(218,204,241,.55) 0%, rgba(218,204,241,0) 45%), linear-gradient(155deg,#EEE8F7 0%,#F4EAF3 53%,#E9EDF8 100%)' },
    rose: { name: '樱粉', css: 'radial-gradient(ellipse at 80% 12%, rgba(255,249,232,.94) 0%, rgba(255,249,232,0) 38%), radial-gradient(ellipse at 16% 88%, rgba(244,199,208,.5) 0%, rgba(244,199,208,0) 45%), linear-gradient(155deg,#FAECEA 0%,#F5E5E0 52%,#EFE8F1 100%)' },
    sand: { name: '原木', css: 'radial-gradient(ellipse at 82% 12%, rgba(255,249,225,.94) 0%, rgba(255,249,225,0) 39%), radial-gradient(ellipse at 14% 87%, rgba(210,195,169,.5) 0%, rgba(210,195,169,0) 44%), linear-gradient(155deg,#F3EEE4 0%,#EFE6D9 53%,#ECE7E1 100%)' },
  };
  const BG_ORDER = ['mist', 'peach', 'sky', 'lilac', 'rose', 'sand'];

  const BOARD_TEMPLATES = {
    ribbon: {
      name: '奶油丝带', shape: 'rect', slots: [
        { x: 11.5, y: 45, w: 17, h: 24, round: true }, { x: 31.5, y: 45, w: 17, h: 24, round: true },
        { x: 51.5, y: 45, w: 17, h: 24, round: true }, { x: 71.5, y: 45, w: 17, h: 24, round: true },
      ],
    },
    kraft: {
      name: '牛皮软木', shape: 'rect', slots: [
        { x: 8, y: 10, w: 24, h: 30 }, { x: 38, y: 10, w: 24, h: 30 }, { x: 68, y: 10, w: 24, h: 30 },
        { x: 8, y: 52, w: 24, h: 30 }, { x: 38, y: 52, w: 24, h: 30 }, { x: 68, y: 52, w: 24, h: 30 },
      ],
    },
    polaroid: {
      name: '白纸相框', shape: 'square', slots: [
        { x: 6, y: 6, w: 39, h: 39 }, { x: 55, y: 6, w: 39, h: 39 },
        { x: 6, y: 55, w: 39, h: 39 }, { x: 55, y: 55, w: 39, h: 39 },
      ],
    },
    check: {
      name: '青柠格纹', shape: 'square', slots: [
        { x: 11, y: 12, w: 35, h: 35, round: true }, { x: 54, y: 12, w: 35, h: 35, round: true },
        { x: 11, y: 53, w: 35, h: 35, round: true }, { x: 54, y: 53, w: 35, h: 35, round: true },
      ],
    },
    moon: {
      name: '月相圆盘', shape: 'circle', slots: [
        { x: 38, y: 38, w: 24, h: 24, round: true }, { x: 39.5, y: 8.5, w: 21, h: 21, round: true },
        { x: 70.5, y: 39.5, w: 21, h: 21, round: true }, { x: 39.5, y: 70.5, w: 21, h: 21, round: true },
        { x: 8.5, y: 39.5, w: 21, h: 21, round: true },
      ],
    },
    lace: {
      name: '花边吧唧盘', shape: 'circle', slots: [
        { x: 37, y: 37, w: 26, h: 26, round: true },
        { x: 41.5, y: 5.5, w: 17, h: 17, round: true }, { x: 72.7, y: 23.5, w: 17, h: 17, round: true },
        { x: 72.7, y: 59.5, w: 17, h: 17, round: true }, { x: 41.5, y: 77.5, w: 17, h: 17, round: true },
        { x: 10.3, y: 59.5, w: 17, h: 17, round: true }, { x: 10.3, y: 23.5, w: 17, h: 17, round: true },
      ],
    },
  };
  const BOARD_ORDER = ['ribbon', 'kraft', 'polaroid', 'check', 'moon', 'lace'];
  const PAGE_TITLES = { space: '小星球', together: '同频', boards: '痛板墙', journal: '手账本' };
  const AVATAR_BG = ['#D4E5E0', '#EDDCD0', '#DCDCF0', '#F2E3BC', '#E1E8D0', '#F0D8E0', '#D5E2EF', '#E7D7E7'];

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) { reject(new Error('indexeddb-unavailable')); return; }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains('state')) req.result.createObjectStore('state', { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => { dbPromise = null; reject(req.error || new Error('indexeddb-open')); };
    });
    return dbPromise;
  }
  async function dbGet(key) {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const r = db.transaction('state', 'readonly').objectStore('state').get(key);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
  }
  async function dbPut(value) {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('state', 'readwrite');
      tx.oncomplete = () => resolve(value);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('transaction-aborted'));
      tx.objectStore('state').put(value);
    });
  }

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
  async function compressImage(file, { maxSide = 1200, quality = .82 } = {}) {
    if (!file || !file.type || !file.type.startsWith('image/')) throw new Error('not-image');
    if (file.size > 25 * 1024 * 1024) throw new Error('too-big');
    const img = await loadImage(await readFileAsDataURL(file));
    if (!img.naturalWidth || !img.naturalHeight) throw new Error('empty-image');
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const cw = Math.max(1, Math.round(img.naturalWidth * scale)), ch = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas'); canvas.width = cw; canvas.height = ch;
    const c = canvas.getContext('2d'); c.fillStyle = '#FFFFFF'; c.fillRect(0, 0, cw, ch);
    c.drawImage(img, 0, 0, cw, ch);
    return canvas.toDataURL('image/jpeg', quality);
  }
  function imageError(err) {
    if (err && err.message === 'too-big') return '这张图太大了，换张小一点的吧';
    return '这张图片读不出来，换一张试试';
  }
  function makeId(prefix) { return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function todayISO() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function quoteList(value) {
    if (Array.isArray(value)) return value.filter(x => typeof x === 'string' && x.trim()).map(x => x.trim()).slice(0, 60);
    if (typeof value === 'string') return value.split(/\r?\n/).map(s => s.trim()).filter(Boolean).slice(0, 60);
    return [];
  }
  function cloneQuotes(source) {
    const out = {};
    Object.entries(source || {}).forEach(([k, v]) => { out[k] = Array.isArray(v) ? [...v] : []; });
    return out;
  }

  function defaultState() {
    return {
      id: 'main', version: 2, initialized: false, memberIds: [], background: '', bgPreset: 'mist',
      ballImages: {}, quotes: {}, track: null, companionId: '', boards: [], journalPages: [], updatedAt: 0,
    };
  }
  function normalizeState(raw) {
    const base = defaultState();
    if (!raw || typeof raw !== 'object') return base;
    const ballImages = {};
    if (raw.ballImages && typeof raw.ballImages === 'object') {
      Object.entries(raw.ballImages).forEach(([k, v]) => {
        if (typeof v === 'string' && v.startsWith('data:image/')) ballImages[k] = v;
      });
    }
    const quotes = {};
    if (raw.quotes && typeof raw.quotes === 'object') {
      Object.entries(raw.quotes).forEach(([k, v]) => { quotes[k] = quoteList(v); });
    }
    let track = null;
    if (raw.track && typeof raw.track === 'object' && typeof raw.track.name === 'string' && raw.track.blob instanceof Blob) {
      track = { name: raw.track.name, mime: typeof raw.track.mime === 'string' ? raw.track.mime : raw.track.blob.type || '', blob: raw.track.blob };
    }
    const boards = Array.isArray(raw.boards) ? raw.boards.slice(0, MAX_BOARDS).map((b, bi) => {
      if (!b || typeof b !== 'object' || !Object.prototype.hasOwnProperty.call(BOARD_TEMPLATES, b.template)) return null;
      const tpl = BOARD_TEMPLATES[b.template];
      const photos = Array.from({ length: tpl.slots.length }, (_, i) => {
        const v = Array.isArray(b.photos) ? b.photos[i] : '';
        return typeof v === 'string' && v.startsWith('data:image/') ? v : '';
      });
      return { id: typeof b.id === 'string' && b.id ? b.id : makeId('board'), template: b.template, photos };
    }).filter(Boolean) : [];
    const journalPages = Array.isArray(raw.journalPages) ? raw.journalPages.slice(0, MAX_JOURNAL_PAGES).map((p) => {
      if (!p || typeof p !== 'object') return null;
      const paper = ['lined', 'grid', 'plain', 'kraft'].includes(p.paper) ? p.paper : 'lined';
      const photos = Array.isArray(p.photos) ? p.photos.filter(x => typeof x === 'string' && x.startsWith('data:image/')).slice(0, MAX_JOURNAL_PHOTOS) : [];
      return {
        id: typeof p.id === 'string' && p.id ? p.id : makeId('page'),
        paper,
        date: typeof p.date === 'string' ? p.date.slice(0, 20) : '',
        title: typeof p.title === 'string' ? p.title.slice(0, 80) : '',
        body: typeof p.body === 'string' ? p.body.slice(0, 2200) : '',
        photos,
      };
    }).filter(Boolean) : [];
    return {
      id: 'main', version: 2, initialized: !!raw.initialized,
      memberIds: Array.isArray(raw.memberIds) ? raw.memberIds.filter(x => typeof x === 'string').slice(0, MAX_CHARS) : [],
      background: typeof raw.background === 'string' && raw.background.startsWith('data:image/') ? raw.background : '',
      bgPreset: Object.prototype.hasOwnProperty.call(BG_PRESETS, raw.bgPreset) ? raw.bgPreset : base.bgPreset,
      ballImages, quotes, track,
      companionId: typeof raw.companionId === 'string' ? raw.companionId : '',
      boards, journalPages, updatedAt: Number(raw.updatedAt) || 0,
    };
  }

  window.AIMEUniverse = {
    create(ctx) {
      const { navigate, showToast, goBack } = ctx;
      const view = $('#view-universe');
      const nav = $('#uvNav');
      const backBtn = $('#uvBack');
      const pageTitle = $('#uvPageTitle');
      const spaceBg = $('#uvSpaceBg');
      const stage = $('#uvSpaceStage');
      const ballsEl = $('#uvBalls');
      const sayEl = $('#uvSay');
      const together = $('#uvTogether');
      const meAvatar = $('#uvMeAvatar'), meName = $('#uvMeName');
      const buddyBtn = $('#uvBuddy'), buddyAvatar = $('#uvBuddyAvatar'), buddyName = $('#uvBuddyName');
      const modeSwitch = $('#uvModeSwitch');
      const modeBtns = $$('.uv-mode-btn', modeSwitch);
      const listenPanel = $('#uvListenPanel'), studyPanel = $('#uvStudyPanel');
      const audioEl = $('#uvAudio'), audioInput = $('#uvAudioInput'), playToggle = $('#uvPlayToggle'), audioPick = $('#uvAudioPick'), audioStop = $('#uvAudioStop'), trackName = $('#uvTrackName');
      const timerFace = $('#uvTimerFace'), timerText = $('#uvTimerText'), timerToggle = $('#uvTimerToggle'), timerReset = $('#uvTimerReset'), timerDone = $('#uvTimerDone'), durations = $('#uvDurations');
      const boardEmpty = $('#uvBoardEmpty'), boardDeck = $('#uvBoardDeck'), boardDots = $('#uvBoardDots');
      const journalEmpty = $('#uvJournalEmpty'), journalDeck = $('#uvJournalDeck'), journalDots = $('#uvJournalDots');
      const decorateMask = $('#uvDecorateMask'), decorateForm = $('#uvDecorateForm');
      const decorateBtn = $('#uvDecorateBtn'), companionBtn = $('#uvCompanionBtn'), boardEditBtn = $('#uvBoardEditBtn'), boardNewBtn = $('#uvBoardNewBtn'), journalEditBtn = $('#uvJournalEditBtn'), journalNewBtn = $('#uvJournalNewBtn');
      const companionMask = $('#uvCompanionMask'), companionList = $('#uvCompanionList'), companionGoSpace = $('#uvCompanionGoSpace');
      const templateMask = $('#uvTemplateMask'), templateGrid = $('#uvTemplateGrid');
      const boardMenuMask = $('#uvBoardMenuMask'), boardMenuChange = $('#uvBoardChange'), boardMenuDelete = $('#uvBoardDelete');
      const slotMask = $('#uvSlotMask'), slotPreview = $('#uvSlotPreview'), slotReplace = $('#uvSlotReplace'), slotClear = $('#uvSlotClear');
      const boardFile = $('#uvBoardFile');
      const journalMask = $('#uvJournalMask'), journalForm = $('#uvJournalForm'), journalTitle = $('#uvJournalEditorTitle');
      const journalDate = $('#uvJournalDate'), journalTitleInput = $('#uvJournalTitleInput'), journalBody = $('#uvJournalBody'), journalPhotoList = $('#uvJournalPhotoList'), journalPhotoCount = $('#uvJournalPhotoCount'), journalFile = $('#uvJournalFile'), journalDelete = $('#uvJournalDelete');
      const allMasks = $$('.uv-mask', view);
      const bgInput = $('#uvBgInput'), bgPreview = $('#uvBgPreview'), bgPresets = $('#uvBgPresets'), memberList = $('#uvMemberList'), memberCount = $('#uvMemberCount'), skinList = $('#uvSkinList'), quoteTabs = $('#uvQuoteTabs'), quoteRows = $('#uvQuoteRows'), quoteAdd = $('#uvQuoteAdd'), skinFile = $('#uvSkinFile');
      const api = { active: false, enter() {}, leave() {} };

      let active = false;
      let page = 'space';
      let state = defaultState();
      let me = { name: '我', avatar: '' };
      let characters = [];
      let bodies = [];
      let space = { w: 0, h: 0, left: 14, right: 0, top: 72, bottom: 0 };
      let raf = 0, lastFrame = 0, drag = null, tapHold = null;
      let bubble = { id: null, timer: 0, w: 0, h: 0 };
      let lastQuoteIndex = new Map();
      let audioUrl = '';
      let togetherMode = 'listen';
      let decoratedDraft = null, quoteEditingId = 'me', skinTargetId = '';
      let currentBoard = 0, boardMenuId = '', activeSlot = null, templateCtx = null;
      let currentJournal = 0, journalEditingId = '', journalDraft = null;
      const study = { duration: 1500, remaining: 1500, running: false, done: false, endAt: 0, timer: 0 };

      try { if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) space.reduced = true; } catch (_) {}

      /* ── people / state ─────────────────────────────── */
      function readCharacters() {
        try {
          const raw = JSON.parse(localStorage.getItem('aime.characters.v1') || '[]');
          if (!Array.isArray(raw)) return [];
          return raw.filter(c => c && typeof c.id === 'string' && typeof c.name === 'string')
            .map(c => ({ id: c.id, name: c.name, avatar: typeof c.avatar === 'string' ? c.avatar : '', createdAt: Number(c.createdAt) || Date.now() }));
        } catch (_) { return []; }
      }
      function readMe() {
        try {
          const raw = JSON.parse(localStorage.getItem('aime.moments.v1') || 'null');
          const p = raw && typeof raw.profile === 'object' ? raw.profile : {};
          const avatar = typeof p.avatar === 'string' && !/(?:^|\/)(?:images\/)?me-avatar\.jpg(?:[?#].*)?$/i.test(p.avatar) ? p.avatar : '';
          return { name: typeof p.name === 'string' && p.name.trim() ? p.name.trim() : '我', avatar };
        } catch (_) { return { name: '我', avatar: '' }; }
      }
      function refreshPeople() { characters = readCharacters(); me = readMe(); }
      function charById(id) { return characters.find(c => c.id === id) || null; }
      function person(id) {
        if (id === 'me') return { id: 'me', name: me.name, avatar: me.avatar };
        const c = charById(id);
        return c ? { id: c.id, name: c.name, avatar: c.avatar, createdAt: c.createdAt } : null;
      }
      function activeIds() { return ['me', ...state.memberIds.filter(id => charById(id))]; }
      function colorFor(value) {
        const s = String(value || 'aime'); let h = 0;
        for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
        return AVATAR_BG[h % AVATAR_BG.length];
      }
      function paintAvatar(el, id, p, custom) {
        const img = custom !== undefined ? custom : state.ballImages[id];
        const src = img || (p && p.avatar) || '';
        if (src) {
          el.style.backgroundImage = 'url("' + src + '")';
          el.style.backgroundColor = '#E6DDD4'; el.textContent = '';
        } else {
          el.style.backgroundImage = 'none';
          el.style.backgroundColor = colorFor(id);
          el.textContent = String((p && p.name) || '我').trim().charAt(0) || '我';
        }
      }
      async function persist() {
        state.updatedAt = Date.now();
        try { await dbPut(state); return true; }
        catch (err) { console.error(err); showToast('这次没存下，再试一次'); return false; }
      }

      /* ── mask helpers ───────────────────────────────── */
      function openMask(mask) {
        allMasks.forEach(m => { if (m !== mask) { m.classList.remove('show'); m.setAttribute('aria-hidden', 'true'); } });
        mask.classList.add('show'); mask.setAttribute('aria-hidden', 'false');
      }
      function closeMask(mask) { if (!mask) return; mask.classList.remove('show'); mask.setAttribute('aria-hidden', 'true'); }
      function closeAllMasks() { allMasks.forEach(m => closeMask(m)); decoratedDraft = null; journalDraft = null; }
      function dismissMask(mask) {
        if (mask === decorateMask) { decoratedDraft = null; quoteEditingId = 'me'; }
        if (mask === journalMask) journalDraft = null;
        closeMask(mask);
      }
      allMasks.forEach(mask => mask.addEventListener('click', (e) => { if (e.target === mask) dismissMask(mask); }));

      /* ── background ─────────────────────────────────── */
      function bgCss(key) { return (BG_PRESETS[key] || BG_PRESETS.mist).css; }
      function paintBg(el, preset, background) {
        el.style.cssText = '';
        el.classList.toggle('has-photo', !!background);
        if (background) {
          el.style.backgroundImage = 'url("' + background + '")';
          el.style.backgroundSize = 'cover'; el.style.backgroundPosition = 'center'; el.style.backgroundColor = '#E8E1DA';
        } else {
          el.style.background = bgCss(preset);
        }
      }
      function applyBackground() { paintBg(spaceBg, state.bgPreset, state.background); }

      /* ── balls: painting, following, touching, speaking ───────────────── */
      function measureSpace() {
        const r = stage.getBoundingClientRect();
        if (r.width < 20 || r.height < 20) return false;
        const top = $('.uv-top', view).getBoundingClientRect();
        const nr = nav.getBoundingClientRect();
        let topY = Math.max(68, top.bottom - r.top + 10);
        let bottomY = Math.min(r.height - 16, nr.top - r.top - 14);
        if (bottomY < topY + 120) bottomY = r.height - 68;
        space.w = r.width; space.h = r.height; space.left = 16; space.right = r.width - 16; space.top = topY; space.bottom = bottomY;
        return true;
      }
      function ballRadii() {
        const meR = clamp(space.w * .145, 44, 68);
        const charR = clamp(meR * .68, 30, 46);
        return { meR, charR };
      }
      function addBall(id) {
        const el = document.createElement('button');
        el.type = 'button'; el.className = 'uv-ball'; el.dataset.ballId = id;
        el.addEventListener('pointerdown', onBallDown);
        el.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); showQuote(id); } });
        ballsEl.append(el);
        return { id, el, x: 0, y: 0, vx: 0, vy: 0, r: 0, angleBase: 0, phase: 0, dragging: false };
      }
      function removeBodies() {
        bodies.forEach(b => b.el.remove()); bodies = []; drag = null; tapHold = null;
      }
      function syncBodies(reset = false) {
        if (reset) removeBodies();
        if (!measureSpace()) return;
        const ids = activeIds();
        const { meR, charR } = ballRadii();
        const createdIds = [];
        bodies.filter(b => !ids.includes(b.id)).forEach(b => b.el.remove());
        bodies = bodies.filter(b => ids.includes(b.id));
        const charIds = ids.filter(id => id !== 'me');
        ids.forEach((id, idx) => {
          let b = bodies.find(x => x.id === id);
          if (!b) { b = addBall(id); bodies.push(b); createdIds.push(id); }
          b.r = id === 'me' ? meR : charR;
          b.el.style.width = (b.r * 2) + 'px'; b.el.style.height = (b.r * 2) + 'px';
          b.el.setAttribute('aria-label', (person(id) || {}).name || '我');
          paintAvatar(b.el, id, person(id));
          if (id !== 'me') b.angleBase = -0.46 + (charIds.indexOf(id) / Math.max(1, charIds.length)) * Math.PI * 2;
          if ((reset || createdIds.includes('me')) && id === 'me') { b.x = space.w * .5; b.y = space.top + (space.bottom - space.top) * .48; b.vx = 0; b.vy = 0; }
        });
        const mb = bodyById('me');
        charIds.forEach((id, i) => {
          const b = bodyById(id); if (!b) return;
          b.phase = i * 1.37 + 0.4;
          if (reset || createdIds.includes(id)) {
            const dis = mb.r + b.r + 12, ang = b.angleBase;
            b.x = mb.x + Math.cos(ang) * dis; b.y = mb.y + Math.sin(ang) * dis; b.vx = 0; b.vy = 0;
          }
        });
        bodies.forEach(b => {
          b.x = clamp(b.x, space.left + b.r, space.right - b.r);
          b.y = clamp(b.y, space.top + b.r, space.bottom - b.r);
        });
        renderBodies();
      }
      function resizeSpace() {
        if (!active || page !== 'space') return;
        if (!measureSpace()) return;
        const { meR, charR } = ballRadii();
        bodies.forEach(b => {
          b.r = b.id === 'me' ? meR : charR;
          b.el.style.width = (b.r * 2) + 'px'; b.el.style.height = (b.r * 2) + 'px';
          b.x = clamp(b.x, space.left + b.r, space.right - b.r);
          b.y = clamp(b.y, space.top + b.r, space.bottom - b.r);
        });
        renderBodies();
      }
      function renderBodies() {
        bodies.forEach(b => { b.el.style.transform = 'translate3d(' + (b.x - b.r) + 'px,' + (b.y - b.r) + 'px,0)'; });
        if (bubble.id) positionBubble();
      }
      function localPoint(e) { const r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
      function bodyById(id) { return bodies.find(b => b.id === id) || null; }
      function onBallDown(e) {
        if (!active || page !== 'space') return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        const el = e.currentTarget; const id = el.dataset.ballId; const b = bodyById(id); if (!b) return;
        e.preventDefault(); hideSay();
        const pt = localPoint(e), now = performance.now();
        try { el.setPointerCapture(e.pointerId); } catch (_) {}
        if (id === 'me') {
          drag = { body: b, pointerId: e.pointerId, dx: b.x - pt.x, dy: b.y - pt.y, lastX: pt.x, lastY: pt.y, lastT: now, lastMoveAt: 0, vx: 0, vy: 0, moved: false, sx: pt.x, sy: pt.y };
          b.dragging = true; b.vx = 0; b.vy = 0;
        } else {
          tapHold = { body: b, pointerId: e.pointerId, sx: pt.x, sy: pt.y, moved: false };
        }
      }
      function onBallMove(e) {
        if (drag && e.pointerId === drag.pointerId) {
          const pt = localPoint(e), b = drag.body, now = performance.now();
          const dx = pt.x - drag.lastX, dy = pt.y - drag.lastY, dt = (now - drag.lastT) / 1000;
          if (!drag.moved && Math.hypot(pt.x - drag.sx, pt.y - drag.sy) > 5) drag.moved = true;
          if (dt > 0) { drag.vx = dx / dt; drag.vy = dy / dt; }
          drag.lastX = pt.x; drag.lastY = pt.y; drag.lastT = now; drag.lastMoveAt = now;
          b.x = clamp(pt.x + drag.dx, space.left + b.r, space.right - b.r);
          b.y = clamp(pt.y + drag.dy, space.top + b.r, space.bottom - b.r);
        } else if (tapHold && e.pointerId === tapHold.pointerId) {
          const pt = localPoint(e);
          if (Math.hypot(pt.x - tapHold.sx, pt.y - tapHold.sy) > 8) tapHold.moved = true;
        }
      }
      function endBallPointer(e, cancelled) {
        if (drag && e.pointerId === drag.pointerId) {
          const d = drag, b = d.body, now = performance.now();
          const keep = now - d.lastMoveAt < 90;
          b.vx = keep ? clamp(d.vx, -900, 900) * .66 : 0;
          b.vy = keep ? clamp(d.vy, -900, 900) * .66 : 0;
          b.dragging = false;
          if (!d.moved && !cancelled) showQuote('me');
          drag = null;
        }
        if (tapHold && e.pointerId === tapHold.pointerId) {
          const t = tapHold; tapHold = null;
          if (!t.moved && !cancelled) showQuote(t.body.id);
        }
        try { e.currentTarget.releasePointerCapture(e.pointerId); } catch (_) {}
      }
      ballsEl.addEventListener('pointermove', e => { onBallMove(e); });
      ballsEl.addEventListener('pointerup', e => endBallPointer(e, false));
      ballsEl.addEventListener('pointercancel', e => endBallPointer(e, true));
      stage.addEventListener('contextmenu', e => e.preventDefault());

      function hideSay() {
        if (bubble.timer) { clearTimeout(bubble.timer); bubble.timer = 0; }
        bubble.id = null; sayEl.classList.remove('show'); sayEl.setAttribute('aria-hidden', 'true');
      }
      function showQuote(id) {
        const arr = state.quotes[id] || [];
        let text = '';
        if (arr.length) {
          let idx = Math.floor(Math.random() * arr.length);
          if (arr.length > 1 && idx === lastQuoteIndex.get(id)) idx = (idx + 1) % arr.length;
          lastQuoteIndex.set(id, idx); text = arr[idx];
        } else text = '还没有写一句话';
        if (bubble.timer) clearTimeout(bubble.timer);
        bubble.id = id; sayEl.textContent = text; sayEl.classList.add('show'); sayEl.setAttribute('aria-hidden', 'false');
        bubble.w = sayEl.offsetWidth; bubble.h = sayEl.offsetHeight;
        positionBubble();
        bubble.timer = setTimeout(() => { if (bubble.id === id) hideSay(); }, 3400);
      }
      function positionBubble() {
        const b = bubble.id && bodyById(bubble.id); if (!b) return;
        bubble.w = sayEl.offsetWidth; bubble.h = sayEl.offsetHeight;
        let y = b.y - b.r - 12, below = false;
        if (y - bubble.h < space.top) { y = b.y + b.r + 12; below = true; }
        const x = clamp(b.x, bubble.w / 2 + 12, Math.max(bubble.w / 2 + 12, space.w - bubble.w / 2 - 12));
        sayEl.style.left = x + 'px'; sayEl.style.top = y + 'px';
        sayEl.style.transform = 'translate(-50%,' + (below ? '0' : '-100%') + ')';
      }

      function stepSpace(dt, now) {
        if (!space.w) return;
        const meB = bodyById('me');
        if (meB && !(drag && drag.body === meB)) {
          meB.x += meB.vx * dt; meB.y += meB.vy * dt;
          const damp = Math.exp(-5.4 * dt); meB.vx *= damp; meB.vy *= damp;
          if (Math.abs(meB.vx) < 2) meB.vx = 0;
          if (Math.abs(meB.vy) < 2) meB.vy = 0;
        }
        if (meB) {
          bodies.forEach((b) => {
            if (b === meB) return;
            const angle = b.angleBase + Math.sin(now * .00034 + b.phase) * .12;
            const dist = meB.r + b.r + Math.sin(now * .00125 + b.phase) * 3.2 - 1;
            const tx = meB.x + Math.cos(angle) * dist, ty = meB.y + Math.sin(angle) * dist;
            const k = 6.4;
            b.vx += (tx - b.x) * k * dt; b.vy += (ty - b.y) * k * dt;
            const damp = Math.exp(-5.2 * dt); b.vx *= damp; b.vy *= damp;
            b.x += b.vx * dt; b.y += b.vy * dt;
          });
        }
        // soft circle separation
        for (let iter = 0; iter < 2; iter++) {
          for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
            const a = bodies[i], b = bodies[j]; let dx = b.x - a.x, dy = b.y - a.y; let d = Math.hypot(dx, dy) || .01;
            const min = a.r + b.r; if (d >= min) continue;
            const nx = dx / d, ny = dy / d, overlap = min - d;
            const aDrag = drag && drag.body === a, bDrag = drag && drag.body === b;
            const wa = aDrag ? 0 : (a.id === 'me' ? .16 : 1), wb = bDrag ? 0 : (b.id === 'me' ? .16 : 1), wt = wa + wb || 1;
            a.x -= nx * overlap * (wa / wt); a.y -= ny * overlap * (wa / wt);
            b.x += nx * overlap * (wb / wt); b.y += ny * overlap * (wb / wt);
          }
        }
        bodies.forEach(b => {
          if (drag && drag.body === b) return;
          const minX = space.left + b.r, maxX = space.right - b.r, minY = space.top + b.r, maxY = space.bottom - b.r;
          if (b.x < minX) { b.x = minX; if (b.vx < 0) b.vx *= -.44; }
          if (b.x > maxX) { b.x = maxX; if (b.vx > 0) b.vx *= -.44; }
          if (b.y < minY) { b.y = minY; if (b.vy < 0) b.vy *= -.44; }
          if (b.y > maxY) { b.y = maxY; if (b.vy > 0) b.vy *= -.44; }
        });
      }
      function frame(now) {
        raf = 0; if (!active || page !== 'space') return;
        if (!lastFrame) lastFrame = now;
        let dt = (now - lastFrame) / 1000; lastFrame = now; dt = Math.min(Math.max(dt, 0), .04);
        const steps = 2;
        for (let i = 0; i < steps; i++) stepSpace(dt / steps, now);
        renderBodies();
        raf = requestAnimationFrame(frame);
      }
      function startLoop() { if (!active || page !== 'space' || raf) return; lastFrame = 0; raf = requestAnimationFrame(frame); }
      function stopLoop() { if (raf) cancelAnimationFrame(raf); raf = 0; lastFrame = 0; }

      /* ── together: two avatars, local audio, study timer ───────────────── */
      function updateTogether() {
        if (!state.memberIds.includes(state.companionId)) state.companionId = state.memberIds[0] || '';
        paintAvatar(meAvatar, 'me', me); meName.textContent = me.name || '我';
        const p = person(state.companionId);
        if (p) {
          buddyBtn.classList.remove('is-empty'); paintAvatar(buddyAvatar, p.id, p); buddyName.textContent = p.name;
        } else {
          buddyBtn.classList.add('is-empty'); buddyAvatar.style.backgroundImage = 'none'; buddyAvatar.style.backgroundColor = 'rgba(255,255,255,.55)'; buddyAvatar.textContent = '+'; buddyName.textContent = '同伴';
        }
      }
      function openCompanion() {
        companionList.replaceChildren();
        const ids = state.memberIds.filter(id => charById(id));
        companionGoSpace.hidden = ids.length > 0;
        ids.forEach(id => {
          const p = person(id); if (!p) return;
          const b = document.createElement('button'); b.type = 'button'; b.className = 'uv-companion-btn'; b.dataset.cid = id;
          if (state.companionId === id) b.classList.add('is-active');
          const av = document.createElement('span'); av.className = 'uv-companion-avatar'; paintAvatar(av, id, p);
          const nm = document.createElement('span'); nm.className = 'uv-companion-name'; nm.textContent = p.name;
          b.append(av, nm); companionList.append(b);
        });
        openMask(companionMask);
      }
      companionList.addEventListener('click', async (e) => {
        const btn = e.target.closest('.uv-companion-btn'); if (!btn) return;
        state.companionId = btn.dataset.cid; await persist(); updateTogether(); closeMask(companionMask);
      });
      companionBtn.addEventListener('click', openCompanion);
      buddyBtn.addEventListener('click', openCompanion);
      companionGoSpace.addEventListener('click', () => { closeMask(companionMask); setPage('space'); setTimeout(openDecorate, 60); });

      function releaseAudioUrl() { if (audioUrl) { URL.revokeObjectURL(audioUrl); audioUrl = ''; } }
      function loadAudioTrack() {
        audioEl.pause(); releaseAudioUrl(); audioEl.removeAttribute('src');
        try { audioEl.load(); } catch (_) {}
        if (state.track && state.track.blob) { audioUrl = URL.createObjectURL(state.track.blob); audioEl.src = audioUrl; try { audioEl.load(); } catch (_) {} }
        syncAudioUI();
      }
      function syncAudioUI() {
        const track = state.track;
        trackName.textContent = track ? track.name : '还没有选歌';
        audioPick.textContent = track ? '换一首' : '选一首歌';
        playToggle.disabled = !track;
        playToggle.textContent = audioEl.paused ? '▶' : 'Ⅱ';
        playToggle.setAttribute('aria-label', audioEl.paused ? '播放' : '暂停');
        audioStop.hidden = !track;
        together.classList.toggle('is-playing', !!track && !audioEl.paused && togetherMode === 'listen');
      }
      function pauseAudio() { if (!audioEl.paused) audioEl.pause(); syncAudioUI(); }
      audioEl.addEventListener('play', syncAudioUI);
      audioEl.addEventListener('pause', syncAudioUI);
      audioEl.addEventListener('error', () => { if (state.track && active) showToast('这首歌播放不了，换一首试试'); });
      playToggle.addEventListener('click', async () => {
        if (!state.track) return;
        try { if (audioEl.paused) await audioEl.play(); else audioEl.pause(); }
        catch (_) { showToast('这首歌播放不了，换一首试试'); }
        syncAudioUI();
      });
      audioStop.addEventListener('click', () => { audioEl.pause(); try { audioEl.currentTime = 0; } catch (_) {} syncAudioUI(); });
      audioInput.addEventListener('change', async () => {
        const f = audioInput.files && audioInput.files[0]; audioInput.value = ''; if (!f) return;
        state.track = { name: f.name.replace(/\.[^.]+$/, ''), mime: f.type || 'audio/mpeg', blob: f };
        await persist(); loadAudioTrack();
        try { await audioEl.play(); } catch (_) {}
        syncAudioUI();
      });

      function setTogetherMode(mode) {
        togetherMode = mode === 'study' ? 'study' : 'listen';
        modeBtns.forEach(b => { const on = b.dataset.mode === togetherMode; b.classList.toggle('is-active', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
        listenPanel.hidden = togetherMode !== 'listen'; studyPanel.hidden = togetherMode !== 'study';
        together.dataset.mode = togetherMode;
        if (togetherMode === 'study') pauseAudio(); else pauseStudy();
        syncAudioUI(); renderStudyUI();
      }
      modeBtns.forEach(b => b.addEventListener('click', () => setTogetherMode(b.dataset.mode)));
      function fmtTime(seconds) { const s = Math.max(0, Math.ceil(seconds)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); }
      function updateDurationButtons() {
        $$('#uvDurations button').forEach(b => { const on = Number(b.dataset.min) * 60 === study.duration; b.classList.toggle('is-active', on); b.disabled = study.running; b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      }
      function renderStudyUI() {
        const rem = study.running ? Math.max(0, (study.endAt - Date.now()) / 1000) : study.remaining;
        timerText.textContent = fmtTime(rem);
        const progress = clamp(1 - rem / Math.max(1, study.duration), 0, 1);
        timerFace.style.setProperty('--uv-progress', (progress * 360).toFixed(1) + 'deg');
        timerToggle.textContent = study.running ? '暂停' : (study.done ? '再来一轮' : (study.remaining < study.duration - .2 ? '继续' : '开始'));
        timerReset.disabled = !study.running && !study.done && study.remaining >= study.duration - .2;
        timerDone.hidden = !study.done;
        updateDurationButtons();
        timerFace.classList.toggle('is-running', study.running);
      }
      function studyTick() {
        if (!study.running) return;
        const left = (study.endAt - Date.now()) / 1000;
        if (left <= 0) {
          study.remaining = 0; study.running = false; study.done = true; clearInterval(study.timer); study.timer = 0;
        } else study.remaining = left;
        renderStudyUI();
      }
      function pauseStudy() {
        if (!study.running) return;
        study.remaining = Math.max(0, (study.endAt - Date.now()) / 1000);
        study.running = false; clearInterval(study.timer); study.timer = 0; renderStudyUI();
      }
      function resetStudy() {
        clearInterval(study.timer); study.timer = 0; study.running = false; study.done = false; study.remaining = study.duration; renderStudyUI();
      }
      timerToggle.addEventListener('click', () => {
        if (study.running) { pauseStudy(); return; }
        if (study.done || study.remaining <= .01) { study.remaining = study.duration; study.done = false; }
        study.running = true; study.endAt = Date.now() + study.remaining * 1000;
        clearInterval(study.timer); study.timer = setInterval(studyTick, 250); renderStudyUI();
      });
      timerReset.addEventListener('click', resetStudy);
      durations.addEventListener('click', (e) => {
        const b = e.target.closest('button[data-min]'); if (!b || study.running) return;
        study.duration = Number(b.dataset.min) * 60; study.remaining = study.duration; study.done = false; renderStudyUI();
      });

      /* ── pages / nav / top actions ───────────────────── */
      function setPage(next, initial) {
        if (!PAGE_TITLES[next]) next = 'space';
        const prev = page; page = next; view.dataset.page = next;
        $$('.uv-page', view).forEach(p => { const on = p.dataset.uvPage === next; p.hidden = !on; p.classList.toggle('is-active', on); });
        $$('#uvNav [data-uv-go]').forEach(b => { const on = b.dataset.uvGo === next; b.classList.toggle('is-active', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
        pageTitle.textContent = PAGE_TITLES[next];
        if (prev === 'together' && next !== 'together') { pauseAudio(); pauseStudy(); }
        if (next !== 'space') { hideSay(); stopLoop(); }
        if (next === 'space') { requestAnimationFrame(() => { if (!active || page !== 'space') return; resizeSpace(); if (!raf) { syncBodies(false); startLoop(); } else startLoop(); }); }
        if (next === 'together') { if (active) { updateTogether(); syncAudioUI(); renderStudyUI(); } }
        if (next === 'boards' && active) requestAnimationFrame(() => { if (page === 'boards' && boardDeck.clientWidth) boardDeck.scrollLeft = currentBoard * boardDeck.clientWidth; });
        if (next === 'journal' && active) requestAnimationFrame(() => { if (page === 'journal' && journalDeck.clientWidth) journalDeck.scrollLeft = currentJournal * journalDeck.clientWidth; });
      }
      nav.addEventListener('click', (e) => { const b = e.target.closest('[data-uv-go]'); if (b) setPage(b.dataset.uvGo); });
      backBtn.addEventListener('click', () => goBack('space'));
      boardEditBtn.addEventListener('click', openBoardMenu);
      journalEditBtn.addEventListener('click', () => { const p = state.journalPages[currentJournal]; if (p) openJournalEditor(p.id); });
      boardNewBtn.addEventListener('click', () => openTemplateChooser({ mode: 'new' }));
      journalNewBtn.addEventListener('click', () => openJournalEditor(''));
      $('#uvBoardEmptyNew').addEventListener('click', () => openTemplateChooser({ mode: 'new' }));
      $('#uvJournalEmptyNew').addEventListener('click', () => openJournalEditor(''));

      /* ── decorate sheet ─────────────────────────────── */
      function ensureQuote(draft, id) { if (!Array.isArray(draft.quotes[id])) draft.quotes[id] = []; return draft.quotes[id]; }
      function openDecorate() {
        decoratedDraft = { memberIds: [...state.memberIds], background: state.background, bgPreset: state.bgPreset, ballImages: { ...state.ballImages }, quotes: cloneQuotes(state.quotes) };
        ensureQuote(decoratedDraft, 'me'); decoratedDraft.memberIds.forEach(id => ensureQuote(decoratedDraft, id));
        quoteEditingId = decoratedDraft.memberIds.includes(quoteEditingId) || quoteEditingId === 'me' ? quoteEditingId : 'me';
        renderDecorator();
        openMask(decorateMask);
      }
      function closeDecorate() { decoratedDraft = null; closeMask(decorateMask); }
      function renderDecorator() {
        if (!decoratedDraft) return;
        renderBgChoices(); renderMemberList(); renderSkinList(); renderQuoteTabs(); renderQuoteRows();
        memberCount.textContent = decoratedDraft.memberIds.length + ' / ' + MAX_CHARS;
      }
      function paintBgPreview() { if (!decoratedDraft) return; paintBg(bgPreview, decoratedDraft.bgPreset, decoratedDraft.background); bgPreview.classList.toggle('has-photo', !!decoratedDraft.background); }
      function renderBgChoices() {
        bgPresets.replaceChildren();
        BG_ORDER.forEach((key) => {
          const b = document.createElement('button'); b.type = 'button'; b.className = 'uv-bg-swatch'; b.dataset.bg = key;
          b.style.background = BG_PRESETS[key].css; b.title = BG_PRESETS[key].name; b.setAttribute('aria-label', BG_PRESETS[key].name);
          const on = !decoratedDraft.background && decoratedDraft.bgPreset === key; b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
          bgPresets.append(b);
        });
        paintBgPreview();
      }
      bgPresets.addEventListener('click', (e) => {
        const b = e.target.closest('.uv-bg-swatch'); if (!b || !decoratedDraft) return;
        decoratedDraft.bgPreset = b.dataset.bg; decoratedDraft.background = ''; renderBgChoices();
      });
      $('#uvBgDefault').addEventListener('click', () => { if (!decoratedDraft) return; decoratedDraft.bgPreset = 'mist'; decoratedDraft.background = ''; renderBgChoices(); });
      bgInput.addEventListener('change', async () => {
        const f = bgInput.files && bgInput.files[0]; bgInput.value = ''; if (!f || !decoratedDraft) return;
        try { decoratedDraft.background = await compressImage(f, { maxSide: 1600, quality: .84 }); renderBgChoices(); }
        catch (err) { showToast(imageError(err)); }
      });
      function renderMemberList() {
        memberList.replaceChildren();
        const all = characters;
        if (!all.length) { const p = document.createElement('div'); p.className = 'uv-empty-note'; p.textContent = '还没有角色'; memberList.append(p); return; }
        all.forEach(c => {
          const on = decoratedDraft.memberIds.includes(c.id);
          const b = document.createElement('button'); b.type = 'button'; b.className = 'uv-member'; b.dataset.member = c.id; b.setAttribute('aria-pressed', on ? 'true' : 'false');
          const av = document.createElement('span'); av.className = 'uv-member-avatar'; paintAvatar(av, c.id, c, decoratedDraft.ballImages[c.id]);
          const nm = document.createElement('span'); nm.className = 'uv-member-name'; nm.textContent = c.name;
          const tick = document.createElement('span'); tick.className = 'uv-member-tick'; tick.textContent = on ? '✓' : '＋';
          b.append(av, nm, tick); memberList.append(b);
        });
      }
      memberList.addEventListener('click', (e) => {
        const b = e.target.closest('.uv-member'); if (!b || !decoratedDraft) return;
        const id = b.dataset.member;
        if (decoratedDraft.memberIds.includes(id)) {
          decoratedDraft.memberIds = decoratedDraft.memberIds.filter(x => x !== id);
          if (quoteEditingId === id) quoteEditingId = 'me';
        } else {
          if (decoratedDraft.memberIds.length >= MAX_CHARS) { showToast('最多放 ' + MAX_CHARS + ' 颗角色球'); return; }
          decoratedDraft.memberIds.push(id); ensureQuote(decoratedDraft, id);
        }
        renderDecorator();
      });
      function activeDraftIds() { return ['me', ...decoratedDraft.memberIds]; }
      function renderSkinList() {
        skinList.replaceChildren();
        activeDraftIds().forEach(id => {
          const p = person(id); if (!p) return;
          const row = document.createElement('div'); row.className = 'uv-skin-row';
          const av = document.createElement('span'); av.className = 'uv-skin-avatar'; paintAvatar(av, id, p, decoratedDraft.ballImages[id] || '');
          const nm = document.createElement('span'); nm.className = 'uv-skin-name'; nm.textContent = p.name;
          const pick = document.createElement('button'); pick.type = 'button'; pick.className = 'uv-mini-btn'; pick.dataset.skin = id; pick.textContent = '换图';
          row.append(av, nm, pick);
          if (decoratedDraft.ballImages[id]) { const reset = document.createElement('button'); reset.type = 'button'; reset.className = 'uv-mini-btn is-quiet'; reset.dataset.skinReset = id; reset.textContent = '用头像'; row.append(reset); }
          skinList.append(row);
        });
      }
      skinList.addEventListener('click', (e) => {
        const pick = e.target.closest('[data-skin]'); const reset = e.target.closest('[data-skin-reset]');
        if (pick) { skinTargetId = pick.dataset.skin; skinFile.value = ''; skinFile.click(); }
        else if (reset) { delete decoratedDraft.ballImages[reset.dataset.skinReset]; renderDecorator(); }
      });
      skinFile.addEventListener('change', async () => {
        const f = skinFile.files && skinFile.files[0]; skinFile.value = ''; if (!f || !decoratedDraft || !skinTargetId) return;
        try { decoratedDraft.ballImages[skinTargetId] = await compressImage(f, { maxSide: 640, quality: .86 }); renderDecorator(); }
        catch (err) { showToast(imageError(err)); }
      });
      function renderQuoteTabs() {
        quoteTabs.replaceChildren();
        activeDraftIds().forEach(id => {
          const p = person(id); if (!p) return;
          const b = document.createElement('button'); b.type = 'button'; b.className = 'uv-quote-who-btn'; b.dataset.qid = id; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', id === quoteEditingId ? 'true' : 'false');
          const av = document.createElement('span'); av.className = 'uv-quote-who-avatar'; paintAvatar(av, id, p, decoratedDraft.ballImages[id] || '');
          const nm = document.createElement('span'); nm.textContent = p.name;
          b.append(av, nm); quoteTabs.append(b);
        });
      }
      quoteTabs.addEventListener('click', (e) => { const b = e.target.closest('[data-qid]'); if (!b) return; quoteEditingId = b.dataset.qid; renderQuoteTabs(); renderQuoteRows(); });
      function renderQuoteRows() {
        if (!decoratedDraft) return;
        const list = ensureQuote(decoratedDraft, quoteEditingId); quoteRows.replaceChildren();
        list.forEach((text, i) => {
          const row = document.createElement('div'); row.className = 'uv-quote-row';
          const input = document.createElement('input'); input.type = 'text'; input.maxLength = 140; input.value = text; input.dataset.qindex = i; input.placeholder = '写一句…'; input.autocomplete = 'off'; input.setAttribute('aria-label', '第 ' + (i + 1) + ' 句');
          const del = document.createElement('button'); del.type = 'button'; del.className = 'uv-quote-del'; del.dataset.qdelete = i; del.setAttribute('aria-label', '删掉这一句'); del.textContent = '×';
          row.append(input, del); quoteRows.append(row);
        });
        quoteAdd.disabled = list.length >= 40;
      }
      quoteRows.addEventListener('input', (e) => {
        const inp = e.target.closest('input[data-qindex]'); if (!inp || !decoratedDraft) return;
        ensureQuote(decoratedDraft, quoteEditingId)[Number(inp.dataset.qindex)] = inp.value;
      });
      quoteRows.addEventListener('click', (e) => {
        const b = e.target.closest('[data-qdelete]'); if (!b || !decoratedDraft) return;
        ensureQuote(decoratedDraft, quoteEditingId).splice(Number(b.dataset.qdelete), 1); renderQuoteRows();
      });
      quoteAdd.addEventListener('click', () => {
        if (!decoratedDraft) return; const list = ensureQuote(decoratedDraft, quoteEditingId); if (list.length >= 40) return;
        list.push(''); renderQuoteRows(); const inputs = $$('input[data-qindex]', quoteRows); if (inputs.length) inputs[inputs.length - 1].focus();
      });
      decorateBtn.addEventListener('click', openDecorate);
      $('#uvDecorateClose').addEventListener('click', closeDecorate);
      $('#uvDecorateCancel').addEventListener('click', closeDecorate);
      $('#uvGoRoles').addEventListener('click', () => { closeDecorate(); navigate('role'); });
      decorateForm.addEventListener('submit', async (e) => {
        e.preventDefault(); if (!decoratedDraft) return;
        state.memberIds = decoratedDraft.memberIds.filter(id => charById(id)).slice(0, MAX_CHARS);
        state.background = decoratedDraft.background; state.bgPreset = decoratedDraft.bgPreset;
        state.ballImages = {}; activeIds().forEach(id => { if (decoratedDraft.ballImages[id]) state.ballImages[id] = decoratedDraft.ballImages[id]; });
        const cleanQuotes = {};
        Object.entries(decoratedDraft.quotes || {}).forEach(([id, arr]) => { cleanQuotes[id] = quoteList(arr); });
        state.quotes = cleanQuotes;
        if (!state.memberIds.includes(state.companionId)) state.companionId = state.memberIds[0] || '';
        await persist(); applyBackground(); syncBodies(false); updateTogether(); decoratedDraft = null; closeMask(decorateMask);
      });

      /* ── pain board wall ───────────────────────────── */
      function makeBoardNode(template, photos, preview) {
        const tpl = BOARD_TEMPLATES[template];
        const board = document.createElement(preview ? 'div' : 'div'); board.className = 'uv-board uv-board-' + tpl.shape; board.dataset.template = template;
        tpl.slots.forEach((s, i) => {
          const el = document.createElement(preview ? 'span' : 'button'); if (!preview) el.type = 'button';
          el.className = 'uv-slot' + (s.round ? ' is-round' : '') + (photos && photos[i] ? ' has-photo' : ' is-empty');
          if (!preview) { el.dataset.slot = i; el.setAttribute('aria-label', photos && photos[i] ? '照片 ' + (i + 1) : '添加照片'); }
          el.style.left = s.x + '%'; el.style.top = s.y + '%'; el.style.width = s.w + '%'; el.style.height = s.h + '%';
          if (photos && photos[i]) el.style.backgroundImage = 'url("' + photos[i] + '")';
          board.append(el);
        });
        return board;
      }
      function renderDots(container, count, active) {
        container.replaceChildren();
        for (let i = 0; i < count; i++) {
          const b = document.createElement('button'); b.type = 'button'; b.className = 'uv-dot' + (i === active ? ' is-active' : ''); b.dataset.index = i;
          b.setAttribute('aria-label', '第 ' + (i + 1) + ' 页'); if (i === active) b.setAttribute('aria-current', 'true'); container.append(b);
        }
      }
      function updateDots(container, active) { $$('button[data-index]', container).forEach(b => { const on = Number(b.dataset.index) === active; b.classList.toggle('is-active', on); if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); }); }
      function renderBoardDeck() {
        const has = state.boards.length > 0;
        boardEmpty.hidden = has; boardDeck.hidden = !has; boardDots.hidden = !has;
        boardEditBtn.hidden = !has;
        if (!has) { boardDeck.replaceChildren(); boardDots.replaceChildren(); currentBoard = 0; return; }
        currentBoard = clamp(currentBoard, 0, state.boards.length - 1);
        const frag = document.createDocumentFragment();
        state.boards.forEach((b, i) => {
          const slide = document.createElement('div'); slide.className = 'uv-board-slide'; slide.dataset.boardId = b.id;
          const wrap = document.createElement('div'); wrap.className = 'uv-board-wrap'; wrap.append(makeBoardNode(b.template, b.photos, false));
          slide.append(wrap); frag.append(slide);
        });
        boardDeck.replaceChildren(frag); renderDots(boardDots, state.boards.length, currentBoard);
        if (page === 'boards' && boardDeck.clientWidth) boardDeck.scrollLeft = currentBoard * boardDeck.clientWidth;
      }
      function syncBoardIndex() {
        const i = clamp(Math.round(boardDeck.scrollLeft / Math.max(1, boardDeck.clientWidth)), 0, Math.max(0, state.boards.length - 1));
        if (i !== currentBoard) { currentBoard = i; updateDots(boardDots, i); }
      }
      boardDeck.addEventListener('scroll', () => { if (page === 'boards') requestAnimationFrame(syncBoardIndex); }, { passive: true });
      boardDots.addEventListener('click', (e) => {
        const b = e.target.closest('button[data-index]'); if (!b) return; const i = Number(b.dataset.index); currentBoard = i; boardDeck.scrollTo({ left: i * boardDeck.clientWidth, behavior: 'smooth' }); updateDots(boardDots, i);
      });
      function currentBoardData() { return state.boards[currentBoard] || null; }
      function openTemplateChooser(context) {
        templateCtx = context || { mode: 'new' };
        templateGrid.replaceChildren();
        BOARD_ORDER.forEach(key => {
          const tpl = BOARD_TEMPLATES[key];
          const card = document.createElement('button'); card.type = 'button'; card.className = 'uv-template-card'; card.dataset.template = key;
          const preview = makeBoardNode(key, [], true); preview.classList.add('uv-template-board');
          const nm = document.createElement('span'); nm.className = 'uv-template-name'; nm.textContent = tpl.name;
          card.append(preview, nm); templateGrid.append(card);
        });
        openMask(templateMask);
      }
      templateGrid.addEventListener('click', async (e) => {
        const card = e.target.closest('.uv-template-card'); if (!card || !templateCtx) return;
        const key = card.dataset.template, tpl = BOARD_TEMPLATES[key];
        if (!tpl) return;
        if (templateCtx.mode === 'new') {
          if (state.boards.length >= MAX_BOARDS) { showToast('痛板已经很多啦'); return; }
          state.boards.push({ id: makeId('board'), template: key, photos: Array(tpl.slots.length).fill('') });
          currentBoard = state.boards.length - 1;
        } else if (templateCtx.mode === 'replace') {
          const idx = state.boards.findIndex(b => b.id === templateCtx.boardId); if (idx < 0) return;
          const old = state.boards[idx]; if (old.template === key) { closeMask(templateMask); return; }
          if (old.photos.some(Boolean) && !window.confirm('换背板后，放不下的照片会被拿掉。继续吗？')) return;
          state.boards[idx] = { ...old, template: key, photos: Array.from({ length: tpl.slots.length }, (_, i) => old.photos[i] || '') };
          currentBoard = idx;
        }
        templateCtx = null; await persist(); closeMask(templateMask); renderBoardDeck(); if (page === 'boards') boardDeck.scrollLeft = currentBoard * boardDeck.clientWidth;
      });
      $('#uvTemplateClose').addEventListener('click', () => { templateCtx = null; closeMask(templateMask); });
      function openBoardMenu() {
        const b = currentBoardData(); if (!b) return; boardMenuId = b.id; openMask(boardMenuMask);
      }
      $('#uvBoardMenuClose').addEventListener('click', () => closeMask(boardMenuMask));
      boardMenuChange.addEventListener('click', () => { if (!boardMenuId) return; closeMask(boardMenuMask); openTemplateChooser({ mode: 'replace', boardId: boardMenuId }); });
      boardMenuDelete.addEventListener('click', async () => {
        const idx = state.boards.findIndex(b => b.id === boardMenuId); if (idx < 0) return;
        if (!window.confirm('删除这块痛板？')) return;
        state.boards.splice(idx, 1); currentBoard = clamp(idx, 0, Math.max(0, state.boards.length - 1)); boardMenuId = '';
        await persist(); closeMask(boardMenuMask); renderBoardDeck();
      });
      boardDeck.addEventListener('click', (e) => {
        const slot = e.target.closest('.uv-slot'); if (!slot) return;
        const slide = slot.closest('.uv-board-slide'); if (!slide) return;
        const b = state.boards.find(x => x.id === slide.dataset.boardId); if (!b) return;
        const idx = Number(slot.dataset.slot); if (!Number.isInteger(idx)) return;
        activeSlot = { boardId: b.id, index: idx };
        if (b.photos[idx]) openSlotMenu(); else chooseBoardPhoto();
      });
      function chooseBoardPhoto() { boardFile.value = ''; boardFile.click(); }
      function openSlotMenu() {
        if (!activeSlot) return; const b = state.boards.find(x => x.id === activeSlot.boardId); const photo = b && b.photos[activeSlot.index];
        if (!photo) { closeMask(slotMask); return; }
        slotPreview.style.backgroundImage = 'url("' + photo + '")'; openMask(slotMask);
      }
      $('#uvSlotClose').addEventListener('click', () => closeMask(slotMask));
      slotReplace.addEventListener('click', () => { closeMask(slotMask); chooseBoardPhoto(); });
      slotClear.addEventListener('click', async () => {
        if (!activeSlot) return; const b = state.boards.find(x => x.id === activeSlot.boardId); if (!b) return;
        b.photos[activeSlot.index] = ''; activeSlot = null; await persist(); closeMask(slotMask); renderBoardDeck();
      });
      boardFile.addEventListener('change', async () => {
        const f = boardFile.files && boardFile.files[0]; boardFile.value = ''; if (!f || !activeSlot) return;
        try {
          const data = await compressImage(f, { maxSide: 1200, quality: .84 });
          const b = state.boards.find(x => x.id === activeSlot.boardId); if (!b) return;
          b.photos[activeSlot.index] = data; currentBoard = Math.max(0, state.boards.findIndex(x => x.id === b.id));
          await persist(); renderBoardDeck();
        } catch (err) { showToast(imageError(err)); }
      });

      /* ── journal ───────────────────────────────────── */
      function renderJournalDeck() {
        const pages = state.journalPages; const has = pages.length > 0;
        journalEmpty.hidden = has; journalDeck.hidden = !has; journalDots.hidden = !has; journalEditBtn.hidden = !has;
        if (!has) { journalDeck.replaceChildren(); journalDots.replaceChildren(); currentJournal = 0; return; }
        currentJournal = clamp(currentJournal, 0, pages.length - 1);
        const frag = document.createDocumentFragment();
        pages.forEach((p) => {
          const slide = document.createElement('div'); slide.className = 'uv-journal-slide'; slide.dataset.pageId = p.id;
          const article = document.createElement('article'); article.className = 'uv-journal-page uv-paper-' + p.paper; article.dataset.pageId = p.id;
          const inner = document.createElement('div'); inner.className = 'uv-journal-inner';
          if (p.date) { const d = document.createElement('div'); d.className = 'uv-journal-date'; d.textContent = p.date.replace(/-/g, '.'); inner.append(d); }
          if (p.title) { const h = document.createElement('h3'); h.className = 'uv-journal-heading'; h.textContent = p.title; inner.append(h); }
          const body = document.createElement('div'); body.className = 'uv-journal-body'; body.textContent = p.body || ''; inner.append(body);
          if (p.photos.length) {
            const ph = document.createElement('div'); ph.className = 'uv-journal-photos n' + p.photos.length;
            p.photos.forEach(src => { const img = document.createElement('img'); img.src = src; img.alt = '手账照片'; img.draggable = false; ph.append(img); });
            inner.append(ph);
          }
          article.append(inner); slide.append(article); frag.append(slide);
        });
        journalDeck.replaceChildren(frag); renderDots(journalDots, pages.length, currentJournal);
        if (page === 'journal' && journalDeck.clientWidth) journalDeck.scrollLeft = currentJournal * journalDeck.clientWidth;
      }
      function syncJournalIndex() {
        const i = clamp(Math.round(journalDeck.scrollLeft / Math.max(1, journalDeck.clientWidth)), 0, Math.max(0, state.journalPages.length - 1));
        if (i !== currentJournal) { currentJournal = i; updateDots(journalDots, i); }
      }
      journalDeck.addEventListener('scroll', () => { if (page === 'journal') requestAnimationFrame(syncJournalIndex); }, { passive: true });
      journalDots.addEventListener('click', (e) => {
        const b = e.target.closest('button[data-index]'); if (!b) return; const i = Number(b.dataset.index); currentJournal = i; journalDeck.scrollTo({ left: i * journalDeck.clientWidth, behavior: 'smooth' }); updateDots(journalDots, i);
      });
      function syncPaperOptions() {
        $$('.uv-paper-option', $('#uvPaperOptions')).forEach(b => { const on = journalDraft && b.dataset.paper === journalDraft.paper; b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      }
      function renderJournalPhotoList() {
        journalPhotoList.replaceChildren(); if (!journalDraft) return;
        journalDraft.photos.forEach((src, i) => {
          const cell = document.createElement('div'); cell.className = 'uv-editor-photo'; cell.style.backgroundImage = 'url("' + src + '")';
          const rm = document.createElement('button'); rm.type = 'button'; rm.className = 'uv-editor-photo-remove'; rm.dataset.phdel = i; rm.setAttribute('aria-label', '拿掉这张照片'); rm.textContent = '×';
          cell.append(rm); journalPhotoList.append(cell);
        });
        journalPhotoCount.textContent = journalDraft.photos.length + ' / ' + MAX_JOURNAL_PHOTOS;
      }
      function openJournalEditor(pageId) {
        const existing = pageId ? state.journalPages.find(p => p.id === pageId) : null;
        journalEditingId = existing ? existing.id : '';
        journalDraft = { paper: existing ? existing.paper : 'lined', photos: existing ? [...existing.photos] : [] };
        journalTitle.textContent = existing ? '改一页' : '写一页';
        journalDate.value = existing ? existing.date : todayISO();
        journalTitleInput.value = existing ? existing.title : '';
        journalBody.value = existing ? existing.body : '';
        journalDelete.hidden = !existing;
        syncPaperOptions(); renderJournalPhotoList(); openMask(journalMask);
      }
      $('#uvPaperOptions').addEventListener('click', (e) => {
        const b = e.target.closest('.uv-paper-option'); if (!b || !journalDraft) return;
        journalDraft.paper = b.dataset.paper; syncPaperOptions();
      });
      journalPhotoList.addEventListener('click', (e) => {
        const b = e.target.closest('[data-phdel]'); if (!b || !journalDraft) return;
        journalDraft.photos.splice(Number(b.dataset.phdel), 1); renderJournalPhotoList();
      });
      journalFile.addEventListener('change', async () => {
        const files = Array.from(journalFile.files || []); journalFile.value = ''; if (!files.length || !journalDraft) return;
        const room = MAX_JOURNAL_PHOTOS - journalDraft.photos.length;
        if (room <= 0) { showToast('最多放三张照片'); return; }
        if (files.length > room) showToast('最多放三张照片');
        for (const f of files.slice(0, room)) {
          try { journalDraft.photos.push(await compressImage(f, { maxSide: 1100, quality: .84 })); }
          catch (err) { showToast(imageError(err)); }
        }
        renderJournalPhotoList();
      });
      $('#uvJournalClose').addEventListener('click', () => { journalDraft = null; closeMask(journalMask); });
      $('#uvJournalCancel').addEventListener('click', () => { journalDraft = null; closeMask(journalMask); });
      journalDelete.addEventListener('click', async () => {
        if (!journalEditingId) return;
        if (!window.confirm('删掉这页手账？')) return;
        const idx = state.journalPages.findIndex(p => p.id === journalEditingId);
        state.journalPages = state.journalPages.filter(p => p.id !== journalEditingId);
        currentJournal = clamp(idx < 0 ? 0 : idx, 0, Math.max(0, state.journalPages.length - 1));
        journalEditingId = ''; journalDraft = null; await persist(); closeMask(journalMask); renderJournalDeck();
      });
      journalForm.addEventListener('submit', async (e) => {
        e.preventDefault(); if (!journalDraft) return;
        const title = journalTitleInput.value.trim(), body = journalBody.value.trim(), date = journalDate.value || '', paper = journalDraft.paper;
        if (!title && !body && !journalDraft.photos.length) { showToast('先写一点内容再保存'); return; }
        if (journalEditingId) {
          const p = state.journalPages.find(x => x.id === journalEditingId); if (!p) return;
          Object.assign(p, { title, body, date, paper, photos: [...journalDraft.photos] }); currentJournal = Math.max(0, state.journalPages.findIndex(x => x.id === p.id));
        } else {
          if (state.journalPages.length >= MAX_JOURNAL_PAGES) { showToast('手账本已经满啦'); return; }
          state.journalPages.push({ id: makeId('page'), title, body, date, paper, photos: [...journalDraft.photos] });
          currentJournal = state.journalPages.length - 1;
        }
        journalEditingId = ''; journalDraft = null; await persist(); closeMask(journalMask); renderJournalDeck(); if (page === 'journal') journalDeck.scrollLeft = currentJournal * journalDeck.clientWidth;
      });

      /* ── wiring / enter / leave ─────────────────────── */
      window.addEventListener('resize', () => { if (active && page === 'space') resizeSpace(); });
      document.addEventListener('keydown', (e) => {
        if (!active || e.key !== 'Escape') return;
        const shown = allMasks.find(m => m.classList.contains('show'));
        if (shown) { dismissMask(shown); }
      });
      function ensureValidState() {
        state.memberIds = state.memberIds.filter(id => charById(id)).slice(0, MAX_CHARS);
        if (!state.companionId || !state.memberIds.includes(state.companionId)) state.companionId = state.memberIds[0] || '';
      }
      async function enter() {
        active = true; api.active = true; window.AIMEUniverse._active = api;
        closeAllMasks(); lastQuoteIndex = new Map(); drag = null; tapHold = null;
        refreshPeople();
        try {
          state = normalizeState(await dbGet('main'));
          if (!active) return;
          ensureValidState();
          if (!state.initialized) { state.initialized = true; state.memberIds = characters.slice(0, MAX_CHARS).map(c => c.id); ensureValidState(); }
          await persist();
        } catch (err) { console.error(err); showToast('爱宇宙没打开，再试一次'); }
        if (!active) return;
        applyBackground(); updateTogether(); loadAudioTrack(); renderBoardDeck(); renderJournalDeck();
        setTogetherMode('listen'); renderStudyUI();
        page = 'space'; setPage('space', true);
        syncBodies(true);
        startLoop();
      }
      api.enter = enter;
      api.leave = () => {
        active = false; api.active = false; stopLoop();
        if (drag) drag = null; tapHold = null; bodies.forEach(b => { b.dragging = false; });
        hideSay(); pauseAudio(); pauseStudy(); closeAllMasks();
      };
      api.state = () => state;
      api.page = () => page;
      api.debug = () => ({ page, bodies: bodies.map(b => ({ id: b.id, x: Math.round(b.x), y: Math.round(b.y), r: b.r, vx: Math.round(b.vx), vy: Math.round(b.vy) })), study: { duration: study.duration, remaining: study.remaining, running: study.running, done: study.done }, togetherMode, currentBoard, currentJournal });
      return api;
    },
  };
})();
