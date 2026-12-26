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
    more: { title: '更多', parent: 'home', parentLabel: '主界面' },
  };

  const SIMPLE_ROUTES = new Set(['home', 'space', 'settings', 'letter', 'mood', 'moments', 'chat', 'story', 'universe', 'role', 'zayniy', 'zayniy/settings', 'game']);
  const GAME_ROUTE_RE = /^game\/(?:pinch|merge)$/;
  const DETAIL_RE = /^zayniy\/settings\/([a-z]+)$/;
  const CHAT_ROOM_RE = /^chat\/[A-Za-z0-9_-]+$/;
  const STORY_ROOM_RE = /^story\/[A-Za-z0-9_-]+$/;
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
  let storyAPI = null;
  let universeAPI = null;
  let roleAPI = null;
  let gamesAPI = null;
  let zayniyAPI = null;
  let detailRole = null;

  function readRouteFromLocation() {
    const raw = decodeURIComponent(location.hash.replace(/^#\/?/, '')).replace(/\/+$/, '');
    if (!raw) return null;
    if (SIMPLE_ROUTES.has(raw)) return raw;
    if (DETAIL_RE.test(raw)) return raw;
    if (CHAT_ROOM_RE.test(raw) || STORY_ROOM_RE.test(raw) || CHARACTER_ROUTE_RE.test(raw) || ROLE_DETAIL_RE.test(raw)) return raw;
    if (GAME_ROUTE_RE.test(raw)) return raw;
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
    if (route === 'story' || STORY_ROOM_RE.test(route)) return 'view-story';
    if (CHARACTER_ROUTE_RE.test(route)) return 'view-character';
    if (route === 'game' || GAME_ROUTE_RE.test(route)) return 'view-games';
    if (route === 'zayniy') return 'view-zayniy';
    if (route === 'zayniy/settings') return 'view-zayniy-settings';
    if (DETAIL_RE.test(route)) return 'view-zayniy-detail';
    if (SKELETON[route]) return 'view-skeleton';
    return null;
  }

  function routeUrl(route) {
    return route === 'home' ? location.pathname : '#/' + route;
  }

  function navigate(route, { replace = false } = {}) {
    if (route === currentRoute) return;
    const url = routeUrl(route);
    if (replace) {
      const previous = history.state && typeof history.state === 'object' ? history.state : {};
      history.replaceState({ ...previous, aime: true, aimeRoute: route }, '', url);
    } else {
      history.pushState({ aime: true, aimeRoute: route, aimeFrom: currentRoute }, '', url);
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
    history.replaceState({ aime: true, aimeRoute: target }, '', routeUrl(target));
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
    if (storyAPI?.active) storyAPI.leave();
    if (universeAPI?.active) universeAPI.leave();
    if (roleAPI?.active) roleAPI.leave();
    if (gamesAPI?.active) gamesAPI.leave();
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
      if (!moodAPI) moodAPI = window.AIMEMood.create({ showToast });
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
      if (!storyAPI) storyAPI = window.AIMEStory.create({ navigate, showToast, goBack });
      window.AIMEStoryBridge = storyAPI;
      if (CHAT_ROOM_RE.test(route)) {
        document.title = 'AIME · 聊天';
        chatAPI.enterRoom(route.slice('chat/'.length));
      } else {
        document.title = 'AIME · 聊天';
        chatAPI.enterList();
      }
    } else if (route === 'story' || STORY_ROOM_RE.test(route)) {
      $('#view-story').classList.add('is-active');
      if (!storyAPI) storyAPI = window.AIMEStory.create({ navigate, showToast, goBack });
      window.AIMEStoryBridge = storyAPI;
      if (STORY_ROOM_RE.test(route)) {
        document.title = 'AIME · 剧情';
        storyAPI.enterRoom(route.slice('story/'.length));
      } else {
        document.title = 'AIME · 剧情';
        storyAPI.enterList();
      }
    } else if (CHARACTER_ROUTE_RE.test(route)) {
      $('#view-character').classList.add('is-active');
      if (!chatAPI) chatAPI = window.AIMEChat.create({ navigate, showToast, goBack });
      chatAPI.enterCharacter(route.slice('character/'.length));
    } else if (route === 'game' || GAME_ROUTE_RE.test(route)) {
      $('#view-games').classList.add('is-active');
      if (!gamesAPI) gamesAPI = window.AIMEGames.create({ navigate, showToast });
      gamesAPI.enter(route);
      document.title = route === 'game' ? 'AIME · 小游戏' : (route === 'game/pinch' ? 'AIME · 捏捏屋' : 'AIME · 合合罐');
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
    const target = route === null ? 'home' : route;
    showRoute(target);
    if (target === 'home' && (location.hash || location.search)) {
      const previous = history.state && typeof history.state === 'object' ? history.state : {};
      history.replaceState({ ...previous, aime: true, aimeRoute: 'home' }, '', routeUrl('home'));
    }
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
    const readerDelete = $('#letterDelete');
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
    const fieldBowColor = $('#letterBowColor');
    const bowColorName = $('#letterBowColorName');
    const replyMask = $('#letterReplyPasteMask');
    const replyForm = $('#letterReplyPasteForm');
    const replyClose = $('#letterReplyPasteClose');
    const replyCancel = $('#letterReplyPasteCancel');
    const replyContext = $('#letterReplyPasteContext');
    const replyFrom = $('#letterReplyFrom');
    const replyText = $('#letterReplyText');
    const STORE_KEY = 'aime.letters.v1';
    const DEFAULT_TITLE = '未命名的信';
    const DEFAULT_BOW = '#A9B9BE';
    const BOW_NAMES = {
      '#a9b9be': '雾蓝灰', '#c4abae': '灰粉', '#a7b6a3': '灰绿',
      '#b8aa9c': '燕麦', '#b0a6bd': '灰紫',
    };
    const api = { active: false, enter() {}, leave() {} };
    let active = false;
    let letters = loadLetters();
    let readingId = null;
    let editingId = null;
    let lastFocus = null;
    let openingTimer = 0;
    let openingId = '';

    function loadLetters() {
      try {
        const raw = JSON.parse(localStorage.getItem(STORE_KEY) || '[]');
        if (!Array.isArray(raw)) return [];
        const hexOr = (value, fallback) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : fallback;
        return raw.filter(l => l && typeof l.id === 'string' && typeof l.content === 'string').map((l, i) => ({
          id: l.id,
          title: typeof l.title === 'string' ? l.title : '',
          to: typeof l.to === 'string' ? l.to : '',
          content: l.content,
          createdAt: Number(l.createdAt) || Date.now(),
          bowColor: hexOr(l.bowColor, DEFAULT_BOW),
          replies: Array.isArray(l.replies) ? l.replies.filter(r => r && typeof r.content === 'string').map((r, ri) => ({
            id: typeof r.id === 'string' ? r.id : 'r_restored_' + ri,
            from: typeof r.from === 'string' && r.from.trim() ? r.from.trim() : (typeof l.to === 'string' ? l.to.trim() : ''),
            content: r.content,
            createdAt: Number(r.createdAt) || Date.now(),
          })) : [],
        }));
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

    function newId(prefix) { return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7); }
    function myName() {
      try {
        const raw = JSON.parse(localStorage.getItem('aime.moments.v1') || 'null');
        const name = raw && raw.profile && typeof raw.profile.name === 'string' ? raw.profile.name.trim() : '';
        return name || '我';
      } catch (_) { return '我'; }
    }
    function envelopeSvg() {
      return `<svg class="envelope-art" viewBox="0 0 640 392" aria-hidden="true" focusable="false">
        <g class="env-paper-base">
          <rect class="env-paper" x="4" y="4" width="632" height="384" rx="15"></rect>
        </g>
        <g class="env-letter-peek">
          <rect class="env-letter-paper" x="118" y="77" width="404" height="272" rx="8"></rect>
        </g>
        <g class="env-flap-wrap">
          <path class="env-flap-fill" d="M4 4 L636 4 L320 219 Z"></path>
          <path class="env-flap-line" d="M4 4 L320 219 L636 4"></path>
          <g class="env-bow">
            <path class="env-bow-tail" d="M313 214 C301 239 289 264 276 286 L290 284 L296 300 C310 276 319 252 326 226 Z"></path>
            <path class="env-bow-tail" d="M327 214 C339 239 351 264 364 286 L350 284 L344 300 C330 276 321 252 314 226 Z"></path>
            <path class="env-bow-loop" d="M320 210 C300 186 266 168 250 180 C237 191 241 216 255 229 C272 244 300 229 321 216 Z"></path>
            <path class="env-bow-loop" d="M320 210 C340 186 374 168 390 180 C403 191 399 216 385 229 C368 244 340 229 319 216 Z"></path>
            <path class="env-bow-fold" d="M319 210 C300 203 280 191 263 183 M321 210 C340 203 360 191 377 183"></path>
            <path class="env-bow-shine" d="M270 188 C280 186 293 191 303 199 M370 188 C360 186 347 191 337 199"></path>
            <circle class="env-bow-knot" cx="320" cy="210" r="8"></circle>
          </g>
        </g>
        <text class="env-signature" x="42" y="345" transform="rotate(-4 86 335)">Aime</text>
      </svg>`;
    }

    function makeEnvelope(letter) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'envelope-card';
      btn.dataset.id = letter.id;
      btn.style.setProperty('--env-bow', letter.bowColor);
      btn.setAttribute('aria-label', `${titleOf(letter)}，${letter.to ? 'TO ' + letter.to : '未写收信人'}，${dateLabel(letter.createdAt)}${letter.replies.length ? '，回信 ' + letter.replies.length + ' 封' : ''}，点开信封`);
      btn.innerHTML = envelopeSvg();
      const cap = document.createElement('span');
      cap.className = 'envelope-caption';
      const t = document.createElement('span');
      t.className = 'envelope-title'; t.textContent = titleOf(letter);
      const m = document.createElement('span');
      m.className = 'envelope-date';
      m.textContent = `${letter.to ? 'TO ' + letter.to : '未写收信人'} · ${dateLabel(letter.createdAt)}${letter.replies.length ? ' · 回信 ' + letter.replies.length : ''}`;
      cap.append(t, m);
      btn.append(cap);
      btn.addEventListener('click', () => beginEnvelopeOpen(btn, letter.id));
      return btn;
    }

    function renderList() {
      listEl.textContent = '';
      letters.forEach(letter => listEl.appendChild(makeEnvelope(letter)));
      emptyEl.classList.toggle('is-hidden', letters.length > 0);
    }

    function cancelEnvelopeOpen() {
      clearTimeout(openingTimer);
      openingTimer = 0;
      openingId = '';
      $$('.envelope-card.is-opening', listEl).forEach(btn => btn.classList.remove('is-opening'));
    }

    function beginEnvelopeOpen(button, id) {
      if (openingTimer || readerMask.classList.contains('show')) return;
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        openReader(id, button);
        return;
      }
      openingId = id;
      button.classList.add('is-opening');
      openingTimer = setTimeout(() => {
        openingTimer = 0;
        openingId = '';
        openReader(id, button);
        setTimeout(() => button.classList.remove('is-opening'), 360);
      }, 700);
    }

    function renderReplies(letter) {
      readerReplies.hidden = letter.replies.length === 0;
      readerReplyCount.textContent = letter.replies.length ? String(letter.replies.length) : '';
      readerReplyList.textContent = '';
      letter.replies.forEach((reply, index) => {
        const item = document.createElement('article'); item.className = 'letter-reply'; item.dataset.replyId = reply.id;
        const meta = document.createElement('div'); meta.className = 'letter-reply-meta';
        const who = document.createElement('span'); who.textContent = `回信 ${String(index + 1).padStart(2, '0')} · 来自 ${reply.from || letter.to.trim() || '对方'}`;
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
      readerTitle.textContent = titleOf(letter);
      readerTo.textContent = letter.to.trim() || '未写收信人';
      readerBody.textContent = letter.content;
      readerFrom.textContent = myName();
      readerDate.textContent = dateLabel(letter.createdAt);
      renderReplies(letter);
    }

    function openReader(id, opener = null) {
      const letter = letters.find(l => l.id === id);
      if (!letter) return;
      readingId = id; reader.dataset.letterId = id;
      lastFocus = opener || document.activeElement;
      renderReader(letter);
      reader.scrollTop = 0;
      readerMask.classList.add('show');
      readerMask.setAttribute('aria-hidden', 'false');
      readerClose.focus({ preventScroll: true });
    }

    function closeReader(restoreFocus = true) {
      readerMask.classList.remove('show');
      readerMask.setAttribute('aria-hidden', 'true');
      readingId = null;
      replyMask.classList.remove('show');
      replyMask.setAttribute('aria-hidden', 'true');
      if (restoreFocus && lastFocus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
    }

    window.addEventListener('aime:inbox-reply', e => {
      const d = e.detail || {}; if (d.sourceKind !== 'letter' || d.sourceId !== readingId) return;
      const letter = letters.find(l => l.id === d.sourceId); if (!letter) return;
      letter.replies = Array.isArray(letter.replies) ? letter.replies : [];
      letter.replies.push({ id: 'r_ai_' + Date.now().toString(36), from: d.roleName || '角色', content: d.reply || '', createdAt: Date.now() });
      persist(); renderReplies(letter); renderList();
    });

    function syncColorLabels() {
      bowColorName.textContent = BOW_NAMES[fieldBowColor.value.toLowerCase()] || '自定义';
    }

    function openCompose(existing = null) {
      editingId = existing ? existing.id : null;
      lastFocus = document.activeElement;
      composeHeading.textContent = existing ? '改这封信' : '写一封信';
      fieldTo.value = existing ? existing.to : '';
      fieldTitle.value = existing ? existing.title : '';
      fieldContent.value = existing ? existing.content : '';
      fieldBowColor.value = existing ? existing.bowColor : DEFAULT_BOW;
      syncColorLabels();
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
        prompt += `\n\n【已经收到过的回信】\n${letter.replies.map((r, i) => `（${i + 1}）${r.from ? '来自 ' + r.from + '：' : ''}${r.content}`).join('\n')}\n\n请接着最近一封回信继续写。`;
      }
      return prompt;
    }

    function openReplyPaste() {
      const letter = letters.find(l => l.id === readingId);
      if (!letter) return;
      replyContext.textContent = `把 AI 以「${letter.to.trim() || '收信人'}」身份写的回信贴回这里，会收在这封信的下方。`;
      const lastReply = letter.replies.length ? letter.replies[letter.replies.length - 1] : null;
      replyFrom.value = lastReply && lastReply.from ? lastReply.from : (letter.to.trim() || '');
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

    fieldBowColor.addEventListener('input', syncColorLabels);
    $('#letterBowReset').addEventListener('click', () => { fieldBowColor.value = DEFAULT_BOW; syncColorLabels(); });

    addBtn.addEventListener('click', () => openCompose());
    emptyAddBtn.addEventListener('click', () => openCompose());
    composeClose.addEventListener('click', () => closeCompose());
    composeCancel.addEventListener('click', () => closeCompose());
    composeMask.addEventListener('click', (e) => { if (e.target === composeMask) closeCompose(); });
    readerClose.addEventListener('click', () => closeReader());
    readerMask.addEventListener('click', (e) => { if (e.target === readerMask) closeReader(); });
    readerDelete.addEventListener('click', () => {
      const letter = letters.find(l => l.id === readingId);
      if (!letter) return;
      if (!window.confirm(`删除信「${titleOf(letter)}」和它的全部回信？`)) return;
      letters = letters.filter(l => l.id !== letter.id);
      persist();
      closeReader(false);
      renderList();
      showToast('信已删除');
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
      const from = replyFrom.value.trim() || letter.to.trim() || '对方';
      letter.replies.push({ id: newId('r'), from, content, createdAt: Date.now() });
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
      const data = { title: fieldTitle.value.trim(), to: fieldTo.value.trim(), content, bowColor: fieldBowColor.value };
      if (editedId) {
        const letter = letters.find(l => l.id === editedId);
        if (letter) Object.assign(letter, data);
      } else {
        letters.unshift({
          id: newId('l'),
          ...data,
          createdAt: Date.now(),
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
      cancelEnvelopeOpen();
      closeReplyPaste(false);
      closeCompose(false);
      closeReader(false);
      letters = loadLetters();
      renderList();
      view.scrollTop = 0;
    };
    api.leave = () => {
      active = false; api.active = false;
      cancelEnvelopeOpen();
      closeReplyPaste(false);
      closeCompose(false);
      closeReader(false);
    };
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
    const composeTitle = $('#momentComposeTitle');
    const authorSelect = $('#momentAuthorSelect');
    const authorAi = $('#momentAuthorAi');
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
    let replyingToComment = null;
    let userCommenting = false;
    let selectedCharId = '';
    let postingAsRoleId = '';
    let newRoleAvatarData = '';
    window.addEventListener('aime:inbox-reply', e => { const d = e.detail || {}; if (active && d.sourceKind === 'moments') renderFeed(); });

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
        byMe: c.byMe === true,
        replyToId: typeof c.replyToId === 'string' ? c.replyToId : '',
        replyToName: typeof c.replyToName === 'string' ? c.replyToName : '',
        storyId: typeof c.storyId === 'string' ? c.storyId : '',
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
        charId: typeof p.charId === 'string' ? p.charId : '',
        charName: typeof p.charName === 'string' ? p.charName : '',
        charAvatar: typeof p.charAvatar === 'string' ? p.charAvatar : '',
        createdAt: Number(p.createdAt) || Date.now(),
        comments: cm,
      };
    }

    function loadState() {
      const fallback = { profile: { name: '我', avatar: '', cover: '' }, posts: [] };
      try {
        const raw = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
        if (!raw || typeof raw !== 'object') return fallback;
        const p = raw.profile && typeof raw.profile === 'object' ? raw.profile : {};
        return {
          profile: {
            name: typeof p.name === 'string' ? p.name : '我',
            avatar: typeof p.avatar === 'string' && !/(?:^|\/)(?:images\/)?me-avatar\.jpg(?:[?#].*)?$/i.test(p.avatar) ? p.avatar : '',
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

      const isCharPost = !!post.charId;
      const authorName = isCharPost ? (post.charName || '角色') : (state.profile.name.trim() || '我');
      const authorAvatar = isCharPost ? (post.charAvatar || '') : state.profile.avatar;
      const head = document.createElement('div'); head.className = 'moment-head';
      const av = document.createElement('div'); av.className = 'moment-avatar';
      setAvatar(av, authorAvatar, authorName, isCharPost ? post.charId : 'profile');
      const meta = document.createElement('div'); meta.className = 'moment-meta';
      const nm = document.createElement('div'); nm.className = 'moment-name'; nm.textContent = authorName;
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
      const taBtn = document.createElement('button'); taBtn.type = 'button'; taBtn.className = 'moment-action'; taBtn.textContent = '转发';
      taBtn.addEventListener('click', () => { if (window.AIMEInbox) window.AIMEInbox.openComposer('moments', post.text.trim() || '（一条带图片的朋友圈）', { sourceKind: 'moments', sourceId: post.id, copy: buildPrompt(post) }); });
      const commentBtn = document.createElement('button'); commentBtn.type = 'button'; commentBtn.className = 'moment-action'; commentBtn.textContent = '评论';
      commentBtn.addEventListener('click', () => openComment(post.id, null, true));
      const shareBtn = document.createElement('button'); shareBtn.type = 'button'; shareBtn.className = 'moment-action'; shareBtn.textContent = '转发给剧情';
      shareBtn.addEventListener('click', () => sharePost(post, shareBtn));
      const replyBtn = document.createElement('button'); replyBtn.type = 'button'; replyBtn.className = 'moment-action'; replyBtn.textContent = '贴回评论';
      replyBtn.addEventListener('click', () => openComment(post.id));
      actions.append(...(isCharPost ? [] : [taBtn]), commentBtn); article.append(actions);

      if (post.comments.length) {
        const comments = document.createElement('div'); comments.className = 'moment-comments';
        post.comments.forEach(c => {
          const live = characters.find(ch => ch.id === c.charId);
          const cname = c.byMe ? (state.profile.name.trim() || '我') : ((live ? live.name : c.name) || '角色');
          const cavatar = c.byMe ? state.profile.avatar : (live ? live.avatar : c.avatar);
          const row = document.createElement('div'); row.className = 'moment-comment' + (c.replyToName ? ' is-reply' : '') + (c.byMe ? ' is-me' : '');
          const avEl = document.createElement('span'); avEl.className = 'moment-comment-avatar';
          setAvatar(avEl, cavatar, cname, c.byMe ? 'me' : (c.charId || cname));
          const main = document.createElement('div'); main.className = 'moment-comment-main';
          const nameEl = document.createElement('div'); nameEl.className = 'moment-comment-name';
          nameEl.textContent = c.replyToName ? (cname + ' 回复 ' + c.replyToName) : cname;
          const textEl = document.createElement('p'); textEl.className = 'moment-comment-text'; textEl.textContent = c.text;
          const rowTail = document.createElement('div'); rowTail.className = 'moment-comment-row';
          const body = document.createElement('div'); body.className = 'moment-comment-body'; body.append(textEl);
          const replyBtn = document.createElement('button'); replyBtn.type = 'button'; replyBtn.className = 'moment-reply-btn'; replyBtn.textContent = '回复';
          replyBtn.addEventListener('click', () => openComment(post.id, c));
          main.append(nameEl, textEl);
          if (!c.byMe) rowTail.append(body, replyBtn); else rowTail.append(body);
          main.append(rowTail); row.append(avEl, main); comments.append(row);
        });
        article.append(comments);
      }
      const inboxReplies = window.AIMEInbox ? window.AIMEInbox.listRecent(200).filter(i => i.sourceKind === 'moments' && i.sourceId === post.id).flatMap(i => (i.replies || []).map(r => ({ ...r, charId: i.roleId || '', storyId: i.storyId || '', roleName: r.roleName || i.roleName || '' }))) : [];
      if (inboxReplies.length) {
        const comments = document.createElement('div'); comments.className = 'moment-comments moment-inbox-comments';
        inboxReplies.forEach(reply => {
          const row = document.createElement('div'); row.className = 'moment-comment moment-inbox-reply';
          const name = document.createElement('strong'); name.textContent = (reply.roleName || '角色') + '：';
          const text = document.createElement('span'); text.textContent = reply.text || '';
          const rb = document.createElement('button'); rb.type = 'button'; rb.className = 'moment-reply-btn'; rb.textContent = '回复';
          rb.addEventListener('click', () => openComment(post.id, { id: reply.id || ('ib_r_' + Date.now()), name: reply.roleName || '角色', charId: reply.charId || '', storyId: reply.storyId || '', text: reply.text || '' }));
          row.append(name, text, rb); comments.append(row);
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
    avatarClear.addEventListener('click', () => { if (profileDraft) { profileDraft.avatar = ''; renderProfileDraft(); } });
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

    function openPostComposer(roleId) {
      if (typeof roleId !== 'string') roleId = '';
      characters = loadCharacters();
      authorSelect.textContent = '';
      const meOption = document.createElement('option'); meOption.value = ''; meOption.textContent = state.profile.name.trim() || '我'; authorSelect.append(meOption);
      characters.forEach(role => { const option = document.createElement('option'); option.value = role.id; option.textContent = role.name; authorSelect.append(option); });
      postingAsRoleId = characters.some(role => role.id === roleId) ? roleId : '';
      authorSelect.value = postingAsRoleId;
      syncPostAuthorUI();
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

    function syncPostAuthorUI() {
      const role = characters.find(c => c.id === postingAsRoleId);
      composeTitle.textContent = role ? ('以 ' + role.name + ' 的身份发朋友圈') : '发朋友圈';
      authorAi.hidden = !role;
      postText.placeholder = role ? ('写下 ' + role.name + ' 这一刻想发的话……') : '写下这一刻想说的话……';
    }
    authorSelect.addEventListener('change', () => { postingAsRoleId = authorSelect.value; syncPostAuthorUI(); });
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
      const role = characters.find(c => c.id === postingAsRoleId);
      const post = { id: newId('post'), text, images: draftImages.slice(), createdAt: Date.now(), comments: [], ...(role ? { charId: role.id, charName: role.name, charAvatar: role.avatar || '' } : {}) };
      state.posts.unshift(post);
      if (!persistState()) {
        state.posts.shift();
        showToast('本地空间不足，这条朋友圈没存下。少放几张图再试');
        return;
      }
      closePostComposer();
      renderFeed();
      showToast(role ? ('已用 ' + role.name + ' 的身份发朋友圈') : '已发到我的朋友圈');
      const first = feedEl.firstElementChild;
      if (first) first.scrollIntoView({ block: 'center', behavior: 'smooth' });
      if (role) recordRolePostMemory(role, post).catch(err => console.error('AIME role moment memory write failed', err));
    });
    async function recordRolePostMemory(role, post) {
      if (!role || !window.AIMEInbox || !window.AIMEInbox.appendLineMemory) return;
      try {
        const stories = await new Promise(resolve => { const req = indexedDB.open('aime-story'); req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains('stories')) req.result.createObjectStore('stories', { keyPath: 'id' }); }; req.onsuccess = () => { const db = req.result; if (!db.objectStoreNames.contains('stories')) { db.close(); resolve([]); return; } const tx = db.transaction('stories', 'readonly'); const q = tx.objectStore('stories').getAll(); tx.oncomplete = () => { db.close(); resolve(q.result || []); }; tx.onerror = () => { db.close(); resolve([]); }; }; req.onerror = () => resolve([]); });
        const line = stories.filter(st => st && st.roleId === role.id).sort((a,b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0))[0]; if (!line) return;
        await window.AIMEInbox.appendLineMemory(line.id, '【朋友圈】' + role.name + '发了：「' + String(post.text || '（图片动态）').replace(/\s+/g, ' ').trim().slice(0, 420) + '」', { category: 'event' });
      } catch (err) { console.error('AIME role moment memory write failed', err); }
    }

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

    function openComment(postId, replyTo = null, asUser = false) {
      const post = state.posts.find(p => p.id === postId);
      if (!post) return;
      commentingPostId = postId; replyingToComment = replyTo || null; userCommenting = asUser === true;
      const roleField = commentMask.querySelector('.moment-role-field'); if (roleField) roleField.hidden = !!replyTo || userCommenting;
      const titleEl = document.getElementById('momentCommentTitle'); if (titleEl) titleEl.textContent = replyTo ? '回复 ' + replyTo.name : (userCommenting ? '写评论' : '贴回 TA 的评论');
      const saveBtn = document.getElementById('momentCommentSave'); if (saveBtn) saveBtn.textContent = replyTo ? '发送回复' : (userCommenting ? '发送评论' : '收下评论');
      characters = loadCharacters();
      let last = '';
      try { last = localStorage.getItem(LAST_CHAR_KEY) || ''; } catch (_) {}
      if (characters.some(c => c.id === last)) selectedCharId = last;
      else selectedCharId = characters[0] ? characters[0].id : '';
      const excerpt = post.text.trim().replace(/\s+/g, ' ').slice(0, 68);
      commentRef.textContent = replyTo ? ('回复 ' + replyTo.name + '：' + String(replyTo.text || '').slice(0, 70)) : (userCommenting ? ('评论：' + (post.text.trim().replace(/\s+/g, ' ').slice(0, 70) || '（带图朋友圈）')) : (excerpt || '（这是一条图片朋友圈）'));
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
      commentingPostId = null; replyingToComment = null; userCommenting = false;
      const roleField = commentMask.querySelector('.moment-role-field'); if (roleField) roleField.hidden = false;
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
      const text = commentText.value.trim();
      if (!text) { showToast(replyingToComment ? '写点回复内容' : '把 AI 给你的评论粘贴进来'); commentText.focus(); return; }
      const post = state.posts.find(p => p.id === commentingPostId);
      if (!post) { showToast('找不到这条朋友圈'); return; }
      if (replyingToComment || userCommenting) {
        const target = replyingToComment;
        const comment = { id: newId('cm'), charId: '', name: state.profile.name.trim() || '我', avatar: state.profile.avatar || '', text, createdAt: Date.now(), byMe: true, ...(target ? { replyToId: target.id, replyToName: target.name || '角色' } : {}) };
        post.comments.push(comment);
        if (!persistState()) { post.comments.pop(); showToast('本地空间不足，回复没存下'); return; }
        closeComment(); renderFeed();
        if (target || post.charId) generateMomentFollowUp(post, comment, target).catch(err => console.error('AIME moment follow-up failed', err));
        return;
      }
      const role = characters.find(c => c.id === selectedCharId);
      if (!role) { showToast('先选一个角色，或者新建一个角色'); return; }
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
    async function generateMomentFollowUp(post, userComment, target) {
      if (!window.AIMEAI || !window.AIMEAI.isConfigured()) return;
      const targetRoleId = (target && target.charId) || post.charId || '';
      const raw = (() => { try { const arr = JSON.parse(localStorage.getItem('aime.characters.v1') || '[]'); return Array.isArray(arr) ? arr.find(r => r && r.id === targetRoleId) : null; } catch (_) { return null; } })();
      const role = characters.find(c => c.id === targetRoleId) || (raw ? { id: raw.id, name: raw.name, avatar: raw.avatar || '' } : null);
      if (!role) return;
      const selectedStoryId = (target && target.storyId) || '';
      let memory = ''; let memoryStoryId = '';
      try {
        const stories = await new Promise(resolve => { const req = indexedDB.open('aime-story'); req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains('stories')) req.result.createObjectStore('stories', { keyPath: 'id' }); }; req.onsuccess = () => { const db = req.result; if (!db.objectStoreNames.contains('stories')) { db.close(); resolve([]); return; } const tx = db.transaction('stories', 'readonly'); const q = tx.objectStore('stories').getAll(); tx.oncomplete = () => { db.close(); resolve(q.result || []); }; tx.onerror = () => { db.close(); resolve([]); }; }; req.onerror = () => resolve([]); });
        const own = stories.filter(st => st && st.roleId === role.id); const line = own.find(st => st.id === selectedStoryId) || own.sort((a,b) => (Number(b.updatedAt)||0) - (Number(a.updatedAt)||0))[0];
        if (line) { memoryStoryId = line.id; const m = line.memory || {}; if (line.title) memory += '\n当前线路：' + line.title; if (m.summary) memory += '\n前情摘要：' + m.summary; if (Array.isArray(m.items) && m.items.length) memory += '\n长期记忆：' + m.items.slice(-12).map(i => i.text).join('；'); const recent = (line.messages || []).slice(-3).map(m => (m.role === 'assistant' ? role.name : '用户') + '：' + m.text).join('\n'); if (recent) memory += '\n最近剧情：\n' + recent.slice(0, 1200); }
      } catch (_) {}
      const thread = post.comments.slice(-10).map(c => (c.byMe ? (state.profile.name.trim() || '我') : c.name || '角色') + (c.replyToName ? ' 回复 ' + c.replyToName : '') + '：' + c.text).join('\n');
      const system = '你是「' + role.name + '」。你正在朋友圈评论区回复用户。请严格按照角色身份、性格、原设定和这条线路的实时记忆说话。只看你能知道的信息，不写旁白、动作、括号或场景描写。回复要短，一到两句，直接写评论正文。\n' + [raw && raw.identity ? '身份：' + raw.identity : '', raw && raw.personality ? '性格：' + raw.personality : '', raw && raw.original ? '原设定：' + String(raw.original).slice(0, 1800) : ''].filter(Boolean).join('\n') + memory + '\n\n【朋友圈正文】\n' + (post.text.trim() || '（只有图片，没有配文字）') + '\n\n【评论区】\n' + thread;
      const reply = (await window.AIMEAI.requestReply({ messages: [{ role: 'system', content: system }, { role: 'user', content: '请回复我。' }], scene: 'moments', temperature: 0.84, maxTokens: 300 })).trim();
      if (!reply) return;
      const latest = state.posts.find(p => p.id === post.id); if (!latest || !latest.comments.some(c => c.id === userComment.id)) return;
      latest.comments.push({ id: newId('cm'), charId: role.id, name: role.name, avatar: role.avatar || '', text: reply, createdAt: Date.now(), replyToId: userComment.id, replyToName: state.profile.name.trim() || '我', storyId: selectedStoryId });
      persistState(); if (active) renderFeed();
      if (memoryStoryId && window.AIMEInbox && window.AIMEInbox.appendLineMemory) { const clip = s => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 180); window.AIMEInbox.appendLineMemory(memoryStoryId, '【朋友圈评论】在朋友圈「' + clip(post.text || '（图片动态）') + '」下，' + (userComment.name || '用户') + '说：「' + clip(userComment.text) + '」；' + role.name + '回复：「' + clip(reply) + '」', { category: 'event' }).catch(err => console.error('AIME moment memory write failed', err)); }
    }

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !active) return;
      if (profileMask.classList.contains('show')) closeProfileEditor();
      else if (composeMask.classList.contains('show')) closePostComposer();
      else if (commentMask.classList.contains('show')) closeComment();
    });
    let authorAiBusy = false;
    async function generateCharacterPostDraft() {
      const role = characters.find(c => c.id === postingAsRoleId); if (!role) { showToast('先选择一个角色'); return; }
      if (authorAiBusy) return;
      if (!window.AIMEAI || !window.AIMEAI.isConfigured()) { showToast('先到 设置 → AI 配好模型'); return; }
      let rawRole = null; try { rawRole = JSON.parse(localStorage.getItem(CHAR_KEY) || '[]').find(r => r.id === role.id); } catch (_) {}
      let memory = '';
      try { const stories = await new Promise(resolve => { const req = indexedDB.open('aime-story'); req.onsuccess = () => { const db = req.result; if (!db.objectStoreNames.contains('stories')) { db.close(); resolve([]); return; } const tx = db.transaction('stories', 'readonly'); const q = tx.objectStore('stories').getAll(); tx.oncomplete = () => { db.close(); resolve(q.result || []); }; tx.onerror = () => { db.close(); resolve([]); }; }; req.onerror = () => resolve([]); }); const line = stories.filter(st => st.roleId === role.id).sort((a,b)=>(Number(b.updatedAt)||0)-(Number(a.updatedAt)||0))[0]; if (line && line.memory) { if (line.memory.summary) memory += '\n前情摘要：' + line.memory.summary; if (Array.isArray(line.memory.items)) memory += '\n长期记忆：' + line.memory.items.slice(-8).map(i => i.text).join('；'); } } catch (_) {}
      authorAiBusy = true; authorAi.disabled = true; showToast(role.name + ' 正在写朋友圈草稿…');
      try {
        const system = '你是「' + role.name + '」。请以角色本人身份，写一条发在自己朋友圈里的短动态。像微信朋友圈一样自然、简短、有生活感，40到100字；可以是心情、刚发生的事或一句想说的话。不要旁白，不要动作括号，不要写标题或解释。\n' + [rawRole && rawRole.identity ? '身份：' + rawRole.identity : '', rawRole && rawRole.personality ? '性格：' + rawRole.personality : '', rawRole && rawRole.original ? '原设定：' + String(rawRole.original).slice(0,1800) : ''].filter(Boolean).join('\n') + memory;
        const text = (await window.AIMEAI.requestReply({ messages: [{role:'system',content:system},{role:'user',content:'请写一条你的朋友圈。'}], scene:'moments', temperature:0.9, maxTokens:320 })).trim();
        if (text) { postText.value = text; postText.dispatchEvent(new Event('input', { bubbles: true })); showToast('已写一版，可以修改后发布'); postText.focus(); }
      } catch (err) { console.error('AIME character moment draft failed', err); showToast(window.AIMEAI ? window.AIMEAI.describeError(err) : '角色朋友圈草稿生成失败'); }
      finally { authorAiBusy = false; authorAi.disabled = false; }
    }
    authorAi.addEventListener('click', generateCharacterPostDraft);
    const rolePostBtn = $('#momentsRolePostBtn'); if (rolePostBtn) rolePostBtn.addEventListener('click', () => {
      if (!characters.length) { showToast('还没有角色，先去角色库新建一个'); return; }
      let last = ''; try { last = localStorage.getItem(LAST_CHAR_KEY) || ''; } catch (_) {}
      openPostComposer(characters.some(c => c.id === last) ? last : characters[0].id);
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

    let speechTimer = null, lastSpeechIndex = -1, panelOpenedAt = 0;
    function zayniyPhrases() {
      const list = window.AIMEAppearance && typeof window.AIMEAppearance.zayniyPhrases === 'function'
        ? window.AIMEAppearance.zayniyPhrases()
        : null;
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
        <div class="notice-item"><strong>关于 AIME</strong>记录爱，所有爱都值得被记录。</div>
        <div class="notice-item"><strong>原创声明</strong>站内角色设定与创作内容主要为 Zayniy 原创或整理，另有注明的以原标注为准。本站不以盈利为目的，也请勿将本站及站内内容用于任何盈利项目。欢迎收藏、分享原站链接；未经授权，请勿搬运、二改、盗用或冒用，转载请注明来源和作者。</div>
        <div class="notice-item"><strong>转载与授权</strong>如需转载、二创或合作，请先通过抖音或小红书联系 Zayniy 取得授权。请不要把站内作品称为自己的原创。</div>
        <div class="zayniy-socials" aria-label="Zayniy 的社交账号">
          <span class="zayniy-social-title">关注 Zayniy</span>
          <a class="zayniy-social-link" href="https://www.douyin.com/search/Zayniy.yykxy" target="_blank" rel="noopener noreferrer"><span>抖音</span><strong>Zayniy.yykxy</strong></a>
          <a class="zayniy-social-link" href="https://www.xiaohongshu.com/search_result?keyword=Zayniy_yykxy" target="_blank" rel="noopener noreferrer"><span>小红书</span><strong>Zayniy_yykxy</strong></a>
        </div>`,
      privacy: `
        <div class="notice-item"><strong>记录只存在你的浏览器里</strong>本站不需要注册或登录。你在站内填写的角色设定、故事、聊天、手账、照片、主题和偏好设置，都只保存在当前设备的浏览器中，不会上传到本站服务器，也不会展示给其他访客。</div>
        <div class="notice-item"><strong>关于 AI 对话</strong>如果你在设置里填写自己的 API 地址和 Key，聊天内容会从你的浏览器直接发送到你选择的服务商；本站不中转，也不会替你保存。API Key 只保存在当前浏览器。</div>
        <div class="notice-item"><strong>数据清理与备份</strong>清理浏览器数据、换设备或换浏览器，都可能导致记录丢失。建议在「设置 → 备份」里导出备份。「清空所有数据」会删除这台设备上的全部 AIME 数据，且无法恢复。</div>`,
    };

    function openPanel(key) {
      panelTitle.textContent = key === 'notice' ? '公告' : '隐私';
      panelBody.innerHTML = notices[key] || '';
      panelOpenedAt = performance.now();
      panelMask.classList.add('show');
      panelMask.setAttribute('aria-hidden', 'false');
      panelClose.focus({ preventScroll: true });
    }
    function closePanel() {
      panelMask.classList.remove('show');
      panelMask.setAttribute('aria-hidden', 'true');
    }
    function activateZayniyKey(key) {
      guardPointerNavigation();
      if (key === 'settings') navigate('zayniy/settings');
      else if (notices[key]) openPanel(key);
    }
    panelClose.addEventListener('click', closePanel);
    panelMask.addEventListener('click', (e) => { if (e.target === panelMask && performance.now() - panelOpenedAt > 450) closePanel(); });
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
        if (e && e.type === 'pointerup' && !moved) {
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
      key: 'linchi', name: '林栖迟', tag: '蓄仇藏情兄长——林家大养子',
      orig: '最爱护你的养兄，私底下既爱恋你，又与你有着血海深仇，他陷于道德和情意里无法两全。',
      ifLine: '敬请期待♡',
    },
    {
      key: 'linxu', name: '林休诩', tag: '疏离病娇二哥——林家二养子',
      orig: '表面对你疏离，实则私下念着你名字的养哥，他因为亲生父亲的阴影从而不敢真正步入爱情。',
      ifLine: '敬请期待♡',
    },
    {
      key: 'linmu', name: '林沐屿', tag: '年下白切黑养弟——林家三养子',
      orig: '他是你强烈要求领养的小孩，你将他从孤儿院带入林家，也成了他生命的全部。后面你成为林氏娱乐副总裁，他便也当了艺人，成为了顶流男演员。',
      ifLine: '敬请期待♡',
    },
    {
      key: 'felix', name: 'Felix', tag: '',
      orig: '傲娇小猫咪塑AI，专属于你的AI恋人。',
      ifLine: '敬请期待♡',
    },
    {
      key: 'jiang', name: '江屿舟', tag: '久别重逢的初恋上司——江屿舟',
      orig: '你高中时期的同桌，后面因为父母被迫与你不辞而别，十几年后，你成为了他公司的下属……',
      ifLine: '敬请期待♡',
    },
    {
      key: 'qi', name: '祁怜雨', tag: '错爱悲情作家——祁怜雨',
      orig: '山中坠落被你救下的作家，山中里的三个月，你们心系于彼此。可是后面他恢复了记忆，他是著名悲情作家“泣怜”，是承诺了别人一辈子的未婚夫。\n“我和你的爱，只是错误”',
      ifLine: '敬请期待♡',
    },
  ];

  const detailView = $('#view-zayniy-detail');
  const charName = $('#charName');
  const settingTag = $('#settingTag');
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
      const name = document.createElement('span');
      name.className = 'role-card-name'; name.textContent = role.name;
      card.append(name);
      card.addEventListener('click', () => navigate('zayniy/settings/' + role.key));
      grid.appendChild(card);
    });
  }

  function renderZayniyDetail(role) {
    charName.textContent = role.name;
    settingTag.textContent = role.tag || '';
    settingTag.hidden = !role.tag;
    settingOrig.textContent = role.orig;
    settingIf.textContent = role.ifLine;
    const scroller = $('.scroll-page', detailView);
    if (scroller) detailView.scrollTop = 0;
  }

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
    if (initialRoute === 'home' && (location.hash || location.search)) {
      const previous = history.state && typeof history.state === 'object' ? history.state : {};
      history.replaceState({ ...previous, aime: true, aimeRoute: 'home' }, '', routeUrl('home'));
    }
  }
})();
