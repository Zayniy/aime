/* AIME · 装饰：冬日初雪（头像框 / 聊天气泡 / 飘雪） */
(() => {
  'use strict';

  const KEY = 'aime.eggs.winter.v1';
  const root = document.documentElement;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const FRAME_SLOTS = [
    { key: 'homeCenter', label: '主界面 · 中间球', selector: '#homeCenterBall' },
    { key: 'homeAround', label: '主界面 · 周围球', selector: '#homeStage .small-node > .ball' },
    { key: 'spaceCenter', label: '我的空间 · 中间球', selector: '#spaceCenterBall' },
    { key: 'spaceAround', label: '我的空间 · 周围球', selector: '#spaceStage .orbit-node > .ball' },
    { key: 'planet', label: '小星球 · 球', selector: '#uvBalls .uv-ball' },
    { key: 'togetherMe', label: '同频 · 我的球', selector: '#uvMeAvatar' },
    { key: 'togetherBuddy', label: '同频 · 同伴的球', selector: '#uvBuddyAvatar' },
    { key: 'chatMe', label: '聊天 · 我的头像', selector: '#view-chat .chat-msg.me .chat-msg-avatar, #chatMeAvatar' },
    { key: 'chatOther', label: '聊天 · 对方头像', selector: '#view-chat .chat-msg.char .chat-msg-avatar, #chatRoomAvatar' },
    { key: 'moments', label: '朋友圈 · 我的头像', selector: '#momentsAvatar' }
  ];
  const FRAME_SLOT_KEYS = FRAME_SLOTS.map(s => s.key);

  function readState() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || 'null') || {};
      const slots = Array.isArray(raw.frameSlots) ? FRAME_SLOT_KEYS.filter(k => raw.frameSlots.includes(k)) : FRAME_SLOT_KEYS.slice();
      return { snow: raw.snow === true, frame: raw.frame === true, bubble: raw.bubble === true, frameSlots: slots };
    } catch (_) { return { snow: false, frame: false, bubble: false, frameSlots: FRAME_SLOT_KEYS.slice() }; }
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

  function frameOverlay(suffix, light = false) {
    return `<svg class="egg-frame-svg${light ? ' egg-frame-svg--light' : ''}" viewBox="0 0 480 480" aria-hidden="true" focusable="false">
      ${light ? '' : `<defs><filter id="eggAura${suffix}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="14"/></filter></defs>
      <ellipse class="sc-cloud-aura" cx="321" cy="112" rx="88" ry="56" fill="#fff" filter="url(#eggAura${suffix})"/>`}
      ${light ? '' : snowField()}
      ${chain({ x: 281, y: 140, count: 4, gap: 7.4, dur: 4.2, delay: -.5, sway: 5.8, hdelay: -.8, scale: .9 })}
      ${chain({ x: 324, y: 148, count: 3, gap: 6.3, start: 8, kind: 'star', scale: .82, dur: 3.6, delay: -.1, sway: 6.2 })}
      ${chain({ x: 368, y: 143, count: 7, gap: 7.1, start: 8, dur: 4.6, delay: -1.3, sway: 5.4, hdelay: -1.6, scale: 1.03 })}
      <g transform="translate(321 112)"><g class="sc-cloud" style="--cd:5.8s">${cloudShapes()}</g></g>
      ${TREE}${word()}
    </svg>`;
  }
  function toElement(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }

  /* ───────────────────────── 小星球 · 冬林前景（按参考图） ───────────────────────── */
  function winterTopMarkup() {
    const chains = [
      chain({ x: 84, y: 78, count: 32, gap: 6.1, start: 8, kind: 'heart', scale: .95, dur: 5.0, delay: -.4, sway: 4.2, hdelay: -.8 }),
      chain({ x: 238, y: 82, count: 8, gap: 6.0, start: 8, kind: 'star', scale: .8, dur: 4.2, delay: -1.1, sway: 5.2 }),
      chain({ x: 386, y: 84, count: 19, gap: 6.1, start: 8, kind: 'heart', scale: .95, dur: 4.8, delay: -1.5, sway: 4.4, hdelay: -1.1 }),
      chain({ x: 574, y: 84, count: 25, gap: 6.1, start: 8, kind: 'heart', scale: .95, dur: 4.6, delay: -.4, sway: 3.8, hdelay: -.8 }),
      chain({ x: 766, y: 80, count: 6, gap: 6.0, start: 8, kind: 'star', scale: .8, dur: 3.8, delay: -.3, sway: 5.5 }),
      chain({ x: 940, y: 82, count: 15, gap: 6.0, start: 8, kind: 'heart', scale: .92, dur: 4.4, delay: -.8, sway: 4.3, hdelay: -.4 }),
      chain({ x: 1090, y: 84, count: 11, gap: 6.0, start: 8, kind: 'star', scale: .82, dur: 4.0, delay: -1.2, sway: 5.1 })
    ].join('');
    return `<svg class="winter-top winter-top-desktop" viewBox="0 0 1200 360" aria-hidden="true" focusable="false">
      <defs><filter id="winterTopSoft" x="-15%" y="-30%" width="130%" height="180%"><feDropShadow dx="0" dy="5" stdDeviation="7" flood-color="#59656a" flood-opacity=".16"/></filter></defs>
      <g class="winter-top-scene" filter="url(#winterTopSoft)" fill="#fff">
        <g class="winter-canopy">
          <rect x="-80" y="-110" width="1360" height="165"/>
          <ellipse cx="64" cy="48" rx="132" ry="76"/><ellipse cx="218" cy="31" rx="114" ry="72"/>
          <ellipse cx="379" cy="47" rx="111" ry="66"/><ellipse cx="533" cy="31" rx="120" ry="74"/>
          <ellipse cx="692" cy="49" rx="125" ry="70"/><ellipse cx="860" cy="29" rx="123" ry="75"/>
          <ellipse cx="1019" cy="48" rx="120" ry="68"/><ellipse cx="1167" cy="31" rx="105" ry="70"/>
        </g>
        <g class="winter-chains">${chains}</g>
      </g>
    </svg>`;
  }
  function winterTopMobileMarkup() {
    const chains = [
      chain({ x: 52, y: 74, count: 40, gap: 6.1, start: 8, kind: 'heart', scale: .95, dur: 5.2, delay: -.4, sway: 4.2, hdelay: -.8 }),
      chain({ x: 126, y: 80, count: 10, gap: 6.0, start: 8, kind: 'star', scale: .8, dur: 4.0, delay: -1.1, sway: 5.2 }),
      chain({ x: 205, y: 82, count: 28, gap: 6.0, start: 8, kind: 'heart', scale: .95, dur: 4.7, delay: -1.5, sway: 4.4, hdelay: -1.1 }),
      chain({ x: 282, y: 80, count: 16, gap: 6.0, start: 8, kind: 'heart', scale: .9, dur: 4.4, delay: -.6, sway: 4.0, hdelay: -.8 }),
      chain({ x: 355, y: 78, count: 7, gap: 6.0, start: 8, kind: 'star', scale: .8, dur: 3.8, delay: -.3, sway: 5.5 }),
      chain({ x: 432, y: 80, count: 34, gap: 6.1, start: 8, kind: 'heart', scale: .95, dur: 4.9, delay: -1.2, sway: 4.2, hdelay: -.7 }),
      chain({ x: 505, y: 82, count: 13, gap: 6.0, start: 8, kind: 'star', scale: .82, dur: 4.2, delay: -.9, sway: 5.1 }),
      chain({ x: 565, y: 78, count: 22, gap: 6.0, start: 8, kind: 'heart', scale: .92, dur: 4.6, delay: -1.3, sway: 4.3, hdelay: -.4 })
    ].join('');
    return `<svg class="winter-top winter-top-mobile" viewBox="0 0 600 360" aria-hidden="true" focusable="false">
      <defs><filter id="winterTopSoftM" x="-15%" y="-30%" width="130%" height="180%"><feDropShadow dx="0" dy="5" stdDeviation="7" flood-color="#59656a" flood-opacity=".16"/></filter></defs>
      <g class="winter-top-scene" filter="url(#winterTopSoftM)" fill="#fff">
        <g class="winter-canopy">
          <g transform="scale(.5 1)">
            <rect x="-80" y="-110" width="1360" height="165"/>
            <ellipse cx="64" cy="48" rx="132" ry="76"/><ellipse cx="218" cy="31" rx="114" ry="72"/>
            <ellipse cx="379" cy="47" rx="111" ry="66"/><ellipse cx="533" cy="31" rx="120" ry="74"/>
            <ellipse cx="692" cy="49" rx="125" ry="70"/><ellipse cx="860" cy="29" rx="123" ry="75"/>
            <ellipse cx="1019" cy="48" rx="120" ry="68"/><ellipse cx="1167" cy="31" rx="105" ry="70"/>
          </g>
        </g>
        <g class="winter-chains">${chains}</g>
      </g>
    </svg>`;
  }
  function winterBottomMarkup() {
    return `<svg class="winter-bottom winter-bottom-desktop" viewBox="0 0 1200 310" aria-hidden="true" focusable="false">
      <defs>
        <filter id="winterBottomSoft" x="-15%" y="-40%" width="130%" height="190%"><feDropShadow dx="0" dy="4" stdDeviation="6" flood-color="#56676c" flood-opacity=".17"/><feDropShadow dx="0" dy="0" stdDeviation="7" flood-color="#fff" flood-opacity=".86"/></filter>
        <symbol id="winterFir" viewBox="0 0 200 260"><g fill="#fff"><rect x="90" y="205" width="20" height="55" rx="7"/><path d="M100 2 L150 82 L124 82 L181 162 L145 162 L200 260 L0 260 L55 162 L19 162 L76 82 L50 82 Z"/></g></symbol>
      </defs>
      <g class="winter-bottom-scene" filter="url(#winterBottomSoft)" fill="#fff">
        <path d="M-80 310 L-80 274 C 30 249 150 267 260 282 C 380 296 470 270 570 268 C 670 266 720 286 810 282 C 900 278 990 250 1090 262 C 1170 270 1230 267 1280 258 L1280 310Z"/>
        <use href="#winterFir" x="-110" y="24" width="220" height="286"/>
        <use href="#winterFir" x="255" y="187" width="92" height="120"/>
        <use href="#winterFir" x="395" y="115" width="148" height="192"/>
        <use href="#winterFir" x="655" y="198" width="84" height="109"/>
        <use href="#winterFir" x="1100" y="45" width="200" height="260"/>
      </g>
      <g class="winter-tree-sparkles">
        ${star(301, 178, 7, 'sc-star sc-star-shape', '--sd:2.8s;--sdelay:-.5s;--lo:.36', 1)}
        ${star(469, 104, 8, 'sc-star sc-star-shape', '--sd:3.3s;--sdelay:-1.1s;--lo:.4', 1)}
        ${star(697, 188, 6, 'sc-star sc-star-shape', '--sd:2.6s;--sdelay:-.8s;--lo:.38', 1)}
        ${star(178, 287, 5.2, 'sc-star sc-star-shape', '--sd:3.0s;--sdelay:-1.4s;--lo:.36', 1)}
        ${star(342, 289, 4.2, 'sc-star sc-star-shape', '--sd:2.4s;--sdelay:-.2s;--lo:.32', 1)}
        ${star(574, 291, 5.6, 'sc-star sc-star-shape', '--sd:3.1s;--sdelay:-1.7s;--lo:.38', 1)}
        ${star(786, 287, 4.6, 'sc-star sc-star-shape', '--sd:2.7s;--sdelay:-.9s;--lo:.35', 1)}
        ${star(999, 282, 5.5, 'sc-star sc-star-shape', '--sd:3.4s;--sdelay:-2.1s;--lo:.38', 1)}
      </g>
    </svg>`;
  }
  function winterBottomMobileMarkup() {
    return `<svg class="winter-bottom winter-bottom-mobile" viewBox="0 0 600 310" aria-hidden="true" focusable="false">
      <defs>
        <filter id="winterBottomSoftM" x="-15%" y="-40%" width="130%" height="190%"><feDropShadow dx="0" dy="4" stdDeviation="6" flood-color="#56676c" flood-opacity=".17"/><feDropShadow dx="0" dy="0" stdDeviation="7" flood-color="#fff" flood-opacity=".86"/></filter>
        <symbol id="winterFirM" viewBox="0 0 200 260"><g fill="#fff"><rect x="90" y="205" width="20" height="55" rx="7"/><path d="M100 2 L150 82 L124 82 L181 162 L145 162 L200 260 L0 260 L55 162 L19 162 L76 82 L50 82 Z"/></g></symbol>
      </defs>
      <g class="winter-bottom-scene" filter="url(#winterBottomSoftM)" fill="#fff">
        <path d="M-50 310 L-50 274 C 20 249 90 267 135 282 C 190 296 235 270 285 268 C 335 266 360 286 405 282 C 450 278 495 250 545 262 C 585 270 615 267 640 258 L640 310Z"/>
        <use href="#winterFirM" x="-108" y="24" width="220" height="286"/>
        <use href="#winterFirM" x="120" y="200" width="84" height="109"/>
        <use href="#winterFirM" x="205" y="138" width="132" height="172"/>
        <use href="#winterFirM" x="326" y="201" width="84" height="109"/>
        <use href="#winterFirM" x="500" y="50" width="200" height="260"/>
      </g>
      <g class="winter-tree-sparkles">
        ${star(162, 192, 7, 'sc-star sc-star-shape', '--sd:2.8s;--sdelay:-.5s;--lo:.36', 1)}
        ${star(271, 128, 8, 'sc-star sc-star-shape', '--sd:3.3s;--sdelay:-1.1s;--lo:.4', 1)}
        ${star(368, 193, 6, 'sc-star sc-star-shape', '--sd:2.6s;--sdelay:-.8s;--lo:.38', 1)}
        ${star(90, 287, 5.2, 'sc-star sc-star-shape', '--sd:3.0s;--sdelay:-1.4s;--lo:.36', 1)}
        ${star(180, 294, 4.2, 'sc-star sc-star-shape', '--sd:2.4s;--sdelay:-.2s;--lo:.32', 1)}
        ${star(330, 293, 5.6, 'sc-star sc-star-shape', '--sd:3.1s;--sdelay:-1.7s;--lo:.38', 1)}
        ${star(440, 290, 4.6, 'sc-star sc-star-shape', '--sd:2.7s;--sdelay:-.9s;--lo:.35', 1)}
        ${star(530, 286, 5.5, 'sc-star sc-star-shape', '--sd:3.4s;--sdelay:-2.1s;--lo:.38', 1)}
      </g>
    </svg>`;
  }
  function seasonLayerMarkup() {
    const snow = [
      [3, 11, 16, -2, -14], [10, 6, 22, -9, 6], [17, 15, 18, -6, 11], [24, 8, 25, -17, -8],
      [32, 5, 19, -3, 9], [40, 16, 21, -12, -10], [49, 9, 17, -8, 15], [57, 12, 24, -19, -6],
      [64, 6, 20, -4, 8], [72, 14, 18, -14, -12], [80, 7, 22, -10, 7], [86, 10, 16, -5, 13],
      [93, 5, 23, -16, -6], [7, 4, 18, -13, 10], [33, 3, 22, -21, -9], [60, 4, 20, -7, 12],
      [79, 4, 19, -18, -7], [96, 7, 21, -11, 4]
    ];
    return `<div class="winter-foreground" aria-hidden="true">
      ${winterTopMarkup()}
      ${winterTopMobileMarkup()}
      <div class="winter-snow">${snow.map(([x, size, dur, delay, drift]) => `<i style="--x:${x}%;--s:${size}px;--d:${dur}s;--delay:${delay}s;--drift:${drift}px"></i>`).join('')}</div>
      ${winterBottomMarkup()}
      ${winterBottomMobileMarkup()}
    </div>`;
  }
  function initSeasonScenes() {
    const space = $('#view-universe .uv-page-space'), bg = $('#uvSpaceBg');
    if (space && bg && !space.querySelector(':scope > .winter-foreground')) bg.insertAdjacentElement('afterend', toElement(seasonLayerMarkup()));
  }

  /* ───────────────────────── More switch (design studio | eggs) ───────────────────────── */
  const MORE_ART = { studio: './assets/more-studio.svg', eggs: './assets/more-eggs.webp' };
  const MORE_LABELS = { studio: '设计工坊', eggs: '装饰' };
  const ICON_KEY = 'aime.more.icons.v1';
  function readMoreIcons() {
    try {
      const raw = JSON.parse(localStorage.getItem(ICON_KEY) || 'null') || {};
      const ok = v => typeof v === 'string' && v.startsWith('data:image/') ? v : '';
      return { studio: ok(raw.studio), eggs: ok(raw.eggs) };
    } catch (_) { return { studio: '', eggs: '' }; }
  }
  let moreIcons = readMoreIcons();
  function saveMoreIcons() { try { localStorage.setItem(ICON_KEY, JSON.stringify(moreIcons)); } catch (_) {} }
  const moreIconSrc = key => moreIcons[key] || MORE_ART[key];
  function moreSwitchMarkup() {
    return `<button class="more-tile" type="button" data-more-link="studio" aria-label="设计工坊">
      <span class="more-tile-cover"><img src="${moreIconSrc('studio')}" alt="" aria-hidden="true"></span>
      <span class="more-tile-copy"><strong>${MORE_LABELS.studio}</strong></span>
    </button>
    <button class="more-tile" type="button" data-more-link="eggs" aria-label="装饰">
      <span class="more-tile-cover"><img src="${moreIconSrc('eggs')}" alt="" aria-hidden="true"></span>
      <span class="more-tile-copy"><strong>${MORE_LABELS.eggs}</strong></span>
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
  function applyMoreIcons() {
    $$('.more-tile').forEach(btn => {
      const img = btn.querySelector('.more-tile-cover img');
      if (img) img.src = moreIconSrc(btn.dataset.moreLink);
    });
    const mask = $('#moreIconsMask');
    if (!mask) return;
    ['studio', 'eggs'].forEach(key => {
      const pv = mask.querySelector(`[data-icon-preview="${key}"]`); if (pv) pv.src = moreIconSrc(key);
      const reset = mask.querySelector(`[data-icon-reset="${key}"]`); if (reset) reset.disabled = !moreIcons[key];
    });
  }
  function compressMoreIcon(file) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type || !file.type.startsWith('image/')) { reject(new Error('not-image')); return; }
      if (file.size > 25 * 1024 * 1024) { reject(new Error('too-big')); return; }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('read'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('decode'));
        img.onload = () => {
          try {
            const side = Math.min(img.naturalWidth, img.naturalHeight);
            if (!side) { reject(new Error('empty')); return; }
            const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 512;
            const ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 512, 512);
            ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 512, 512);
            resolve(canvas.toDataURL('image/jpeg', .88));
          } catch (e) { reject(e); }
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }
  function initMoreIconsUI() {
    if ($('#moreIconsMask')) return;
    const cards = ['studio', 'eggs'].map(key => `<div class="more-icon-card">
      <span class="more-icon-preview"><img data-icon-preview="${key}" alt=""></span>
      <strong>${MORE_LABELS[key]}</strong>
      <div class="more-icon-actions">
        <label class="game-btn-ghost more-icon-upload">换图标<input type="file" accept="image/*" data-icon-file="${key}" hidden></label>
        <button class="game-btn-ghost" type="button" data-icon-reset="${key}">默认</button>
      </div>
    </div>`).join('');
    const mask = document.createElement('section');
    mask.className = 'game-sheet-mask more-icons-mask'; mask.id = 'moreIconsMask'; mask.setAttribute('aria-hidden', 'true');
    mask.innerHTML = `<section class="game-sheet more-icons-sheet" role="dialog" aria-modal="true" aria-labelledby="moreIconsTitle">
      <div class="game-sheet-head"><h2 id="moreIconsTitle">换图标</h2><button class="game-sheet-close" id="moreIconsClose" type="button" aria-label="收起换图标">×</button></div>
      <div class="more-icons-grid">${cards}</div>
      <div class="game-form-actions"><span class="game-form-spacer"></span><button class="game-btn-primary" id="moreIconsDone" type="button">完成</button></div>
    </section>`;
    document.body.appendChild(mask);
    const open = $('#moreIconsOpen'), close = () => { mask.classList.remove('show'); mask.setAttribute('aria-hidden', 'true'); };
    if (open) open.addEventListener('click', () => { applyMoreIcons(); mask.classList.add('show'); mask.setAttribute('aria-hidden', 'false'); });
    mask.querySelector('#moreIconsClose').addEventListener('click', close);
    mask.querySelector('#moreIconsDone').addEventListener('click', close);
    mask.addEventListener('click', e => { if (e.target === mask) close(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && mask.classList.contains('show')) close(); });
    mask.addEventListener('click', e => {
      const b = e.target.closest('[data-icon-reset]'); if (!b) return;
      moreIcons[b.dataset.iconReset] = ''; saveMoreIcons(); applyMoreIcons();
    });
    mask.addEventListener('change', async e => {
      const inp = e.target.closest('[data-icon-file]'); if (!inp) return;
      const file = inp.files && inp.files[0]; inp.value = '';
      if (!file) return;
      try { moreIcons[inp.dataset.iconFile] = await compressMoreIcon(file); saveMoreIcons(); applyMoreIcons(); }
      catch (_) { window.alert('这张图片读不出来，换一张试试'); }
    });
    applyMoreIcons();
  }

  /* ───────────────────────── Eggs page UI ───────────────────────── */
  const EGG_OPTIONS = [
    { key: 'snow', title: '飘雪', icon: 'egg-icon-snow' },
    { key: 'frame', title: '头像框', icon: 'egg-icon-frame' },
    { key: 'bubble', title: '聊天气泡', icon: 'egg-icon-bubble' }
  ];
  function renderEggUI() {
    const box = $('#eggWinterOptions');
    if (box) box.innerHTML = EGG_OPTIONS.map(o => `<div class="egg-option" data-egg-option="${o.key}">
      <span class="egg-option-icon ${o.icon}" aria-hidden="true"></span>
      <span class="egg-option-copy"><strong>${o.title}</strong></span>
      ${o.key === 'frame' ? '<button class="egg-slot-open" id="eggSlotOpen" type="button">位置</button>' : ''}
      <button class="egg-switch" type="button" role="switch" aria-checked="false" aria-label="${o.title}"><span></span></button>
    </div>`).join('');
    if (box) box.addEventListener('click', e => {
      const btn = e.target.closest('.egg-switch'); if (!btn) return;
      const row = btn.closest('[data-egg-option]'); if (!row) return;
      state[row.dataset.eggOption] = !state[row.dataset.eggOption];
      if (row.dataset.eggOption === 'frame' && state.frame && !state.frameSlots.length) state.frameSlots = FRAME_SLOT_KEYS.slice();
      saveState(); applyState();
    });
    const slotOpen = $('#eggSlotOpen');
    if (slotOpen) slotOpen.addEventListener('click', openSlots);
    const preview = $('#eggsPreview');
    if (preview) {
      preview.innerHTML = `<div class="eggs-preview-glow" aria-hidden="true"></div>
        <div class="eggs-preview-avatar egg-frame-host" id="eggPreviewAvatar"><span>你</span>${frameOverlay('preview')}</div>
        <div class="eggs-preview-bubble"><span>今天也下雪了。</span></div>`;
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
  function allOn() {
    state.snow = true; state.frame = true; state.bubble = true;
    if (!state.frameSlots.length) state.frameSlots = FRAME_SLOT_KEYS.slice();
    saveState(); applyState();
  }
  function allOff() { state.snow = false; state.frame = false; state.bubble = false; saveState(); applyState(); }
  function syncEggView() {
    const detail = (document.body.dataset.route || '') === 'eggs/winter';
    const cabinet = $('#eggsCabinet'), panel = $('#eggWinterDetail'), back = $('#eggsBack');
    if (cabinet) cabinet.hidden = detail;
    if (panel) panel.hidden = !detail;
    if (back) { back.href = detail ? '#/eggs' : '#/more'; back.textContent = detail ? '← 装饰' : '← 更多'; }
  }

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
      sctx.fillStyle = '#ffffff'; sctx.shadowColor = 'rgba(80,76,70,.48)'; sctx.shadowBlur = 5;
      const R = p.r * 1.9, r = p.r * .36;
      sctx.beginPath();
      for (let i = 0; i < 8; i++) { const a = p.rot + i * Math.PI / 4, rad = i % 2 ? r : R; const x = p.x + Math.sin(a) * rad, y = p.y - Math.cos(a) * rad; if (i) sctx.lineTo(x, y); else sctx.moveTo(x, y); }
      sctx.closePath(); sctx.fill();
    } else {
      // 纯白雪，不再有蓝色；只用很淡的中性灰影托一下白底。
      sctx.fillStyle = '#ffffff'; sctx.shadowColor = 'rgba(80,76,70,.45)'; sctx.shadowBlur = p.r > 3.8 ? 7 : 4;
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
  let frameSuffixCounter = 0;
  function ensureFrames() {
    FRAME_SLOTS.forEach(slot => {
      const on = state.frame && state.frameSlots.includes(slot.key);
      const light = slot.key === 'chatMe' || slot.key === 'chatOther';
      $$(slot.selector).forEach(el => {
        if (!on) {
          el.classList.remove('egg-frame-host');
          $$(':scope > .egg-frame-svg', el).forEach(svg => svg.remove());
          return;
        }
        el.classList.add('egg-frame-host');
        let svg = $(':scope > .egg-frame-svg', el);
        if (svg && ((svg.dataset.frameLight === '1') !== light)) { svg.remove(); svg = null; }
        if (!svg) {
          svg = toElement(frameOverlay('t' + (++frameSuffixCounter), light));
          if (light && svg) svg.dataset.frameLight = '1';
          if (svg) el.appendChild(svg);
        }
      });
    });
  }
  let frameQueued = false;
  new MutationObserver(() => {
    if (!state.frame || frameQueued) return;
    frameQueued = true; requestAnimationFrame(() => { frameQueued = false; ensureFrames(); });
  }).observe(document.body, { childList: true, subtree: true });

  function initEggSlotsUI() {
    if ($('#eggSlotsMask')) return;
    const rows = FRAME_SLOTS.map(slot => `<label class="egg-slot-row"><input type="checkbox" data-egg-slot="${slot.key}"><span>${slot.label}</span></label>`).join('');
    const mask = document.createElement('section');
    mask.className = 'game-sheet-mask egg-slots-mask'; mask.id = 'eggSlotsMask'; mask.setAttribute('aria-hidden', 'true');
    mask.innerHTML = `<section class="game-sheet egg-slots-sheet" role="dialog" aria-modal="true" aria-labelledby="eggSlotsTitle">
      <div class="game-sheet-head"><h2 id="eggSlotsTitle">头像框位置</h2><button class="game-sheet-close" id="eggSlotsClose" type="button" aria-label="收起位置">×</button></div>
      <div class="egg-slots-list">${rows}</div>
      <div class="egg-slots-actions">
        <button class="game-btn-ghost" id="eggSlotsAll" type="button">全选</button>
        <button class="game-btn-ghost" id="eggSlotsNone" type="button">清空</button>
        <span class="game-form-spacer"></span>
        <button class="game-btn-primary" id="eggSlotsDone" type="button">完成</button>
      </div>
    </section>`;
    document.body.appendChild(mask);
    const close = () => { mask.classList.remove('show'); mask.setAttribute('aria-hidden', 'true'); };
    const applySlots = () => {
      const chosen = $$('[data-egg-slot]', mask).filter(cb => cb.checked).map(cb => cb.dataset.eggSlot);
      state.frameSlots = FRAME_SLOT_KEYS.filter(k => chosen.includes(k));
      if (!state.frameSlots.length) state.frame = false;
      saveState(); applyState();
    };
    mask.addEventListener('change', e => { if (e.target.matches('[data-egg-slot]')) applySlots(); });
    mask.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.id === 'eggSlotsAll' || b.id === 'eggSlotsNone') {
        $$('[data-egg-slot]', mask).forEach(cb => { cb.checked = b.id === 'eggSlotsAll'; });
        applySlots();
      } else if (b.id === 'eggSlotsClose' || b.id === 'eggSlotsDone') close();
    });
    mask.addEventListener('click', e => { if (e.target === mask) close(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && mask.classList.contains('show')) close(); });
  }
  function openSlots() {
    initEggSlotsUI();
    const mask = $('#eggSlotsMask'); if (!mask) return;
    $$('[data-egg-slot]', mask).forEach(cb => { cb.checked = state.frameSlots.includes(cb.dataset.eggSlot); });
    mask.classList.add('show'); mask.setAttribute('aria-hidden', 'false');
  }

  const charmSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="56" height="72" viewBox="0 0 56 72"><g fill="#fff"><circle cx="28" cy="4" r="2.6"/><circle cx="28" cy="11" r="2.2"/><circle cx="28" cy="18" r="2"/><circle cx="28" cy="25" r="1.9"/><path d="M28 37 C25 31 15 32 15 41 C15 47 22 52 28 58 C34 52 41 47 41 41 C41 32 31 31 28 37 Z"/></g></svg>`;
  root.style.setProperty('--egg-charm-image', `url("data:image/svg+xml,${encodeURIComponent(charmSvg)}")`);

  function applyState() {
    root.dataset.eggSnow = state.snow ? 'on' : 'off';
    root.dataset.eggFrame = state.frame ? 'on' : 'off';
    root.dataset.eggBubble = state.bubble ? 'on' : 'off';
    ensureFrames(); syncEggUI(); syncMoreTiles(); syncSnow();
  }
  function syncRoute() { syncMoreTiles(); syncEggView(); syncSnow(); }
  new MutationObserver(syncRoute).observe(document.body, { attributes: true, attributeFilter: ['data-route'] });

  const allOnBtn = $('#eggWinterAll'), allOffBtn = $('#eggWinterClear');
  if (allOnBtn) allOnBtn.addEventListener('click', allOn);
  if (allOffBtn) allOffBtn.addEventListener('click', allOff);

  window.AIMEEggs = {
    enter() { syncRoute(); },
    leave() { syncRoute(); },
    getState() { return { ...state }; }
  };

  const winterCard = $('#eggWinterCard');
  if (winterCard) winterCard.addEventListener('click', () => { location.hash = '#/eggs/winter'; });

  initMoreIconsUI();
  initSeasonScenes();
  renderEggUI();
  applyState();
  syncEggView();
})();
