/*
 * AIME · 爱宇宙
 * A quiet little room for the user's ball and a few character balls.
 * The whole room stays in this browser. No network, no online AI.
 */
(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const DB_NAME = 'aime-universe';
  const DB_VERSION = 1;
  const MAX_CHARS = 3;
  const FALLBACK_BG = ['#D7E2E0', '#EBDCD2', '#D9DFEC', '#E9E1D3', '#E0DDE6', '#E3E7D8'];
  let dbPromise = null;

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
  async function compressImage(file, { maxSide = 1200, quality = .8, square = false, preserveAlpha = false } = {}) {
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
    const canvas = document.createElement('canvas');
    canvas.width = cw; canvas.height = ch;
    const c = canvas.getContext('2d');
    if (!preserveAlpha) { c.fillStyle = '#FFFFFF'; c.fillRect(0, 0, cw, ch); }
    c.drawImage(img, sx, sy, sw, sh, 0, 0, cw, ch);
    return canvas.toDataURL(preserveAlpha ? 'image/webp' : 'image/jpeg', quality);
  }
  function imageError(err) { return err && err.message === 'too-big' ? '这张图太大了，换张小一点的吧' : '这张图片读不出来，换一张试试'; }

  function emptyState() {
    return { id: 'main', initialized: false, memberIds: [], background: '', ballImages: {}, quotes: {}, track: null, updatedAt: 0 };
  }
  function normalizeState(raw) {
    const base = emptyState();
    if (!raw || typeof raw !== 'object') return base;
    const ballImages = {};
    if (raw.ballImages && typeof raw.ballImages === 'object') {
      Object.entries(raw.ballImages).forEach(([k, v]) => { if (typeof v === 'string' && v.startsWith('data:image/')) ballImages[k] = v; });
    }
    const quotes = {};
    if (raw.quotes && typeof raw.quotes === 'object') {
      Object.entries(raw.quotes).forEach(([k, v]) => {
        if (Array.isArray(v)) quotes[k] = v.filter(x => typeof x === 'string' && x.trim()).map(x => x.trim()).slice(0, 60);
      });
    }
    let track = null;
    if (raw.track && typeof raw.track === 'object' && typeof raw.track.name === 'string' && raw.track.blob instanceof Blob) {
      track = { name: raw.track.name, mime: typeof raw.track.mime === 'string' ? raw.track.mime : raw.track.blob.type || '', blob: raw.track.blob };
    }
    return {
      id: 'main',
      initialized: !!raw.initialized,
      memberIds: Array.isArray(raw.memberIds) ? raw.memberIds.filter(x => typeof x === 'string').slice(0, MAX_CHARS) : [],
      background: typeof raw.background === 'string' && raw.background.startsWith('data:image/') ? raw.background : '',
      ballImages,
      quotes,
      track,
      updatedAt: Number(raw.updatedAt) || 0,
    };
  }

  window.AIMEUniverse = {
    create(ctx) {
      const { navigate, showToast, goBack } = ctx;
      const view = $('#view-universe');
      const shell = $('#universeShell');
      const scene = $('#universeScene');
      const backdrop = $('#universeBackdrop');
      const ballsEl = $('#universeBalls');
      const emptyEl = $('#universeEmpty');
      const backBtn = $('#universeBack');
      const decorateBtn = $('#universeDecorateBtn');
      const emptyInvite = $('#universeEmptyInvite');
      const listenOpen = $('#universeListenOpen');
      const player = $('#universePlayer');
      const trackName = $('#universeTrackName');
      const trackState = $('#universeTrackState');
      const playToggle = $('#universePlayToggle');
      const listenEnd = $('#universeListenEnd');
      const audioEl = $('#universeAudio');
      const decorateMask = $('#universeDecorateMask');
      const decorateForm = $('#universeDecorateForm');
      const decorateClose = $('#universeDecorateClose');
      const decorateCancel = $('#universeDecorateCancel');
      const bgPreview = $('#universeBgPreview');
      const bgInput = $('#universeBgInput');
      const bgClear = $('#universeBgClear');
      const memberList = $('#universeMemberList');
      const memberCount = $('#universeMemberCount');
      const goChat = $('#universeGoChat');
      const skinList = $('#universeSkinList');
      const quoteTabs = $('#universeQuoteTabs');
      const quoteLabel = $('#universeQuoteLabel');
      const quotesInput = $('#universeQuotesInput');
      const listenMask = $('#universeListenMask');
      const listenClose = $('#universeListenClose');
      const audioInput = $('#universeAudioInput');
      const audioName = $('#universeAudioName');
      const listenGo = $('#universeListenGo');
      const api = { active: false, enter() {}, leave() {} };

      let active = false;
      let state = emptyState();
      let me = { name: '我', avatar: '' };
      let characters = [];
      let bodies = [];
      let sceneW = 0, sceneH = 0;
      let raf = 0, lastTime = 0;
      let drag = null;
      let draft = null;
      let quoteEditingId = 'me';
      let lastQuoteIndex = new Map();
      let pendingAudio = null;
      let audioUrl = null;
      let listenActive = false;
      let reduceMotion = false;

      try { reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) {}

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
          const fallbackAvatar = window.AIME_DEFAULT_AVATAR || './me-avatar.jpg';
          return { name: typeof p.name === 'string' && p.name.trim() ? p.name.trim() : '我', avatar: typeof p.avatar === 'string' && p.avatar.trim() ? p.avatar : fallbackAvatar };
        } catch (_) { return { name: '我', avatar: window.AIME_DEFAULT_AVATAR || './me-avatar.jpg' }; }
      }
      function refreshPeople() { characters = readCharacters(); me = readMe(); }
      function charById(id) { return characters.find(c => c.id === id) || null; }
      function person(id) {
        if (id === 'me') return { id: 'me', name: me.name, avatar: me.avatar };
        const c = charById(id);
        return c ? { id: c.id, name: c.name, avatar: c.avatar } : null;
      }
      function activeIdsFrom(source) { return ['me', ...source.memberIds].filter(id => id === 'me' || charById(id)); }
      function colorFor(value) {
        const s = String(value || 'aime'); let h = 0;
        for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
        return FALLBACK_BG[h % FALLBACK_BG.length];
      }
      function paintAvatar(el, name, avatar, seed) {
        if (avatar) { el.style.backgroundImage = `url("${avatar}")`; el.style.backgroundColor = '#DDD4C7'; el.textContent = ''; }
        else { el.style.backgroundImage = 'none'; el.style.backgroundColor = colorFor(seed || name); el.textContent = String(name || '我').trim().charAt(0) || '我'; }
      }
      function parseQuotes(text) {
        return String(text || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean).slice(0, 60);
      }
      function cloneQuotes(source) {
        const out = {};
        Object.entries(source || {}).forEach(([k, v]) => { out[k] = Array.isArray(v) ? [...v] : []; });
        return out;
      }
      async function persist(next) {
        next.updatedAt = Date.now();
        try { await dbPut(next); return true; }
        catch (err) { console.error(err); showToast('这次没存下，再试一次'); return false; }
      }
      function closeSheet(mask) {
        mask.classList.remove('show');
        mask.setAttribute('aria-hidden', 'true');
      }
      function hideSheets() { closeSheet(decorateMask); closeSheet(listenMask); }
      function openSheet(mask) { hideSheets(); mask.classList.add('show'); mask.setAttribute('aria-hidden', 'false'); }

      /* audio */
      function releaseAudioUrl() {
        if (audioUrl) { URL.revokeObjectURL(audioUrl); audioUrl = null; }
      }
      function setAudioFromState() {
        audioEl.pause();
        releaseAudioUrl();
        audioEl.removeAttribute('src');
        try { audioEl.load(); } catch (_) {}
        if (state.track && state.track.blob) {
          audioUrl = URL.createObjectURL(state.track.blob);
          audioEl.src = audioUrl;
          audioEl.loop = true;
          try { audioEl.load(); } catch (_) {}
        }
      }
      function setListenClasses() {
        shell.classList.toggle('is-listening', !!listenActive);
        shell.classList.toggle('is-playing', !!(listenActive && audioEl.src && !audioEl.paused));
        scene.classList.toggle('is-listening', !!listenActive);
      }
      function updateListenUI() {
        audioName.textContent = pendingAudio ? pendingAudio.name : (state.track ? state.track.name : '还没有选歌');
        if (listenActive) {
          listenOpen.hidden = true;
          player.hidden = false;
          trackName.textContent = state.track ? state.track.name : '一起听';
          trackState.textContent = audioEl.paused ? '已暂停' : '一起听中';
          playToggle.textContent = audioEl.paused ? '继续' : '暂停';
        } else {
          listenOpen.hidden = false;
          player.hidden = true;
          if (audioEl && !audioEl.paused) audioEl.pause();
        }
        setListenClasses();
      }
      async function startListening() {
        if (!audioEl.src) { showToast('先选一首歌'); return; }
        listenActive = true;
        setListenClasses();
        computeHomes(false);
        updateListenUI();
        try {
          await audioEl.play();
          closeSheet(listenMask);
          updateListenUI();
        } catch (err) {
          listenActive = false;
          updateListenUI();
          computeHomes(false);
          showToast('这首歌没播放成功，换一首试试');
        }
      }

      /* scene & background */
      function applyBackground() {
        const has = !!state.background;
        scene.classList.toggle('has-bg', has);
        backdrop.style.backgroundImage = has ? `url("${state.background}")` : '';
      }
      function updateEmpty() {
        emptyEl.hidden = activeIdsFrom(state).length > 1;
      }
      function ballImageFor(id) {
        return state.ballImages[id] || (person(id) ? person(id).avatar : '') || '';
      }
      function updateBallVisual(body) {
        const info = person(body.id);
        if (!info) return;
        body.nameEl.textContent = info.name;
        paintAvatar(body.ballEl, info.name, ballImageFor(body.id), body.id);
      }
      function rebuildBodies() {
        bodies.forEach(b => { if (b.timer) clearTimeout(b.timer); });
        ballsEl.textContent = '';
        bodies = [];
        activeIdsFrom(state).forEach((id, index) => {
          const info = person(id);
          if (!info) return;
          const el = document.createElement('div');
          el.className = 'universe-ball-wrap' + (id === 'me' ? ' is-me' : '');
          el.dataset.ballId = id;
          el.tabIndex = 0;
          el.setAttribute('role', 'button');
          el.setAttribute('aria-label', `${info.name}的小球，点一下听一句话`);
          const bubble = document.createElement('div'); bubble.className = 'universe-bubble'; bubble.setAttribute('role', 'status');
          const ballEl = document.createElement('div'); ballEl.className = 'universe-ball';
          const nameEl = document.createElement('div'); nameEl.className = 'universe-ball-name';
          el.append(bubble, ballEl, nameEl);
          const body = { id, info, el, bubble, ballEl, nameEl, x: null, y: null, vx: 0, vy: 0, w: 0, h: 0, homeX: 0, homeY: 0, phase: index * 1.7 + .4, timer: null, dragging: false };
          updateBallVisual(body);
          el.addEventListener('pointerdown', (e) => onBallDown(e, body));
          el.addEventListener('pointermove', (e) => onBallMove(e, body));
          el.addEventListener('pointerup', (e) => onBallUp(e, body));
          el.addEventListener('pointercancel', (e) => onBallUp(e, body, true));
          el.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showSpeech(body); }
          });
          bodies.push(body);
          ballsEl.append(el);
        });
        updateEmpty();
        sceneW = 0; sceneH = 0;
        if (scene.clientWidth && scene.clientHeight) layoutScene(true);
        else requestAnimationFrame(() => { if (active) layoutScene(true); });
        startLoop();
      }

      function slotFor(i, total, listening) {
        if (total <= 1) return { cx: .5, cy: .46 };
        if (total === 2) return listening ? [{ cx: .37, cy: .49 }, { cx: .65, cy: .49 }][i] : [{ cx: .31, cy: .5 }, { cx: .69, cy: .5 }][i];
        if (total === 3) return listening ? [{ cx: .5, cy: .43 }, { cx: .31, cy: .57 }, { cx: .69, cy: .57 }][i] : [{ cx: .23, cy: .5 }, { cx: .5, cy: .46 }, { cx: .77, cy: .5 }][i];
        return [{ cx: .28, cy: .27 }, { cx: .72, cy: .28 }, { cx: .28, cy: .66 }, { cx: .72, cy: .66 }][i];
      }
      function computeHomes(resetPositions) {
        const total = bodies.length;
        const minY = Math.min(92, Math.max(18, sceneH * .15));
        bodies.forEach((b, i) => {
          const slot = slotFor(i, total, listenActive);
          b.homeX = clamp(slot.cx * sceneW - b.w / 2, 5, Math.max(5, sceneW - b.w - 5));
          b.homeY = clamp(slot.cy * sceneH - b.h / 2, minY, Math.max(minY, sceneH - b.h - 8));
          if (resetPositions || b.x === null) { b.x = b.homeX; b.y = b.homeY; b.vx = 0; b.vy = 0; }
        });
      }
      function layoutScene(resetPositions) {
        if (!active) return;
        const nw = scene.clientWidth, nh = scene.clientHeight;
        if (!nw || !nh) return;
        bodies.forEach(b => { b.w = b.el.offsetWidth; b.h = b.el.offsetHeight; });
        if (sceneW && !resetPositions) {
          const rx = nw / sceneW, ry = nh / sceneH;
          bodies.forEach(b => { b.x *= rx; b.y *= ry; });
        }
        sceneW = nw; sceneH = nh;
        computeHomes(resetPositions);
        bodies.forEach(b => {
          b.x = clamp(b.x, 5, Math.max(5, sceneW - b.w - 5));
          b.y = clamp(b.y, Math.min(92, Math.max(18, sceneH * .15)), Math.max(5, sceneH - b.h - 8));
          applyTransform(b);
        });
      }
      function applyTransform(b) { b.el.style.transform = `translate3d(${b.x.toFixed(2)}px, ${b.y.toFixed(2)}px, 0)`; }
      function hideBubble(b) {
        if (!b) return;
        if (b.timer) clearTimeout(b.timer);
        b.timer = null;
        b.bubble.classList.remove('show');
      }
      function showSpeech(b) {
        const quotes = state.quotes[b.id] || [];
        if (quotes.length) {
          let index = Math.floor(Math.random() * quotes.length);
          if (quotes.length > 1 && lastQuoteIndex.get(b.id) === index) index = (index + 1) % quotes.length;
          lastQuoteIndex.set(b.id, index);
          b.bubble.textContent = quotes[index];
          b.bubble.classList.remove('is-hint');
        } else {
          b.bubble.textContent = '还没有为这颗小球写话。点右上角「布置」，在「小球会说的话」里加一句吧。';
          b.bubble.classList.add('is-hint');
        }
        b.bubble.style.setProperty('--bubble-shift', '0px');
        b.bubble.classList.add('show');
        const bubbleWidth = b.bubble.offsetWidth;
        const centerX = b.x + b.w / 2;
        const left = centerX - bubbleWidth / 2;
        let shift = 0;
        if (left < 8) shift = 8 - left;
        else if (left + bubbleWidth > sceneW - 8) shift = sceneW - 8 - bubbleWidth - left;
        b.bubble.style.setProperty('--bubble-shift', shift.toFixed(1) + 'px');
        if (b.timer) clearTimeout(b.timer);
        b.timer = setTimeout(() => { b.bubble.classList.remove('show'); b.timer = null; }, quotes.length ? 4700 : 5600);
      }
      function onBallDown(e, b) {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        hideBubble(b);
        const rect = scene.getBoundingClientRect();
        drag = {
          body: b, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY,
          offsetX: e.clientX - rect.left - b.x, offsetY: e.clientY - rect.top - b.y,
          moved: false, lastX: e.clientX, lastY: e.clientY, lastT: performance.now(),
        };
        b.dragging = true;
        b.el.classList.add('dragging');
        b.vx = 0; b.vy = 0;
        try { b.el.setPointerCapture(e.pointerId); } catch (_) {}
        e.preventDefault();
      }
      function onBallMove(e, b) {
        if (!drag || drag.body !== b || e.pointerId !== drag.pointerId) return;
        const rect = scene.getBoundingClientRect();
        if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 6) drag.moved = true;
        b.x = clamp(e.clientX - rect.left - drag.offsetX, 5, Math.max(5, sceneW - b.w - 5));
        b.y = clamp(e.clientY - rect.top - drag.offsetY, Math.min(92, Math.max(18, sceneH * .15)), Math.max(5, sceneH - b.h - 8));
        const now = performance.now(), dt = Math.max(1, now - drag.lastT);
        b.vx = clamp((e.clientX - drag.lastX) / dt * 16.67, -18, 18);
        b.vy = clamp((e.clientY - drag.lastY) / dt * 16.67, -18, 18);
        drag.lastX = e.clientX; drag.lastY = e.clientY; drag.lastT = now;
        applyTransform(b);
        e.preventDefault();
      }
      function onBallUp(e, b, cancelled = false) {
        if (!drag || drag.body !== b || e.pointerId !== drag.pointerId) return;
        const moved = drag.moved;
        b.dragging = false; b.el.classList.remove('dragging');
        try { if (b.el.hasPointerCapture(e.pointerId)) b.el.releasePointerCapture(e.pointerId); } catch (_) {}
        drag = null;
        if (cancelled) return;
        if (!moved) { b.vx = 0; b.vy = 0; showSpeech(b); }
      }
      function tick(now) {
        if (!active) { raf = 0; return; }
        const dt = Math.min(32, now - lastTime || 16) / 16.67;
        lastTime = now;
        const t = now / 1000;
        bodies.forEach((b, i) => {
          if (drag && drag.body === b) return;
          const amp = reduceMotion ? 0 : (listenActive ? 4 : 11);
          const targetX = b.homeX + Math.sin(t * .31 + b.phase) * amp;
          const targetY = b.homeY + Math.cos(t * .24 + b.phase * 1.37) * amp * .62;
          b.vx += (targetX - b.x) * .00115 * dt;
          b.vy += (targetY - b.y) * .00115 * dt;
          b.vx *= Math.pow(.958, dt); b.vy *= Math.pow(.958, dt);
          b.x += b.vx * dt; b.y += b.vy * dt;
        });
        for (let i = 0; i < bodies.length; i++) {
          for (let j = i + 1; j < bodies.length; j++) {
            const a = bodies[i], b = bodies[j];
            const acx = a.x + a.w / 2, acy = a.y + a.ballEl.offsetHeight / 2;
            const bcx = b.x + b.w / 2, bcy = b.y + b.ballEl.offsetHeight / 2;
            const dx = bcx - acx, dy = bcy - acy;
            const minD = (a.ballEl.offsetWidth + b.ballEl.offsetWidth) / 2 + 8;
            const d = Math.hypot(dx, dy) || 1;
            if (d < minD) {
              const push = (minD - d) * .5 * (drag && drag.body === a ? 0 : 1);
              const pushB = (minD - d) * .5 * (drag && drag.body === b ? 0 : 1);
              a.x -= dx / d * push; a.y -= dy / d * push;
              b.x += dx / d * pushB; b.y += dy / d * pushB;
              a.vx -= dx / d * .04; a.vy -= dy / d * .04;
              b.vx += dx / d * .04; b.vy += dy / d * .04;
            }
          }
        }
        bodies.forEach(b => {
          if (drag && drag.body === b) return;
          if (b.x < 4) { b.x = 4; b.vx = Math.abs(b.vx) * .35; }
          if (b.x + b.w > sceneW - 4) { b.x = sceneW - 4 - b.w; b.vx = -Math.abs(b.vx) * .35; }
          if (b.y < 4) { b.y = 4; b.vy = Math.abs(b.vy) * .35; }
          if (b.y + b.h > sceneH - 5) { b.y = sceneH - 5 - b.h; b.vy = -Math.abs(b.vy) * .35; }
          applyTransform(b);
        });
        raf = requestAnimationFrame(tick);
      }
      function startLoop() {
        if (raf || !active) return;
        lastTime = performance.now();
        raf = requestAnimationFrame(tick);
      }

      /* decorator */
      function renderBgDraftPreview() {
        bgPreview.style.backgroundImage = draft && draft.background ? `url("${draft.background}")` : '';
      }
      function commitQuoteInput() {
        if (!draft || !quoteEditingId) return;
        draft.quotes[quoteEditingId] = parseQuotes(quotesInput.value);
      }
      function renderQuoteTabs() {
        quoteTabs.textContent = '';
        activeIdsFrom(draft).forEach(id => {
          const info = person(id); if (!info) return;
          const b = document.createElement('button'); b.type = 'button'; b.className = 'universe-quote-tab'; b.dataset.quoteId = id;
          b.setAttribute('aria-pressed', id === quoteEditingId ? 'true' : 'false');
          const av = document.createElement('span'); av.className = 'universe-quote-tab-avatar';
          paintAvatar(av, info.name, draft.ballImages[id] || info.avatar || '', id);
          const nm = document.createElement('span'); nm.textContent = id === 'me' ? '我' : info.name;
          b.append(av, nm);
          b.addEventListener('click', () => {
            if (quoteEditingId === id) return;
            commitQuoteInput();
            quoteEditingId = id;
            quoteLabel.textContent = id === 'me' ? '我的小球' : info.name + ' 的小球';
            quotesInput.value = (draft.quotes[id] || []).join('\n');
            renderQuoteTabs();
          });
          quoteTabs.append(b);
        });
      }
      function ensureQuoteTarget() {
        if (!activeIdsFrom(draft).includes(quoteEditingId)) quoteEditingId = 'me';
        quoteLabel.textContent = quoteEditingId === 'me' ? '我的小球' : (person(quoteEditingId)?.name || '角色') + ' 的小球';
      }
      function renderSkinList() {
        skinList.textContent = '';
        activeIdsFrom(draft).forEach(id => {
          const info = person(id); if (!info) return;
          const row = document.createElement('div'); row.className = 'universe-skin-row';
          const thumb = document.createElement('div'); thumb.className = 'universe-skin-thumb';
          paintAvatar(thumb, info.name, draft.ballImages[id] || info.avatar || '', id);
          const nm = document.createElement('div'); nm.className = 'universe-skin-name'; nm.textContent = id === 'me' ? `我的小球 · ${info.name}` : info.name;
          const label = document.createElement('label'); label.className = 'universe-file-btn'; label.textContent = '换图片';
          const input = document.createElement('input'); input.type = 'file'; input.accept = 'image/*'; input.hidden = true; input.dataset.skinInput = id;
          input.addEventListener('change', async (e) => {
            const f = e.target.files && e.target.files[0]; e.target.value = '';
            if (!f || !draft) return;
            try {
              const src = window.AIMECrop
                ? await window.AIMECrop.open(f, { title: '裁剪小球图片' })
                : await compressImage(f, { maxSide: 520, square: true, quality: .84, preserveAlpha: true });
              if (!src || !draft) return;
              draft.ballImages[id] = src;
              renderSkinList();
            }
            catch (err) { showToast(imageError(err)); }
          });
          label.append(input);
          const clear = document.createElement('button'); clear.type = 'button'; clear.className = 'universe-skin-clear'; clear.textContent = '用回默认'; clear.dataset.skinClear = id;
          clear.addEventListener('click', () => { if (!draft) return; delete draft.ballImages[id]; renderSkinList(); });
          row.append(thumb, nm, label, clear); skinList.append(row);
        });
      }
      function renderDecorateMembers() {
        memberList.textContent = '';
        memberCount.textContent = `${draft.memberIds.length} / ${MAX_CHARS}`;
        if (!characters.length) {
          const e = document.createElement('div'); e.className = 'universe-member-empty'; e.textContent = '还没有角色。去聊天里新建一个，就能邀请到小宇宙里。';
          memberList.append(e);
        }
        characters.forEach(role => {
          const on = draft.memberIds.includes(role.id);
          const b = document.createElement('button'); b.type = 'button'; b.className = 'universe-member'; b.dataset.memberId = role.id;
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
          const av = document.createElement('span'); av.className = 'universe-member-avatar'; paintAvatar(av, role.name, role.avatar, role.id);
          const nm = document.createElement('span'); nm.className = 'universe-member-name'; nm.textContent = role.name;
          const tick = document.createElement('span'); tick.className = 'universe-member-tick'; tick.textContent = '✓';
          b.append(av, nm, tick);
          b.addEventListener('click', () => {
            if (!draft) return;
            commitQuoteInput();
            if (draft.memberIds.includes(role.id)) draft.memberIds = draft.memberIds.filter(id => id !== role.id);
            else {
              if (draft.memberIds.length >= MAX_CHARS) { showToast('这一版先让至多 3 位角色住进来'); return; }
              draft.memberIds.push(role.id);
            }
            if (!activeIdsFrom(draft).includes(quoteEditingId)) {
              quoteEditingId = 'me';
              quotesInput.value = (draft.quotes[quoteEditingId] || []).join('\n');
            }
            ensureQuoteTarget();
            renderDecorateMembers(); renderSkinList(); renderQuoteTabs();
            quotesInput.value = (draft.quotes[quoteEditingId] || []).join('\n');
          });
          memberList.append(b);
        });
      }
      function openDecorator(focusId) {
        refreshPeople();
        draft = { memberIds: [...state.memberIds], background: state.background || '', ballImages: { ...state.ballImages }, quotes: cloneQuotes(state.quotes) };
        quoteEditingId = focusId && (focusId === 'me' || draft.memberIds.includes(focusId)) ? focusId : 'me';
        ensureQuoteTarget();
        quotesInput.value = (draft.quotes[quoteEditingId] || []).join('\n');
        renderDecorateMembers(); renderBgDraftPreview(); renderSkinList(); renderQuoteTabs();
        openSheet(decorateMask);
      }
      function closeDecorator() {
        closeSheet(decorateMask);
        draft = null; quoteEditingId = 'me';
      }
      decorateBtn.addEventListener('click', () => openDecorator('me'));
      emptyInvite.addEventListener('click', () => openDecorator('me'));
      decorateClose.addEventListener('click', closeDecorator);
      decorateCancel.addEventListener('click', closeDecorator);
      decorateMask.addEventListener('click', (e) => { if (e.target === decorateMask) closeDecorator(); });
      goChat.addEventListener('click', () => navigate('chat'));
      bgInput.addEventListener('change', async (e) => {
        const f = e.target.files && e.target.files[0]; e.target.value = '';
        if (!f || !draft) return;
        try { draft.background = await compressImage(f, { maxSide: 1500, quality: .8 }); renderBgDraftPreview(); }
        catch (err) { showToast(imageError(err)); }
      });
      bgClear.addEventListener('click', () => { if (draft) { draft.background = ''; renderBgDraftPreview(); } });
      decorateForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!draft) return;
        commitQuoteInput();
        const hadSameMembers = state.memberIds.join('|') === draft.memberIds.join('|');
        const next = {
          ...state,
          memberIds: draft.memberIds.filter(id => charById(id)).slice(0, MAX_CHARS),
          background: draft.background || '',
          ballImages: { ...draft.ballImages },
          quotes: cloneQuotes(draft.quotes),
        };
        if (!(await persist(next))) return;
        state = next;
        const nextHasMembersChanged = !hadSameMembers;
        closeDecorator();
        applyBackground();
        if (nextHasMembersChanged) rebuildBodies();
        else { bodies.forEach(updateBallVisual); updateEmpty(); }
        showToast('小宇宙已布置好');
      });
      quotesInput.addEventListener('input', () => { if (draft) commitQuoteInput(); });

      /* listen sheet */
      function openListenSheet() {
        pendingAudio = null;
        updateListenUI();
        openSheet(listenMask);
      }
      listenOpen.addEventListener('click', openListenSheet);
      $('.universe-player-text', player).addEventListener('click', openListenSheet);
      listenClose.addEventListener('click', () => closeSheet(listenMask));
      listenMask.addEventListener('click', (e) => { if (e.target === listenMask) closeSheet(listenMask); });
      audioInput.addEventListener('change', (e) => {
        const f = e.target.files && e.target.files[0]; e.target.value = '';
        if (!f) return;
        pendingAudio = { name: f.name || '未命名音频', file: f };
        updateListenUI();
      });
      listenGo.addEventListener('click', async () => {
        if (pendingAudio) {
          const next = { ...state, track: { name: pendingAudio.name, mime: pendingAudio.file.type || '', blob: pendingAudio.file } };
          if (!(await persist(next))) return;
          state = next;
          pendingAudio = null;
          setAudioFromState();
        }
        await startListening();
      });
      playToggle.addEventListener('click', async () => {
        if (!audioEl.src) return;
        if (audioEl.paused) { try { await audioEl.play(); } catch (_) { showToast('这首歌没播放成功，换一首试试'); } }
        else audioEl.pause();
        updateListenUI();
      });
      listenEnd.addEventListener('click', () => {
        audioEl.pause();
        try { audioEl.currentTime = 0; } catch (_) {}
        listenActive = false;
        computeHomes(false);
        updateListenUI();
        showToast('一起听结束了，小球还在。');
      });
      audioEl.addEventListener('play', () => { if (listenActive) { setListenClasses(); updateListenUI(); } });
      audioEl.addEventListener('pause', () => { if (listenActive) updateListenUI(); });
      audioEl.addEventListener('ended', () => { if (listenActive) updateListenUI(); });
      audioEl.addEventListener('error', () => { if (listenActive) { listenActive = false; updateListenUI(); showToast('这个音频好像播不了'); } });

      backBtn.addEventListener('click', () => goBack('space'));
      document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' || !active) return;
        if (decorateMask.classList.contains('show')) closeDecorator();
        else if (listenMask.classList.contains('show')) closeSheet(listenMask);
      });
      window.addEventListener('resize', () => {
        if (!active) return;
        requestAnimationFrame(() => { if (active) layoutScene(false); });
      });

      async function enter() {
        active = true; api.active = true;
        hideSheets();
        try {
          refreshPeople();
          state = normalizeState(await dbGet('main'));
          if (!state.initialized) {
            state.memberIds = characters.slice(0, MAX_CHARS).map(c => c.id);
            state.initialized = true;
            await persist(state);
          }
          state.memberIds = state.memberIds.filter(id => charById(id));
          if (!active) return;
          pendingAudio = null; listenActive = false;
          setAudioFromState();
          updateListenUI();
          updateEmptyVisibilityBeforeData();
          applyBackground();
          rebuildBodies();
        } catch (err) {
          console.error(err);
          showToast('小宇宙没打开，再试一次');
        }
      }
      function updateEmptyVisibilityBeforeData() {
        emptyEl.hidden = activeIdsFrom(state).length > 1;
      }
      api.enter = enter;
      api.leave = () => {
        active = false; api.active = false;
        if (drag) {
          const b = drag.body; b.dragging = false; b.el.classList.remove('dragging'); drag = null;
        }
        hideSheets(); draft = null; pendingAudio = null;
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        audioEl.pause();
        listenActive = false;
        shell.classList.remove('is-playing');
        updateListenUI();
        hideBubbles();
      };
      function hideBubbles() { bodies.forEach(hideBubble); }
      return api;
    },
  };
})();
