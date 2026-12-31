/* AIME · 彩蛋：冬日初雪（真实头像框 / 聊天雪云气泡 / 07 镜面碎钻飘雪） */
(() => {
  'use strict';

  const KEY = 'aime.eggs.winter.v1';
  const DEFAULTS = { snow: false, frame: false, bubble: false };
  const root = document.documentElement;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  function readState() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || 'null') || {};
      return { snow: raw.snow === true, frame: raw.frame === true, bubble: raw.bubble === true };
    } catch (_) { return { ...DEFAULTS }; }
  }
  let state = readState();
  function saveState() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (_) {} }

  /* ───────────────────────── snow-cloud frame art ───────────────────────── */
  const starPath = r => { const k = r * .22; return `M0 ${-r} Q ${k} ${-k} ${r} 0 Q ${k} ${k} 0 ${r} Q ${-k} ${k} ${-r} 0 Q ${-k} ${-k} 0 ${-r}Z`; };
  const star = (x, y, r, cls = 'sc-star sc-star-shape', style = '', opacity = 1) => `<path class="${cls}" d="${starPath(r)}" transform="translate(${x} ${y})" fill="#fff"${opacity === 1 ? '' : ` opacity="${opacity}"`}${style ? ` style="${style}"` : ''}/>`;
  const HEART = 'M0 -4 C-2 -11 -12 -8 -11 -1 C-10 5 -2 9 0 12 C2 9 10 5 11 -1 C12 -8 2 -11 0 -4Z';
  function seeded(seed) { let a = seed >>> 0; return () => { a += 0x6D2B79F5; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  function snowField() {
    const rand = seeded(20270103);
    const allowed = (x, y) => {
      const cx = (x - 321) / 88, cy = (y - 112) / 58;
      if (cx * cx + cy * cy < 1.12) return false;
      if (x < 202 && y > 278) return false;
      if (x < 338 && y > 390) return false;
      return true;
    };
    const candidates = [];
    for (let i = 0; i < 3500 && candidates.length < 1600; i++) {
      const a = rand() * Math.PI * 2, rr = 142 + rand() * 31;
      const x = 240 + Math.cos(a) * rr, y = 240 + Math.sin(a) * rr;
      if (allowed(x, y)) candidates.push([x, y]);
    }
    let chosen = [candidates.reduce((best, p) => (p[0] + p[1] < best[0] + best[1] ? p : best), candidates[0])];
    const left = candidates.slice();
    while (chosen.length < 20) {
      let pick = 0, far = -1;
      for (let i = 0; i < left.length; i++) {
        let nearest = Infinity;
        for (const p of chosen) { const d = Math.hypot(left[i][0] - p[0], left[i][1] - p[1]); if (d < nearest) nearest = d; }
        if (nearest > far) { far = nearest; pick = i; }
      }
      chosen.push(left[pick]); left.splice(pick, 1);
    }
    chosen.sort((a, b) => Math.atan2(a[1] - 240, a[0] - 240) - Math.atan2(b[1] - 240, b[0] - 240));
    let inner = '';
    chosen.forEach(([rawX, rawY], i) => {
      const x = +rawX.toFixed(1), y = +rawY.toFixed(1);
      const tier = i % 5, isStar = tier === 2;
      let r, lo;
      if (isStar) { r = 7.0 + rand() * 1.2; lo = .58 + rand() * .15; }
      else if (tier === 0) { r = 9.4 + rand() * 1.6; lo = .78 + rand() * .16; }
      else if (tier === 3) { r = 1.9 + rand() * .65; lo = .5 + rand() * .16; }
      else { r = 4.4 + rand() * 1.15; lo = .58 + rand() * .17; }
      const style = `--sd:${(2.3 + rand() * 3).toFixed(1)}s;--sdelay:-${(rand() * 4).toFixed(1)}s;--lo:${lo.toFixed(2)};--hi:1`;
      const fall = 5.8 + rand() * 4.2;
      const fstyle = `--fx:${((rand() * 2 - 1) * 8).toFixed(1)}px;--fy0:${(-18 - rand() * 24).toFixed(1)}px;--fy1:${(18 + rand() * 26).toFixed(1)}px;--fd:${fall.toFixed(1)}s;--fdelay:-${(rand() * fall).toFixed(1)}s`;
      const item = isStar ? `<path class="sc-snow sc-star-shape" d="${starPath(r)}" transform="rotate(${(i * 19 % 80) - 40})" style="${style}"/>` : `<circle class="sc-snow sc-snowdot" cx="0" cy="0" r="${r.toFixed(1)}" style="${style}"/>`;
      inner += `<g transform="translate(${x} ${y})"><g class="sc-floater" style="${fstyle}">${item}</g></g>`;
    });
    return `<g class="sc-snowfield">${inner}</g>`;
  }
  function cloudShapes() {
    return `<g class="sc-cloud-core" fill="#fff">
      <rect x="-37" y="-14" width="100" height="48" rx="24"/><ellipse cx="-44" cy="10" rx="25" ry="23"/><ellipse cx="-25" cy="-14" rx="29" ry="28"/><ellipse cx="5" cy="-31" rx="29" ry="27"/><ellipse cx="35" cy="-22" rx="28" ry="27"/><ellipse cx="61" cy="1" rx="25" ry="24"/><ellipse cx="38" cy="19" rx="28" ry="20"/><ellipse cx="8" cy="23" rx="37" ry="20"/>
      <circle class="sc-snow sc-snowdot" cx="-51" cy="-22" r="1.6" style="--sd:3.2s;--sdelay:-.4s;--lo:.35;--hi:1"/><circle class="sc-snow sc-snowdot" cx="72" cy="-25" r="1.3" style="--sd:2.7s;--sdelay:-1.1s;--lo:.35;--hi:1"/><circle class="sc-snow sc-snowdot" cx="17" cy="-55" r="1.7" style="--sd:3.6s;--sdelay:-1.9s;--lo:.3;--hi:.95"/>
    </g>`;
  }
  function chain({ x, y, count = 4, gap = 7.4, start = 9, kind = 'heart', scale = 1, dur = 5.2, delay = 0, sway = 3.4, hdelay = 0 }) {
    let dots = '';
    for (let i = 0; i < count; i++) dots += `<circle class="sc-chain-dots" cx="0" cy="${(start + i * gap).toFixed(1)}" r="${(i === 0 ? 2.25 : 1.7 + (i % 2) * .22).toFixed(2)}"/>`;
    const legEnd = start + (count - 1) * gap;
    const tip = kind === 'heart'
      ? `<g transform="translate(0 ${(legEnd + 12).toFixed(1)}) scale(${scale})"><g class="sc-heart" style="--hd:${(dur * .62).toFixed(2)}s;--hdelay:${hdelay}s"><path class="sc-heart-shape" d="${HEART}"/></g></g>`
      : `<g transform="translate(0 ${(legEnd + 10).toFixed(1)}) scale(${scale})"><g class="sc-heart" style="--hd:${(dur * .62).toFixed(2)}s;--hdelay:${hdelay}s">${star(0, 0, 6.2, 'sc-star-shape sc-star')}</g></g>`;
    return `<g transform="translate(${x} ${y})"><g class="sc-swing" style="--sd:${dur}s;--sdelay:${delay}s;--sway-a:${-sway}deg;--sway-b:${sway}deg"><line class="sc-chain-thread" x1="0" y1="${start}" x2="0" y2="${legEnd}"/>${dots}${tip}</g></g>`;
  }
  const TREE = `<g class="sc-tree" style="--td:6.4s;--tdelay:-.7s"><g transform="rotate(-5 139 361)">
    <rect x="132" y="399" width="14" height="27" rx="5" fill="#fff" class="sc-tree-shape"/>
    <path class="sc-tree-shape" d="M139 291 Q144 304 160 328 Q149 334 139 330 Q129 334 118 328 Q134 304 139 291Z"/>
    <path class="sc-tree-shape" d="M139 317 Q147 331 174 362 Q158 369 139 363 Q120 369 104 362 Q131 331 139 317Z"/>
    <path class="sc-tree-shape" d="M139 347 Q150 365 190 401 Q169 410 139 404 Q109 410 88 401 Q128 365 139 347Z"/>
    ${star(139, 283, 5.3, 'sc-star sc-star-shape', '--sd:2.9s;--sdelay:-.5s;--lo:.62', 1)}
  </g></g>`;
  function word() { return `<g class="sc-word" transform="rotate(-5 205 430)"><text x="158" y="437" font-size="32">AIME</text></g>`; }

  function frameOverlay(suffix) {
    return `<svg class="egg-frame-svg" viewBox="0 0 480 480" aria-hidden="true" focusable="false">
      <defs><filter id="eggAura${suffix}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="14"/></filter></defs>
      <ellipse class="sc-cloud-aura" cx="321" cy="112" rx="88" ry="56" fill="#fff" filter="url(#eggAura${suffix})"/>
      ${snowField()}
      ${chain({ x: 281, y: 140, count: 4, gap: 7.4, dur: 4.2, delay: -.5, sway: 5.8, hdelay: -.8, scale: .9 })}
      ${chain({ x: 324, y: 148, count: 3, gap: 6.3, start: 8, kind: 'star', scale: .82, dur: 3.6, delay: -.1, sway: 6.2 })}
      ${chain({ x: 368, y: 143, count: 7, gap: 7.1, start: 8, dur: 4.6, delay: -1.3, sway: 5.4, hdelay: -1.6, scale: 1.03 })}
      <g transform="translate(321 112)"><g class="sc-cloud" style="--cd:5.8s">${cloudShapes()}</g></g>
      ${TREE}${word()}
    </svg>`;
  }
  function toElement(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }

  /* ───────────────────────── More switch (design studio | eggs) ───────────────────────── */
  const MORE_ART = { studio: './assets/more-studio.svg', eggs: './assets/more-eggs.webp' };
  function moreSwitchMarkup() {
    return `<button class="more-tile" type="button" data-more-link="studio" aria-label="设计工坊">
      <span class="more-tile-cover"><img src="${MORE_ART.studio}" alt="" aria-hidden="true"></span>
      <span class="more-tile-copy"><strong>设计工坊</strong><span>改设定 · 改世界与记忆</span></span>
    </button>
    <button class="more-tile" type="button" data-more-link="eggs" aria-label="彩蛋">
      <span class="more-tile-cover"><img src="${MORE_ART.eggs}" alt="" aria-hidden="true"></span>
      <span class="more-tile-copy"><strong>彩蛋</strong><span>收一点冬天</span></span>
    </button>`;
  }
  $$('.more-switch').forEach(el => {
    el.innerHTML = moreSwitchMarkup();
    el.addEventListener('click', e => {
      const btn = e.target.closest('[data-more-link]'); if (!btn) return;
      const route = btn.dataset.moreLink === 'eggs' ? 'eggs' : 'studio';
      if (location.hash !== '#/' + route) location.hash = '#/' + route;
    });
  });
  function syncMoreTiles() {
    $$('.more-tile').forEach(b => b.removeAttribute('aria-current'));
  }

  /* ───────────────────────── Eggs page UI ───────────────────────── */
  const EGG_OPTIONS = [
    { key: 'snow', title: '飘雪', subtitle: '07 镜面碎钻', desc: '只在首页和我的空间飘，叠在你自己的背景上，不替换背景。', icon: 'egg-icon-snow' },
    { key: 'frame', title: '头像框', subtitle: '雪云垂珠', desc: '戴在“我的空间 / 朋友圈”里你的头像上。', icon: 'egg-icon-frame' },
    { key: 'bubble', title: '聊天气泡', subtitle: '雪云气泡', desc: '你和角色在聊天里都用同一款；剧情正文不使用。', icon: 'egg-icon-bubble' }
  ];
  function renderEggUI() {
    const box = $('#eggWinterOptions');
    if (box) box.innerHTML = EGG_OPTIONS.map(o => `<div class="egg-option" data-egg-option="${o.key}">
      <span class="egg-option-icon ${o.icon}" aria-hidden="true"></span>
      <span class="egg-option-copy"><strong>${o.title}<em>${o.subtitle}</em></strong><span>${o.desc}</span></span>
      <button class="egg-switch" type="button" role="switch" aria-checked="false" aria-label="${o.title}"><span></span></button>
    </div>`).join('');
    if (box) box.addEventListener('click', e => {
      const btn = e.target.closest('.egg-switch'); if (!btn) return;
      const row = btn.closest('[data-egg-option]'); if (!row) return;
      state[row.dataset.eggOption] = !state[row.dataset.eggOption]; saveState(); applyState();
    });
    const preview = $('#eggsPreview');
    if (preview) {
      preview.innerHTML = `<div class="eggs-preview-glow" aria-hidden="true"></div>
        <div class="eggs-preview-avatar egg-frame-host" id="eggPreviewAvatar"><span>你</span>${frameOverlay('preview')}</div>
        <div class="eggs-preview-bubble"><span>今天也下雪了。</span></div>
        <span class="eggs-preview-note">雪云垂珠 · 雪云气泡 · 07 镜面碎钻</span>`;
    }
  }
  function syncEggUI() {
    $$('[data-egg-option]').forEach(row => {
      const on = !!state[row.dataset.eggOption];
      row.classList.toggle('is-on', on);
      const sw = row.querySelector('.egg-switch'); if (sw) sw.setAttribute('aria-checked', String(on));
    });
    const count = ['snow', 'frame', 'bubble'].filter(k => state[k]).length;
    const label = $('#eggWinterState'); if (label) label.textContent = count ? `${count} / 3 已换上` : '还没换上';
    const allOn = $('#eggWinterAll'), allOff = $('#eggWinterClear');
    if (allOn) allOn.disabled = count === 3; if (allOff) allOff.disabled = count === 0;
  }
  function allOn() { state = { snow: true, frame: true, bubble: true }; saveState(); applyState(); }
  function allOff() { state = { snow: false, frame: false, bubble: false }; saveState(); applyState(); }

  /* ───────────────────────── real snow overlay (home + my space) ───────────────────────── */
  const snowCanvas = document.createElement('canvas');
  snowCanvas.id = 'eggSnowCanvas'; snowCanvas.className = 'egg-snow-canvas'; snowCanvas.hidden = true; snowCanvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(snowCanvas);
  const sctx = snowCanvas.getContext('2d');
  let snowW = 0, snowH = 0, snowDpr = 1, flakes = [], snowRaf = 0, snowLast = 0;
  function snowAllowed() { const r = document.body.dataset.route || ''; return state.snow && (r === 'home' || r === 'space'); }
  function resizeSnow() {
    snowDpr = Math.min(2, window.devicePixelRatio || 1); snowW = window.innerWidth; snowH = window.innerHeight;
    snowCanvas.width = Math.round(snowW * snowDpr); snowCanvas.height = Math.round(snowH * snowDpr);
    snowCanvas.style.width = snowW + 'px'; snowCanvas.style.height = snowH + 'px';
    sctx.setTransform(snowDpr, 0, 0, snowDpr, 0, 0);
  }
  function newFlake(initial = false) {
    const u = Math.random();
    let r, kind = 'dot';
    if (u < .1) { kind = 'star'; r = 4.0 + Math.random() * 1.6; }
    else if (u < .24) r = 4.2 + Math.random() * 1.6;
    else if (u < .6) r = 2.2 + Math.random() * 1.3;
    else r = 1.1 + Math.random() * .8;
    return { x: Math.random() * snowW, y: initial ? Math.random() * snowH : -20, r, kind, vy: .35 + Math.random() * .65, vx: (Math.random() - .5) * .14, sway: .3 + Math.random() * .55, phase: Math.random() * 6.28, rot: Math.random() * 6.28, spin: (Math.random() - .5) * .01, alpha: .55 + Math.random() * .35 };
  }
  function seedSnow(initial = true) {
    const count = Math.round(clamp(snowW * snowH / 35000, 16, 34));
    flakes = Array.from({ length: count }, () => newFlake(initial));
  }
  function drawFlake(p) {
    sctx.save(); sctx.globalAlpha = p.alpha * (.76 + .2 * Math.sin(p.phase * 1.35));
    if (p.kind === 'star') {
      sctx.fillStyle = '#dff3ff'; sctx.shadowColor = 'rgba(66,119,157,.88)'; sctx.shadowBlur = 5;
      const R = p.r * 1.9, r = p.r * .36;
      sctx.beginPath();
      for (let i = 0; i < 8; i++) { const a = p.rot + i * Math.PI / 4, rad = i % 2 ? r : R; const x = p.x + Math.sin(a) * rad, y = p.y - Math.cos(a) * rad; if (i) sctx.lineTo(x, y); else sctx.moveTo(x, y); }
      sctx.closePath(); sctx.fill();
    } else {
      // 亮白雪芯 + 冰蓝边缘：在 AIME 白底上清晰可见，又不像泡泡。
      const g = sctx.createRadialGradient(p.x - p.r * .32, p.y - p.r * .32, p.r * .08, p.x, p.y, p.r);
      g.addColorStop(0, '#ffffff'); g.addColorStop(.58, '#eefaff'); g.addColorStop(1, '#afd6ef');
      sctx.fillStyle = g; sctx.shadowColor = 'rgba(74,124,160,.62)'; sctx.shadowBlur = 3;
      sctx.beginPath(); sctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); sctx.fill();
    }
    sctx.restore();
  }
  function snowTick(t) {
    if (!snowAllowed()) { snowRaf = 0; sctx.clearRect(0, 0, snowW, snowH); snowCanvas.hidden = true; return; }
    if (!snowLast) snowLast = t; const dt = Math.min(36, t - snowLast) / 16.67; snowLast = t;
    sctx.clearRect(0, 0, snowW, snowH);
    flakes.forEach(p => {
      p.phase += .012 * dt; p.rot += p.spin * dt; p.x += (p.vx + Math.sin(p.phase) * p.sway) * dt; p.y += p.vy * dt;
      if (p.y > snowH + 18) { Object.assign(p, newFlake(false), { x: Math.random() * snowW, y: -Math.random() * 28 }); }
      if (p.x < -24) p.x = snowW + 24; else if (p.x > snowW + 24) p.x = -24;
      drawFlake(p);
    });
    snowRaf = requestAnimationFrame(snowTick);
  }
  function syncSnow() {
    if (!snowAllowed()) { if (snowRaf) cancelAnimationFrame(snowRaf); snowRaf = 0; sctx.clearRect(0, 0, snowW, snowH); snowCanvas.hidden = true; return; }
    snowCanvas.hidden = false;
    if (!snowW || snowW !== window.innerWidth || snowH !== window.innerHeight) { resizeSnow(); seedSnow(true); }
    if (!flakes.length) seedSnow(true);
    if (!snowRaf) { snowLast = 0; snowRaf = requestAnimationFrame(snowTick); }
  }
  window.addEventListener('resize', () => { if (snowAllowed()) { resizeSnow(); seedSnow(true); } });

  /* ───────────────────────── avatar frame + bubble decor ───────────────────────── */
  const FRAME_TARGETS = '#momentsAvatar, #uvMeAvatar';
  let frameSuffixCounter = 0;
  function ensureFrames() {
    const targets = $$(FRAME_TARGETS);
    if (!state.frame) {
      targets.forEach(el => { el.classList.remove('egg-frame-host'); $$(':scope > .egg-frame-svg', el).forEach(s => s.remove()); });
      return;
    }
    targets.forEach(el => {
      el.classList.add('egg-frame-host');
      if (!$(':scope > .egg-frame-svg', el)) {
        const svg = toElement(frameOverlay('t' + (++frameSuffixCounter)));
        if (svg) el.appendChild(svg);
      }
    });
  }
  let frameQueued = false;
  new MutationObserver(() => {
    if (!state.frame || frameQueued) return;
    frameQueued = true; requestAnimationFrame(() => { frameQueued = false; ensureFrames(); });
  }).observe(document.body, { childList: true, subtree: true });

  const charmSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="56" height="72" viewBox="0 0 56 72"><g fill="#fff"><circle cx="28" cy="4" r="2.6"/><circle cx="28" cy="11" r="2.2"/><circle cx="28" cy="18" r="2"/><circle cx="28" cy="25" r="1.9"/><path d="M28 37 C25 31 15 32 15 41 C15 47 22 52 28 58 C34 52 41 47 41 41 C41 32 31 31 28 37 Z"/></g></svg>`;
  root.style.setProperty('--egg-charm-image', `url("data:image/svg+xml,${encodeURIComponent(charmSvg)}")`);

  function applyState() {
    root.dataset.eggSnow = state.snow ? 'on' : 'off';
    root.dataset.eggFrame = state.frame ? 'on' : 'off';
    root.dataset.eggBubble = state.bubble ? 'on' : 'off';
    ensureFrames(); syncEggUI(); syncMoreTiles(); syncSnow();
  }
  function syncRoute() { syncMoreTiles(); syncSnow(); }
  new MutationObserver(syncRoute).observe(document.body, { attributes: true, attributeFilter: ['data-route'] });

  const allOnBtn = $('#eggWinterAll'), allOffBtn = $('#eggWinterClear');
  if (allOnBtn) allOnBtn.addEventListener('click', allOn);
  if (allOffBtn) allOffBtn.addEventListener('click', allOff);

  window.AIMEEggs = {
    enter() { syncRoute(); },
    leave() { syncRoute(); },
    getState() { return { ...state }; }
  };

  renderEggUI();
  applyState();
})();
