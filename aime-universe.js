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
  const MAX_JOURNAL_PHOTOS = 6;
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
  const PAGE_DEFAULT_BG = { space: 'mist', together: 'lilac', boards: 'peach', journal: 'sand' };
  const FOREGROUNDS = { none: '无', snowforest: '雪林' };

  const BOARD_TEMPLATES = {
    ribbon: {
      name: '奶油丝带', shape: 'rect', slots: [
        { x: 9.5, y: 32.5, w: 34, h: 22.7, round: true }, { x: 56.5, y: 32.5, w: 34, h: 22.7, round: true },
        { x: 9.5, y: 61.5, w: 34, h: 22.7, round: true }, { x: 56.5, y: 61.5, w: 34, h: 22.7, round: true },
      ],
    },
    kraft: {
      name: '牛皮软木', shape: 'rect', slots: [
        { x: 7, y: 5.5, w: 38, h: 25.4 }, { x: 54, y: 5.5, w: 38, h: 25.4 },
        { x: 7, y: 37.5, w: 38, h: 25.4 }, { x: 54, y: 37.5, w: 38, h: 25.4 },
        { x: 7, y: 69.5, w: 38, h: 25.4 }, { x: 54, y: 69.5, w: 38, h: 25.4 },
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
    art: {
      name: 'AIME花框', shape: 'art', slots: [
        { x: 13.2, y: 11.75, w: 32.8, h: 31.0 },
        { x: 58.55, y: 53.7, w: 31.0, h: 33.3, round: true },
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
    seasalt: {
      name: 'AIME海盐黑巧', shape: 'art', slots: [
        { x: 4.2, y: 4.0, w: 45.9, h: 20.1 },
        { x: 1.9, y: 32.1, w: 17.5, h: 12.9 },
        { x: 29.8, y: 42.1, w: 18.3, h: 13.9 },
        { x: 51.1, y: 26.4, w: 45.9, h: 34.3, round: true },
        { x: 3.4, y: 64.9, w: 27.0, h: 26.6 },
        { x: 25.7, y: 76.2, w: 24.4, h: 20.6 },
        { x: 53.5, y: 66.7, w: 43.5, h: 24.3 },
      ],
    },
    snow: {
      name: '初雪双照', shape: 'rect', slots: [
        { x: 16, y: 34, w: 31, h: 31 },
        { x: 53, y: 34, w: 31, h: 31 },
      ],
    },
  };
  const BOARD_ORDER = ['kraft', 'polaroid', 'check', 'art', 'seasalt', 'snow'];
  const PAGE_TITLES = { space: '小星球', together: '同频', boards: '痛板墙', journal: '手账本' };
  const AVATAR_BG = ['#D4E5E0', '#EDDCD0', '#DCDCF0', '#F2E3BC', '#E1E8D0', '#F0D8E0', '#D5E2EF', '#E7D7E7'];
  const JOURNAL_INKS = { ink: '#4b4138', brown: '#6d5042', rose: '#a36773', green: '#48685c', blue: '#4e6681' };
  const JOURNAL_INK_ORDER = ['ink', 'brown', 'rose', 'green', 'blue'];
  const JOURNAL_FONTS = { sans: '标准', serif: '宋体', kai: '楷体' };
  const JOURNAL_FONT_ORDER = ['sans', 'serif', 'kai'];
  const JOURNAL_LAYOUTS = { polaroid: '白边', soft: '圆角', round: '圆片' };
  const JOURNAL_LAYOUT_ORDER = ['polaroid', 'soft', 'round'];
  const JOURNAL_TEXT_KINDS = { date: '日期', title: '标题', body: '正文' };
  const JOURNAL_TEXT_ORDER = ['date', 'title', 'body'];
  const JOURNAL_TEXT_DEFAULT = { date: { x: 68.5, y: 6.1 }, title: { x: 13.5, y: 10.9 }, body: { x: 13.5, y: 19.8 } };
  const STICKER_SPOTS = [[9, 6, -9], [86, 26, 10], [7, 45, -7], [91, 75, -8], [50, 47, 4], [15, 58, -12], [85, 58, 11], [50, 92, -5]];
  const JOURNAL_STICKERS = {
    heart: { name: '爱心', svg: '<path d="M32 55S9 41 9 24.5C9 15.5 16.5 10 24 13.5c3.6 1.7 6.3 4.6 8 7 1.7-2.4 4.4-5.3 8-7C47.5 10 55 15.5 55 24.5 55 41 32 55 32 55Z" fill="#e9a2a9" stroke="#fff9ef" stroke-width="3"/><path d="M20 23c1-4 5-5 8-4" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".72"/>' },
    star: { name: '星星', svg: '<path d="m32 5 8 17.5 19 2.6-14 13.3 3.5 18.8L32 48.4 15.5 57.2 19 38.4 5 25.1l19-2.6Z" fill="#f2cb6d" stroke="#fffaf0" stroke-width="3" stroke-linejoin="round"/><path d="M25 23c3-4 9-6 13-4" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity=".6"/>' },
    flower: { name: '小花', svg: '<g fill="#f3b4c3"><circle cx="32" cy="12" r="10"/><circle cx="49" cy="22" r="10"/><circle cx="49" cy="42" r="10"/><circle cx="32" cy="52" r="10"/><circle cx="15" cy="42" r="10"/><circle cx="15" cy="22" r="10"/></g><circle cx="32" cy="32" r="10" fill="#f5d983" stroke="#fff7e8" stroke-width="3"/>' },
    sparkle: { name: '闪光', svg: '<path d="M32 4c3 18 10 25 28 28-18 3-25 10-28 28-3-18-10-25-28-28C22 29 29 22 32 4Z" fill="#eed88b" stroke="#fffaf0" stroke-width="3" stroke-linejoin="round"/><circle cx="51" cy="13" r="4" fill="#f5c9ce"/>' },
    moon: { name: '月亮', svg: '<path d="M41 7a25 25 0 1 0 15 44A22 22 0 0 1 41 7Z" fill="#d8c7f1" stroke="#fffaf5" stroke-width="3" stroke-linejoin="round"/><path d="m48 20 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" fill="#f4d58d"/>' },
    cloud: { name: '云朵', svg: '<path d="M18 47c-8 0-14-6-14-13s5-12 12-12c2-9 10-14 19-14 10 0 18 7 19 17 7 0 14 5 14 12s-6 10-13 10H18Z" fill="#b8d9ee" stroke="#fffaf4" stroke-width="3" stroke-linejoin="round"/><path d="M20 30c1-4 4-6 8-7" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".6"/>' },
    leaf: { name: '叶子', svg: '<path d="M54 9C26 9 9 25 12 51c22 1 41-16 42-42Z" fill="#9fc4a4" stroke="#fffaf2" stroke-width="3" stroke-linejoin="round"/><path d="M15 50C26 35 39 22 53 11" fill="none" stroke="#eef8e9" stroke-width="3" stroke-linecap="round"/>' },
    music: { name: '音符', svg: '<path d="M29 46V17l26-5v29" fill="none" stroke="#a794d0" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><ellipse cx="20" cy="47" rx="10" ry="8" fill="#a794d0"/><ellipse cx="46" cy="41" rx="10" ry="8" fill="#a794d0"/><path d="M29 23l26-5" fill="none" stroke="#d7c9ed" stroke-width="3" stroke-linecap="round"/>' },
  };
  const STICKER_ORDER = ['heart', 'star', 'flower', 'sparkle', 'moon', 'cloud', 'leaf', 'music'];
  function stickerUri(kind) { const s = JOURNAL_STICKERS[kind]; if (!s) return ''; return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">' + s.svg + '</svg>'); }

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
  async function compressImage(file, { maxSide = 1200, quality = .82, preserveAlpha = false } = {}) {
    if (!file || !file.type || !file.type.startsWith('image/')) throw new Error('not-image');
    if (file.size > 25 * 1024 * 1024) throw new Error('too-big');
    const img = await loadImage(await readFileAsDataURL(file));
    if (!img.naturalWidth || !img.naturalHeight) throw new Error('empty-image');
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const cw = Math.max(1, Math.round(img.naturalWidth * scale)), ch = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas'); canvas.width = cw; canvas.height = ch;
    const c = canvas.getContext('2d');
    if (!preserveAlpha) { c.fillStyle = '#FFFFFF'; c.fillRect(0, 0, cw, ch); }
    c.drawImage(img, 0, 0, cw, ch);
    return canvas.toDataURL(preserveAlpha ? 'image/webp' : 'image/jpeg', quality);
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
      id: 'main', version: 2, initialized: false, memberIds: [], background: '', bgPreset: 'mist', foreground: 'none',
      pageBackgrounds: {
        together: { background: '', bgPreset: 'lilac' }, boards: { background: '', bgPreset: 'peach' }, journal: { background: '', bgPreset: 'sand' },
      },
      ballImages: {}, quotes: {}, track: null, companionId: '', customStickers: [], boards: [], journalPages: [], updatedAt: 0,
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
    const customStickers = Array.isArray(raw.customStickers) ? raw.customStickers.slice(0, 48).map(s => {
      if (!s || typeof s !== 'object' || typeof s.image !== 'string' || !s.image.startsWith('data:image/')) return null;
      return { id: typeof s.id === 'string' && s.id ? s.id : makeId('sticker'), name: typeof s.name === 'string' ? s.name.slice(0, 30) : '我的贴纸', image: s.image };
    }).filter(Boolean) : [];
    const customStickerIds = new Set(customStickers.map(s => s.id));
    function isKnownSticker(kind) {
      if (typeof kind !== 'string') return false;
      if (Object.prototype.hasOwnProperty.call(JOURNAL_STICKERS, kind)) return true;
      if (kind.startsWith('mood:') || kind.startsWith('emotion:')) return true;
      return kind.startsWith('custom:') && customStickerIds.has(kind.slice(7));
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
      const requestedPaper = ['lined', 'grid', 'plain', 'kraft', 'dot', 'snow', 'custom'].includes(p.paper) ? p.paper : 'lined';
      const paperImage = typeof p.paperImage === 'string' && p.paperImage.startsWith('data:image/') ? p.paperImage : '';
      const paper = requestedPaper === 'custom' && !paperImage ? 'plain' : requestedPaper;
      const photos = Array.isArray(p.photos) ? p.photos.filter(x => typeof x === 'string' && x.startsWith('data:image/')).slice(0, MAX_JOURNAL_PHOTOS) : [];
      const photoLayout = Object.prototype.hasOwnProperty.call(JOURNAL_LAYOUTS, p.photoLayout) ? p.photoLayout : 'polaroid';
      const font = Object.prototype.hasOwnProperty.call(JOURNAL_FONTS, p.font) ? p.font : 'sans';
      const ink = Object.prototype.hasOwnProperty.call(JOURNAL_INKS, p.ink) ? p.ink : (paper === 'kraft' ? 'brown' : 'ink');
      const stickers = Array.isArray(p.stickers) ? p.stickers.filter(s => s && isKnownSticker(s.kind)).slice(0, 24).map(s => ({
        kind: s.kind,
        x: clamp(Number.isFinite(Number(s.x)) ? Number(s.x) : 50, 3, 97),
        y: clamp(Number.isFinite(Number(s.y)) ? Number(s.y) : 50, 3, 97),
        rot: clamp(Number.isFinite(Number(s.rot)) ? Number(s.rot) : 0, -45, 45),
      })) : [];
      const tr = p.textOffset && typeof p.textOffset === 'object' ? p.textOffset : {};
      const legacyOffX = Number.isFinite(Number(tr.x)) ? Number(tr.x) : 0, legacyOffY = Number.isFinite(Number(tr.y)) ? Number(tr.y) : 0;
      let texts = [];
      if (Array.isArray(p.texts) && p.texts.length) {
        texts = p.texts.slice(0, 40).map(t => {
          if (!t || typeof t !== 'object') return null;
          const kind = Object.prototype.hasOwnProperty.call(JOURNAL_TEXT_KINDS, t.kind) ? t.kind : 'body';
          const text = typeof t.text === 'string' ? t.text.slice(0, 1800) : '';
          if (!text.trim()) return null;
          const d = JOURNAL_TEXT_DEFAULT[kind];
          return { id: typeof t.id === 'string' && t.id ? t.id : makeId('txt'), kind, text,
            x: clamp(Number.isFinite(Number(t.x)) ? Number(t.x) : d.x, 0, 100), y: clamp(Number.isFinite(Number(t.y)) ? Number(t.y) : d.y, 0, 100) };
        }).filter(Boolean);
      } else {
        if (typeof p.date === 'string' && p.date.trim()) texts.push({ id: makeId('txt'), kind: 'date', text: p.date.trim().slice(0, 20).replace(/-/g, '.'), x: clamp(68.5 + legacyOffX * .78, 0, 100), y: clamp(6.1 + legacyOffY * .7, 0, 100) });
        if (typeof p.title === 'string' && p.title.trim()) texts.push({ id: makeId('txt'), kind: 'title', text: p.title.trim().slice(0, 80), x: clamp(13.5 + legacyOffX * .78, 0, 100), y: clamp(10.9 + legacyOffY * .7, 0, 100) });
        if (typeof p.body === 'string' && p.body.trim()) texts.push({ id: makeId('txt'), kind: 'body', text: p.body.trim().slice(0, 2200), x: clamp(13.5 + legacyOffX * .78, 0, 100), y: clamp(19.8 + legacyOffY * .7, 0, 100) });
      }
      const rawOffsets = Array.isArray(p.photoOffsets) ? p.photoOffsets : [];
      const photoOffsets = photos.map((_, i) => {
        const o = rawOffsets[i] && typeof rawOffsets[i] === 'object' ? rawOffsets[i] : {};
        return { x: clamp(Number.isFinite(Number(o.x)) ? Number(o.x) : 0, -100, 100), y: clamp(Number.isFinite(Number(o.y)) ? Number(o.y) : 0, -100, 100) };
      });
      return {
        id: typeof p.id === 'string' && p.id ? p.id : makeId('page'),
        paper,
        texts, paperImage, photos, photoLayout, font, ink, stickers, photoOffsets,
      };
    }).filter(Boolean) : [];
    const rawPbs = raw.pageBackgrounds && typeof raw.pageBackgrounds === 'object' ? raw.pageBackgrounds : {};
    const pageBackgrounds = {};
    ['together', 'boards', 'journal'].forEach(key => {
      const b = rawPbs[key] && typeof rawPbs[key] === 'object' ? rawPbs[key] : {};
      pageBackgrounds[key] = {
        background: typeof b.background === 'string' && b.background.startsWith('data:image/') ? b.background : '',
        bgPreset: Object.prototype.hasOwnProperty.call(BG_PRESETS, b.bgPreset) ? b.bgPreset : PAGE_DEFAULT_BG[key],
      };
    });
    return {
      id: 'main', version: 2, initialized: !!raw.initialized,
      memberIds: Array.isArray(raw.memberIds) ? raw.memberIds.filter(x => typeof x === 'string').slice(0, MAX_CHARS) : [],
      background: typeof raw.background === 'string' && raw.background.startsWith('data:image/') ? raw.background : '',
      bgPreset: Object.prototype.hasOwnProperty.call(BG_PRESETS, raw.bgPreset) ? raw.bgPreset : base.bgPreset,
      foreground: Object.prototype.hasOwnProperty.call(FOREGROUNDS, raw.foreground) ? raw.foreground : 'none',
      pageBackgrounds, customStickers,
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
      const journalEmpty = $('#uvJournalEmpty'), journalDeck = $('#uvJournalDeck'), journalDots = $('#uvJournalDots'), journalPrev = $('#uvJournalPrev'), journalNext = $('#uvJournalNext');
      const decorateMask = $('#uvDecorateMask'), decorateForm = $('#uvDecorateForm');
      const decorateBtn = $('#uvDecorateBtn'), companionBtn = $('#uvCompanionBtn'), boardEditBtn = $('#uvBoardEditBtn'), boardNewBtn = $('#uvBoardNewBtn'), journalEditBtn = $('#uvJournalEditBtn'), journalNewBtn = $('#uvJournalNewBtn');
      const companionMask = $('#uvCompanionMask'), companionList = $('#uvCompanionList'), companionGoSpace = $('#uvCompanionGoSpace');
      const templateMask = $('#uvTemplateMask'), templateGrid = $('#uvTemplateGrid');
      const boardMenuMask = $('#uvBoardMenuMask'), boardMenuChange = $('#uvBoardChange'), boardMenuDelete = $('#uvBoardDelete');
      const slotMask = $('#uvSlotMask'), slotPreview = $('#uvSlotPreview'), slotReplace = $('#uvSlotReplace'), slotClear = $('#uvSlotClear');
      const boardFile = $('#uvBoardFile');
      const journalMask = $('#uvJournalMask'), journalForm = $('#uvJournalForm'), journalTitle = $('#uvJournalEditorTitle');
      const journalTextList = $('#uvJournalTextList'), journalTextAdd = $('#uvJournalTextAdd'), journalPhotoList = $('#uvJournalPhotoList'), journalPhotoCount = $('#uvJournalPhotoCount'), journalFile = $('#uvJournalFile'), journalDelete = $('#uvJournalDelete');
      const uvInkOptions = $('#uvInkOptions'), uvFontOptions = $('#uvFontOptions'), uvPhotoLayouts = $('#uvPhotoLayouts'), uvStickerPalette = $('#uvStickerPalette'), uvStickerCurrent = $('#uvStickerCurrent'), uvJournalStickerCount = $('#uvJournalStickerCount'), uvStickerFile = $('#uvStickerFile'), journalContentBtn = $('#uvJournalContentBtn'), journalPaperFile = $('#uvJournalPaperFile'), paperCustomChip = $('#uvPaperCustomChip');
      const allMasks = $$('.uv-mask', view);
      const bgInput = $('#uvBgInput'), bgPreview = $('#uvBgPreview'), bgPresets = $('#uvBgPresets'), memberList = $('#uvMemberList'), memberCount = $('#uvMemberCount'), skinList = $('#uvSkinList'), quoteTabs = $('#uvQuoteTabs'), quoteRows = $('#uvQuoteRows'), quoteAdd = $('#uvQuoteAdd'), skinFile = $('#uvSkinFile');
      const foregroundOptions = $('#uvForegroundOptions');
      const bgBtn = $('#uvBgBtn'), bgMask = $('#uvBgMask'), bgGlobalPreview = $('#uvBgGlobalPreview'), bgGlobalPresets = $('#uvBgGlobalPresets'), bgGlobalInput = $('#uvBgGlobalInput');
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
      let currentJournal = 0, journalEditingId = '', journalDraft = null, journalLayoutEditId = '';
      let bgEditingPage = 'space', journalElementDrag = null;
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
      function pageBgRef(key) { return key === 'space' ? state : state.pageBackgrounds[key]; }
      function paintPageBg(el, preset, background) {
        el.classList.toggle('has-photo-bg', !!background);
        if (background) {
          el.style.background = '';
          el.style.backgroundImage = 'url("' + background + '")';
          el.style.backgroundSize = 'cover'; el.style.backgroundPosition = 'center'; el.style.backgroundColor = '#E8E1DA';
        } else {
          el.style.background = bgCss(preset);
        }
      }
      function applyBackground() {
        paintBg(spaceBg, state.bgPreset, state.background);
        ['together', 'boards', 'journal'].forEach(key => {
          const el = $('.uv-page[data-uv-page="' + key + '"]', view); const bg = pageBgRef(key);
          if (el && bg) paintPageBg(el, bg.bgPreset, bg.background);
        });
      }
      function applyForeground() { view.dataset.foreground = FOREGROUNDS[state.foreground] ? state.foreground : 'none'; }
      function openBgSheet() {
        bgEditingPage = page; renderBgSheet(); openMask(bgMask);
      }
      function renderBgSheet() {
        const target = pageBgRef(bgEditingPage); if (!target) return;
        paintBg(bgGlobalPreview, target.bgPreset, target.background);
        bgGlobalPresets.replaceChildren();
        BG_ORDER.forEach(key => {
          const b = document.createElement('button'); b.type = 'button'; b.className = 'uv-bg-swatch'; b.dataset.bg = key;
          b.style.background = BG_PRESETS[key].css; b.title = BG_PRESETS[key].name; b.setAttribute('aria-label', BG_PRESETS[key].name);
          const on = !target.background && target.bgPreset === key; b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
          bgGlobalPresets.append(b);
        });
      }
      bgBtn.addEventListener('click', openBgSheet);
      $('#uvBgClose').addEventListener('click', () => closeMask(bgMask));
      bgGlobalPresets.addEventListener('click', async (e) => {
        const b = e.target.closest('.uv-bg-swatch'); if (!b) return;
        const target = pageBgRef(bgEditingPage); if (!target) return;
        target.background = ''; target.bgPreset = b.dataset.bg; applyBackground(); renderBgSheet(); await persist();
      });
      $('#uvBgGlobalDefault').addEventListener('click', async () => {
        const target = pageBgRef(bgEditingPage); if (!target) return;
        target.background = ''; target.bgPreset = PAGE_DEFAULT_BG[bgEditingPage]; applyBackground(); renderBgSheet(); await persist();
      });
      bgGlobalInput.addEventListener('change', async () => {
        const f = bgGlobalInput.files && bgGlobalInput.files[0]; bgGlobalInput.value = ''; if (!f) return;
        try {
          const data = await compressImage(f, { maxSide: 1600, quality: .84 });
          const target = pageBgRef(bgEditingPage); if (!target) return;
          target.background = data; applyBackground(); renderBgSheet(); await persist();
        } catch (err) { showToast(imageError(err)); }
      });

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
        if (prev === 'journal' && next !== 'journal' && journalLayoutEditId) endJournalLayoutEdit(false);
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
      journalEditBtn.addEventListener('click', () => {
        if (journalLayoutEditId) endJournalLayoutEdit(); else beginJournalLayoutEdit();
      });
      journalContentBtn.addEventListener('click', () => { const p = state.journalPages[currentJournal]; if (p) openJournalEditor(p.id); });
      boardNewBtn.addEventListener('click', () => openTemplateChooser({ mode: 'new' }));
      journalNewBtn.addEventListener('click', () => openJournalEditor(''));
      $('#uvBoardEmptyNew').addEventListener('click', () => openTemplateChooser({ mode: 'new' }));
      $('#uvJournalEmptyNew').addEventListener('click', () => openJournalEditor(''));

      /* ── decorate sheet ─────────────────────────────── */
      function ensureQuote(draft, id) { if (!Array.isArray(draft.quotes[id])) draft.quotes[id] = []; return draft.quotes[id]; }
      function openDecorate() {
        decoratedDraft = { memberIds: [...state.memberIds], background: state.background, bgPreset: state.bgPreset, foreground: state.foreground, ballImages: { ...state.ballImages }, quotes: cloneQuotes(state.quotes) };
        ensureQuote(decoratedDraft, 'me'); decoratedDraft.memberIds.forEach(id => ensureQuote(decoratedDraft, id));
        quoteEditingId = decoratedDraft.memberIds.includes(quoteEditingId) || quoteEditingId === 'me' ? quoteEditingId : 'me';
        renderDecorator();
        openMask(decorateMask);
      }
      function closeDecorate() { decoratedDraft = null; closeMask(decorateMask); }
      function renderDecorator() {
        if (!decoratedDraft) return;
        renderBgChoices(); renderForegroundChoices(); renderMemberList(); renderSkinList(); renderQuoteTabs(); renderQuoteRows();
        memberCount.textContent = decoratedDraft.memberIds.length + ' / ' + MAX_CHARS;
      }
      function renderForegroundChoices() {
        if (!decoratedDraft || !foregroundOptions) return;
        $$('.uv-fg-option', foregroundOptions).forEach(b => {
          const on = b.dataset.foreground === (decoratedDraft.foreground || 'none');
          b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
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
      if (foregroundOptions) foregroundOptions.addEventListener('click', (e) => {
        const b = e.target.closest('.uv-fg-option'); if (!b || !decoratedDraft) return;
        decoratedDraft.foreground = b.dataset.foreground || 'none'; renderForegroundChoices();
      });
      $('#uvDecorateClose').addEventListener('click', closeDecorate);
      $('#uvDecorateCancel').addEventListener('click', closeDecorate);
      $('#uvGoRoles').addEventListener('click', () => { closeDecorate(); navigate('role'); });
      decorateForm.addEventListener('submit', async (e) => {
        e.preventDefault(); if (!decoratedDraft) return;
        state.memberIds = decoratedDraft.memberIds.filter(id => charById(id)).slice(0, MAX_CHARS);
        state.background = decoratedDraft.background; state.bgPreset = decoratedDraft.bgPreset;
        state.foreground = FOREGROUNDS[decoratedDraft.foreground] ? decoratedDraft.foreground : 'none';
        state.ballImages = {}; activeIds().forEach(id => { if (decoratedDraft.ballImages[id]) state.ballImages[id] = decoratedDraft.ballImages[id]; });
        const cleanQuotes = {};
        Object.entries(decoratedDraft.quotes || {}).forEach(([id, arr]) => { cleanQuotes[id] = quoteList(arr); });
        state.quotes = cleanQuotes;
        if (!state.memberIds.includes(state.companionId)) state.companionId = state.memberIds[0] || '';
        await persist(); applyBackground(); applyForeground(); syncBodies(false); updateTogether(); decoratedDraft = null; closeMask(decorateMask);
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
        (Array.isArray(tpl.texts) ? tpl.texts : []).forEach(t => {
          const label = document.createElement('span');
          label.className = 'uv-board-word is-' + (t.kind || 'label');
          label.setAttribute('aria-hidden', 'true');
          label.textContent = t.text;
          label.style.left = t.x + '%'; label.style.top = t.y + '%'; label.style.fontSize = t.size + 'cqw';
          board.append(label);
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
          const wrap = document.createElement('div'); wrap.className = 'uv-board-wrap uv-shape-' + BOARD_TEMPLATES[b.template].shape; wrap.append(makeBoardNode(b.template, b.photos, false));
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
          const frame = document.createElement('div'); frame.className = 'uv-template-frame'; frame.append(preview);
          const nm = document.createElement('span'); nm.className = 'uv-template-name'; nm.textContent = tpl.name;
          card.append(frame, nm); templateGrid.append(card);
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
      function stickerImage(kind) {
        if (JOURNAL_STICKERS[kind]) return stickerUri(kind);
        if (kind.startsWith('mood:')) { const x = (window.AIMEMoodStickerIcons || []).find(a => 'mood:' + a.key === kind); return x ? x.image : ''; }
        if (kind.startsWith('emotion:')) { const x = (window.AIMEGamesStickerIcons || []).find(a => a.key === kind); return x ? x.image : ''; }
        if (kind.startsWith('custom:')) { const x = state.customStickers.find(a => 'custom:' + a.id === kind); return x ? x.image : ''; }
        return '';
      }
      function stickerName(kind) {
        if (JOURNAL_STICKERS[kind]) return JOURNAL_STICKERS[kind].name;
        if (kind.startsWith('mood:')) { const x = (window.AIMEMoodStickerIcons || []).find(a => 'mood:' + a.key === kind); return x ? x.name : '心情'; }
        if (kind.startsWith('emotion:')) { const x = (window.AIMEGamesStickerIcons || []).find(a => a.key === kind); return x ? x.name : '情绪'; }
        if (kind.startsWith('custom:')) { const x = state.customStickers.find(a => 'custom:' + a.id === kind); return x ? x.name : '我的贴纸'; }
        return '贴纸';
      }
      function stickerCollections() {
        const mood = (window.AIMEMoodStickerIcons || []).map(x => ({ kind: 'mood:' + x.key, name: x.name, image: x.image }));
        const emotion = (window.AIMEGamesStickerIcons || []).map(x => ({ kind: x.key, name: x.name, image: x.image }));
        const custom = state.customStickers.map(x => ({ kind: 'custom:' + x.id, name: x.name, image: x.image }));
        return [
          { title: '手绘', items: STICKER_ORDER.map(kind => ({ kind, name: JOURNAL_STICKERS[kind].name, image: stickerUri(kind) })) },
          { title: '心情', items: mood }, { title: '情绪', items: emotion }, { title: '导入', items: custom },
        ];
      }
      function syncJournalEditMode() {
        if (journalLayoutEditId && !state.journalPages.some(p => p.id === journalLayoutEditId)) journalLayoutEditId = '';
        const editing = !!journalLayoutEditId;
        view.classList.toggle('is-journal-edit', editing);
        journalEditBtn.textContent = editing ? '完成' : '编辑';
        journalEditBtn.setAttribute('aria-label', editing ? '完成排版并锁定' : '编辑排版');
        journalContentBtn.hidden = !editing;
        bgBtn.hidden = editing; journalNewBtn.hidden = editing;
        $$('.uv-journal-slide', journalDeck).forEach(slide => slide.classList.toggle('is-layout-edit', editing && slide.dataset.pageId === journalLayoutEditId));
      }
      function beginJournalLayoutEdit() { const p = state.journalPages[currentJournal]; if (!p) return; journalLayoutEditId = p.id; syncJournalEditMode(); }
      function endJournalLayoutEdit(save = true) { if (!journalLayoutEditId) return; journalLayoutEditId = ''; journalElementDrag = null; syncJournalEditMode(); if (save) persist(); }
      function updateJournalPager() {
        const count = state.journalPages.length; const show = count > 1;
        journalPrev.hidden = !show; journalNext.hidden = !show;
        if (show) { journalPrev.disabled = currentJournal <= 0; journalNext.disabled = currentJournal >= count - 1; }
      }
      function goJournal(index) {
        const n = state.journalPages.length; if (n < 2) return;
        const i = clamp(index, 0, n - 1); if (i === currentJournal) return;
        endJournalLayoutEdit(false); currentJournal = i; updateDots(journalDots, i); updateJournalPager();
        journalDeck.scrollTo({ left: i * Math.max(1, journalDeck.clientWidth), behavior: 'smooth' });
      }
      function renderJournalDeck() {
        const pages = state.journalPages; const has = pages.length > 0;
        journalEmpty.hidden = has; journalDeck.hidden = !has; journalDots.hidden = !has; journalEditBtn.hidden = !has;
        if (!has) { journalDeck.replaceChildren(); journalDots.replaceChildren(); currentJournal = 0; journalLayoutEditId = ''; journalPrev.hidden = true; journalNext.hidden = true; syncJournalEditMode(); return; }
        currentJournal = clamp(currentJournal, 0, pages.length - 1);
        const frag = document.createDocumentFragment();
        pages.forEach((p) => {
          const slide = document.createElement('div'); slide.className = 'uv-journal-slide'; slide.dataset.pageId = p.id;
          const article = document.createElement('article');
          article.className = 'uv-journal-page uv-paper-' + p.paper; article.dataset.pageId = p.id;
          if (p.paper === 'custom' && p.paperImage) {
            article.style.backgroundImage = 'url("' + p.paperImage + '")';
            article.style.backgroundSize = 'cover'; article.style.backgroundPosition = 'center'; article.style.backgroundRepeat = 'no-repeat'; article.style.backgroundColor = '#fff';
          }
          article.dataset.photoLayout = p.photoLayout || 'polaroid';
          article.style.setProperty('--uv-journal-ink', JOURNAL_INKS[p.ink] || JOURNAL_INKS.ink);
          const fontName = p.font === 'serif' ? '--font-serif' : (p.font === 'kai' ? '--font-kai' : '--font-system');
          article.style.setProperty('--uv-journal-font', 'var(' + fontName + ')');
          const inner = document.createElement('div'); inner.className = 'uv-journal-inner';
          if (p.paper === 'snow') {
            const art = document.createElement('div'); art.className = 'snow-paper-art'; art.setAttribute('aria-hidden', 'true');
            const flakeData = [[8, 12, 7, 11, -2], [26, 7, 3, 17, -8], [43, 19, 10, 13, 3], [66, 10, 4, 19, -5], [84, 24, 2, 10, 5], [16, 35, 3, 14, -7], [76, 40, 5, 16, 2], [34, 48, 1.6, 12, -4], [55, 55, 4, 18, 6], [8, 68, 9, 15, -3], [90, 66, 2.5, 13, -6], [28, 77, 5, 18, 4], [67, 81, 1.8, 11, -5], [48, 91, 6, 14, 5], [81, 93, 3.2, 17, -4]];
            art.innerHTML = flakeData.map(([x, y, s, d, drift]) => `<i style="--x:${x}%;--y:${y}%;--s:${s}px;--d:${d}s;--drift:${drift}px"></i>`).join('');
            article.append(art);
          }
          (p.texts || []).forEach((t, i) => {
            const tb = document.createElement('div'); tb.className = 'uv-journal-textblock kind-' + t.kind; tb.dataset.textI = i;
            tb.style.left = t.x + '%'; tb.style.top = t.y + '%'; tb.textContent = t.text; inner.append(tb);
          });
          if (p.photos.length) {
            const ph = document.createElement('div'); ph.className = 'uv-journal-photos n' + p.photos.length;
            p.photos.forEach((src, i) => {
              const img = document.createElement('img'); img.src = src; img.alt = '手账照片'; img.draggable = false; img.dataset.photoI = i;
              const off = p.photoOffsets && p.photoOffsets[i] ? p.photoOffsets[i] : { x: 0, y: 0 };
              img.style.setProperty('--uv-dx', off.x + '%'); img.style.setProperty('--uv-dy', off.y + '%'); ph.append(img);
            });
            inner.append(ph);
          }
          article.append(inner);
          (p.stickers || []).forEach((s, i) => {
            const image = stickerImage(s.kind); if (!image) return;
            const st = document.createElement('button'); st.type = 'button'; st.className = 'uv-journal-sticker'; st.dataset.stickerI = i;
            st.style.left = s.x + '%'; st.style.top = s.y + '%';
            st.style.setProperty('--uv-rot', (Number(s.rot) || 0) + 'deg');
            st.style.backgroundImage = 'url("' + image + '")';
            st.setAttribute('aria-label', stickerName(s.kind) + '，编辑时可拖动');
            article.append(st);
          });
          if (journalLayoutEditId === p.id) slide.classList.add('is-layout-edit');
          slide.append(article); frag.append(slide);
        });
        journalDeck.replaceChildren(frag); renderDots(journalDots, pages.length, currentJournal);
        updateJournalPager(); syncJournalEditMode();
        if (page === 'journal' && journalDeck.clientWidth) journalDeck.scrollLeft = currentJournal * journalDeck.clientWidth;
      }
      function syncJournalIndex() {
        const i = clamp(Math.round(journalDeck.scrollLeft / Math.max(1, journalDeck.clientWidth)), 0, Math.max(0, state.journalPages.length - 1));
        if (i !== currentJournal) { if (journalLayoutEditId) endJournalLayoutEdit(false); currentJournal = i; updateDots(journalDots, i); updateJournalPager(); }
      }
      journalDeck.addEventListener('scroll', () => { if (page === 'journal') requestAnimationFrame(syncJournalIndex); }, { passive: true });
      journalDots.addEventListener('click', (e) => {
        const b = e.target.closest('button[data-index]'); if (!b) return; const i = Number(b.dataset.index); if (i === currentJournal) return;
        endJournalLayoutEdit(false); currentJournal = i; updateDots(journalDots, i); updateJournalPager(); journalDeck.scrollTo({ left: i * journalDeck.clientWidth, behavior: 'smooth' });
      });
      journalPrev.addEventListener('click', () => goJournal(currentJournal - 1));
      journalNext.addEventListener('click', () => goJournal(currentJournal + 1));

      function onJournalElementDown(e) {
        if (page !== 'journal' || !journalLayoutEditId) return;
        const target = e.target.closest('.uv-journal-sticker, .uv-journal-textblock, .uv-journal-photos img'); if (!target) return;
        const slide = target.closest('.uv-journal-slide'), pageEl = target.closest('.uv-journal-page'); if (!slide || !pageEl || slide.dataset.pageId !== journalLayoutEditId) return;
        const p = state.journalPages.find(x => x.id === journalLayoutEditId); if (!p) return;
        let kind = 'photo', index = 0, offset = null;
        if (target.classList.contains('uv-journal-sticker')) { kind = 'sticker'; index = Number(target.dataset.stickerI); offset = p.stickers[index]; }
        else if (target.classList.contains('uv-journal-textblock')) { kind = 'textblock'; index = Number(target.dataset.textI); offset = p.texts[index]; }
        else { kind = 'photo'; index = Number(target.dataset.photoI); offset = p.photoOffsets[index]; }
        if (!offset) return;
        e.preventDefault(); e.stopPropagation();
        const pageRect = pageEl.getBoundingClientRect(), base = target.getBoundingClientRect();
        let minDx = pageRect.left + 4 - base.left, maxDx = pageRect.right - 4 - base.right;
        let minDy = pageRect.top + 4 - base.top, maxDy = pageRect.bottom - 4 - base.bottom;
        if (minDx > maxDx) { const c = (minDx + maxDx) / 2; minDx = c - 6; maxDx = c + 6; }
        if (minDy > maxDy) { const c = (minDy + maxDy) / 2; minDy = c - 6; maxDy = c + 6; }
        journalElementDrag = { el: target, pageId: p.id, kind, index, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, minDx, maxDx, minDy, maxDy, pageRect, baseX: Number(offset.x) || 0, baseY: Number(offset.y) || 0 };
        target.classList.add('is-dragging'); try { target.setPointerCapture(e.pointerId); } catch (_) {}
      }
      function onJournalElementMove(e) {
        if (!journalElementDrag || e.pointerId !== journalElementDrag.pointerId) return;
        const d = journalElementDrag, p = state.journalPages.find(x => x.id === d.pageId); if (!p) return;
        e.preventDefault();
        let dx = clamp(e.clientX - d.startX, d.minDx, d.maxDx), dy = clamp(e.clientY - d.startY, d.minDy, d.maxDy);
        if (d.kind === 'sticker' || d.kind === 'textblock') {
          const s = d.kind === 'sticker' ? p.stickers[d.index] : p.texts[d.index]; if (!s) return;
          s.x = clamp(d.baseX + dx / d.pageRect.width * 100, 0, 100); s.y = clamp(d.baseY + dy / d.pageRect.height * 100, 0, 100);
          d.el.style.left = s.x + '%'; d.el.style.top = s.y + '%';
        } else {
          const off = p.photoOffsets[d.index]; if (!off) return;
          off.x = d.baseX + dx / Math.max(1, d.el.offsetWidth) * 100; off.y = d.baseY + dy / Math.max(1, d.el.offsetHeight) * 100;
          d.el.style.setProperty('--uv-dx', off.x + '%'); d.el.style.setProperty('--uv-dy', off.y + '%');
        }
      }
      function endJournalElementDrag(e) {
        if (!journalElementDrag || e.pointerId !== journalElementDrag.pointerId) return;
        const d = journalElementDrag; journalElementDrag = null; d.el.classList.remove('is-dragging'); persist();
      }
      journalDeck.addEventListener('pointerdown', onJournalElementDown);
      journalDeck.addEventListener('pointermove', onJournalElementMove);
      journalDeck.addEventListener('pointerup', endJournalElementDrag);
      journalDeck.addEventListener('pointercancel', endJournalElementDrag);

      function syncPaperOptions() {
        $$('.uv-paper-option', $('#uvPaperOptions')).forEach(b => { const on = journalDraft && b.dataset.paper === journalDraft.paper; b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
        if (paperCustomChip) {
          const image = journalDraft && journalDraft.paperImage;
          paperCustomChip.style.backgroundImage = image ? 'url("' + image + '")' : '';
          paperCustomChip.classList.toggle('has-image', !!image);
        }
        $$('[data-ink]', uvInkOptions).forEach(b => { const on = journalDraft && b.dataset.ink === journalDraft.ink; b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
        $$('[data-font]', uvFontOptions).forEach(b => { const on = journalDraft && b.dataset.font === journalDraft.font; b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
        $$('[data-photo-layout]', uvPhotoLayouts).forEach(b => { const on = journalDraft && b.dataset.photoLayout === journalDraft.photoLayout; b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      }
      function buildJournalStyleControls() {
        uvInkOptions.replaceChildren();
        JOURNAL_INK_ORDER.forEach(key => {
          const b = document.createElement('button'); b.type = 'button'; b.className = 'uv-ink-swatch'; b.dataset.ink = key; b.style.background = JOURNAL_INKS[key];
          b.title = key; b.setAttribute('aria-label', key); b.setAttribute('aria-pressed', 'false'); uvInkOptions.append(b);
        });
        uvFontOptions.replaceChildren();
        JOURNAL_FONT_ORDER.forEach(key => {
          const b = document.createElement('button'); b.type = 'button'; b.className = 'uv-font-option'; b.dataset.font = key; b.textContent = JOURNAL_FONTS[key]; b.setAttribute('aria-pressed', 'false'); uvFontOptions.append(b);
        });
      }
      buildJournalStyleControls();
      $('#uvPaperOptions').addEventListener('click', (e) => {
        const b = e.target.closest('.uv-paper-option'); if (!b || !journalDraft) return;
        if (b.dataset.paper === 'custom') {
          if (journalDraft.paper === 'custom' || !journalDraft.paperImage) { journalPaperFile.click(); return; }
          journalDraft.paper = 'custom'; syncPaperOptions(); return;
        }
        journalDraft.paper = b.dataset.paper; syncPaperOptions();
      });
      journalPaperFile.addEventListener('change', async () => {
        const file = journalPaperFile.files && journalPaperFile.files[0]; journalPaperFile.value = ''; if (!file || !journalDraft) return;
        try {
          const image = await compressImage(file, { maxSide: 1400, quality: .86 });
          if (!journalDraft) return;
          journalDraft.paperImage = image; journalDraft.paper = 'custom'; syncPaperOptions();
        } catch (err) { showToast(imageError(err)); }
      });
      uvInkOptions.addEventListener('click', (e) => { const b = e.target.closest('[data-ink]'); if (!b || !journalDraft) return; journalDraft.ink = b.dataset.ink; syncPaperOptions(); });
      uvFontOptions.addEventListener('click', (e) => { const b = e.target.closest('[data-font]'); if (!b || !journalDraft) return; journalDraft.font = b.dataset.font; syncPaperOptions(); });
      uvPhotoLayouts.addEventListener('click', (e) => { const b = e.target.closest('[data-photo-layout]'); if (!b || !journalDraft) return; journalDraft.photoLayout = b.dataset.photoLayout; syncPaperOptions(); });

      function renderJournalPhotoList() {
        journalPhotoList.replaceChildren(); if (!journalDraft) return;
        journalDraft.photos.forEach((src, i) => {
          const cell = document.createElement('div'); cell.className = 'uv-editor-photo'; cell.style.backgroundImage = 'url("' + src + '")';
          const rm = document.createElement('button'); rm.type = 'button'; rm.className = 'uv-editor-photo-remove'; rm.dataset.phdel = i; rm.setAttribute('aria-label', '拿掉这张照片'); rm.textContent = '×';
          cell.append(rm); journalPhotoList.append(cell);
        });
        journalPhotoCount.textContent = journalDraft.photos.length + ' / ' + MAX_JOURNAL_PHOTOS;
      }
      function renderStickerEditor() {
        uvStickerPalette.replaceChildren(); uvStickerCurrent.replaceChildren(); if (!journalDraft) return;
        stickerCollections().forEach(group => {
          if (!group.items.length) return;
          const section = document.createElement('div'); section.className = 'uv-sticker-group';
          const title = document.createElement('span'); title.className = 'uv-sticker-group-title'; title.textContent = group.title; section.append(title);
          const row = document.createElement('div'); row.className = 'uv-sticker-group-row';
          group.items.forEach(item => {
            const b = document.createElement('button'); b.type = 'button'; b.className = 'uv-sticker-choice'; b.dataset.stickerAdd = item.kind;
            b.style.backgroundImage = 'url("' + item.image + '")'; b.title = item.name; b.setAttribute('aria-label', '加一个' + item.name); row.append(b);
          });
          section.append(row); uvStickerPalette.append(section);
        });
        journalDraft.stickers.forEach((s, i) => {
          const chip = document.createElement('span'); chip.className = 'uv-sticker-chip';
          const pic = document.createElement('span'); pic.className = 'uv-sticker-chip-pic'; pic.style.backgroundImage = 'url("' + stickerImage(s.kind) + '")';
          const rm = document.createElement('button'); rm.type = 'button'; rm.dataset.stickerDel = i; rm.setAttribute('aria-label', '拿掉贴纸'); rm.textContent = '×';
          chip.append(pic, rm); uvStickerCurrent.append(chip);
        });
        uvStickerCurrent.hidden = !journalDraft.stickers.length;
        uvJournalStickerCount.textContent = journalDraft.stickers.length + ' / 24';
      }
      uvStickerPalette.addEventListener('click', (e) => {
        const b = e.target.closest('[data-sticker-add]'); if (!b || !journalDraft) return;
        if (journalDraft.stickers.length >= 24) { showToast('贴纸已经很多啦'); return; }
        const spot = STICKER_SPOTS[journalDraft.stickers.length % STICKER_SPOTS.length];
        journalDraft.stickers.push({ kind: b.dataset.stickerAdd, x: spot[0], y: spot[1], rot: spot[2] });
        renderStickerEditor();
      });
      uvStickerCurrent.addEventListener('click', (e) => {
        const b = e.target.closest('[data-sticker-del]'); if (!b || !journalDraft) return;
        journalDraft.stickers.splice(Number(b.dataset.stickerDel), 1); renderStickerEditor();
      });
      uvStickerFile.addEventListener('change', async () => {
        const files = Array.from(uvStickerFile.files || []); uvStickerFile.value = ''; if (!files.length) return;
        let added = 0;
        for (const f of files) {
          if (state.customStickers.length >= 48) { showToast('导入的贴纸已经很多啦'); break; }
          try {
            const image = await compressImage(f, { maxSide: 512, quality: .88, preserveAlpha: true });
            const name = (f.name.replace(/\.[^.]+$/, '').trim() || '我的贴纸').slice(0, 20);
            state.customStickers.push({ id: makeId('sticker'), name, image }); added++;
          } catch (err) { showToast(imageError(err)); }
        }
        if (added) { await persist(); if (journalDraft) renderStickerEditor(); }
      });

      function defaultJournalTexts() {
        const d = JOURNAL_TEXT_DEFAULT;
        return [
          { id: makeId('txt'), kind: 'date', text: todayISO().replace(/-/g, '.'), x: d.date.x, y: d.date.y },
          { id: makeId('txt'), kind: 'title', text: '', x: d.title.x, y: d.title.y },
          { id: makeId('txt'), kind: 'body', text: '', x: d.body.x, y: d.body.y },
        ];
      }
      function renderJournalTextEditor() {
        journalTextList.replaceChildren(); if (!journalDraft) return;
        journalDraft.texts.forEach((t, i) => {
          const card = document.createElement('div'); card.className = 'uv-jtext-card kind-' + t.kind;
          const tools = document.createElement('div'); tools.className = 'uv-jtext-tools';
          const sel = document.createElement('select'); sel.className = 'uv-jtext-kind'; sel.dataset.textKind = i; sel.setAttribute('aria-label', '文字样式');
          JOURNAL_TEXT_ORDER.forEach(kind => { const o = document.createElement('option'); o.value = kind; o.textContent = JOURNAL_TEXT_KINDS[kind]; sel.append(o); });
          sel.value = t.kind;
          const del = document.createElement('button'); del.type = 'button'; del.className = 'uv-jtext-del'; del.dataset.textDel = i; del.setAttribute('aria-label', '删掉这段文本'); del.textContent = '×';
          tools.append(sel, del);
          const ta = document.createElement('textarea'); ta.className = 'uv-jtext-input'; ta.dataset.textInput = i; ta.rows = t.kind === 'body' ? 2 : 1; ta.maxLength = 1800;
          ta.placeholder = t.kind === 'date' ? '日期' : (t.kind === 'title' ? '标题' : '写点什么…'); ta.value = t.text; ta.setAttribute('aria-label', JOURNAL_TEXT_KINDS[t.kind] + '文本');
          card.append(tools, ta); journalTextList.append(card);
        });
        journalTextAdd.disabled = journalDraft.texts.length >= 40;
      }
      journalTextList.addEventListener('input', (e) => {
        const ta = e.target.closest('[data-text-input]'); if (!ta || !journalDraft) return;
        const t = journalDraft.texts[Number(ta.dataset.textInput)]; if (t) t.text = ta.value;
      });
      journalTextList.addEventListener('change', (e) => {
        const sel = e.target.closest('[data-text-kind]'); if (!sel || !journalDraft) return;
        const t = journalDraft.texts[Number(sel.dataset.textKind)]; if (!t) return;
        t.kind = sel.value; const card = sel.closest('.uv-jtext-card'); if (card) card.className = 'uv-jtext-card kind-' + t.kind;
        const ta = card && card.querySelector('[data-text-input]');
        if (ta) { ta.rows = t.kind === 'body' ? 2 : 1; ta.placeholder = t.kind === 'date' ? '日期' : (t.kind === 'title' ? '标题' : '写点什么…'); ta.setAttribute('aria-label', JOURNAL_TEXT_KINDS[t.kind] + '文本'); }
      });
      journalTextList.addEventListener('click', (e) => {
        const button = e.target.closest('[data-text-del]'); if (!button || !journalDraft) return;
        journalDraft.texts.splice(Number(button.dataset.textDel), 1); renderJournalTextEditor();
      });
      journalTextAdd.addEventListener('click', () => {
        if (!journalDraft) return;
        if (journalDraft.texts.length >= 40) { showToast('文本框已经很多啦'); return; }
        const n = journalDraft.texts.length;
        const step = Math.max(0, n - 3);
        journalDraft.texts.push({ id: makeId('txt'), kind: 'body', text: '', x: 18, y: clamp(32 + (step % 4) * 6, 10, 56) });
        renderJournalTextEditor();
        const fields = $$('[data-text-input]', journalTextList); if (fields.length) fields[fields.length - 1].focus();
      });
      function openJournalEditor(pageId) {
        if (!pageId && journalLayoutEditId) endJournalLayoutEdit(false);
        const existing = pageId ? state.journalPages.find(p => p.id === pageId) : null;
        journalEditingId = existing ? existing.id : '';
        journalDraft = {
          paper: existing ? existing.paper : 'lined', paperImage: existing ? existing.paperImage || '' : '', photos: existing ? [...existing.photos] : [],
          photoLayout: existing ? existing.photoLayout : 'polaroid', ink: existing ? existing.ink : 'ink',
          font: existing ? existing.font : 'sans', stickers: existing ? existing.stickers.map(s => ({ ...s })) : [],
          photoOffsets: existing ? existing.photoOffsets.map(o => ({ ...o })) : [],
          texts: existing ? existing.texts.map(t => ({ ...t })) : defaultJournalTexts(),
        };
        journalTitle.textContent = existing ? '改一页' : '写一页';
        journalDelete.hidden = !existing;
        syncPaperOptions(); renderJournalTextEditor(); renderJournalPhotoList(); renderStickerEditor(); openMask(journalMask);
      }
      journalPhotoList.addEventListener('click', (e) => {
        const b = e.target.closest('[data-phdel]'); if (!b || !journalDraft) return;
        const i = Number(b.dataset.phdel); journalDraft.photos.splice(i, 1); journalDraft.photoOffsets.splice(i, 1); renderJournalPhotoList();
      });
      journalFile.addEventListener('change', async () => {
        const files = Array.from(journalFile.files || []); journalFile.value = ''; if (!files.length || !journalDraft) return;
        const room = MAX_JOURNAL_PHOTOS - journalDraft.photos.length;
        if (room <= 0) { showToast('最多放六张照片'); return; }
        if (files.length > room) showToast('最多放六张照片');
        for (const f of files.slice(0, room)) {
          try { journalDraft.photos.push(await compressImage(f, { maxSide: 1100, quality: .84 })); journalDraft.photoOffsets.push({ x: 0, y: 0 }); }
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
        if (journalLayoutEditId === journalEditingId) journalLayoutEditId = '';
        currentJournal = clamp(idx < 0 ? 0 : idx, 0, Math.max(0, state.journalPages.length - 1));
        journalEditingId = ''; journalDraft = null; await persist(); closeMask(journalMask); renderJournalDeck();
      });
      journalForm.addEventListener('submit', async (e) => {
        e.preventDefault(); if (!journalDraft) return;
        const paper = journalDraft.paper;
        const texts = journalDraft.texts.map(t => ({ ...t, text: t.text.trim() })).filter(t => t.text);
        if (!texts.some(t => t.kind !== 'date') && !journalDraft.photos.length && !journalDraft.stickers.length) { showToast('先写一点内容再保存'); return; }
        const extra = {
          photoLayout: journalDraft.photoLayout, ink: journalDraft.ink, font: journalDraft.font,
          stickers: journalDraft.stickers.map(s => ({ ...s })), texts,
          paperImage: journalDraft.paperImage || '',
          photoOffsets: journalDraft.photoOffsets.slice(0, journalDraft.photos.length).map(o => ({ ...o })),
        };
        if (journalEditingId) {
          const p = state.journalPages.find(x => x.id === journalEditingId); if (!p) return;
          Object.assign(p, { paper, photos: [...journalDraft.photos], ...extra }); currentJournal = Math.max(0, state.journalPages.findIndex(x => x.id === p.id));
        } else {
          if (state.journalPages.length >= MAX_JOURNAL_PAGES) { showToast('手账本已经满啦'); return; }
          state.journalPages.push({ id: makeId('page'), paper, photos: [...journalDraft.photos], ...extra });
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
        closeAllMasks(); lastQuoteIndex = new Map(); drag = null; tapHold = null; journalLayoutEditId = ''; journalElementDrag = null;
        refreshPeople();
        try {
          state = normalizeState(await dbGet('main'));
          if (!active) return;
          ensureValidState();
          if (!state.initialized) { state.initialized = true; state.memberIds = characters.slice(0, MAX_CHARS).map(c => c.id); ensureValidState(); }
          await persist();
        } catch (err) { console.error(err); showToast('爱宇宙没打开，再试一次'); }
        if (!active) return;
        applyBackground(); applyForeground(); updateTogether(); loadAudioTrack(); renderBoardDeck(); renderJournalDeck();
        setTogetherMode('listen'); renderStudyUI();
        page = 'space'; setPage('space', true);
        syncBodies(true);
        startLoop();
      }
      api.enter = enter;
      api.leave = () => {
        active = false; api.active = false; stopLoop();
        if (journalLayoutEditId) endJournalLayoutEdit(false);
        if (drag) drag = null; tapHold = null; bodies.forEach(b => { b.dragging = false; });
        hideSay(); pauseAudio(); pauseStudy(); closeAllMasks();
      };
      api.state = () => state;
      api.page = () => page;
      api.debug = () => ({ page, bodies: bodies.map(b => ({ id: b.id, x: Math.round(b.x), y: Math.round(b.y), r: b.r, vx: Math.round(b.vx), vy: Math.round(b.vy) })), study: { duration: study.duration, remaining: study.remaining, running: study.running, done: study.done }, togetherMode, currentBoard, currentJournal, journalLayoutEditId });
      return api;
    },
  };
})();
