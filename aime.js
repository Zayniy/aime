/*
 * AIME · 第一版交互
 * A small hash-routed site built from the five approved prototype screens.
 * Everything runs in the browser; there is no network request in this file.
 */
(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  const VIEWS = $$('.aime-view');
  const toastEl = $('#toast');
  let toastTimer = null;

  function showToast(text) {
    toastEl.textContent = text;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 1500);
  }

  function localPoint(stage, event) {
    const r = stage.getBoundingClientRect();
    return { x: event.clientX - r.left, y: event.clientY - r.top };
  }

  function onActivate(el, action) {
    el.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      action();
    });
  }

  /* ───────────────────────── routes & skeleton pages ───────────────────────── */

  const SKELETON = {
    game: { title: '小游戏', parent: 'home', parentLabel: '主界面' },
    more: { title: '更多', parent: 'home', parentLabel: '主界面' },
  };

  const SIMPLE_ROUTES = new Set(['home', 'space', 'settings', 'letter', 'mood', 'moments', 'chat', 'universe', 'role', 'zayniy', 'zayniy/settings']);
  const DETAIL_RE = /^zayniy\/settings\/([a-z]+)$/;
  const CHAT_ROOM_RE = /^chat\/[A-Za-z0-9_-]+$/;
  const CHARACTER_ROUTE_RE = /^character\/[A-Za-z0-9_-]+$/;
  const ROLE_DETAIL_RE = /^role\/[A-Za-z0-9_-]+$/;
  let currentRoute = 'splash';
  let homeAPI = null;
  let spaceAPI = null;
  let settingsAPI = null;
  let lettersAPI = null;
  let moodAPI = null;
  let momentsAPI = null;
  let chatAPI = null;
  let universeAPI = null;
  let roleAPI = null;
  let zayniyAPI = null;
  let detailRole = null;

  function readRouteFromLocation() {
    const raw = decodeURIComponent(location.hash.replace(/^#\/?/, '')).replace(/\/+$/, '');
    if (!raw) return null;
    if (SIMPLE_ROUTES.has(raw)) return raw;
    if (DETAIL_RE.test(raw)) return raw;
    if (CHAT_ROOM_RE.test(raw) || CHARACTER_ROUTE_RE.test(raw) || ROLE_DETAIL_RE.test(raw)) return raw;
    if (SKELETON[raw]) return raw;
    return 'home';
  }

  function routeViewId(route) {
    if (route === 'home') return 'view-home';
    if (route === 'space') return 'view-space';
    if (route === 'settings') return 'view-settings';
    if (route === 'letter') return 'view-letter';
    if (route === 'mood') return 'view-mood';
    if (route === 'moments') return 'view-moments';
    if (route === 'universe') return 'view-universe';
    if (route === 'role') return 'view-roles';
    if (ROLE_DETAIL_RE.test(route)) return 'view-role-detail';
    if (route === 'chat' || CHAT_ROOM_RE.test(route)) return 'view-chat';
    if (CHARACTER_ROUTE_RE.test(route)) return 'view-character';
    if (route === 'zayniy') return 'view-zayniy';
    if (route === 'zayniy/settings') return 'view-zayniy-settings';
    if (DETAIL_RE.test(route)) return 'view-zayniy-detail';
    if (SKELETON[route]) return 'view-skeleton';
    return null;
  }

  function navigate(route, { replace = false } = {}) {
    if (route === currentRoute) return;
    const hash = '#/' + route;
    if (replace) {
      const previous = history.state && typeof history.state === 'object' ? history.state : {};
      history.replaceState({ ...previous, aime: true, aimeRoute: route }, '', hash);
    } else {
      history.pushState({ aime: true, aimeRoute: route, aimeFrom: currentRoute }, '', hash);
    }
    showRoute(route);
  }
  /*
   * Explicit “back to parent” controls should retrace the browser history when
   * the previous entry is that parent. Otherwise replace this entry, so a
   * child page never leaves an extra copy of the parent on the back stack.
   */
  function goBack(target) {
    const from = history.state && history.state.aimeFrom;
    if (from === target) { history.back(); return; }
    const state = history.state && typeof history.state === 'object' ? history.state : {};
    history.replaceState({ aime: true, aimeRoute: target }, '', '#/' + target);
    showRoute(target);
  }
  let leavingSite = false;
  function exitSite() {
    if (leavingSite) return;
    if (!window.confirm('要离开 AIME 吗？')) return;
    leavingSite = true;
    try { window.close(); } catch (_) {}
    setTimeout(() => {
      if (!document.hidden) {
        try { location.replace('about:blank'); } catch (_) { location.href = 'about:blank'; }
      }
    }, 300);
  }
  /*
   * A few balls navigate in pointerup. Browsers (notably WebKit) can dispatch
   * the matching click to whatever now sits under that same point — often the
   * new page's “write / new character” button. Swallow that one trailing click.
   */
  let pointerNavGuardUntil = 0;
  function guardPointerNavigation() { pointerNavGuardUntil = performance.now() + 450; }
  document.addEventListener('click', (event) => {
    if (!event.isTrusted || event.detail === 0 || performance.now() >= pointerNavGuardUntil) return;
    pointerNavGuardUntil = 0;
    event.preventDefault();
    event.stopPropagation();
  }, true);
  document.addEventListener('click', (event) => {
    const link = event.target && event.target.closest ? event.target.closest('a.corner-back, a.back-btn') : null;
    if (!link) return;
    const href = link.getAttribute('href') || '';
    if (!href.startsWith('#/')) return;
    event.preventDefault();
    goBack(href.slice(2));
  });
  $('#homeExitBtn').addEventListener('click', exitSite);

  function leaveModules() {
    if (homeAPI?.active) homeAPI.leave();
    if (spaceAPI?.active) spaceAPI.leave();
    if (settingsAPI?.active) settingsAPI.leave();
    if (lettersAPI?.active) lettersAPI.leave();
    if (moodAPI?.active) moodAPI.leave();
    if (momentsAPI?.active) momentsAPI.leave();
    if (chatAPI?.active) chatAPI.leave();
    if (universeAPI?.active) universeAPI.leave();
    if (roleAPI?.active) roleAPI.leave();
    if (zayniyAPI?.active) zayniyAPI.leave();
  }

  function showRoute(route) {
    if (route === currentRoute) return;
    const viewId = routeViewId(route);
    if (!viewId) { route = 'home'; }

    leaveModules();
    VIEWS.forEach(v => v.classList.remove('is-active', 'is-leaving'));
    currentRoute = route;
    document.body.dataset.route = route;

    if (route === 'home') {
      $('#view-home').classList.add('is-active');
      if (!homeAPI) homeAPI = initHome();
      homeAPI.enter();
      document.title = 'AIME';
    } else if (route === 'space') {
      $('#view-space').classList.add('is-active');
      if (!spaceAPI) spaceAPI = initSpace();
      spaceAPI.enter();
      document.title = 'AIME · 我的空间';
    } else if (route === 'settings') {
      $('#view-settings').classList.add('is-active');
      if (!settingsAPI) settingsAPI = window.AIMESettings.create({ navigate, showToast, goBack, exitSite });
      settingsAPI.enter();
      document.title = 'AIME · 设置';
    } else if (route === 'letter') {
      $('#view-letter').classList.add('is-active');
      if (!lettersAPI) lettersAPI = initLetters();
      lettersAPI.enter();
      document.title = 'AIME · 信件';
    } else if (route === 'mood') {
      $('#view-mood').classList.add('is-active');
      if (!moodAPI) moodAPI = initMood();
      moodAPI.enter();
      document.title = 'AIME · 心情';
    } else if (route === 'moments') {
      $('#view-moments').classList.add('is-active');
      if (!momentsAPI) momentsAPI = initMoments();
      momentsAPI.enter();
      document.title = 'AIME · 朋友圈';
    } else if (route === 'universe') {
      $('#view-universe').classList.add('is-active');
      if (!universeAPI) universeAPI = window.AIMEUniverse.create({ navigate, showToast, goBack });
      document.title = 'AIME · 爱宇宙';
      universeAPI.enter();
    } else if (route === 'role' || ROLE_DETAIL_RE.test(route)) {
      if (!roleAPI) roleAPI = window.AIMERole.create({ navigate, showToast });
      if (ROLE_DETAIL_RE.test(route)) {
        $('#view-role-detail').classList.add('is-active');
        roleAPI.enterDetail(route.slice('role/'.length));
      } else {
        $('#view-roles').classList.add('is-active');
        roleAPI.enterList();
      }
    } else if (route === 'chat' || CHAT_ROOM_RE.test(route)) {
      $('#view-chat').classList.add('is-active');
      if (!chatAPI) chatAPI = window.AIMEChat.create({ navigate, showToast, goBack });
      if (CHAT_ROOM_RE.test(route)) {
        document.title = 'AIME · 聊天';
        chatAPI.enterRoom(route.slice('chat/'.length));
      } else {
        document.title = 'AIME · 聊天';
        chatAPI.enterList();
      }
    } else if (CHARACTER_ROUTE_RE.test(route)) {
      $('#view-character').classList.add('is-active');
      if (!chatAPI) chatAPI = window.AIMEChat.create({ navigate, showToast, goBack });
      chatAPI.enterCharacter(route.slice('character/'.length));
    } else if (route === 'zayniy') {
      $('#view-zayniy').classList.add('is-active');
      if (!zayniyAPI) zayniyAPI = initZayniy();
      zayniyAPI.enter();
      document.title = 'AIME · Zayniy';
    } else if (route === 'zayniy/settings') {
      $('#view-zayniy-settings').classList.add('is-active');
      $('#view-zayniy-settings').scrollTop = 0;
      document.title = 'AIME · 设定';
    } else if (DETAIL_RE.test(route)) {
      const key = route.match(DETAIL_RE)[1];
      detailRole = ROLE_DATA.find(role => role.key === key);
      if (!detailRole) {
        history.replaceState({ aime: true, aimeRoute: 'zayniy/settings' }, '', '#/zayniy/settings');
        currentRoute = 'zayniy/settings';
        $('#view-zayniy-settings').classList.add('is-active');
        document.title = 'AIME · 设定';
        return;
      }
      $('#view-zayniy-detail').classList.add('is-active');
      renderZayniyDetail(detailRole);
      document.title = 'AIME · ' + detailRole.name;
    } else if (SKELETON[route]) {
      const s = SKELETON[route];
      $('#view-skeleton').classList.add('is-active');
      $('#skeletonTitle').textContent = s.title;
      const back = $('#skeletonBack');
      back.href = '#/' + s.parent;
      back.textContent = '← 返回' + s.parentLabel;
      document.title = 'AIME · ' + s.title;
    }
  }

  function syncFromLocation() {
    const route = readRouteFromLocation();
    if (route === null) {
      if (currentRoute !== 'splash') {
        history.replaceState({ aime: true, aimeRoute: 'home' }, '', '#/home');
        showRoute('home');
      }
      return;
    }
    showRoute(route);
  }

  window.addEventListener('popstate', syncFromLocation);
  window.addEventListener('hashchange', syncFromLocation);

  /* ───────────────────────── 开屏 ───────────────────────── */

  const splash = $('#view-splash');
  const subtitleEl = $('#subtitle');
  const candyColors = ['#FFB3D1', '#FFD0A6', '#FFE999', '#A8DEFF', '#B2ECD8', '#D2C2FF', '#FFC4B8', '#BBD6FF', '#C9F0E4'];
  let colorIdx = 0;
  [...'Your private archive of AI love stories.'].forEach((char, i) => {
    const span = document.createElement('span');
    span.className = 'ch';
    span.textContent = char === ' ' ? '\u00A0' : char;
    span.style.animationDelay = `${0.55 + i * 0.028}s`;
    if (char.trim() !== '') span.style.color = candyColors[colorIdx++ % candyColors.length];
    subtitleEl.appendChild(span);
  });
  // The subtitle spans are created here, after the appearance script first ran.
  // Apply the saved unified subtitle colour once they exist.
  if (window.AIMEAppearance) window.AIMEAppearance.applyModel(window.AIMEAppearance.getModel());

  let splashEntered = false;
  let splashTimer = null;

  function enterFromSplash() {
    if (splashEntered || currentRoute !== 'splash') return;
    splashEntered = true;
    clearTimeout(splashTimer);
    splash.classList.add('is-leaving');
    setTimeout(() => navigate('home', { replace: true }), 360);
  }
  splash.addEventListener('click', enterFromSplash);
  splash.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); enterFromSplash(); }
  });

  /* ───────────────────────── 主界面 ───────────────────────── */

  function initHome() {
    const stage = $('#homeStage');
    const centerNode = $('#homeCenterNode');
    const centerBall = $('#homeCenterBall');
    const faceIdle = $('#homeFaceIdle');
    const faceSquish = $('#homeFaceSquish');
    const faceSoft = $('#homeFaceSoft');

    const api = { active: false, enter() {}, leave() {} };
    let stageW = stage.clientWidth, stageH = stage.clientHeight;
    let raf = null;
    let active = false;
    let lastTime = performance.now();

    const CENTER_R = centerBall.offsetWidth / 2;
    const smallNodes = $$('.small-node', stage);
    const balls = smallNodes.map(node => {
      const ballEl = $('.ball', node);
      const size = ballEl.offsetWidth;
      return {
        node, el: ballEl, key: node.dataset.key, label: node.dataset.label,
        r: size / 2, size, homeX: 0, homeY: 0, x: 0, y: 0, vx: 0, vy: 0,
        scaleX: 1, scaleY: 1, rotate: 0, dragging: false, pointerId: null,
        lastX: 0, lastY: 0, lastT: 0, phase: Math.random() * Math.PI * 2,
      };
    });

    function layoutHomes() {
      stageW = stage.clientWidth;
      stageH = stage.clientHeight;
      const cx = stageW / 2;
      const cy = stageH * 0.47;
      centerNode.style.transform = `translate3d(${cx - CENTER_R}px, ${cy - CENTER_R}px, 0)`;
      const homes = {
        zayniy: { x: stageW * 0.23, y: stageH * 0.24 },
        role: { x: stageW * 0.77, y: stageH * 0.23 },
        settings: { x: stageW * 0.22, y: stageH * 0.70 },
        game: { x: stageW * 0.78, y: stageH * 0.68 },
        more: { x: stageW * 0.50, y: stageH * 0.83 },
      };
      balls.forEach(b => {
        const h = homes[b.key];
        b.homeX = clamp(h.x, b.r + 18, stageW - b.r - 18);
        b.homeY = clamp(h.y, b.r + 52, stageH - b.r - 40);
        if (!b.x && !b.y) { b.x = b.homeX; b.y = b.homeY; }
      });
    }

    function resetAllToHome() {
      balls.forEach(b => {
        b.x = b.homeX; b.y = b.homeY; b.vx = 0; b.vy = 0;
        b.scaleX = 1; b.scaleY = 1; b.rotate = 0;
        renderBall(b);
      });
    }

    function renderBall(b) {
      b.node.style.transform = `translate3d(${b.x - b.size / 2}px, ${b.y - b.size / 2}px, 0) rotate(${b.rotate}deg)`;
      b.el.style.transform = `scale(${b.scaleX}, ${b.scaleY})`;
    }

    let faceTimer = null;
    function setFace(mode) {
      if (faceTimer) clearTimeout(faceTimer);
      faceIdle.setAttribute('opacity', mode === 'idle' ? '1' : '0');
      faceSquish.setAttribute('opacity', mode === 'squish' ? '1' : '0');
      faceSoft.setAttribute('opacity', mode === 'soft' ? '1' : '0');
    }
    function flashFace(mode, ms = 420) {
      setFace(mode);
      faceTimer = setTimeout(() => setFace('idle'), ms);
    }

    function squish(b, amountX, amountY) { b.scaleX = amountX; b.scaleY = amountY; }

    const centerPull = { active: false, pointerId: null, startX: 0, startY: 0, dx: 0, dy: 0 };
    let centerRaf = null;

    centerBall.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      const p = localPoint(stage, e);
      centerPull.active = true; centerPull.pointerId = e.pointerId;
      centerPull.startX = p.x; centerPull.startY = p.y; centerPull.dx = 0; centerPull.dy = 0;
      centerBall.setPointerCapture(e.pointerId);
      setFace('squish');
    });

    centerBall.addEventListener('pointermove', (e) => {
      if (!centerPull.active || e.pointerId !== centerPull.pointerId) return;
      e.stopPropagation();
      const p = localPoint(stage, e);
      const dx = p.x - centerPull.startX, dy = p.y - centerPull.startY;
      const ln = Math.hypot(dx, dy), ratio = ln > 26 ? 26 / ln : 1;
      centerPull.dx = dx * ratio; centerPull.dy = dy * ratio;
      applyCenterPull();
    });

    function applyCenterPull() {
      const { dx, dy } = centerPull, dist = Math.hypot(dx, dy);
      const stretch = 1 + dist * 0.006, squash = 1 - dist * 0.0035;
      const angle = Math.atan2(dy, dx) * 180 / Math.PI;
      centerBall.style.transform = `translate(${dx * 0.2}px, ${dy * 0.2}px) rotate(${angle}deg) scale(${stretch}, ${squash}) rotate(${-angle}deg)`;
    }

    function endCenterPull(e) {
      if (!centerPull.active) return;
      if (e && e.pointerId !== undefined && e.pointerId !== centerPull.pointerId) return;
      const moved = Math.hypot(centerPull.dx, centerPull.dy);
      centerPull.active = false;
      springCenterBack();
      if (moved < 6) {
        flashFace('soft', 500);
        guardPointerNavigation();
        navigate('space');
      }
    }

    centerBall.addEventListener('pointerup', endCenterPull);
    centerBall.addEventListener('pointercancel', endCenterPull);

    function springCenterBack() {
      if (centerRaf) cancelAnimationFrame(centerRaf);
      let dx = centerPull.dx, dy = centerPull.dy, vx = 0, vy = 0;
      function tick() {
        vx += -dx * 0.22; vy += -dy * 0.22; vx *= 0.78; vy *= 0.78;
        dx += vx; dy += vy;
        centerPull.dx = dx; centerPull.dy = dy; applyCenterPull();
        if (Math.hypot(dx, dy) > 0.4 || Math.hypot(vx, vy) > 0.4) {
          centerRaf = requestAnimationFrame(tick);
        } else {
          centerPull.dx = 0; centerPull.dy = 0;
          centerBall.style.transform = 'translate(0,0)';
          flashFace('soft', 380);
        }
      }
      centerRaf = requestAnimationFrame(tick);
    }

    function activateSmallKey(key) { navigate(key); }

    balls.forEach(b => {
      b.node.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        const p = localPoint(stage, e);
        b.dragging = true; b.pointerId = e.pointerId;
        b.lastX = p.x; b.lastY = p.y; b.lastT = performance.now();
        b.vx = 0; b.vy = 0;
        b.node.setPointerCapture(e.pointerId);
        b.node.style.zIndex = 20;
        squish(b, 0.94, 1.06);
      });

      b.node.addEventListener('pointermove', (e) => {
        if (!b.dragging || e.pointerId !== b.pointerId) return;
        e.stopPropagation();
        const p = localPoint(stage, e);
        const now = performance.now(), dt = Math.max(1, now - b.lastT);
        const dx = p.x - b.lastX, dy = p.y - b.lastY;
        b.vx = (dx / dt) * 16; b.vy = (dy / dt) * 16;
        b.x = clamp(p.x, b.r + 12, stageW - b.r - 12);
        b.y = clamp(p.y, b.r + 46, stageH - b.r - 28);
        b.lastX = p.x; b.lastY = p.y; b.lastT = now;
        const s = clamp(Math.hypot(b.vx, b.vy) * 0.012, 0, 0.11);
        squish(b, 1 + s * 0.6, 1 - s * 0.45);
        renderBall(b);
      });

      const endDrag = (e) => {
        if (!b.dragging) return;
        if (e && e.pointerId !== undefined && e.pointerId !== b.pointerId) return;
        b.dragging = false;
        b.node.style.zIndex = 5;
        const pointerId = b.pointerId;
        try { if (b.node.hasPointerCapture(pointerId)) b.node.releasePointerCapture(pointerId); } catch (_) {}
        if (Math.hypot(b.vx, b.vy) < 0.7) {
          b.vx = 0; b.vy = 0; squish(b, 1, 1); renderBall(b);
          guardPointerNavigation();
          activateSmallKey(b.key);
          return;
        }
        squish(b, 1.06, 0.94);
        setTimeout(() => { squish(b, 1, 1); renderBall(b); }, 120);
        const maxV = 14, sp = Math.hypot(b.vx, b.vy);
        if (sp > maxV) { b.vx = (b.vx / sp) * maxV; b.vy = (b.vy / sp) * maxV; }
      };

      b.node.addEventListener('pointerup', endDrag);
      b.node.addEventListener('pointercancel', endDrag);
      onActivate(b.node, () => activateSmallKey(b.key));
    });

    onActivate(centerNode, () => navigate('space'));

    function loop(now) {
      if (!active) { raf = null; return; }
      const dt = Math.min(32, now - lastTime) / 16.67;
      lastTime = now;
      const t = now * 0.001, cx = stageW / 2, cy = stageH * 0.47;

      balls.forEach(b => {
        if (b.dragging) return;
        b.vx += ((b.homeX - b.x) * 0.032 + Math.sin(t * 0.8 + b.phase) * 0.02) * dt;
        b.vy += ((b.homeY - b.y) * 0.032 + Math.cos(t * 0.66 + b.phase) * 0.02) * dt;
        b.vx *= 0.88; b.vy *= 0.88;
        b.x += b.vx * dt; b.y += b.vy * dt;
      });

      for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) {
        const a = balls[i], b = balls[j];
        const dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy), minDist = a.r + b.r + 6;
        if (dist < minDist && dist > 0.001) {
          const nx = dx / dist, ny = dy / dist, overlap = (minDist - dist) * 0.5;
          if (!a.dragging) { a.x -= nx * overlap; a.y -= ny * overlap; }
          if (!b.dragging) { b.x += nx * overlap; b.y += ny * overlap; }
          const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          if (vn < 0) {
            const impulse = -1.2 * vn / 2;
            if (!a.dragging) { a.vx -= impulse * nx; a.vy -= impulse * ny; }
            if (!b.dragging) { b.vx += impulse * nx; b.vy += impulse * ny; }
            const amt = clamp(Math.abs(vn) * 0.03, 0.04, 0.11);
            squish(a, 1 - amt, 1 + amt); squish(b, 1 - amt, 1 + amt);
            setTimeout(() => { squish(a, 1, 1); squish(b, 1, 1); }, 140);
          }
        }
      }

      balls.forEach(b => {
        if (b.dragging) return;
        const dx = b.x - cx, dy = b.y - cy, dist = Math.hypot(dx, dy), minDist = b.r + CENTER_R + 4;
        if (dist < minDist && dist > 0.001) {
          const nx = dx / dist, ny = dy / dist, overlap = minDist - dist;
          b.x += nx * overlap; b.y += ny * overlap;
          const dot = b.vx * nx + b.vy * ny;
          if (dot < 0) {
            b.vx -= 1.35 * dot * nx; b.vy -= 1.35 * dot * ny; b.vx *= 0.82; b.vy *= 0.82;
            const amt = clamp(Math.abs(dot) * 0.02, 0.02, 0.05);
            centerBall.style.transform = `scale(${1 - amt * 0.4}, ${1 + amt * 0.4})`;
            setTimeout(() => { centerBall.style.transform = 'scale(1,1)'; }, 140);
          }
        }
      });

      balls.forEach(b => {
        const minX = b.r + 10, maxX = stageW - b.r - 10, minY = b.r + 46, maxY = stageH - b.r - 28;
        if (b.x < minX) { b.x = minX; b.vx = Math.abs(b.vx) * 0.5; }
        if (b.x > maxX) { b.x = maxX; b.vx = -Math.abs(b.vx) * 0.5; }
        if (b.y < minY) { b.y = minY; b.vy = Math.abs(b.vy) * 0.5; }
        if (b.y > maxY) { b.y = maxY; b.vy = -Math.abs(b.vy) * 0.5; }
        renderBall(b);
      });

      raf = requestAnimationFrame(loop);
    }

    window.addEventListener('aime:reset-home-positions', resetAllToHome);
    window.addEventListener('resize', () => {
      if (!active) return;
      layoutHomes();
      resetAllToHome();
    });

    api.enter = () => {
      const beforeW = stageW, beforeH = stageH;
      active = true; api.active = true;
      layoutHomes();
      if (stageW !== beforeW || stageH !== beforeH) resetAllToHome();
      else balls.forEach(renderBall);
      lastTime = performance.now();
      if (!raf) raf = requestAnimationFrame(loop);
    };
    api.leave = () => {
      active = false; api.active = false;
      centerPull.active = false;
    };
    return api;
  }

  /* ───────────────────────── 我的空间 ───────────────────────── */

  function initSpace() {
    const stage = $('#spaceStage');
    const centerNode = $('#spaceCenterNode');
    const centerBall = $('#spaceCenterBall');
    const faceIdle = $('#spaceFaceIdle');
    const faceSquish = $('#spaceFaceSquish');
    const faceSoft = $('#spaceFaceSoft');
    const api = { active: false, enter() {}, leave() {} };
    let active = false, raf = null, lastTime = performance.now();
    let stageW = stage.clientWidth, stageH = stage.clientHeight;
    const CENTER_R = centerBall.offsetWidth / 2;
    const BASE_DEGREES = { mood: -126, moments: -54, letter: 18, universe: 90, chat: 162 };

    const orbitNodes = $$('.orbit-node', stage);
    const balls = orbitNodes.map(node => {
      const ballEl = $('.ball', node);
      const size = ballEl.offsetWidth;
      return {
        node, el: ballEl, key: node.dataset.key, r: size / 2, size,
        baseAngle: BASE_DEGREES[node.dataset.key] * Math.PI / 180,
        currentAngle: 0, scaleX: 1, scaleY: 1, rotate: 0, dragging: false,
        squeezeTimer: null,
      };
    });

    let ringAngle = 0, rotVel = 0, ringRadius = 140, cx = stageW / 2, cy = stageH * 0.47;

    function layoutCenter() {
      stageW = stage.clientWidth; stageH = stage.clientHeight;
      cx = stageW / 2; cy = stageH * 0.47;
      centerNode.style.transform = `translate3d(${cx - CENTER_R}px, ${cy - CENTER_R}px, 0)`;
      ringRadius = clamp(Math.min(stageW * 0.37, stageH * 0.26), 120, 150);
      balls.forEach(b => { b.currentAngle = b.baseAngle + ringAngle; });
    }

    function renderBalls() {
      balls.forEach(b => {
        const a = b.currentAngle;
        const x = cx + Math.cos(a) * ringRadius, y = cy + Math.sin(a) * ringRadius;
        b.node.style.transform = `translate3d(${x - b.size / 2}px, ${y - b.size / 2}px, 0) rotate(${b.rotate}deg)`;
        b.el.style.transform = `scale(${b.scaleX}, ${b.scaleY})`;
      });
    }

    let faceTimer = null;
    function setFace(mode) {
      if (faceTimer) clearTimeout(faceTimer);
      faceIdle.setAttribute('opacity', mode === 'idle' ? '1' : '0');
      faceSquish.setAttribute('opacity', mode === 'squish' ? '1' : '0');
      faceSoft.setAttribute('opacity', mode === 'soft' ? '1' : '0');
    }
    function flashFace(mode, ms = 420) {
      setFace(mode);
      faceTimer = setTimeout(() => setFace('idle'), ms);
    }

    const centerPull = { active: false, pointerId: null, startX: 0, startY: 0, dx: 0, dy: 0 };
    let centerRaf = null;

    centerBall.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      const p = localPoint(stage, e);
      centerPull.active = true; centerPull.pointerId = e.pointerId;
      centerPull.startX = p.x; centerPull.startY = p.y; centerPull.dx = 0; centerPull.dy = 0;
      centerBall.setPointerCapture(e.pointerId);
      setFace('squish');
    });
    centerBall.addEventListener('pointermove', (e) => {
      if (!centerPull.active || e.pointerId !== centerPull.pointerId) return;
      e.stopPropagation();
      const p = localPoint(stage, e);
      const dx = p.x - centerPull.startX, dy = p.y - centerPull.startY;
      const ln = Math.hypot(dx, dy), ratio = ln > 22 ? 22 / ln : 1;
      centerPull.dx = dx * ratio; centerPull.dy = dy * ratio;
      applyCenterPull();
    });
    function applyCenterPull() {
      const { dx, dy } = centerPull, dist = Math.hypot(dx, dy);
      const stretch = 1 + dist * 0.006, squash = 1 - dist * 0.0035;
      const angle = Math.atan2(dy, dx) * 180 / Math.PI;
      centerBall.style.transform = `translate(${dx * 0.2}px, ${dy * 0.2}px) rotate(${angle}deg) scale(${stretch}, ${squash}) rotate(${-angle}deg)`;
    }
    function endCenterPull(e) {
      if (!centerPull.active) return;
      if (e && e.pointerId !== undefined && e.pointerId !== centerPull.pointerId) return;
      const moved = Math.hypot(centerPull.dx, centerPull.dy);
      centerPull.active = false;
      springCenterBack();
      if (moved < 6) { flashFace('soft', 480); showToast('我的空间 · 用户球'); }
    }
    centerBall.addEventListener('pointerup', endCenterPull);
    centerBall.addEventListener('pointercancel', endCenterPull);
    function springCenterBack() {
      if (centerRaf) cancelAnimationFrame(centerRaf);
      let dx = centerPull.dx, dy = centerPull.dy, vx = 0, vy = 0;
      function tick() {
        vx += -dx * 0.22; vy += -dy * 0.22; vx *= 0.78; vy *= 0.78;
        dx += vx; dy += vy;
        centerPull.dx = dx; centerPull.dy = dy; applyCenterPull();
        if (Math.hypot(dx, dy) > 0.4 || Math.hypot(vx, vy) > 0.4) centerRaf = requestAnimationFrame(tick);
        else { centerPull.dx = 0; centerPull.dy = 0; centerBall.style.transform = 'translate(0,0)'; flashFace('soft', 360); }
      }
      requestAnimationFrame(tick);
    }

    let activeDrag = null;
    balls.forEach(b => {
      b.node.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        const p = localPoint(stage, e);
        activeDrag = {
          ball: b, pointerId: e.pointerId,
          lastPointerAngle: Math.atan2(p.y - cy, p.x - cx),
          startX: p.x, startY: p.y, moved: false, lastT: performance.now(),
        };
        b.dragging = true;
        b.node.setPointerCapture(e.pointerId);
        b.node.style.zIndex = 20;
        b.scaleX = 0.94; b.scaleY = 1.06; rotVel = 0;
      });
      b.node.addEventListener('pointermove', (e) => {
        if (!activeDrag || e.pointerId !== activeDrag.pointerId) return;
        e.stopPropagation();
        const p = localPoint(stage, e);
        const dx = p.x - activeDrag.startX, dy = p.y - activeDrag.startY;
        if (Math.hypot(dx, dy) > 6) activeDrag.moved = true;
        if (!activeDrag.moved) return;
        const now = performance.now(), dt = Math.max(1, now - activeDrag.lastT);
        const pointerAngle = Math.atan2(p.y - cy, p.x - cx);
        let delta = pointerAngle - activeDrag.lastPointerAngle;
        while (delta > Math.PI) delta -= Math.PI * 2;
        while (delta < -Math.PI) delta += Math.PI * 2;
        ringAngle += delta; rotVel = delta / dt * 16.67;
        const stretch = clamp(Math.abs(delta) * 0.35, 0, 0.12);
        b.scaleX = 1 + stretch * 0.6; b.scaleY = 1 - stretch * 0.4;
        activeDrag.lastPointerAngle = pointerAngle; activeDrag.lastT = now;
      });
      const endDrag = (e) => {
        if (!activeDrag || (e && e.pointerId !== undefined && e.pointerId !== activeDrag.pointerId)) return;
        const b = activeDrag.ball, moved = activeDrag.moved, pointerId = activeDrag.pointerId;
        activeDrag = null;
        b.dragging = false; b.node.style.zIndex = 5;
        try { if (b.node.hasPointerCapture(pointerId)) b.node.releasePointerCapture(pointerId); } catch (_) {}
        b.scaleX = 1.06; b.scaleY = 0.94;
        clearTimeout(b.squeezeTimer);
        b.squeezeTimer = setTimeout(() => { b.scaleX = 1; b.scaleY = 1; }, 130);
        if (!moved) { rotVel = 0; flashFace('soft', 420); guardPointerNavigation(); navigate(b.key); }
      };
      b.node.addEventListener('pointerup', endDrag);
      b.node.addEventListener('pointercancel', endDrag);
      onActivate(b.node, () => navigate(b.key));
    });

    const SLOT_STEP = (Math.PI * 2) / 5;
    function loop(now) {
      if (!active) { raf = null; return; }
      const dt = Math.min(32, now - lastTime) / 16.67;
      lastTime = now;
      if (!activeDrag || !activeDrag.moved) {
        ringAngle += rotVel * dt; rotVel *= Math.pow(0.94, dt);
        if (Math.abs(rotVel) < 0.012) {
          const nearest = Math.round(ringAngle / SLOT_STEP) * SLOT_STEP;
          ringAngle += (nearest - ringAngle) * 0.14 * dt; rotVel *= 0.8;
        }
      }
      const speedAbs = Math.abs(rotVel);
      if (speedAbs > 0.08) {
        const wobble = clamp(speedAbs * 8, 0, 5);
        centerBall.style.transform = `rotate(${Math.sin(now * 0.02) * wobble * 0.4}deg) scale(${1 + wobble * 0.002}, ${1 - wobble * 0.002})`;
        if (speedAbs > 0.12) setFace('squish'); else setFace('soft');
      } else if (!centerPull.active) {
        centerBall.style.transform = 'translate(0,0)';
        if (speedAbs < 0.03) setFace('idle');
      }
      balls.forEach(b => {
        const targetAngle = b.baseAngle + ringAngle;
        let diff = targetAngle - b.currentAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const follow = b.dragging ? 0.65 : 0.28;
        b.currentAngle += diff * follow * dt;
        if (!b.dragging && speedAbs > 0.04) {
          const lag = clamp(Math.abs(diff) * 0.25, 0, 0.09);
          b.scaleX += (1 - lag - b.scaleX) * 0.25 * dt; b.scaleY += (1 + lag * 0.6 - b.scaleY) * 0.25 * dt;
        } else if (!b.dragging) {
          b.scaleX += (1 - b.scaleX) * 0.2 * dt; b.scaleY += (1 - b.scaleY) * 0.2 * dt;
        }
      });
      renderBalls();
      raf = requestAnimationFrame(loop);
    }

    window.addEventListener('resize', () => { if (!active) return; layoutCenter(); renderBalls(); });
    api.enter = () => {
      active = true; api.active = true;
      layoutCenter(); renderBalls(); lastTime = performance.now();
      if (!raf) raf = requestAnimationFrame(loop);
    };
    api.leave = () => { active = false; api.active = false; activeDrag = null; centerPull.active = false; };
    return api;
  }

  /* ───────────────────────── 信件（站主草图 1） ───────────────────────── */

  function initLetters() {
    const view = $('#view-letter');
    const listEl = $('#letterList');
    const emptyEl = $('#letterEmpty');
    const addBtn = $('#letterAdd');
    const emptyAddBtn = $('#letterEmptyAdd');
    const readerMask = $('#letterReaderMask');
    const readerClose = $('#letterReaderClose');
    const reader = $('#letterReader');
    const readerTo = $('#letterReaderTo');
    const readerDate = $('#letterReaderDate');
    const readerTitle = $('#letterReaderTitle');
    const readerBody = $('#letterReaderBody');
    const readerFrom = $('#letterReaderFrom');
    const readerEdit = $('#letterEdit');
    const readerPaperToggle = $('#letterPaperToggle');
    const readerPaperTools = $('#letterPaperTools');
    const readerPaperPresets = $('#letterPaperPresets');
    const readerPaperColor = $('#letterPaperColor');
    const readerPaperPatterns = $('#letterPaperPatterns');
    const readerPaperImageInput = $('#letterPaperImageInput');
    const readerPaperImageClear = $('#letterPaperImageClear');
    const readerCopyReply = $('#letterCopyReply');
    const readerPasteReply = $('#letterPasteReply');
    const readerReplies = $('#letterReplies');
    const readerReplyCount = $('#letterReplyCount');
    const readerReplyList = $('#letterReplyList');
    const composeMask = $('#letterComposeMask');
    const composer = $('#letterComposer');
    const composeClose = $('#letterComposeClose');
    const composeCancel = $('#letterComposeCancel');
    const composeHeading = $('#letterComposeTitle');
    const fieldTo = $('#letterTo');
    const fieldTitle = $('#letterTitleInput');
    const fieldContent = $('#letterContent');
    const toneChoices = $('#letterToneChoices');
    const envStyles = $('#letterEnvStyles');
    const replyMask = $('#letterReplyPasteMask');
    const replyForm = $('#letterReplyPasteForm');
    const replyClose = $('#letterReplyPasteClose');
    const replyCancel = $('#letterReplyPasteCancel');
    const replyContext = $('#letterReplyPasteContext');
    const replyText = $('#letterReplyText');
    const STORE_KEY = 'aime.letters.v1';
    const DEFAULT_TITLE = '未命名的信';
    const TONES = [
      { label: '燕麦', line: '#B7A584', seal: '#D4C4A4', paper: '#FBF7EC' },
      { label: '雾蓝', line: '#95B0BC', seal: '#BFD1D8', paper: '#F5FAFA' },
      { label: '灰粉', line: '#C79EA1', seal: '#E2C8C5', paper: '#FCF5F2' },
      { label: '紫藤', line: '#A99BC0', seal: '#D0C4DF', paper: '#F9F6FB' },
      { label: '鼠尾草', line: '#9CB3A3', seal: '#C7D6CA', paper: '#F5F9F4' },
    ];
    const PAPER_PRESETS = ['#FBF7EC', '#FFFDF8', '#F4F8FA', '#FBF4F1', '#F5F8F1'];
    const PATTERNS = ['plain', 'lines', 'grid'];
    const ENVELOPE_STYLES = ['fold', 'seal', 'plain'];
    const api = { active: false, enter() {}, leave() {} };
    let active = false;
    let letters = loadLetters();
    let readingId = null;
    let editingId = null;
    let lastFocus = null;
    let paperToolsOpen = false;
    let composeTone = 0;
    let composeEnvStyle = 'fold';
    let toneButtons = [];
    let envStyleButtons = [];
    let paperPresetButtons = [];
    let patternButtons = [];

    function loadLetters() {
      try {
        const raw = JSON.parse(localStorage.getItem(STORE_KEY) || '[]');
        if (!Array.isArray(raw)) return [];
        return raw.filter(l => l && typeof l.id === 'string' && typeof l.content === 'string').map((l, i) => {
          const tone = Number.isInteger(l.tone) ? ((l.tone % TONES.length) + TONES.length) % TONES.length : i % TONES.length;
          return {
            id: l.id,
            title: typeof l.title === 'string' ? l.title : '',
            to: typeof l.to === 'string' ? l.to : '',
            content: l.content,
            createdAt: Number(l.createdAt) || Date.now(),
            tone,
            envStyle: ENVELOPE_STYLES.includes(l.envStyle) ? l.envStyle : 'fold',
            paperColor: /^#[0-9a-f]{6}$/i.test(l.paperColor || '') ? l.paperColor.toLowerCase() : TONES[tone].paper,
            paperImage: typeof l.paperImage === 'string' && l.paperImage.startsWith('data:image/') ? l.paperImage : '',
            paperPattern: PATTERNS.includes(l.paperPattern) ? l.paperPattern : 'plain',
            replies: Array.isArray(l.replies) ? l.replies.filter(r => r && typeof r.content === 'string').map((r, ri) => ({
              id: typeof r.id === 'string' ? r.id : 'r_restored_' + ri,
              content: r.content,
              createdAt: Number(r.createdAt) || Date.now(),
            })) : [],
          };
        });
      } catch (_) { return []; }
    }

    function persist() {
      try { localStorage.setItem(STORE_KEY, JSON.stringify(letters)); } catch (_) { showToast('这封信可能没法保存，关页后会丢'); }
    }

    function dateLabel(ts) {
      const d = new Date(ts);
      if (Number.isNaN(d.getTime())) return '';
      const pad = n => String(n).padStart(2, '0');
      return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
    }

    function titleOf(letter) { return letter.title.trim() || DEFAULT_TITLE; }

    function toneOf(letter) { return TONES[((letter.tone % TONES.length) + TONES.length) % TONES.length]; }

    function newId(prefix) { return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7); }
    function myName() {
      try {
        const raw = JSON.parse(localStorage.getItem('aime.moments.v1') || 'null');
        const name = raw && raw.profile && typeof raw.profile.name === 'string' ? raw.profile.name.trim() : '';
        return name || '我';
      } catch (_) { return '我'; }
    }
    function inkForPaper(value) {
      const m = /^#([0-9a-f]{6})$/i.exec(value || '');
      let average = 245;
      if (m) {
        const n = parseInt(m[1], 16);
        average = (((n >> 16) & 255) + ((n >> 8) & 255) + (n & 255)) / 3;
      }
      if (average < 112) return { ink: '#F6F0E4', muted: 'rgba(246,240,228,.7)', rule: 'rgba(246,240,228,.22)' };
      return { ink: '#463D32', muted: '#8D7F70', rule: 'rgba(80,65,45,.16)' };
    }

    function envelopeSvg(style) {
      const seal = style === 'seal'
        ? '<circle class="env-seal" cx="180" cy="110" r="20"></circle><circle class="env-seal-core" cx="180" cy="110" r="4.5"></circle>'
        : style === 'fold'
          ? '<circle class="env-seal" cx="180" cy="110" r="10"></circle>'
          : '';
      const flap = style === 'plain'
        ? '<path class="env-flap" d="M30 20 L180 113 L330 20"></path>'
        : '<path class="env-flap" d="M24 16 L180 110 L336 16"></path>';
      return `<svg class="envelope-art" viewBox="0 0 360 220" aria-hidden="true">
        <rect class="env-outline" x="4" y="4" width="352" height="212" rx="7"></rect>
        ${flap}
        ${seal}
        <path class="env-address" d="M30 170 H145 M30 183 H112"></path>
      </svg>`;
    }

    function makeEnvelope(letter) {
      const tone = toneOf(letter);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'envelope-card';
      btn.dataset.id = letter.id;
      btn.dataset.envStyle = letter.envStyle;
      btn.style.setProperty('--env-line', tone.line);
      btn.style.setProperty('--env-seal', tone.seal);
      btn.style.setProperty('--env-paper', tone.paper);
      btn.setAttribute('aria-label', `${titleOf(letter)}，${letter.to ? 'TO ' + letter.to : '未写收信人'}，${dateLabel(letter.createdAt)}${letter.replies.length ? '，回信 ' + letter.replies.length + ' 封' : ''}，点开信纸`);
      btn.innerHTML = envelopeSvg(letter.envStyle);
      const cap = document.createElement('span');
      cap.className = 'envelope-caption';
      const t = document.createElement('span');
      t.className = 'envelope-title'; t.textContent = titleOf(letter);
      const m = document.createElement('span');
      m.className = 'envelope-date';
      m.textContent = `${letter.to ? 'TO ' + letter.to : '未写收信人'} · ${dateLabel(letter.createdAt)}${letter.replies.length ? ' · 回信 ' + letter.replies.length : ''}`;
      cap.append(t, m);
      btn.append(cap);
      btn.addEventListener('click', () => openReader(letter.id));
      return btn;
    }

    function renderList() {
      listEl.textContent = '';
      letters.forEach(letter => listEl.appendChild(makeEnvelope(letter)));
      emptyEl.classList.toggle('is-hidden', letters.length > 0);
    }

    function applyPaper(letter) {
      const ink = inkForPaper(letter.paperColor);
      reader.style.setProperty('--letter-paper', letter.paperColor);
      reader.style.setProperty('--letter-ink', ink.ink);
      reader.style.setProperty('--letter-muted', ink.muted);
      reader.style.setProperty('--letter-rule', ink.rule);
      reader.style.setProperty('--letter-paper-image', letter.paperImage ? `url("${letter.paperImage}")` : 'none');
      reader.dataset.pattern = letter.paperPattern;
    }

    function syncPaperTools(letter) {
      readerPaperColor.value = letter.paperColor;
      paperPresetButtons.forEach(btn => btn.setAttribute('aria-pressed', btn.dataset.paperPreset.toLowerCase() === letter.paperColor.toLowerCase() ? 'true' : 'false'));
      patternButtons.forEach(btn => btn.setAttribute('aria-pressed', btn.dataset.pattern === letter.paperPattern ? 'true' : 'false'));
      readerPaperImageClear.disabled = !letter.paperImage;
    }

    function setPaperTools(open) {
      paperToolsOpen = !!open;
      readerPaperTools.hidden = !paperToolsOpen;
      readerPaperToggle.setAttribute('aria-expanded', String(paperToolsOpen));
    }

    function renderReplies(letter) {
      readerReplies.hidden = letter.replies.length === 0;
      readerReplyCount.textContent = letter.replies.length ? String(letter.replies.length) : '';
      readerReplyList.textContent = '';
      letter.replies.forEach((reply, index) => {
        const item = document.createElement('article'); item.className = 'letter-reply'; item.dataset.replyId = reply.id;
        const meta = document.createElement('div'); meta.className = 'letter-reply-meta';
        const who = document.createElement('span'); who.textContent = `回信 ${String(index + 1).padStart(2, '0')} · ${letter.to.trim() || '收信人'}`;
        const date = document.createElement('span'); date.textContent = dateLabel(reply.createdAt);
        meta.append(who, date);
        const body = document.createElement('div'); body.className = 'letter-reply-body'; body.textContent = reply.content;
        const del = document.createElement('button'); del.type = 'button'; del.className = 'letter-reply-delete'; del.textContent = '删掉这封回信';
        del.addEventListener('click', () => {
          if (!window.confirm('删掉这封回信？')) return;
          letter.replies = letter.replies.filter(r => r.id !== reply.id);
          persist(); renderReplies(letter); renderList();
          showToast('回信已删除');
        });
        item.append(meta, body, del);
        readerReplyList.append(item);
      });
    }

    function renderReader(letter) {
      applyPaper(letter);
      readerTitle.textContent = titleOf(letter);
      readerTo.textContent = letter.to.trim() || '未写收信人';
      readerBody.textContent = letter.content;
      readerFrom.textContent = myName();
      readerDate.textContent = dateLabel(letter.createdAt);
      syncPaperTools(letter);
      renderReplies(letter);
    }

    function openReader(id) {
      const letter = letters.find(l => l.id === id);
      if (!letter) return;
      readingId = id;
      lastFocus = document.activeElement;
      renderReader(letter);
      setPaperTools(false);
      reader.scrollTop = 0;
      readerMask.classList.add('show');
      readerMask.setAttribute('aria-hidden', 'false');
      readerClose.focus({ preventScroll: true });
    }

    function closeReader(restoreFocus = true) {
      readerMask.classList.remove('show');
      readerMask.setAttribute('aria-hidden', 'true');
      readingId = null;
      setPaperTools(false);
      replyMask.classList.remove('show');
      replyMask.setAttribute('aria-hidden', 'true');
      if (restoreFocus && lastFocus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
    }

    function syncComposeChoices() {
      toneButtons.forEach(btn => btn.setAttribute('aria-pressed', Number(btn.dataset.tone) === composeTone ? 'true' : 'false'));
      envStyleButtons.forEach(btn => btn.setAttribute('aria-pressed', btn.dataset.envStyle === composeEnvStyle ? 'true' : 'false'));
    }

    function openCompose(existing = null) {
      editingId = existing ? existing.id : null;
      lastFocus = document.activeElement;
      composeHeading.textContent = existing ? '改这封信' : '写一封信';
      composeTone = existing ? existing.tone : letters.length % TONES.length;
      composeEnvStyle = existing ? existing.envStyle : 'fold';
      fieldTo.value = existing ? existing.to : '';
      fieldTitle.value = existing ? existing.title : '';
      fieldContent.value = existing ? existing.content : '';
      syncComposeChoices();
      composeMask.classList.add('show');
      composeMask.setAttribute('aria-hidden', 'false');
      setTimeout(() => { fieldTitle.focus({ preventScroll: true }); }, 120);
    }

    function closeCompose(restoreFocus = true) {
      composeMask.classList.remove('show');
      composeMask.setAttribute('aria-hidden', 'true');
      editingId = null;
      if (restoreFocus && lastFocus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
    }

    async function copyText(text) {
      if (navigator.clipboard && window.isSecureContext) {
        try { await navigator.clipboard.writeText(text); return true; } catch (_) {}
      }
      try {
        const ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
        document.body.append(ta); ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        return ok;
      } catch (_) { return false; }
    }

    function replyPrompt(letter) {
      const to = letter.to.trim() || '收信人';
      let prompt = `下面这封信是我（${myName()}）写给「${to}」的。\n请你以「${to}」的身份、用第一人称写一封回信。\n只输出回信正文；不要标题、不要分析、不要分点。语气自然，可以回应原信里的细节，但不要编造太夸张的新事件。\n\n【原信标题】${titleOf(letter)}\n【收信人】${to}\n【原信正文】\n${letter.content}`;
      if (letter.replies.length) {
        prompt += `\n\n【已经收到过的回信】\n${letter.replies.map((r, i) => `（${i + 1}）${r.content}`).join('\n')}\n\n请接着最近一封回信继续写。`;
      }
      return prompt;
    }

    function openReplyPaste() {
      const letter = letters.find(l => l.id === readingId);
      if (!letter) return;
      replyContext.textContent = `把 AI 以「${letter.to.trim() || '收信人'}」身份写的回信贴回这里，会收在这封信的下方。`;
      replyText.value = '';
      replyMask.classList.add('show');
      replyMask.setAttribute('aria-hidden', 'false');
      setTimeout(() => replyText.focus({ preventScroll: true }), 120);
    }

    function closeReplyPaste(restoreFocus = true) {
      replyMask.classList.remove('show');
      replyMask.setAttribute('aria-hidden', 'true');
      if (restoreFocus && document.contains(readerPasteReply)) readerPasteReply.focus({ preventScroll: true });
    }

    function readFileAsDataURL(file) {
      return new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result);
        r.onerror = () => reject(new Error('file-read'));
        r.readAsDataURL(file);
      });
    }
    function loadImageFile(src) {
      return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('image-decode'));
        img.src = src;
      });
    }
    async function preparePaperImage(file) {
      if (!file || !file.type || !file.type.startsWith('image/')) throw new Error('not-image');
      if (file.size > 16 * 1024 * 1024) throw new Error('too-big');
      const img = await loadImageFile(await readFileAsDataURL(file));
      const scale = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', 0.8);
    }

    function setPaperProperty(key, value) {
      const letter = letters.find(l => l.id === readingId);
      if (!letter) return;
      letter[key] = value;
      persist();
      applyPaper(letter);
      syncPaperTools(letter);
    }

    TONES.forEach((tone, index) => {
      const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'letter-tone-choice';
      btn.dataset.tone = String(index); btn.title = tone.label; btn.setAttribute('aria-label', tone.label + '信封');
      btn.style.setProperty('--tone-line', tone.line); btn.style.setProperty('--tone-seal', tone.seal); btn.style.setProperty('--tone-paper', tone.paper);
      btn.addEventListener('click', () => { composeTone = index; syncComposeChoices(); });
      toneChoices.append(btn); toneButtons.push(btn);
    });
    envStyleButtons = [...envStyles.querySelectorAll('button[data-env-style]')];
    envStyleButtons.forEach(btn => btn.addEventListener('click', () => { composeEnvStyle = btn.dataset.envStyle; syncComposeChoices(); }));
    syncComposeChoices();

    PAPER_PRESETS.forEach(color => {
      const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'letter-paper-preset';
      btn.dataset.paperPreset = color; btn.style.setProperty('--swatch', color); btn.setAttribute('aria-label', '信纸颜色 ' + color);
      btn.addEventListener('click', () => setPaperProperty('paperColor', color));
      readerPaperPresets.append(btn); paperPresetButtons.push(btn);
    });
    patternButtons = [...readerPaperPatterns.querySelectorAll('button[data-pattern]')];
    patternButtons.forEach(btn => btn.addEventListener('click', () => setPaperProperty('paperPattern', btn.dataset.pattern)));

    addBtn.addEventListener('click', () => openCompose());
    emptyAddBtn.addEventListener('click', () => openCompose());
    composeClose.addEventListener('click', () => closeCompose());
    composeCancel.addEventListener('click', () => closeCompose());
    composeMask.addEventListener('click', (e) => { if (e.target === composeMask) closeCompose(); });
    readerClose.addEventListener('click', () => closeReader());
    readerMask.addEventListener('click', (e) => { if (e.target === readerMask) closeReader(); });
    readerPaperToggle.addEventListener('click', () => setPaperTools(!paperToolsOpen));
    readerPaperColor.addEventListener('input', () => setPaperProperty('paperColor', readerPaperColor.value));
    readerPaperImageClear.addEventListener('click', () => {
      const letter = letters.find(l => l.id === readingId); if (!letter) return;
      letter.paperImage = '';
      persist(); applyPaper(letter); syncPaperTools(letter);
    });
    readerPaperImageInput.addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0]; e.target.value = '';
      if (!f) return;
      try {
        const src = await preparePaperImage(f);
        const letter = letters.find(l => l.id === readingId); if (!letter) return;
        letter.paperImage = src;
        persist(); applyPaper(letter); syncPaperTools(letter);
      } catch (err) { showToast(err && err.message === 'too-big' ? '图片太大了，换一张小一点的吧' : '这张图片读不出来，换一张试试'); }
    });
    readerCopyReply.addEventListener('click', async () => {
      const letter = letters.find(l => l.id === readingId); if (!letter) return;
      const ok = await copyText(replyPrompt(letter));
      showToast(ok ? '回信指令已复制' : '复制不了，请再试一次');
    });
    readerPasteReply.addEventListener('click', openReplyPaste);
    replyClose.addEventListener('click', () => closeReplyPaste());
    replyCancel.addEventListener('click', () => closeReplyPaste());
    replyMask.addEventListener('click', (e) => { if (e.target === replyMask) closeReplyPaste(); });
    replyForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const letter = letters.find(l => l.id === readingId);
      if (!letter) return;
      const content = replyText.value.trim();
      if (!content) { showToast('还没有贴回信的内容'); replyText.focus({ preventScroll: true }); return; }
      letter.replies.push({ id: newId('r'), content, createdAt: Date.now() });
      persist();
      closeReplyPaste(false);
      renderReader(letter);
      renderList();
      showToast('回信已经贴回来了');
      setTimeout(() => { reader.scrollTop = reader.scrollHeight; }, 40);
    });

    readerEdit.addEventListener('click', () => {
      const letter = letters.find(l => l.id === readingId);
      if (!letter) return;
      closeReader(false);
      openCompose(letter);
    });

    composer.addEventListener('submit', (e) => {
      e.preventDefault();
      const content = fieldContent.value.trim();
      if (!content) {
        showToast('还没写内容');
        fieldContent.focus({ preventScroll: true });
        return;
      }
      const editedId = editingId;
      const data = { title: fieldTitle.value.trim(), to: fieldTo.value.trim(), content, tone: composeTone, envStyle: composeEnvStyle };
      if (editedId) {
        const letter = letters.find(l => l.id === editedId);
        if (letter) Object.assign(letter, data);
      } else {
        letters.unshift({
          id: newId('l'),
          ...data,
          createdAt: Date.now(),
          tone: composeTone,
          paperColor: TONES[composeTone].paper,
          paperImage: '',
          paperPattern: 'plain',
          replies: [],
        });
      }
      persist();
      renderList();
      closeCompose(false);
      if (editedId) {
        openReader(editedId);
        showToast('信已经改好');
      } else {
        showToast('信已收好');
        const first = listEl.querySelector('.envelope-card');
        if (first) first.focus({ preventScroll: true });
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !active) return;
      if (replyMask.classList.contains('show')) closeReplyPaste();
      else if (composeMask.classList.contains('show')) closeCompose();
      else if (readerMask.classList.contains('show')) closeReader();
    });

    api.enter = () => {
      active = true; api.active = true;
      closeReplyPaste(false);
      closeCompose(false);
      closeReader(false);
      letters = loadLetters();
      renderList();
      view.scrollTop = 0;
    };
    api.leave = () => {
      active = false; api.active = false;
      closeReplyPaste(false);
      closeCompose(false);
      closeReader(false);
    };
    return api;
  }

  /* ───────────────────────── 心情（站主草图 2） ───────────────────────── */

  function initMood() {
    const view = $('#view-mood');
    const dateEl = $('#moodDate');
    const choices = $$('.mood-choice', view);
    const lineEl = $('#moodLine');
    const noteEl = $('#moodNote');
    const statusEl = $('#moodStatus');
    const saveBtn = $('#moodSave');
    const MOOD_KEY = 'aime.mood.v1';
    const MOODS = new Set(['happy', 'calm', 'flutter', 'tired', 'sad']);
    const api = { active: false, enter() {}, leave() {} };
    let active = false;
    let selectedMood = '';
    let todayKey = '';

    function getToday() {
      const d = new Date();
      const pad = n => String(n).padStart(2, '0');
      const key = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      const weekday = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'][d.getDay()];
      return { key, label: `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 · ${weekday}` };
    }

    function readAll() {
      try {
        const raw = JSON.parse(localStorage.getItem(MOOD_KEY) || '{}');
        return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
      } catch (_) { return {}; }
    }

    function readToday(key) {
      const entry = readAll()[key];
      return entry && typeof entry === 'object' ? entry : null;
    }

    function paintMood() {
      choices.forEach(btn => {
        const on = btn.dataset.mood === selectedMood;
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }

    function applyEntry(entry) {
      selectedMood = entry && MOODS.has(entry.mood) ? entry.mood : '';
      lineEl.value = entry && typeof entry.line === 'string' ? entry.line : '';
      noteEl.value = entry && typeof entry.note === 'string' ? entry.note : '';
      paintMood();
      statusEl.textContent = entry ? '已保存在本机' : '今天还没写记录';
    }

    function saveMood(silent) {
      const line = lineEl.value.trim();
      const note = noteEl.value.trim();
      if (!selectedMood && !line && !note) {
        if (!silent) showToast('还没写今天的心情');
        lineEl.focus({ preventScroll: true });
        return false;
      }
      const all = readAll();
      all[todayKey] = { mood: selectedMood, line, note, updatedAt: Date.now() };
      try { localStorage.setItem(MOOD_KEY, JSON.stringify(all)); }
      catch (_) { showToast('本地保存失败，浏览器可能禁用了存储'); return false; }
      statusEl.textContent = '已保存在本机';
      if (!silent) showToast('今天的心情已收好');
      return true;
    }

    choices.forEach(btn => {
      btn.addEventListener('click', () => {
        selectedMood = selectedMood === btn.dataset.mood ? '' : btn.dataset.mood;
        paintMood();
        statusEl.textContent = '有改动，记得收好今天';
      });
    });
    lineEl.addEventListener('input', () => { statusEl.textContent = '有改动，记得收好今天'; });
    noteEl.addEventListener('input', () => { statusEl.textContent = '有改动，记得收好今天'; });
    saveBtn.addEventListener('click', () => saveMood(false));

    api.enter = () => {
      active = true; api.active = true;
      const today = getToday();
      todayKey = today.key;
      dateEl.textContent = today.label;
      applyEntry(readToday(todayKey));
      view.scrollTop = 0;
    };
    api.leave = () => { active = false; api.active = false; };
    return api;
  }

  /* ───────────────────────── 朋友圈（用户自己的动态） ───────────────────────── */

  function initMoments() {
    const view = $('#view-moments');
    const cover = $('#momentsCover');
    const profileAvatar = $('#momentsAvatar');
    const profileName = $('#momentsName');
    const feedEl = $('#momentsFeed');
    const emptyEl = $('#momentsEmpty');
    const addBtn = $('#momentsAdd');
    const emptyAddBtn = $('#momentsEmptyAdd');
    const editProfileBtn = $('#momentsEditProfile');
    const profileMask = $('#momentsProfileMask');
    const profileForm = $('#momentsProfileForm');
    const profileClose = $('#momentsProfileClose');
    const profileCancel = $('#momentsProfileCancel');
    const profileSaveBtn = $('#momentsProfileSave');
    const nameInput = $('#momentNameInput');
    const avatarInput = $('#momentAvatarInput');
    const avatarPreview = $('#momentAvatarPreview');
    const avatarClear = $('#momentAvatarClear');
    const coverInput = $('#momentCoverInput');
    const coverPreview = $('#momentCoverPreview');
    const coverClear = $('#momentCoverClear');
    const composeMask = $('#momentComposeMask');
    const composeForm = $('#momentComposeForm');
    const composeClose = $('#momentComposeClose');
    const composeCancel = $('#momentComposeCancel');
    const postText = $('#momentPostText');
    const postImagesEl = $('#momentPostImages');
    const postImageInput = $('#momentPostImageInput');
    const postSubmit = $('#momentPostSubmit');
    const commentMask = $('#momentCommentMask');
    const commentForm = $('#momentCommentForm');
    const commentClose = $('#momentCommentClose');
    const commentCancel = $('#momentCommentCancel');
    const commentRef = $('#momentCommentRef');
    const rolePicker = $('#momentRolePicker');
    const newRoleToggle = $('#momentNewRoleToggle');
    const newRoleForm = $('#momentNewRoleForm');
    const newRoleName = $('#momentNewRoleName');
    const newRoleAvatarInput = $('#momentNewRoleAvatarInput');
    const newRolePreview = $('#momentNewRolePreview');
    const newRoleAvatarClear = $('#momentNewRoleAvatarClear');
    const newRoleSave = $('#momentNewRoleSave');
    const commentText = $('#momentCommentText');
    const STORE_KEY = 'aime.moments.v1';
    const CHAR_KEY = 'aime.characters.v1';
    const LAST_CHAR_KEY = 'aime.moments.last-char.v1';
    const AVATAR_BG = ['#E5F2FC', '#FFE4EB', '#FFF2C6', '#E1F3E8', '#ECE6FC', '#F9E8D9'];
    const api = { active: false, enter() {}, leave() {} };
    let active = false;
    let state = loadState();
    let characters = loadCharacters();
    let profileDraft = null;
    let draftImages = [];
    let commentingPostId = null;
    let selectedCharId = '';
    let newRoleAvatarData = '';

    function newId(prefix) {
      return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
    }

    function loadCharacters() {
      try {
        const raw = JSON.parse(localStorage.getItem(CHAR_KEY) || '[]');
        if (!Array.isArray(raw)) return [];
        return raw.filter(c => c && typeof c.id === 'string' && typeof c.name === 'string').map(c => ({
          id: c.id, name: c.name, avatar: typeof c.avatar === 'string' ? c.avatar : '', createdAt: Number(c.createdAt) || Date.now(),
        }));
      } catch (_) { return []; }
    }

    function saveCharacters() {
      try { localStorage.setItem(CHAR_KEY, JSON.stringify(characters)); return true; }
      catch (_) { return false; }
    }

    function normalizeComment(c, i) {
      if (!c || typeof c !== 'object' || typeof c.text !== 'string') return null;
      return {
        id: typeof c.id === 'string' ? c.id : 'cm_restored_' + i,
        charId: typeof c.charId === 'string' ? c.charId : '',
        name: typeof c.name === 'string' ? c.name : '角色',
        avatar: typeof c.avatar === 'string' ? c.avatar : '',
        text: c.text,
        createdAt: Number(c.createdAt) || Date.now(),
      };
    }

    function normalizePost(p, i) {
      if (!p || typeof p !== 'object') return null;
      const images = Array.isArray(p.images) ? p.images.filter(src => typeof src === 'string' && src.startsWith('data:image/')).slice(0, 4) : [];
      const cm = Array.isArray(p.comments) ? p.comments.slice(0, 100).map(normalizeComment).filter(Boolean) : [];
      return {
        id: typeof p.id === 'string' ? p.id : 'p_restored_' + i,
        text: typeof p.text === 'string' ? p.text : '',
        images,
        createdAt: Number(p.createdAt) || Date.now(),
        comments: cm,
      };
    }

    function loadState() {
      const meAvatar = window.AIME_DEFAULT_AVATAR || './me-avatar.jpg';
      const fallback = { profile: { name: '我', avatar: meAvatar, cover: '' }, posts: [] };
      try {
        const raw = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
        if (!raw || typeof raw !== 'object') return fallback;
        const p = raw.profile && typeof raw.profile === 'object' ? raw.profile : {};
        return {
          profile: {
            name: typeof p.name === 'string' ? p.name : '我',
            avatar: typeof p.avatar === 'string' && p.avatar.trim() ? p.avatar : meAvatar,
            cover: typeof p.cover === 'string' ? p.cover : '',
          },
          posts: Array.isArray(raw.posts) ? raw.posts.slice(0, 200).map(normalizePost).filter(Boolean) : [],
        };
      } catch (_) { return fallback; }
    }

    function persistState() {
      try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); return true; }
      catch (_) { return false; }
    }

    function pad(n) { return String(n).padStart(2, '0'); }
    function formatTime(ts) {
      const d = new Date(ts);
      if (Number.isNaN(d.getTime())) return '';
      const now = new Date();
      const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
      if (d.getFullYear() === now.getFullYear()) return `${d.getMonth() + 1}月${d.getDate()}日 ${hm}`;
      return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${hm}`;
    }
    function formatLongTime(ts) {
      const d = new Date(ts);
      if (Number.isNaN(d.getTime())) return '';
      return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }

    function avatarColorFor(value) {
      const s = String(value || 'aime');
      let h = 0;
      for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
      return AVATAR_BG[h % AVATAR_BG.length];
    }

    function setAvatar(el, image, name, colorSeed) {
      if (image) {
        el.style.backgroundImage = `url("${image}")`;
        el.textContent = '';
      } else {
        el.style.backgroundImage = 'none';
        el.style.backgroundColor = avatarColorFor(colorSeed || name || '我');
        el.textContent = String(name || '我').trim().charAt(0) || '我';
      }
    }

    function applyProfileUI() {
      const name = state.profile.name.trim() || '我';
      profileName.textContent = name;
      setAvatar(profileAvatar, state.profile.avatar, name, 'profile');
      cover.classList.toggle('has-cover', !!state.profile.cover);
      cover.style.backgroundImage = state.profile.cover ? `url("${state.profile.cover}")` : '';
    }

    function readFileAsDataURL(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error('file-read'));
        reader.readAsDataURL(file);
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

    async function prepareImage(file, maxSide, square = false, quality = 0.8) {
      if (!file || !file.type || !file.type.startsWith('image/')) throw new Error('not-image');
      if (file.size > 16 * 1024 * 1024) throw new Error('too-big');
      const src = await readFileAsDataURL(file);
      const img = await loadImage(src);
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
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cw, ch);
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, cw, ch);
      return canvas.toDataURL('image/jpeg', quality);
    }

    function imageErrorText(err) {
      if (err && err.message === 'too-big') return '图片太大了，换一张小一点的吧';
      return '这张图片读不出来，换一张试试';
    }

    function buildPostCard(post) {
      const article = document.createElement('article');
      article.className = 'moment-card';
      article.dataset.id = post.id;

      const head = document.createElement('div'); head.className = 'moment-head';
      const av = document.createElement('div'); av.className = 'moment-avatar';
      setAvatar(av, state.profile.avatar, state.profile.name.trim() || '我', 'profile');
      const meta = document.createElement('div'); meta.className = 'moment-meta';
      const nm = document.createElement('div'); nm.className = 'moment-name'; nm.textContent = state.profile.name.trim() || '我';
      const tm = document.createElement('div'); tm.className = 'moment-time'; tm.textContent = formatTime(post.createdAt);
      meta.append(nm, tm); head.append(av, meta); article.append(head);

      if (post.text.trim()) {
        const textEl = document.createElement('p'); textEl.className = 'moment-text'; textEl.textContent = post.text.trim();
        article.append(textEl);
      }
      if (post.images.length) {
        const photos = document.createElement('div');
        photos.className = 'moment-photos photos-' + Math.min(4, post.images.length);
        post.images.forEach((src, i) => {
          const cell = document.createElement('div'); cell.className = 'moment-photo';
          const img = document.createElement('img'); img.src = src; img.alt = `朋友圈配图 ${i + 1}`; img.loading = 'lazy';
          cell.append(img); photos.append(cell);
        });
        article.append(photos);
      }

      const actions = document.createElement('div'); actions.className = 'moment-actions';
      const shareBtn = document.createElement('button'); shareBtn.type = 'button'; shareBtn.className = 'moment-action'; shareBtn.textContent = '转发给剧情';
      shareBtn.addEventListener('click', () => sharePost(post, shareBtn));
      const replyBtn = document.createElement('button'); replyBtn.type = 'button'; replyBtn.className = 'moment-action'; replyBtn.textContent = '贴回评论';
      replyBtn.addEventListener('click', () => openComment(post.id));
      actions.append(shareBtn, replyBtn); article.append(actions);

      if (post.comments.length) {
        const comments = document.createElement('div'); comments.className = 'moment-comments';
        post.comments.forEach(c => {
          const live = characters.find(ch => ch.id === c.charId);
          const cname = (live ? live.name : c.name) || '角色';
          const cavatar = live ? live.avatar : c.avatar;
          const row = document.createElement('div'); row.className = 'moment-comment';
          const avEl = document.createElement('span'); avEl.className = 'moment-comment-avatar';
          setAvatar(avEl, cavatar, cname, c.charId || cname);
          const main = document.createElement('div'); main.className = 'moment-comment-main';
          const nameEl = document.createElement('div'); nameEl.className = 'moment-comment-name'; nameEl.textContent = cname;
          const textEl = document.createElement('p'); textEl.className = 'moment-comment-text'; textEl.textContent = c.text;
          main.append(nameEl, textEl); row.append(avEl, main); comments.append(row);
        });
        article.append(comments);
      }
      return article;
    }

    function renderFeed() {
      feedEl.textContent = '';
      state.posts.forEach(post => feedEl.appendChild(buildPostCard(post)));
      emptyEl.classList.toggle('is-hidden', state.posts.length > 0);
    }

    function buildPrompt(post) {
      const lines = [
        '请以你正在扮演的角色的口吻，评论我发的这条朋友圈。',
        '只要角色会写下的评论正文：不要解释、不要分析、不要加标题，也不要替我回答。',
        '像角色平时说话那样，简短自然一点。',
        '',
        '【我的朋友圈】',
        post.text.trim() || '（这条朋友圈没有配文字，只有图片。）',
        '',
      ];
      if (post.images.length) lines.push(`（这条朋友圈附了 ${post.images.length} 张图片。你只能看到这里的文字，不要编造图中的内容。）`);
      lines.push(`发布时间：${formatLongTime(post.createdAt)}`);
      return lines.join('\n');
    }

    async function copyText(text) {
      if (navigator.clipboard && window.isSecureContext) {
        try { await navigator.clipboard.writeText(text); return true; } catch (_) {}
      }
      try {
        const ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', '');
        ta.style.position = 'fixed'; ta.style.left = '-9999px'; ta.style.top = '0';
        document.body.appendChild(ta); ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        return ok;
      } catch (_) { return false; }
    }

    async function sharePost(post, button) {
      const ok = await copyText(buildPrompt(post));
      if (!ok) { showToast('复制失败，请再点一次试试'); return; }
      const old = button.textContent;
      button.textContent = '已复制指令';
      button.classList.add('is-copied');
      setTimeout(() => { if (button.isConnected) { button.textContent = old; button.classList.remove('is-copied'); } }, 1700);
      showToast('已复制，去粘贴给正在扮演的 TA 吧');
    }

    /* profile editor */
    function renderProfileDraft() {
      if (!profileDraft) return;
      setAvatar(avatarPreview, profileDraft.avatar, profileDraft.name.trim() || '我', 'profile');
      coverPreview.style.backgroundImage = profileDraft.cover ? `url("${profileDraft.cover}")` : '';
    }

    function openProfileEditor() {
      profileDraft = { ...state.profile };
      nameInput.value = profileDraft.name;
      renderProfileDraft();
      profileMask.classList.add('show');
      profileMask.setAttribute('aria-hidden', 'false');
      profileClose.focus({ preventScroll: true });
    }

    function closeProfileEditor() {
      profileMask.classList.remove('show');
      profileMask.setAttribute('aria-hidden', 'true');
      profileDraft = null;
    }

    editProfileBtn.addEventListener('click', openProfileEditor);
    profileClose.addEventListener('click', closeProfileEditor);
    profileCancel.addEventListener('click', closeProfileEditor);
    profileMask.addEventListener('click', (e) => { if (e.target === profileMask) closeProfileEditor(); });
    nameInput.addEventListener('input', () => { if (profileDraft) { profileDraft.name = nameInput.value; renderProfileDraft(); } });
    avatarInput.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0]; e.target.value = '';
      if (!file || !profileDraft) return;
      try { profileDraft.avatar = await prepareImage(file, 256, true, .82); renderProfileDraft(); }
      catch (err) { showToast(imageErrorText(err)); }
    });
    coverInput.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0]; e.target.value = '';
      if (!file || !profileDraft) return;
      try { profileDraft.cover = await prepareImage(file, 1100, false, .76); renderProfileDraft(); }
      catch (err) { showToast(imageErrorText(err)); }
    });
    avatarClear.addEventListener('click', () => { if (profileDraft) { profileDraft.avatar = window.AIME_DEFAULT_AVATAR || './me-avatar.jpg'; renderProfileDraft(); } });
    coverClear.addEventListener('click', () => { if (profileDraft) { profileDraft.cover = ''; renderProfileDraft(); } });
    profileForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!profileDraft) return;
      const name = nameInput.value.trim();
      if (!name) { showToast('先给自己起个名字'); nameInput.focus(); return; }
      const old = state.profile;
      state.profile = { name, avatar: profileDraft.avatar || '', cover: profileDraft.cover || '' };
      if (!persistState()) { state.profile = old; showToast('本地空间不足，资料没保存'); return; }
      closeProfileEditor();
      applyProfileUI(); renderFeed();
      showToast('朋友圈资料已保存');
    });

    /* post composer */
    function renderDraftImages() {
      postImagesEl.textContent = '';
      draftImages.forEach((src, i) => {
        const item = document.createElement('div'); item.className = 'moment-photo-item';
        const img = document.createElement('img'); img.src = src; img.alt = `待发图片 ${i + 1}`;
        const rm = document.createElement('button'); rm.type = 'button'; rm.className = 'moment-photo-rm'; rm.textContent = '×'; rm.setAttribute('aria-label', `移除第 ${i + 1} 张图片`);
        rm.addEventListener('click', () => { draftImages.splice(i, 1); renderDraftImages(); });
        item.append(img, rm); postImagesEl.append(item);
      });
      postImageInput.disabled = draftImages.length >= 4;
    }

    function openPostComposer() {
      postText.value = '';
      draftImages = [];
      renderDraftImages();
      composeMask.classList.add('show');
      composeMask.setAttribute('aria-hidden', 'false');
      setTimeout(() => postText.focus({ preventScroll: true }), 120);
    }

    function closePostComposer() {
      composeMask.classList.remove('show');
      composeMask.setAttribute('aria-hidden', 'true');
      draftImages = [];
      renderDraftImages();
    }

    addBtn.addEventListener('click', openPostComposer);
    emptyAddBtn.addEventListener('click', openPostComposer);
    composeClose.addEventListener('click', closePostComposer);
    composeCancel.addEventListener('click', closePostComposer);
    composeMask.addEventListener('click', (e) => { if (e.target === composeMask) closePostComposer(); });
    postImageInput.addEventListener('change', async (e) => {
      const files = [...(e.target.files || [])];
      e.target.value = '';
      if (!files.length) return;
      const room = 4 - draftImages.length;
      if (files.length > room) showToast('一条朋友圈最多放 4 张图片');
      postSubmit.disabled = true;
      for (const file of files.slice(0, room)) {
        try { draftImages.push(await prepareImage(file, 760, false, .74)); }
        catch (err) { showToast(imageErrorText(err)); }
      }
      postSubmit.disabled = false;
      renderDraftImages();
    });
    composeForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = postText.value.trim();
      if (!text && !draftImages.length) { showToast('写点文字或选一张图片再发吧'); postText.focus(); return; }
      const post = { id: newId('post'), text, images: draftImages.slice(), createdAt: Date.now(), comments: [] };
      state.posts.unshift(post);
      if (!persistState()) {
        state.posts.shift();
        showToast('本地空间不足，这条朋友圈没存下。少放几张图再试');
        return;
      }
      closePostComposer();
      renderFeed();
      showToast('已发到我的朋友圈');
      const first = feedEl.firstElementChild;
      if (first) first.scrollIntoView({ block: 'center', behavior: 'smooth' });
    });

    /* comment composer + shared character library */
    function renderRolePicker() {
      rolePicker.textContent = '';
      if (!characters.length) {
        const empty = document.createElement('span'); empty.className = 'moment-role-empty'; empty.textContent = '还没有角色，先在下面新建一个。';
        rolePicker.append(empty);
        return;
      }
      characters.forEach(role => {
        const chip = document.createElement('button'); chip.type = 'button'; chip.className = 'moment-role-chip';
        chip.setAttribute('aria-pressed', role.id === selectedCharId ? 'true' : 'false');
        const av = document.createElement('span'); av.className = 'moment-role-avatar';
        setAvatar(av, role.avatar, role.name, role.id);
        const nm = document.createElement('span'); nm.textContent = role.name;
        chip.append(av, nm);
        chip.addEventListener('click', () => { selectedCharId = role.id; renderRolePicker(); });
        rolePicker.append(chip);
      });
    }

    function renderNewRolePreview() {
      setAvatar(newRolePreview, newRoleAvatarData, newRoleName.value.trim() || '＋', 'new-role');
    }

    function resetNewRoleForm() {
      newRoleForm.hidden = true;
      newRoleName.value = '';
      newRoleAvatarData = '';
      renderNewRolePreview();
    }

    function openComment(postId) {
      const post = state.posts.find(p => p.id === postId);
      if (!post) return;
      commentingPostId = postId;
      characters = loadCharacters();
      let last = '';
      try { last = localStorage.getItem(LAST_CHAR_KEY) || ''; } catch (_) {}
      if (characters.some(c => c.id === last)) selectedCharId = last;
      else selectedCharId = characters[0] ? characters[0].id : '';
      const excerpt = post.text.trim().replace(/\s+/g, ' ').slice(0, 68);
      commentRef.textContent = excerpt || '（这是一条图片朋友圈）';
      commentText.value = '';
      resetNewRoleForm();
      renderRolePicker();
      commentMask.classList.add('show');
      commentMask.setAttribute('aria-hidden', 'false');
      setTimeout(() => {
        if (characters.length) commentText.focus({ preventScroll: true });
        else { newRoleForm.hidden = false; newRoleName.focus({ preventScroll: true }); }
      }, 120);
    }

    function closeComment() {
      commentMask.classList.remove('show');
      commentMask.setAttribute('aria-hidden', 'true');
      commentingPostId = null;
    }

    commentClose.addEventListener('click', closeComment);
    commentCancel.addEventListener('click', closeComment);
    commentMask.addEventListener('click', (e) => { if (e.target === commentMask) closeComment(); });
    newRoleToggle.addEventListener('click', () => {
      newRoleForm.hidden = !newRoleForm.hidden;
      if (!newRoleForm.hidden) newRoleName.focus({ preventScroll: true });
    });
    newRoleName.addEventListener('input', renderNewRolePreview);
    newRoleAvatarInput.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0]; e.target.value = '';
      if (!file) return;
      try { newRoleAvatarData = await prepareImage(file, 220, true, .82); renderNewRolePreview(); }
      catch (err) { showToast(imageErrorText(err)); }
    });
    newRoleAvatarClear.addEventListener('click', () => { newRoleAvatarData = ''; renderNewRolePreview(); });
    newRoleSave.addEventListener('click', () => {
      const name = newRoleName.value.trim();
      if (!name) { showToast('先给角色起个名字'); newRoleName.focus(); return; }
      const exists = characters.find(c => c.name === name);
      if (exists) {
        selectedCharId = exists.id; newRoleForm.hidden = true; renderRolePicker();
        showToast('已有同名角色，已直接选中');
        return;
      }
      const role = { id: newId('char'), name, avatar: newRoleAvatarData || '', createdAt: Date.now() };
      characters.push(role);
      if (!saveCharacters()) {
        characters.pop(); showToast('本地空间不足，角色没存下'); return;
      }
      selectedCharId = role.id;
      newRoleForm.hidden = true; newRoleName.value = ''; newRoleAvatarData = ''; renderNewRolePreview();
      renderRolePicker();
      showToast('角色已收进角色库，下次可以直接选');
    });
    commentForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const role = characters.find(c => c.id === selectedCharId);
      if (!role) { showToast('先选一个角色，或者新建一个角色'); return; }
      const text = commentText.value.trim();
      if (!text) { showToast('把 AI 给你的评论粘贴进来'); commentText.focus(); return; }
      const post = state.posts.find(p => p.id === commentingPostId);
      if (!post) { showToast('找不到这条朋友圈'); return; }
      const comment = { id: newId('cm'), charId: role.id, name: role.name, avatar: role.avatar, text, createdAt: Date.now() };
      post.comments.push(comment);
      if (!persistState()) {
        post.comments.pop(); showToast('本地空间不足，评论没存下'); return;
      }
      try { localStorage.setItem(LAST_CHAR_KEY, role.id); } catch (_) {}
      closeComment();
      renderFeed();
      showToast('评论已收进这条朋友圈');
    });

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !active) return;
      if (profileMask.classList.contains('show')) closeProfileEditor();
      else if (composeMask.classList.contains('show')) closePostComposer();
      else if (commentMask.classList.contains('show')) closeComment();
    });
    api.enter = () => {
      active = true; api.active = true;
      state = loadState(); characters = loadCharacters();
      applyProfileUI(); renderFeed();
      view.scrollTop = 0;
    };
    api.leave = () => {
      active = false; api.active = false;
      closeProfileEditor(); closePostComposer(); closeComment();
    };
    return api;
  }

  /* ───────────────────────── Zayniy 页 ───────────────────────── */

  function initZayniy() {
    const stage = $('#zayniyStage');
    const centerNode = $('#zayniyCenterNode');
    const centerBall = $('#zayniyCenterBall');
    const speech = $('#zayniySpeech');
    const editBtn = $('#zayniyEditBtn');
    const panelMask = $('#zayniyPanelMask');
    const panelTitle = $('#zayniyPanelTitle');
    const panelBody = $('#zayniyPanelBody');
    const panelClose = $('#zayniyPanelClose');
    const api = { active: false, enter() {}, leave() {} };
    let active = false, raf = null, lastTime = performance.now();
    let stageW = stage.clientWidth, stageH = stage.clientHeight;
    const CENTER_R = centerBall.offsetWidth / 2;
    const BOX_H = 50;
    let boxW = 128;

    const rects = $$('.orbit-node', stage).map(node => {
      const box = $('.bubble-box', node);
      return {
        node, box, key: node.dataset.key, x: 0, y: 0, homeX: 0, homeY: 0,
        vx: 0, vy: 0, scaleX: 1, scaleY: 1, dragging: false, pointerId: null,
        offsetX: 0, offsetY: 0, moved: false, lastT: 0, bumpTimer: null,
      };
    });

    let speechTimer = null, lastSpeechIndex = -1;
    function zayniyPhrases() {
      const model = window.AIMEAppearance ? window.AIMEAppearance.getModel() : null;
      const list = model && model.zayniy ? model.zayniy.phrases : null;
      return Array.isArray(list) && list.length ? list : ['天天开心呀！'];
    }
    function showZayniySpeech() {
      const list = zayniyPhrases();
      let index = Math.floor(Math.random() * list.length);
      if (list.length > 1 && index === lastSpeechIndex) index = (index + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length;
      lastSpeechIndex = index;
      speech.textContent = list[index];
      speech.classList.add('show');
      clearTimeout(speechTimer);
    }
    function hideZayniySpeechSoon() {
      clearTimeout(speechTimer);
      speechTimer = setTimeout(() => speech.classList.remove('show'), 1400);
    }

    function layout() {
      stageW = stage.clientWidth; stageH = stage.clientHeight;
      const side = stageW <= 520 ? 22 : Math.max(32, Math.round(stageW * .055));
      boxW = Math.min(stageW - side * 2, 620);
      stage.style.setProperty('--zy-box-w', boxW + 'px');
      const cx = clamp(stageW * 0.24, CENTER_R + 20, stageW * 0.34);
      const cy = clamp(stageH * 0.20, CENTER_R + 78, stageH * 0.28);
      centerNode.style.transform = `translate3d(${cx - CENTER_R}px, ${cy - CENTER_R}px, 0)`;
      const speechX = cx + CENTER_R + 18;
      speech.style.left = speechX + 'px';
      speech.style.top = cy + 'px';
      speech.style.maxWidth = Math.min(250, Math.max(108, stageW - speechX - 16)) + 'px';
      const colX = stageW / 2, startY = cy + CENTER_R + 76;
      rects.forEach((r, i) => {
        r.homeX = clamp(colX, boxW / 2 + 18, stageW - boxW / 2 - 18);
        r.homeY = clamp(startY + i * 96, BOX_H / 2 + 56, stageH - BOX_H / 2 - 56);
        if (!r.x && !r.y) { r.x = r.homeX; r.y = r.homeY; }
      });
      renderRects();
    }
    function renderRects() {
      rects.forEach(r => {
        r.node.style.transform = `translate3d(${r.x}px, ${r.y}px, 0)`;
        r.box.style.transform = `scale(${r.scaleX}, ${r.scaleY})`;
      });
    }

    const centerPull = { active: false, pointerId: null, startX: 0, startY: 0, dx: 0, dy: 0 };
    let centerRaf = null;
    centerBall.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      showZayniySpeech();
      const p = localPoint(stage, e);
      centerPull.active = true; centerPull.pointerId = e.pointerId;
      centerPull.startX = p.x; centerPull.startY = p.y; centerPull.dx = 0; centerPull.dy = 0;
      centerBall.setPointerCapture(e.pointerId);
    });
    centerBall.addEventListener('pointermove', (e) => {
      if (!centerPull.active || e.pointerId !== centerPull.pointerId) return;
      e.stopPropagation();
      const p = localPoint(stage, e);
      const dx = p.x - centerPull.startX, dy = p.y - centerPull.startY;
      const ln = Math.hypot(dx, dy), ratio = ln > 18 ? 18 / ln : 1;
      centerPull.dx = dx * ratio; centerPull.dy = dy * ratio; applyCenterPull();
    });
    function applyCenterPull() {
      const { dx, dy } = centerPull, dist = Math.hypot(dx, dy);
      const stretch = 1 + dist * 0.006, squash = 1 - dist * 0.0035;
      const angle = Math.atan2(dy, dx) * 180 / Math.PI;
      centerBall.style.transform = `translate(${dx * 0.18}px, ${dy * 0.18}px) rotate(${angle}deg) scale(${stretch}, ${squash}) rotate(${-angle}deg)`;
    }
    function endCenterPull(e) {
      if (!centerPull.active) return;
      if (e && e.pointerId !== undefined && e.pointerId !== centerPull.pointerId) return;
      centerPull.active = false; springCenterBack();
      hideZayniySpeechSoon();
    }
    centerBall.addEventListener('pointerup', endCenterPull);
    centerBall.addEventListener('pointercancel', endCenterPull);
    onActivate(centerNode, showZayniySpeech);
    editBtn.addEventListener('click', () => {
      navigate('settings');
      if (settingsAPI && typeof settingsAPI.openTab === 'function') settingsAPI.openTab('zayniy');
    });
    function springCenterBack() {
      if (centerRaf) cancelAnimationFrame(centerRaf);
      let dx = centerPull.dx, dy = centerPull.dy, vx = 0, vy = 0;
      function tick() {
        vx += -dx * 0.22; vy += -dy * 0.22; vx *= 0.78; vy *= 0.78;
        dx += vx; dy += vy; centerPull.dx = dx; centerPull.dy = dy; applyCenterPull();
        if (Math.hypot(dx, dy) > 0.4 || Math.hypot(vx, vy) > 0.4) centerRaf = requestAnimationFrame(tick);
        else { centerPull.dx = 0; centerPull.dy = 0; centerBall.style.transform = 'translate(0,0)'; }
      }
      centerRaf = requestAnimationFrame(tick);
    }

    let activeDrag = null;
    const MOVE_THRESHOLD = 12;
    const notices = {
      notice: `
        <div class="panel-tag">公开只读</div>
        <div class="notice-item"><strong>建站小记</strong><br>欢迎来到 AIME。这里放着我的设定、角色和一点更新记录。</div>
        <div class="notice-item"><strong>更新公告</strong><br>当前为个人展示版：公开区固定只读，访客自己的角色与故事保存在她自己的浏览器里。</div>
        <div class="notice-item"><strong>使用边界</strong><br>访客不能修改站长内容，也不会上传或公开任何访客内容。</div>
        <div class="fine-print">声明：本站为个人免费、非商业项目；不提供站内 AI 生成，不接服务器、无登录、无云同步。</div>`,
      privacy: `
        <div class="panel-tag">本地保存</div>
        <div class="notice-item"><strong>只存在你的浏览器里</strong><br>你在小本子里建的角色、IF 线、故事、朋友圈、聊天、信件、心情、截图和备份，都只保存在当前设备的浏览器本地。</div>
        <div class="notice-item"><strong>不上传、不公开</strong><br>本站没有服务器同步，也不会把你的内容上传或展示给其他访客。</div>
        <div class="notice-item"><strong>换设备前请导出备份</strong><br>清理浏览器缓存或换设备可能丢失本地数据，建议定期导出备份文件，换设备时再导入。</div>
        <div class="fine-print">声明：个人非商业项目；零服务器、无登录、无云同步；站内不调用 AI。</div>`,
    };

    function openPanel(key) {
      panelTitle.textContent = key === 'notice' ? '公告与声明' : '隐私说明';
      panelBody.innerHTML = notices[key] || '';
      panelMask.classList.add('show');
      panelMask.setAttribute('aria-hidden', 'false');
      panelClose.focus({ preventScroll: true });
    }
    function closePanel() {
      panelMask.classList.remove('show');
      panelMask.setAttribute('aria-hidden', 'true');
    }
    function activateZayniyKey(key) {
      if (key === 'settings') navigate('zayniy/settings');
      else if (notices[key]) openPanel(key);
    }
    panelClose.addEventListener('click', closePanel);
    panelMask.addEventListener('click', (e) => { if (e.target === panelMask) closePanel(); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && panelMask.classList.contains('show')) closePanel();
    });

    rects.forEach(r => {
      r.node.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        const p = localPoint(stage, e);
        activeDrag = { rect: r, pointerId: e.pointerId, startX: p.x, startY: p.y, downTime: performance.now(), moved: false };
        r.dragging = true; r.pointerId = e.pointerId; r.moved = false; r.lastT = performance.now();
        r.vx = 0; r.vy = 0; r.offsetX = r.x - p.x; r.offsetY = r.y - p.y;
        r.node.setPointerCapture(e.pointerId);
        r.node.style.zIndex = 20;
        r.scaleX = 0.95; r.scaleY = 1.04; renderRects();
      });
      r.node.addEventListener('pointermove', (e) => {
        if (!activeDrag || e.pointerId !== activeDrag.pointerId) return;
        e.stopPropagation();
        const p = localPoint(stage, e);
        if (Math.hypot(p.x - activeDrag.startX, p.y - activeDrag.startY) > MOVE_THRESHOLD) {
          activeDrag.moved = true; r.moved = true;
        }
        if (!activeDrag.moved) return;
        const now = performance.now(), dt = Math.max(1, now - r.lastT);
        const prevX = r.x, prevY = r.y;
        r.x = clamp(p.x + r.offsetX, boxW / 2 + 12, stageW - boxW / 2 - 12);
        r.y = clamp(p.y + r.offsetY, BOX_H / 2 + 48, stageH - BOX_H / 2 - 48);
        r.vx = ((r.x - prevX) / dt) * 16; r.vy = ((r.y - prevY) / dt) * 16; r.lastT = now;
        renderRects();
      });
      const endDrag = (e) => {
        if (!activeDrag || (e && e.pointerId !== undefined && e.pointerId !== activeDrag.pointerId)) return;
        const pointerId = activeDrag.pointerId, moved = activeDrag.moved, elapsed = performance.now() - activeDrag.downTime;
        activeDrag = null;
        r.dragging = false; r.moved = false; r.node.style.zIndex = 5;
        try { if (r.node.hasPointerCapture(pointerId)) r.node.releasePointerCapture(pointerId); } catch (_) {}
        r.scaleX = 1.05; r.scaleY = 0.95;
        clearTimeout(r.bumpTimer);
        r.bumpTimer = setTimeout(() => { r.scaleX = 1; r.scaleY = 1; renderRects(); }, 120);
        if (!moved && elapsed < 800) {
          activateZayniyKey(r.key);
        } else {
          const maxV = 14, sp = Math.hypot(r.vx, r.vy);
          if (sp > maxV) { r.vx = (r.vx / sp) * maxV; r.vy = (r.vy / sp) * maxV; }
        }
      };
      r.node.addEventListener('pointerup', endDrag);
      r.node.addEventListener('pointercancel', endDrag);
      onActivate(r.node, () => activateZayniyKey(r.key));
    });

    function loop(now) {
      if (!active) { raf = null; return; }
      const dt = Math.min(32, now - lastTime) / 16.67;
      lastTime = now;
      rects.forEach(r => {
        if (r.dragging) return;
        r.vx += (r.homeX - r.x) * 0.04 * dt;
        r.vy += (r.homeY - r.y) * 0.04 * dt;
        r.vx *= 0.86; r.vy *= 0.86;
        r.x += r.vx * dt; r.y += r.vy * dt;
        r.scaleX += (1 - r.scaleX) * 0.2 * dt; r.scaleY += (1 - r.scaleY) * 0.2 * dt;
      });
      renderRects();
      raf = requestAnimationFrame(loop);
    }

    window.addEventListener('resize', () => { if (!active) return; layout(); });
    api.enter = () => { active = true; api.active = true; layout(); lastTime = performance.now(); if (!raf) raf = requestAnimationFrame(loop); };
    api.leave = () => { active = false; api.active = false; activeDrag = null; centerPull.active = false; clearTimeout(speechTimer); speech.classList.remove('show'); closePanel(); };
    return api;
  }

  /* ───────────────────────── Zayniy 的设定（只读） ───────────────────────── */

  const ROLE_DATA = [
    {
      key: 'lin', name: '林休翊', face: '^ ^',
      cardBg: '#DCEFFF', cardShade: '#C4E3FC', cardInk: '#4E6E8C', cardInkSoft: '#7D99B3',
      cLight: '#E8F5FF', cMain: '#CFE8FC', cShade: '#B9DCF8', cDeep: '#5E7C9B', cPaper: '#F5FAFF',
      cLine: 'rgba(130, 165, 200, 0.22)',
      orig: '温柔克制系。便利店夜班，记得熟客口味。话不多，但会留意你今天有没有好好吃饭。',
      ifLine: '如果我先告白｜状态：未完\n也许某天夜班结束后，他会把多留的那份热牛奶推到我面前。',
    },
    {
      key: 'qi', name: '祁修雨', face: '• ᴗ •',
      cardBg: '#F0E8FF', cardShade: '#DCCDFB', cardInk: '#66528F', cardInkSoft: '#9280B5',
      cLight: '#F5F0FF', cMain: '#E4D8FF', cShade: '#D1C0FB', cDeep: '#7562A3', cPaper: '#FAF7FF',
      cLine: 'rgba(150, 130, 200, 0.20)',
      orig: '外冷内热的雨夜来客。话少，但会留意很多细节。习惯在雨天带一把多出来的伞。',
      ifLine: '雨停之前｜状态：未完\n如果那天我没有先走，他会不会把伞留给我，自己淋雨回去。',
    },
  ];

  const detailView = $('#view-zayniy-detail');
  const charName = $('#charName');
  const charBall = $('#charBall');
  const charFace = $('.ball-face', charBall);
  const settingOrig = $('#settingOrig');
  const settingIf = $('#settingIf');

  function renderRoleGrid() {
    const grid = $('#zayniyRoleGrid');
    grid.textContent = '';
    ROLE_DATA.forEach(role => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'role-card';
      card.dataset.role = role.key;
      card.style.setProperty('--card-bg', role.cardBg);
      card.style.setProperty('--card-shade', role.cardShade);
      card.style.setProperty('--card-ink', role.cardInk);
      card.style.setProperty('--card-ink-soft', role.cardInkSoft);
      const name = document.createElement('div');
      name.className = 'role-card-name'; name.textContent = role.name;
      const hint = document.createElement('div');
      hint.className = 'role-card-hint'; hint.textContent = '点开看设定';
      card.append(name, hint);
      card.addEventListener('click', () => navigate('zayniy/settings/' + role.key));
      grid.appendChild(card);
    });
  }

  function renderZayniyDetail(role) {
    detailView.style.setProperty('--c-light', role.cLight);
    detailView.style.setProperty('--c-main', role.cMain);
    detailView.style.setProperty('--c-shade', role.cShade);
    detailView.style.setProperty('--c-deep', role.cDeep);
    detailView.style.setProperty('--c-paper', role.cPaper);
    detailView.style.setProperty('--c-line', role.cLine);
    detailView.style.backgroundColor = role.cPaper;
    charName.textContent = role.name;
    charFace.textContent = role.face;
    settingOrig.textContent = role.orig;
    settingIf.textContent = role.ifLine;
    const scroller = $('.scroll-page', detailView);
    if (scroller) detailView.scrollTop = 0;
  }

  charBall.addEventListener('click', () => {
    if (!detailRole) return;
    charBall.animate([
      { transform: 'scale(1, 1)' }, { transform: 'scale(1.08, 0.92)' },
      { transform: 'scale(0.96, 1.04)' }, { transform: 'scale(1, 1)' },
    ], { duration: 300, easing: 'ease-out' });
    const faces = ['^ ^', '> <', '^ ω ^', '• ᴗ •'];
    charFace.textContent = faces[Math.floor(Math.random() * faces.length)];
    setTimeout(() => { if (detailRole) charFace.textContent = detailRole.face; }, 450);
  });
  onActivate(charBall, () => charBall.click());

  renderRoleGrid();

  /* ───────────────────────── boot ───────────────────────── */

  if (window.AIMEInviteGate && window.AIMEInviteGate.isLocked()) return;
  const initialRoute = readRouteFromLocation();
  if (initialRoute === null) {
    currentRoute = 'splash';
    document.body.dataset.route = 'splash';
    splashTimer = setTimeout(enterFromSplash, 2500);
  } else {
    showRoute(initialRoute);
  }
})();
