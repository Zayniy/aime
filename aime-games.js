/*
 * AIME · 小游戏
 * 纯本地小球玩具：捏捏屋（自由捏碎）与合合罐（同阶合成）
 * 球库来自内置纯色、官方情绪球、角色球与用户自制球。
 */
(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const TAU = Math.PI * 2;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const STORE_KEY = 'aime.games.v1';
  const PINCH_MAX = { small: 6, medium: 4, large: 2 };
  const PINCH_SIZES = ['small', 'medium', 'large'];
  const PURE_DEFAULT = ['pure:pink', 'pure:yellow', 'pure:green', 'pure:blue', 'pure:purple', 'pure:cream',
    'pure:peach', 'pure:mint', 'pure:dusk', 'pure:berry', 'pure:sea', 'pure:lime'];

  const PURE_BALLS = [
    ['pink', '浅粉', '#FFE0EA'], ['yellow', '浅黄', '#FFF4C4'], ['green', '浅绿', '#DCF8E9'],
    ['blue', '浅蓝', '#D8EEFF'], ['purple', '浅紫', '#ECE4FF'], ['cream', '米白', '#F7F1E5'],
    ['peach', '杏桃', '#FFE1D2'], ['mint', '薄荷', '#D6F2ED'], ['dusk', '暮蓝', '#DCE4F4'], ['berry', '莓紫', '#F2DCF2'],
    ['sea', '海盐', '#C9E8F3'], ['lime', '青柠', '#E4F3C7'],
  ].map(([key, name, color]) => ({ id: 'pure:' + key, kind: 'pure', name, color, text: '', lines: [] }));

  function moodIconSvg(kind) {
    let inner = '';
    if (kind === 'worry') {
      inner = `
        <circle cx="100" cy="108" r="61" fill="#FFFFFF" fill-opacity=".24"/>
        <g fill="none" stroke="#5C506B" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round">
          <path d="M64 92 Q77 84 91 90"/><path d="M109 90 Q123 84 136 92"/>
          <path d="M86 132 Q93 126 100 132 Q107 138 114 132"/>
        </g>
        <circle cx="76" cy="107" r="5.7" fill="#5C506B"/><circle cx="124" cy="107" r="5.7" fill="#5C506B"/>
        <ellipse cx="55" cy="122" rx="15" ry="8" fill="#FFB4C8" opacity=".34"/><ellipse cx="145" cy="122" rx="15" ry="8" fill="#FFB4C8" opacity=".34"/>
        <path d="M149 58 C158 49 171 52 172 64 C173 76 158 83 153 74 C150 67 158 62 164 67" fill="none" stroke="#9B87C6" stroke-width="4.3" stroke-linecap="round"/>`;
    } else if (kind === 'luck') {
      inner = `
        <circle cx="100" cy="108" r="61" fill="#FFFFFF" fill-opacity=".3"/>
        <g fill="none" stroke="#665850" stroke-width="6" stroke-linecap="round">
          <path d="M66 95 L83 112 M83 95 L66 112"/><path d="M117 95 L134 112 M134 95 L117 112"/>
          <path d="M86 132 Q93 127 100 131 Q107 135 114 130"/>
        </g>
        <ellipse cx="56" cy="121" rx="14" ry="7" fill="#FFB4C8" opacity=".27"/><ellipse cx="144" cy="121" rx="14" ry="7" fill="#FFB4C8" opacity=".27"/>
        <path d="M154 55 C162 67 163 77 154 83 C145 77 146 67 154 55Z" fill="#B5DDFF"/>
        <path d="M46 61 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3Z" fill="#FFE69A"/>`;
    } else if (kind === 'down') {
      inner = `
        <ellipse cx="100" cy="109" rx="62" ry="54" fill="#FFFFFF" fill-opacity=".26"/>
        <g fill="none" stroke="#4C5877" stroke-width="4.8" stroke-linecap="round">
          <path d="M62 88 Q74 91 87 90"/><path d="M138 88 Q126 91 113 90"/><path d="M89 131 Q100 125 111 131"/>
        </g>
        <ellipse cx="76" cy="105" rx="11.5" ry="13.5" fill="#FBFEFF" stroke="#4C5877" stroke-width="4"/><ellipse cx="124" cy="105" rx="11.5" ry="13.5" fill="#FBFEFF" stroke="#4C5877" stroke-width="4"/>
        <circle cx="77" cy="111" r="5" fill="#414C66"/><circle cx="123" cy="111" r="5" fill="#414C66"/>
        <ellipse cx="53" cy="122" rx="14" ry="7" fill="#FFB4C8" opacity=".28"/><ellipse cx="147" cy="122" rx="14" ry="7" fill="#FFB4C8" opacity=".28"/>`;
    } else if (kind === 'anxious') {
      inner = `
        <ellipse cx="100" cy="108" rx="62" ry="55" fill="#FFFFFF" fill-opacity=".25"/>
        <circle cx="76" cy="105" r="13" fill="#FFFEFC" stroke="#5D4F59" stroke-width="4.5"/><circle cx="124" cy="105" r="13" fill="#FFFEFC" stroke="#5D4F59" stroke-width="4.5"/>
        <circle cx="78" cy="107" r="5.2" fill="#5D4F59"/><circle cx="122" cy="107" r="5.2" fill="#5D4F59"/>
        <g fill="none" stroke="#5D4F59" stroke-width="5.5" stroke-linecap="round"><path d="M82 132 Q91 124 100 132 Q109 140 118 130"/></g>
        <ellipse cx="53" cy="120" rx="13" ry="7" fill="#FFB4C8" opacity=".33"/><ellipse cx="147" cy="120" rx="13" ry="7" fill="#FFB4C8" opacity=".33"/>
        <path d="M153 62 C160 73 160 82 153 88 C146 82 147 73 153 62Z" fill="#B5DDFF"/>
        <g fill="none" stroke="#756679" stroke-width="3.6" stroke-linecap="round"><path d="M58 82 Q63 79 69 82"/><path d="M131 82 Q137 79 142 82"/></g>`;
    } else if (kind === 'wronged') {
      inner = `
        <circle cx="100" cy="108" r="60" fill="#FFFFFF" fill-opacity=".24"/>
        <g fill="none" stroke="#4F4862" stroke-width="4.8" stroke-linecap="round">
          <path d="M61 93 Q74 93 87 98"/><path d="M139 93 Q126 93 113 98"/><path d="M92 124 Q100 118 108 124"/>
        </g>
        <circle cx="75" cy="107" r="14" fill="#5D517E"/><circle cx="125" cy="107" r="14" fill="#5D517E"/>
        <circle cx="70" cy="101" r="4.2" fill="#FFFFFF"/><circle cx="120" cy="101" r="4.2" fill="#FFFFFF"/>
        <circle cx="80" cy="112" r="2.3" fill="#D9CFFF"/><circle cx="130" cy="112" r="2.3" fill="#D9CFFF"/>
        <path d="M60 112 C65 120 65 124 60 127 C55 124 55 120 60 112Z" fill="#B6DCFF"/><path d="M140 112 C145 120 145 124 140 127 C135 124 135 120 140 112Z" fill="#B6DCFF"/>
        <ellipse cx="53" cy="119" rx="14" ry="7" fill="#FFB4C8" opacity=".27"/><ellipse cx="147" cy="119" rx="14" ry="7" fill="#FFB4C8" opacity=".27"/>`;
    } else {
      inner = `
        <ellipse cx="100" cy="109" rx="61" ry="55" fill="#FFFFFF" fill-opacity=".23"/>
        <g fill="none" stroke="#5A5060" stroke-width="5.6" stroke-linecap="round">
          <path d="M65 108 Q78 115 92 108"/><path d="M108 108 Q122 115 135 108"/><path d="M94 132 Q100 136 106 132"/>
        </g>
        <ellipse cx="57" cy="124" rx="14" ry="7" fill="#FFB4C8" opacity=".25"/><ellipse cx="143" cy="124" rx="14" ry="7" fill="#FFB4C8" opacity=".25"/>
        <g fill="none" stroke="#8B7B96" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round">
          <path d="M143 56 h17 l-17 19 h18"/><path d="M167 39 h9 l-9 12 h10"/>
        </g>`;
    }
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">' + inner + '</svg>');
  }

  const MOOD_BALLS = [
    { id: 'mood:worry', name: '烦恼', color: '#D6C8FF', icon: 'worry', lines: [
      '烦恼碎掉啦，今天轻一点。',
      '先放在这里吧，不用现在就想明白。',
      '把这些先放掉吧，你已经很努力了。',
    ] },
    { id: 'mood:luck', name: '坏运气', color: '#FFD0B2', icon: 'luck', lines: [
      '坏运气都跑掉啦，接下来会顺顺利利的。',
      '这一颗碎开，好运正在来的路上。',
      '把这点小倒霉留在这里吧。',
    ] },
    { id: 'mood:down', name: '沮丧', color: '#BBD5F6', icon: 'down', lines: [
      '没关系，今天先慢慢来。',
      '难过不用马上好起来，我陪你待一会儿。',
      '这一颗碎掉，心里会松一点。',
    ] },
    { id: 'mood:anxious', name: '焦虑', color: '#FFC2D9', icon: 'anxious', lines: [
      '先做好眼前这一小步就够了。',
      '事情会一件一件变好的。',
      '慢一点也没关系，你不用一直紧绷着。',
    ] },
    { id: 'mood:wronged', name: '委屈', color: '#BDEBDA', icon: 'wronged', lines: [
      '听见了，今天真的不容易。',
      '委屈也可以说出来的。',
      '抱抱你，不用总是一个人忍着。',
    ] },
    { id: 'mood:tired', name: '疲惫', color: '#F3E4AE', icon: 'tired', lines: [
      '今天已经很辛苦了，早点休息吧。',
      '累了就停一停，世界会等你一会儿。',
      '这一颗碎掉，今晚睡个好觉。',
    ] },
  ].map(b => ({ ...b, kind: 'mood', text: '', image: moodIconSvg(b.icon), lines: [...b.lines] }));
  try {
    window.AIMEGamesStickerIcons = MOOD_BALLS.map(b => ({ key: 'emotion:' + b.icon, name: b.name, image: b.image }));
  } catch (_) {}

  const ROLE_COLORS = ['#CFE8FC', '#E4D8FF', '#FFE0EA', '#FFF4C4', '#DCF8E9', '#F7E5D6', '#E8F0DF', '#E8DCF7'];
  const BALL_SWATCHES = ['#FFE0EA', '#FFF4C4', '#DCF8E9', '#D8EEFF', '#ECE4FF', '#F7F1E5', '#FFD8C8', '#CDEBE8'];

  function validHex(value) { return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value); }
  function rgbOf(hex) {
    const h = validHex(hex) ? hex.slice(1) : 'FFE0EA';
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
  }
  function textColorFor(hex) {
    const { r, g, b } = rgbOf(hex);
    return (r * .299 + g * .587 + b * .114) > 168 ? '#51463F' : '#FFFDF8';
  }
  function normalizeLines(value) {
    if (!Array.isArray(value)) return [];
    return value.filter(line => typeof line === 'string').map(line => line.trim()).filter(Boolean).slice(0, 60);
  }
  function makeId(prefix) { return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function hashString(text) { let h = 0; for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0; return Math.abs(h); }

  window.AIMEGames = {
    create({ navigate, showToast } = {}) {
      const view = $('#view-games');
      if (!view) return { active: false, enter() {}, leave() {} };
      const say = showToast || (() => {});
      const $id = id => document.getElementById(id);
      const hub = $id('gamesHub'), pinchPrep = $id('pinchPrep'), pinchPlay = $id('pinchPlay');
      const mergePrep = $id('mergePrep'), mergePlay = $id('mergePlay');
      const panes = [hub, pinchPrep, pinchPlay, mergePrep, mergePlay];
      const gamesSoon = $id('gamesSoon');
      const pinchPickBtn = $id('pinchPickBtn'), pinchSelected = $id('pinchSelected'), pinchCounts = $id('pinchCounts');
      const pinchStart = $id('pinchStart');
      const pinchStage = $id('pinchStage'), pinchCanvas = $id('pinchCanvas'), pinchCoach = $id('pinchCoach');
      const pinchResult = $id('pinchResult'), pinchAgain = $id('pinchAgain'), pinchPrepBack = $id('pinchPrepBack');
      const mergeChain = $id('mergeChain'), mergeStart = $id('mergeStart');
      const mergeLevelsMinus = $id('mergeLevelsMinus'), mergeLevelsPlus = $id('mergeLevelsPlus'), mergeLevelsCount = $id('mergeLevelsCount');
      const mergeStage = $id('mergeStage'), mergeCanvas = $id('mergeCanvas'), mergeResult = $id('mergeResult');
      const mergeScore = $id('mergeScore'), mergeBest = $id('mergeBest'), mergeNextCanvas = $id('mergeNextCanvas');
      const mergeFinalScore = $id('mergeFinalScore'), mergeFinalBest = $id('mergeFinalBest');
      const ballPickerMask = $id('ballPickerMask'), ballPickerTitle = $id('ballPickerTitle'), ballPickerGrid = $id('ballPickerGrid');
      const ballTabs = $$('.ball-tab', view);
      const ballEditorMask = $id('ballEditorMask'), ballEditorForm = $id('ballEditorForm'), ballEditorTitle = $id('ballEditorTitle');
      const ballEditorPreview = $id('ballEditorPreview'), ballNameInput = $id('ballNameInput'), ballColorInput = $id('ballColorInput');
      const ballColorSwatches = $id('ballColorSwatches'), ballFaceInput = $id('ballFaceInput'), ballLinesEditor = $id('ballLinesEditor');
      const ballDelete = $id('ballDelete');
      const roleLinesMask = $id('roleLinesMask'), roleLinesForm = $id('roleLinesForm'), roleLinesTitle = $id('roleLinesTitle');
      const roleLinesPreview = $id('roleLinesPreview'), roleLinesEditor = $id('roleLinesEditor');
      const gamesSettingsMask = $id('gamesSettingsMask'), gamesHistoryMask = $id('gamesHistoryMask');
      const gamesBgPreview = $id('gamesBgPreview'), gamesBgFile = $id('gamesBgFile'), gamesBgColor = $id('gamesBgColor');
      const gamesBgClear = $id('gamesBgClear'), gamesBgReset = $id('gamesBgReset');
      const gamesHistoryList = $id('gamesHistoryList'), gamesHistoryClear = $id('gamesHistoryClear');
      const gameIconPinch = $id('gameIconPinch'), gameIconMerge = $id('gameIconMerge');
      const gamesIconPinchPreviewImg = $id('gamesIconPinchPreviewImg'), gamesIconMergePreviewImg = $id('gamesIconMergePreviewImg');
      const gameTilePinchArt = $id('gameTilePinch').querySelector('.game-tile-art');
      const gameTileMergeArt = $id('gameTileMerge').querySelector('.game-tile-art');
      const pinchResultMeta = $id('pinchResultMeta'), mergeResultTitle = $id('mergeResultTitle');

      const pinchCountEls = { small: $id('pinchCountSmall'), medium: $id('pinchCountMedium'), large: $id('pinchCountLarge') };
      const api = { active: false, enter() {}, leave() {} };
      const fontFamily = getComputedStyle(document.body).fontFamily || 'sans-serif';
      const imageCache = new Map();
      let active = false;
      let roles = [];
      let state = loadState();

      /* ───────────────────────── state & balls ───────────────────────── */

      function defaultState() {
        return {
          version: 3,
          customBalls: [], roleLines: {},
          pinch: { balls: ['pure:pink', 'pure:yellow', 'pure:green'], small: 3, medium: 1, large: 0 },
          merge: { levels: PURE_DEFAULT.slice(), best: 0 },
          ui: { bgColor: '', bgImage: '', iconPinch: '', iconMerge: '' },
          history: [],
          flags: { pinchCoach: false },
        };
      }

      function loadState() {
        const out = defaultState();
        let raw = null;
        try { raw = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (_) { return out; }
        if (!raw || typeof raw !== 'object') return out;
        if (Array.isArray(raw.customBalls)) {
          out.customBalls = raw.customBalls.filter(c => c && typeof c === 'object' && validHex(c.color)).map(c => ({
            id: typeof c.id === 'string' && c.id.indexOf('custom:') === 0 ? c.id : makeId('custom:'),
            name: typeof c.name === 'string' ? c.name.slice(0, 16) : '',
            color: c.color,
            text: typeof c.text === 'string' ? c.text.slice(0, 12) : '',
            lines: normalizeLines(c.lines),
          })).filter(c => c.name);
        }
        if (raw.roleLines && typeof raw.roleLines === 'object') {
          Object.keys(raw.roleLines).forEach(id => {
            const lines = normalizeLines(raw.roleLines[id]);
            if (lines.length) out.roleLines[id] = lines;
          });
        }
        if (raw.pinch && typeof raw.pinch === 'object') {
          if (Array.isArray(raw.pinch.balls)) out.pinch.balls = [...new Set(raw.pinch.balls.filter(id => typeof id === 'string'))];
          PINCH_SIZES.forEach(size => {
            const n = Number(raw.pinch[size]);
            if (Number.isFinite(n)) out.pinch[size] = clamp(Math.floor(n), 0, PINCH_MAX[size]);
          });
        }
        if (raw.merge && typeof raw.merge === 'object') {
          if (Array.isArray(raw.merge.levels) && raw.merge.levels.length) {
            out.merge.levels = raw.merge.levels.filter(id => typeof id === 'string').slice(0, 12);
          }
          if (Number.isFinite(Number(raw.merge.best))) out.merge.best = Math.max(0, Math.floor(Number(raw.merge.best)));
        }
        if (raw.version !== 3 && out.merge.levels.length < 12) {
          for (let i = out.merge.levels.length; i < 12; i++) out.merge.levels.push(PURE_DEFAULT[i]);
        }
        if (raw.ui && typeof raw.ui === 'object') {
          if (validHex(raw.ui.bgColor)) out.ui.bgColor = raw.ui.bgColor.toLowerCase();
          ['bgImage', 'iconPinch', 'iconMerge'].forEach(key => {
            if (typeof raw.ui[key] === 'string' && raw.ui[key]) out.ui[key] = raw.ui[key];
          });
        }
        if (Array.isArray(raw.history)) {
          out.history = raw.history.filter(r => r && typeof r === 'object' && (r.game === 'pinch' || r.game === 'merge') && Number.isFinite(Number(r.at)))
            .map(r => ({
              id: typeof r.id === 'string' ? r.id : makeId('hist:'),
              game: r.game, at: Number(r.at), score: Math.max(0, Math.floor(Number(r.score) || 0)),
              won: r.won === true, total: Math.max(0, Math.floor(Number(r.total) || 0)),
              seconds: Math.max(0, Math.floor(Number(r.seconds) || 0)), level: Math.max(0, Math.floor(Number(r.level) || 0)),
              levelName: typeof r.levelName === 'string' ? r.levelName : '',
            })).slice(0, 30);
        }
        if (raw.flags && raw.flags.pinchCoach === true) out.flags.pinchCoach = true;
        if (raw.version !== 3) { try { localStorage.setItem(STORE_KEY, JSON.stringify(out)); } catch (_) {} }
        return out;
      }

      function loadCharacters() {
        try {
          const raw = JSON.parse(localStorage.getItem('aime.characters.v1') || '[]');
          if (!Array.isArray(raw)) return [];
          return raw.filter(c => c && typeof c.id === 'string' && typeof c.name === 'string').map(c => ({
            id: c.id, name: c.name, avatar: typeof c.avatar === 'string' ? c.avatar : '',
          }));
        } catch (_) { return []; }
      }

      function saveState() {
        try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); return true; }
        catch (_) { say('没保存成功，浏览器空间可能不够了'); return false; }
      }

      function readImageFile(file) {
        return new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(new Error('read'));
          reader.readAsDataURL(file);
        });
      }
      function decodeImage(src) {
        return new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = () => reject(new Error('decode'));
          img.src = src;
        });
      }
      async function compressGameImage(file, { maxSide = 1500, square = false, quality = .82 } = {}) {
        if (!file || !file.type || file.type.indexOf('image/') !== 0) throw new Error('not-image');
        if (file.size > 25 * 1024 * 1024) throw new Error('too-big');
        const img = await decodeImage(await readImageFile(file));
        if (!img.naturalWidth || !img.naturalHeight) throw new Error('empty');
        let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
        if (square) {
          const side = Math.min(sw, sh); sx = (sw - side) / 2; sy = (sh - side) / 2; sw = sh = side;
        }
        const scale = Math.min(1, maxSide / Math.max(sw, sh));
        const cw = Math.max(1, Math.round(sw * scale)), ch = Math.max(1, Math.round(sh * scale));
        const canvas = document.createElement('canvas'); canvas.width = cw; canvas.height = ch;
        const ctx = canvas.getContext('2d'); ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, cw, ch);
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, cw, ch);
        return canvas.toDataURL('image/jpeg', quality);
      }
      function gameImageError(err) {
        return err && err.message === 'too-big' ? '这张图太大了，换张小一点的吧' : '这张图片读不出来，换一张试试';
      }

      function roleColor(id) { return ROLE_COLORS[hashString(id) % ROLE_COLORS.length]; }

      function getBall(id) {
        if (!id || typeof id !== 'string') return null;
        if (id.indexOf('pure:') === 0) return PURE_BALLS.find(b => b.id === id) || null;
        if (id.indexOf('mood:') === 0) return MOOD_BALLS.find(b => b.id === id) || null;
        if (id.indexOf('role:') === 0) {
          const role = roles.find(r => 'role:' + r.id === id);
          if (!role) return null;
          return {
            id, kind: 'role', name: role.name, color: roleColor(role.id),
            text: role.avatar ? '' : (role.name.trim().slice(0, 1) || '角'), image: role.avatar,
            lines: normalizeLines(state.roleLines[role.id]), charId: role.id,
          };
        }
        if (id.indexOf('custom:') === 0) {
          const c = state.customBalls.find(item => item.id === id);
          if (!c) return null;
          return { id: c.id, kind: 'custom', name: c.name, color: c.color, text: c.text, lines: normalizeLines(c.lines) };
        }
        return null;
      }

      function pruneState() {
        state.pinch.balls = [...new Set(state.pinch.balls)].filter(id => getBall(id)).slice(0, 12);
        const levels = state.merge.levels.map((id, index) => getBall(id) ? id : PURE_DEFAULT[index % PURE_DEFAULT.length]);
        state.merge.levels = levels.slice(0, 12);
        while (state.merge.levels.length < 3) state.merge.levels.push(PURE_DEFAULT[state.merge.levels.length % PURE_DEFAULT.length]);
      }

      /* ───────────────────────── 小游戏界面背景 / 图标设置 ───────────────────────── */

      function paintTileIcon(art, img, src) {
        if (!art || !img) return;
        art.classList.toggle('has-icon', !!src);
        img.hidden = !src;
        if (src) img.src = src; else img.removeAttribute('src');
      }

      function applyGamesUi() {
        const ui = state.ui || (state.ui = { bgColor: '', bgImage: '', iconPinch: '', iconMerge: '' });
        const custom = !!(ui.bgColor || ui.bgImage);
        view.classList.toggle('has-custom-bg', custom);
        if (ui.bgImage) {
          view.style.backgroundColor = ui.bgColor || '#FBF9F5';
          view.style.backgroundImage = 'url("' + ui.bgImage + '")';
          view.style.backgroundSize = 'cover'; view.style.backgroundPosition = 'center'; view.style.backgroundRepeat = 'no-repeat';
        } else if (ui.bgColor) {
          view.style.backgroundColor = ui.bgColor; view.style.backgroundImage = 'none';
          view.style.backgroundSize = ''; view.style.backgroundPosition = ''; view.style.backgroundRepeat = '';
        } else {
          ['background-color', 'background-image', 'background-size', 'background-position', 'background-repeat'].forEach(key => view.style.removeProperty(key));
        }
        paintTileIcon(gameTilePinchArt, gameIconPinch, ui.iconPinch || '');
        paintTileIcon(gameTileMergeArt, gameIconMerge, ui.iconMerge || '');
        const pinchPreview = $id('gamesIconPinchPreview'), mergePreview = $id('gamesIconMergePreview');
        paintTileIcon(pinchPreview, gamesIconPinchPreviewImg, ui.iconPinch || '');
        paintTileIcon(mergePreview, gamesIconMergePreviewImg, ui.iconMerge || '');
        syncGamesBgPreview();
      }

      function syncGamesBgPreview() {
        if (!gamesBgPreview) return;
        const ui = state.ui || {};
        gamesBgColor.value = validHex(ui.bgColor) ? ui.bgColor : '#FBF9F5';
        if (ui.bgImage) {
          gamesBgPreview.style.backgroundColor = ui.bgColor || '#FBF9F5';
          gamesBgPreview.style.backgroundImage = 'url("' + ui.bgImage + '")';
        } else if (ui.bgColor) {
          gamesBgPreview.style.backgroundColor = ui.bgColor; gamesBgPreview.style.backgroundImage = 'none';
        } else {
          gamesBgPreview.style.removeProperty('background-color'); gamesBgPreview.style.removeProperty('background-image');
        }
        gamesBgClear.disabled = !ui.bgImage;
        gamesBgReset.disabled = !(ui.bgColor || ui.bgImage);
        $id('gamesIconPinchReset').disabled = !ui.iconPinch;
        $id('gamesIconMergeReset').disabled = !ui.iconMerge;
      }

      function openGamesSettings() {
        syncGamesBgPreview();
        gamesSettingsMask.classList.add('show'); gamesSettingsMask.setAttribute('aria-hidden', 'false');
      }
      function closeGamesSettings() {
        gamesSettingsMask.classList.remove('show'); gamesSettingsMask.setAttribute('aria-hidden', 'true');
      }

      /* ───────────────────────── 历史记录 ───────────────────────── */

      function historyTime(ts) {
        const d = new Date(ts), p = n => String(n).padStart(2, '0');
        return d.getFullYear() + '.' + p(d.getMonth() + 1) + '.' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
      }

      function renderGamesHistory() {
        gamesHistoryList.textContent = '';
        const list = Array.isArray(state.history) ? state.history : [];
        gamesHistoryClear.disabled = !list.length;
        if (!list.length) {
          const empty = document.createElement('div'); empty.className = 'games-history-empty'; empty.textContent = '还没有记录';
          gamesHistoryList.append(empty); return;
        }
        list.forEach(rec => {
          const row = document.createElement('div'); row.className = 'games-history-row';
          const main = document.createElement('div'); main.className = 'games-history-main';
          const name = document.createElement('strong'); name.textContent = rec.game === 'pinch' ? '捏捏屋' : '合合罐';
          const time = document.createElement('span'); time.className = 'games-history-time'; time.textContent = historyTime(rec.at);
          main.append(name, time);
          const result = document.createElement('div'); result.className = 'games-history-result' + (rec.won ? ' is-win' : '');
          if (rec.game === 'pinch') result.textContent = rec.total + ' 颗 · ' + rec.seconds + ' 秒';
          else if (rec.won) result.textContent = '合出第 ' + rec.level + ' 阶 · ' + rec.score + ' 分';
          else result.textContent = '罐子满啦 · ' + rec.score + ' 分';
          row.append(main, result); gamesHistoryList.append(row);
        });
      }
      function openGamesHistory() {
        renderGamesHistory();
        gamesHistoryMask.classList.add('show'); gamesHistoryMask.setAttribute('aria-hidden', 'false');
      }
      function closeGamesHistory() {
        gamesHistoryMask.classList.remove('show'); gamesHistoryMask.setAttribute('aria-hidden', 'true');
      }

      /* ───────────────────────── ball visuals ───────────────────────── */

      function makeBallVisual(ball, size) {
        const el = document.createElement('span');
        el.className = 'gb-visual' + (ball.image ? ' has-image' : '');
        el.style.width = size + 'px'; el.style.height = size + 'px';
        el.style.backgroundColor = ball.color || '#FFE0EA';
        el.style.color = textColorFor(ball.color || '#FFE0EA');
        el.style.fontSize = Math.max(10, Math.min(32, size * .37)) + 'px';
        if (ball.image) el.style.backgroundImage = 'url("' + ball.image + '")';
        else if (ball.text) el.textContent = ball.text;
        return el;
      }

      function getImage(src) {
        if (!src) return null;
        let img = imageCache.get(src);
        if (!img) {
          img = new Image();
          img.src = src;
          imageCache.set(src, img);
        }
        return img.complete && img.naturalWidth ? img : null;
      }

      function drawBallBody(ctx, ball, x, y, r) {
        if (!ball) return;
        ctx.save();
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.closePath();
        ctx.fillStyle = ball.color || '#FFE0EA'; ctx.fill();
        const img = ball.image ? getImage(ball.image) : null;
        if (img) {
          ctx.save(); ctx.clip(); ctx.drawImage(img, x - r, y - r, r * 2, r * 2); ctx.restore();
        } else if (ball.text) {
          const text = String(ball.text).trim();
          const maxW = r * 1.55;
          let size = r * (text.length <= 2 ? .82 : (text.length <= 4 ? .62 : .5));
          size = Math.max(9, size);
          ctx.font = '500 ' + size + 'px ' + fontFamily;
          while (size > 9 && ctx.measureText(text).width > maxW) { size -= 1; ctx.font = '500 ' + size + 'px ' + fontFamily; }
          ctx.fillStyle = textColorFor(ball.color || '#FFE0EA');
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(text, x, y + 1);
        }
        ctx.restore();
      }

      function drawBall(ctx, ball, x, y, r) { drawBallBody(ctx, ball, x, y, r); }

      function prepareCanvas(canvas, w, h) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.max(1, Math.round(w * dpr));
        canvas.height = Math.max(1, Math.round(h * dpr));
        const ctx = canvas.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        return ctx;
      }

      function showGameSay(stage, line, x, y) {
        if (!stage || !line) return;
        const width = stage.clientWidth || 390;
        const left = clamp(x, 105, Math.max(105, width - 105));
        const top = clamp(y, 60, Math.max(60, (stage.clientHeight || 600) - 70));
        const el = document.createElement('div'); el.className = 'game-say'; el.textContent = line;
        el.style.left = left + 'px'; el.style.top = top + 'px';
        stage.append(el);
        setTimeout(() => el.remove(), 2350);
      }

      function pickLine(lines, last) {
        if (!lines || !lines.length) return '';
        let index = Math.floor(Math.random() * lines.length);
        if (lines.length > 1 && lines[index] === last) index = (index + 1 + Math.floor(Math.random() * (lines.length - 1))) % lines.length;
        return lines[index];
      }

      /* ───────────────────────── particle / ring effects ───────────────────────── */

      function emitBurst(fx, x, y, r, color, strength = 1) {
        fx.rings.push({ x, y, r: r * .55, life: 0, max: .5, color: color || '#FFE0EA' });
        fx.rings.push({ x, y, r: r * .25, life: 0, max: .38, color: '#FFFFFF' });
        const count = Math.round(28 * strength);
        for (let i = 0; i < count; i++) {
          const angle = Math.random() * TAU;
          const speed = 45 + Math.random() * (r * 3.6 + 70) * strength;
          fx.particles.push({
            x: x + Math.cos(angle) * r * .45, y: y + Math.sin(angle) * r * .45,
            vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 25,
            r: 1.8 + Math.random() * 3.1, life: 0, max: .45 + Math.random() * .42,
            color: i % 5 === 0 ? '#FFFFFF' : (color || '#FFE0EA'),
          });
        }
      }

      function updateFx(fx, dt) {
        for (let i = fx.rings.length - 1; i >= 0; i--) {
          const ring = fx.rings[i]; ring.life += dt; ring.r += dt * 140;
          if (ring.life >= ring.max) fx.rings.splice(i, 1);
        }
        for (let i = fx.particles.length - 1; i >= 0; i--) {
          const p = fx.particles[i]; p.life += dt;
          if (p.life >= p.max) { fx.particles.splice(i, 1); continue; }
          p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 165 * dt; p.vx *= Math.pow(.25, dt);
        }
      }

      function drawFx(ctx, fx) {
        ctx.save();
        for (const ring of fx.rings) {
          ctx.globalAlpha = Math.max(0, 1 - ring.life / ring.max) * .62;
          ctx.strokeStyle = ring.color; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(ring.x, ring.y, ring.r, 0, TAU); ctx.stroke();
        }
        for (const p of fx.particles) {
          ctx.globalAlpha = Math.max(0, 1 - p.life / p.max);
          ctx.fillStyle = p.color;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill();
        }
        ctx.restore();
      }

      /* ───────────────────────── screen switching ───────────────────────── */

      let currentScreen = 'hub';
      function showPane(screen) {
        currentScreen = screen;
        view.dataset.screen = screen;
        for (const pane of panes) pane.hidden = !(pane && (
          (screen === 'hub' && pane === hub) ||
          (screen === 'pinch-prep' && pane === pinchPrep) ||
          (screen === 'pinch-play' && pane === pinchPlay) ||
          (screen === 'merge-prep' && pane === mergePrep) ||
          (screen === 'merge-play' && pane === mergePlay)
        ));
        const activePane = panes.find(p => p && !p.hidden);
        if (activePane) activePane.scrollTop = 0;
      }

      function showHub() {
        stopPinch(); stopMerge(); closeAllSheets();
        showPane('hub');
      }

      function showPinchPrep() {
        stopPinch(); closeAllSheets();
        showPane('pinch-prep');
        renderPinchPrep();
      }

      function showPinchPlay() {
        closeAllSheets();
        stopPinch();
        showPane('pinch-play');
        startPinchGame();
      }

      function showMergePrep() {
        stopMerge(); closeAllSheets();
        showPane('merge-prep');
        renderMergePrep();
      }

      function showMergePlay() {
        closeAllSheets();
        stopMerge();
        showPane('merge-play');
        startMergeGame();
      }

      api.enter = route => {
        active = true; api.active = true;
        roles = loadCharacters();
        pruneState();
        applyGamesUi();
        closeAllSheets();
        if (route === 'game/pinch') showPinchPrep();
        else if (route === 'game/merge') showMergePrep();
        else showHub();
      };
      api.leave = () => {
        active = false; api.active = false;
        stopPinch(); stopMerge(); closeAllSheets();
      };

      /* ───────────────────────── 捏捏屋 · 准备 ───────────────────────── */

      function totalPinchCount() { return PINCH_SIZES.reduce((sum, size) => sum + state.pinch[size], 0); }
      function ensurePinchCoverage() {
        let total = totalPinchCount(), need = state.pinch.balls.length - total;
        while (need-- > 0) {
          const size = PINCH_SIZES.find(key => state.pinch[key] < PINCH_MAX[key]);
          if (!size) break;
          state.pinch[size]++;
        }
      }
      function pinchSpecs() {
        const balls = state.pinch.balls.map(getBall).filter(Boolean);
        if (!balls.length) return [];
        const result = []; let turn = 0;
        for (const size of PINCH_SIZES) {
          for (let i = 0; i < state.pinch[size]; i++) { result.push({ size, ball: balls[turn % balls.length] }); turn++; }
        }
        return result;
      }

      function renderPinchPrep() {
        const valid = state.pinch.balls.filter(id => getBall(id));
        if (valid.length !== state.pinch.balls.length) { state.pinch.balls = valid; saveState(); }
        pinchSelected.textContent = '';
        valid.forEach(id => {
          const ball = getBall(id);
          const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'gp-selected-ball'; btn.title = '移除' + ball.name;
          const vis = makeBallVisual(ball, 52);
          const name = document.createElement('span'); name.className = 'gp-selected-name'; name.textContent = ball.name;
          const x = document.createElement('span'); x.className = 'gp-selected-x'; x.textContent = '×'; x.setAttribute('aria-hidden', 'true');
          btn.append(vis, name, x);
          btn.addEventListener('click', () => {
            state.pinch.balls = state.pinch.balls.filter(item => item !== id);
            saveState(); renderPinchPrep();
            if (pickerOpen) renderBallPicker();
          });
          pinchSelected.append(btn);
        });
        PINCH_SIZES.forEach(size => { pinchCountEls[size].textContent = String(state.pinch[size]); });
        const total = totalPinchCount();
        const selectedCount = valid.length;
        $$('button[data-pinch-size]', pinchCounts).forEach(btn => {
          const size = btn.dataset.pinchSize, delta = Number(btn.dataset.delta);
          if (delta < 0) btn.disabled = state.pinch[size] <= 0 || total <= selectedCount;
          else btn.disabled = state.pinch[size] >= PINCH_MAX[size];
        });
        pinchStart.textContent = total ? '开始捏捏 · ' + total : '开始捏捏';
      }

      /* ───────────────────────── 捏捏屋 · 画布与物理 ───────────────────────── */

      const pinch = {
        running: false, raf: 0, last: 0, w: 0, h: 0, ctx: null, radii: null,
        balls: [], particles: [], rings: [], drag: null, pointerId: null,
        resultTimer: 0, finished: false, startedAt: 0, total: 0, recorded: false,
      };

      function pinchRadii(w, h) {
        const base = clamp(Math.min(w, h) * .071, 26, 36);
        return { small: base, medium: base * 1.3, large: base * 1.65 };
      }

      function stopPinch() {
        pinch.running = false;
        if (pinch.raf) cancelAnimationFrame(pinch.raf);
        pinch.raf = 0; pinch.drag = null; pinch.pointerId = null; pinch.finished = false;
        clearTimeout(pinch.resultTimer); pinch.resultTimer = 0;
        if (pinchResult) { pinchResult.classList.remove('show'); pinchResult.setAttribute('aria-hidden', 'true'); }
        $$('.game-say', pinchStage).forEach(el => el.remove());
        if (pinchCoach) pinchCoach.classList.remove('is-visible');
      }

      function startPinchGame() {
        stopPinch();
        if (!pinchPlay || pinchPlay.hidden) return;
        const specs = pinchSpecs();
        if (!specs.length) { say('至少放一颗球'); showPinchPrep(); return; }
        pinch.w = pinchStage.clientWidth; pinch.h = pinchStage.clientHeight;
        if (pinch.w < 10 || pinch.h < 10) { setTimeout(() => { if (currentScreen === 'pinch-play') startPinchGame(); }, 80); return; }
        pinch.ctx = prepareCanvas(pinchCanvas, pinch.w, pinch.h);
        pinch.radii = pinchRadii(pinch.w, pinch.h);
        pinch.balls = []; pinch.particles = []; pinch.rings = []; pinch.drag = null;
        const pad = 8;
        specs.forEach((spec, index) => {
          const r = pinch.radii[spec.size]; let x = 0, y = 0, placed = false;
          for (let tries = 0; tries < 800; tries++) {
            x = r + pad + Math.random() * Math.max(1, pinch.w - r * 2 - pad * 2);
            y = r + pad + Math.random() * Math.max(1, pinch.h - r * 2 - pad * 2);
            if (pinch.balls.every(other => Math.hypot(x - other.x, y - other.y) > r + other.r + 6)) { placed = true; break; }
          }
          if (!placed) {
            const cols = 4, row = Math.floor(index / cols), col = index % cols;
            x = clamp((col + .5) * pinch.w / cols, r + pad, pinch.w - r - pad);
            y = clamp((row + .5) * pinch.h / Math.max(1, Math.ceil(specs.length / cols)), r + pad, pinch.h - r - pad);
          }
          const angle = Math.random() * TAU, speed = 18 + Math.random() * 18;
          pinch.balls.push({ id: index, slot: spec.size, def: spec.ball, r, x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, held: false, lastLine: '' });
        });
        pinch.running = true; pinch.last = 0; pinch.finished = false;
        pinch.startedAt = performance.now(); pinch.total = specs.length; pinch.recorded = false;
        pinchResultMeta.textContent = '';
        pinchCoach.classList.toggle('is-visible', !state.flags.pinchCoach);
        pinchResult.classList.remove('show'); pinchResult.setAttribute('aria-hidden', 'true');
        pinch.raf = requestAnimationFrame(pinchFrame);
      }

      function pinchFrame(now) {
        if (!pinch.running) return;
        if (!pinch.last) pinch.last = now;
        let dt = (now - pinch.last) / 1000; pinch.last = now;
        if (!dt || dt < 0) dt = 1 / 60;
        dt = Math.min(dt, .035);
        updatePinch(dt, now);
        drawPinch();
        if (pinch.running) pinch.raf = requestAnimationFrame(pinchFrame);
      }

      function pinchHit(x, y) {
        for (let i = pinch.balls.length - 1; i >= 0; i--) {
          const b = pinch.balls[i];
          if (Math.hypot(x - b.x, y - b.y) <= b.r + 5) return b;
        }
        return null;
      }

      function updatePinch(dt, now) {
        const w = pinch.w, h = pinch.h, pad = 6;
        for (const b of pinch.balls) {
          if (pinch.drag && pinch.drag.ball === b) { b.vx = 0; b.vy = 0; continue; }
          b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= .9995; b.vy *= .9995;
          if (b.x - b.r < pad) { b.x = pad + b.r; b.vx = Math.abs(b.vx) * .9; }
          if (b.x + b.r > w - pad) { b.x = w - pad - b.r; b.vx = -Math.abs(b.vx) * .9; }
          if (b.y - b.r < pad) { b.y = pad + b.r; b.vy = Math.abs(b.vy) * .9; }
          if (b.y + b.r > h - pad) { b.y = h - pad - b.r; b.vy = -Math.abs(b.vy) * .9; }
        }
        for (let pass = 0; pass < 2; pass++) {
          for (let i = 0; i < pinch.balls.length; i++) for (let j = i + 1; j < pinch.balls.length; j++) {
            const a = pinch.balls[i], b = pinch.balls[j];
            let dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy); const minDist = a.r + b.r;
            if (dist >= minDist) continue;
            if (dist < .0001) { dx = Math.random() - .5; dy = Math.random() - .5; dist = Math.hypot(dx, dy) || 1; }
            const nx = dx / dist, ny = dy / dist, overlap = minDist - dist;
            const ia = pinch.drag && pinch.drag.ball === a ? 0 : 1 / (a.r * a.r);
            const ib = pinch.drag && pinch.drag.ball === b ? 0 : 1 / (b.r * b.r);
            const inv = ia + ib; if (!inv) continue;
            a.x -= nx * overlap * (ia / inv); a.y -= ny * overlap * (ia / inv);
            b.x += nx * overlap * (ib / inv); b.y += ny * overlap * (ib / inv);
            const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
            if (vn < 0) {
              const jImp = -(1 + .96) * vn / inv;
              a.vx -= jImp * nx * ia; a.vy -= jImp * ny * ia;
              b.vx += jImp * nx * ib; b.vy += jImp * ny * ib;
            }
          }
        }
        for (const b of pinch.balls) {
          b.x = clamp(b.x, b.r + pad, w - b.r - pad); b.y = clamp(b.y, b.r + pad, h - b.r - pad);
          if (Math.abs(b.vx) < 1) b.vx = 0; if (Math.abs(b.vy) < 1) b.vy = 0;
        }
        if (pinch.drag && pinch.drag.ball) {
          const d = pinch.drag, b = d.ball;
          if (!pinch.balls.includes(b)) { pinch.drag = null; pinch.pointerId = null; }
          else {
            const dist = Math.hypot(d.dx, d.dy); d.dist = dist;
            const threshold = d.threshold;
            if (dist >= threshold) {
              if (!d.pullStart) d.pullStart = now;
              const need = Math.max(600, 1200 - Math.max(0, dist - threshold) * 2.4);
              d.pullNeed = need;
              if (now - d.pullStart >= need) breakPinchBall(b);
            } else {
              d.pullStart = 0;
              if (now - d.startedAt >= 2000) breakPinchBall(b);
            }
          }
        }
        updateFx(pinch, dt);
      }

      function drawPinch() {
        const ctx = pinch.ctx; if (!ctx) return;
        ctx.clearRect(0, 0, pinch.w, pinch.h);
        for (const b of pinch.balls) {
          const d = pinch.drag && pinch.drag.ball === b ? pinch.drag : null;
          if (d) {
            const stretch = clamp((d.dist - d.threshold * .5) / (b.r * 1.5), 0, .25);
            const angle = Math.atan2(d.dy, d.dx);
            ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(angle); ctx.scale(1 + stretch, 1 - Math.min(.22, stretch * .55)); ctx.rotate(-angle);
            drawBallBody(ctx, b.def, 0, 0, b.r); ctx.restore();
          } else drawBallBody(ctx, b.def, b.x, b.y, b.r);
        }
        drawFx(ctx, pinch);
      }

      function breakPinchBall(ball) {
        const index = pinch.balls.indexOf(ball); if (index < 0) return;
        pinch.balls.splice(index, 1);
        if (pinch.drag && pinch.drag.ball === ball) { pinch.drag = null; pinch.pointerId = null; }
        emitBurst(pinch, ball.x, ball.y, ball.r * .95, ball.def.color || '#FFE0EA');
        const line = pickLine(ball.def.lines, ball.lastLine);
        if (line) { ball.lastLine = line; showGameSay(pinchStage, line, ball.x, ball.y); }
        if (!state.flags.pinchCoach) { state.flags.pinchCoach = true; pinchCoach.classList.remove('is-visible'); saveState(); }
        if (!pinch.balls.length) {
          clearTimeout(pinch.resultTimer);
          pinch.resultTimer = setTimeout(() => {
            if (!pinch.running || pinch.balls.length) return;
            const seconds = Math.max(1, Math.round((performance.now() - pinch.startedAt) / 1000));
            pinchResultMeta.textContent = pinch.total + ' 颗 · ' + seconds + ' 秒';
            if (!pinch.recorded) {
              pinch.recorded = true;
              state.history.unshift({
                id: makeId('hist:'), game: 'pinch', at: Date.now(), score: 0, won: true,
                total: pinch.total, seconds, level: 0, levelName: '',
              });
              state.history = state.history.slice(0, 30);
              saveState();
            }
            pinchResult.classList.add('show'); pinchResult.setAttribute('aria-hidden', 'false');
          }, 650);
        }
      }

      function pinchPoint(e) { const r = pinchCanvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }

      function pinchMove(e) {
        if (!pinch.drag || e.pointerId !== pinch.pointerId) return;
        const p = pinchPoint(e), d = pinch.drag;
        d.dx = p.x - d.startX; d.dy = p.y - d.startY; d.dist = Math.hypot(d.dx, d.dy);
      }

      function endPinchPointer(e, cancelled) {
        if (!pinch.drag || (e && e.pointerId !== pinch.pointerId)) return;
        const d = pinch.drag, now = performance.now(); pinchMove(e);
        if (!cancelled) {
          const b = d.ball, dist = Math.hypot(d.dx, d.dy);
          if (pinch.balls.includes(b)) {
            b.held = false;
            if (dist < 10 && now - d.startedAt < 500) { b.vx += Math.random() * 18 - 9; b.vy -= 130; }
            else if (dist >= d.threshold) { b.vx = clamp(-d.dx * 2, -170, 170); b.vy = clamp(-d.dy * 2, -170, 170); }
          }
        }
        if (d.ball) d.ball.held = false;
        pinch.drag = null; pinch.pointerId = null;
        try { if (e && e.pointerId !== undefined) pinchCanvas.releasePointerCapture(e.pointerId); } catch (_) {}
      }

      /* ───────────────────────── 合合罐 · 准备 ───────────────────────── */

      function renderMergePrep() {
        const levels = state.merge.levels.map(id => getBall(id) || getBall(PURE_DEFAULT[0]));
        mergeLevelsCount.textContent = String(levels.length);
        mergeLevelsMinus.disabled = levels.length <= 3;
        mergeLevelsPlus.disabled = levels.length >= 12;
        mergeChain.textContent = '';
        levels.forEach((ball, index) => {
          const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'merge-level'; btn.dataset.level = String(index);
          const num = document.createElement('span'); num.className = 'merge-level-index'; num.textContent = String(index + 1);
          const size = levels.length <= 1 ? 46 : Math.round(28 + (index / (levels.length - 1)) * 86);
          const vis = makeBallVisual(ball, size);
          const name = document.createElement('span'); name.className = 'merge-level-name'; name.textContent = ball.name;
          const arrow = document.createElement('span'); arrow.className = 'merge-level-arrow'; arrow.textContent = '›'; arrow.setAttribute('aria-hidden', 'true');
          btn.append(num, vis, name, arrow);
          btn.addEventListener('click', () => openBallPicker('merge', index));
          mergeChain.append(btn);
        });
      }

      /* ───────────────────────── 合合罐 · 画布与物理 ───────────────────────── */

      const merge = {
        running: false, raf: 0, last: 0, w: 0, h: 0, ctx: null, radii: [], gravity: 1200,
        left: 0, right: 0, bottom: 0, dangerY: 110, balls: [], particles: [], rings: [],
        score: 0, best: 0, currentLevel: null, nextLevel: null, aimX: 0, lockUntil: 0,
        pointerId: null, dragging: false, ended: false, overSince: 0, seq: 0,
        recorded: false,
      };

      function mergeRadii(w, count) {
        const minR = clamp(w * .044, 17, 26);
        const maxR = Math.max(minR + 1, Math.min(w * .32, 125));
        if (count <= 1) return [minR];
        const ratio = Math.pow(maxR / minR, 1 / (count - 1));
        return Array.from({ length: count }, (_, i) => minR * Math.pow(ratio, i));
      }

      function randomMergeLevel() { return Math.random() < .66 ? 0 : 1; }
      function updateMergeHud() {
        mergeScore.textContent = String(merge.score);
        mergeBest.textContent = String(Math.max(state.merge.best, merge.score));
        drawMergeNextPreview();
      }

      function drawMergeNextPreview() {
        if (!mergeNextCanvas || merge.nextLevel == null) return;
        const w = 46, h = 46, dpr = Math.min(window.devicePixelRatio || 1, 2);
        if (mergeNextCanvas.width !== Math.round(w * dpr) || mergeNextCanvas.height !== Math.round(h * dpr)) {
          mergeNextCanvas.width = Math.round(w * dpr); mergeNextCanvas.height = Math.round(h * dpr);
        }
        const ctx = mergeNextCanvas.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
        const def = getBall(state.merge.levels[merge.nextLevel]); if (!def) return;
        drawBall(ctx, def, w / 2, h / 2 - 1, w * .37);
      }

      function stopMerge() {
        merge.running = false; merge.dragging = false; merge.pointerId = null;
        if (merge.raf) cancelAnimationFrame(merge.raf); merge.raf = 0;
        if (mergeResult) { mergeResult.classList.remove('show'); mergeResult.setAttribute('aria-hidden', 'true'); }
        $$('.game-say', mergeStage).forEach(el => el.remove());
      }

      function startMergeGame() {
        stopMerge();
        if (!mergePlay || mergePlay.hidden) return;
        merge.w = mergeStage.clientWidth; merge.h = mergeStage.clientHeight;
        if (merge.w < 10 || merge.h < 10) { setTimeout(() => { if (currentScreen === 'merge-play') startMergeGame(); }, 80); return; }
        merge.ctx = prepareCanvas(mergeCanvas, merge.w, merge.h);
        const count = state.merge.levels.length;
        merge.radii = mergeRadii(merge.w, count);
        merge.gravity = Math.max(1050, merge.h * 1.72);
        const pad = Math.max(10, Math.min(18, merge.w * .03));
        merge.left = pad; merge.right = merge.w - pad; merge.bottom = merge.h - 8;
        merge.dangerY = clamp(merge.h * .12, 68, 90);
        merge.balls = []; merge.particles = []; merge.rings = [];
        merge.score = 0; merge.best = state.merge.best; merge.seq = 0;
        merge.currentLevel = randomMergeLevel(); merge.nextLevel = randomMergeLevel();
        merge.aimX = merge.w / 2; merge.lockUntil = 0; merge.ended = false; merge.overSince = 0;
        merge.recorded = false;
        merge.last = 0; merge.running = true;
        mergeResult.classList.remove('show'); mergeResult.setAttribute('aria-hidden', 'true');
        updateMergeHud();
        merge.raf = requestAnimationFrame(mergeFrame);
      }

      function mergeFrame(now) {
        if (!merge.running) return;
        if (!merge.last) merge.last = now;
        let dt = (now - merge.last) / 1000; merge.last = now;
        if (!dt || dt < 0) dt = 1 / 60;
        dt = Math.min(dt, .034);
        if (!merge.ended) {
          if (merge.currentLevel == null && now >= merge.lockUntil) {
            merge.currentLevel = merge.nextLevel;
            merge.nextLevel = randomMergeLevel();
            updateMergeHud();
          }
          const steps = 2;
          for (let i = 0; i < steps; i++) stepMergePhysics(dt / steps, now);
          updateFx(merge, dt);
          checkMergeGameOver(now);
        } else updateFx(merge, dt);
        drawMerge();
        if (merge.running) merge.raf = requestAnimationFrame(mergeFrame);
      }

      function stepMergePhysics(dt, now) {
        const balls = merge.balls, left = merge.left, right = merge.right, bottom = merge.bottom;
        for (const b of balls) {
          b.vy += merge.gravity * dt;
          b.x += b.vx * dt; b.y += b.vy * dt;
          b.vx *= .9995; b.vy *= .9998;
          if (b.x - b.r < left) { b.x = left + b.r; if (b.vx < 0) b.vx = -b.vx * .25; }
          if (b.x + b.r > right) { b.x = right - b.r; if (b.vx > 0) b.vx = -b.vx * .25; }
          if (b.y - b.r < 0) { b.y = b.r; if (b.vy < 0) b.vy = 0; }
          if (b.y + b.r > bottom) { b.y = bottom - b.r; if (b.vy > 0) { b.vy = b.vy < 45 ? 0 : -b.vy * .16; } b.vx *= .88; }
        }
        for (let iter = 0; iter < 3; iter++) {
          for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) {
            const a = balls[i], b = balls[j];
            let dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy); const minDist = a.r + b.r;
            if (dist >= minDist) continue;
            if (dist < .0001) { dx = Math.random() - .5; dy = Math.random() - .5; dist = Math.hypot(dx, dy) || 1; }
            const nx = dx / dist, ny = dy / dist, overlap = minDist - dist;
            const ia = 1 / (a.r * a.r), ib = 1 / (b.r * b.r), inv = ia + ib;
            a.x -= nx * overlap * (ia / inv); a.y -= ny * overlap * (ia / inv);
            b.x += nx * overlap * (ib / inv); b.y += ny * overlap * (ib / inv);
            const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
            if (vn < 0) {
              const jImp = -(1 + .18) * vn / inv;
              a.vx -= jImp * nx * ia; a.vy -= jImp * ny * ia;
              b.vx += jImp * nx * ib; b.vy += jImp * ny * ib;
            }
          }
        }
        for (const b of balls) {
          b.x = clamp(b.x, left + b.r, right - b.r);
          if (b.y + b.r > bottom) b.y = bottom - b.r;
          if (b.pop > 0) b.pop = Math.max(0, b.pop - dt * 4.5);
          if (Math.abs(b.vx) < .35) b.vx = 0;
        }
        for (let guard = 0; guard < 36; guard++) {
          let found = false;
          search: for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) {
            const a = balls[i], b = balls[j];
            if (a.level !== b.level || a.level >= merge.radii.length - 1) continue;
            const dx = b.x - a.x, dy = b.y - a.y, rr = a.r + b.r;
            if (dx * dx + dy * dy <= (rr + .9) * (rr + .9)) { mergePair(i, j, now); found = true; break search; }
          }
          if (!found) break;
        }
      }

      function mergePair(i, j, now) {
        const a = merge.balls[i], b = merge.balls[j], oldLevel = a.level, newLevel = oldLevel + 1;
        const midX = (a.x + b.x) / 2, midY = (a.y + b.y) / 2, vx = (a.vx + b.vx) / 2, vy = (a.vy + b.vy) / 2;
        const oldDef = getBall(state.merge.levels[oldLevel]);
        merge.balls.splice(j, 1); merge.balls.splice(i, 1);
        const ra = merge.radii[oldLevel], rb = merge.radii[oldLevel];
        const makesTop = newLevel === merge.radii.length - 1;
        emitBurst(merge, midX, midY, Math.max(ra, rb) * .95, oldDef ? oldDef.color : '#FFE0EA', makesTop ? 1.25 : .8);
        if (newLevel < merge.radii.length) {
          merge.balls.push({
            id: ++merge.seq, level: newLevel, x: midX, y: midY, vx, vy,
            r: merge.radii[newLevel], bornAt: now, pop: 1,
          });
        }
        const gain = 10 * (newLevel + 1);
        merge.score += gain;
        if (merge.score > state.merge.best) { state.merge.best = merge.score; saveState(); }
        if (makesTop) {
          const topDef = getBall(state.merge.levels[newLevel]);
          if (topDef && topDef.lines && topDef.lines.length) showGameSay(mergeStage, pickLine(topDef.lines, ''), midX, midY);
        }
        updateMergeHud();
      }

      function checkMergeGameOver(now) {
        let high = false;
        for (const b of merge.balls) if (b.y - b.r < merge.dangerY) { high = true; break; }
        if (high) {
          if (!merge.overSince) merge.overSince = now;
          if (now - merge.overSince >= 1500) endMergeGame();
        } else merge.overSince = 0;
      }

      function endMergeGame() {
        if (merge.ended) return;
        merge.ended = true; merge.running = false; merge.dragging = false; merge.pointerId = null;
        if (merge.raf) cancelAnimationFrame(merge.raf); merge.raf = 0;
        if (merge.score > state.merge.best) state.merge.best = merge.score;
        const topIndex = state.merge.levels.length - 1;
        const topDef = getBall(state.merge.levels[topIndex]);
        if (!merge.recorded) {
          merge.recorded = true;
          state.history.unshift({
            id: makeId('hist:'), game: 'merge', at: Date.now(), score: merge.score,
            won: false, total: 0, seconds: 0, level: state.merge.levels.length,
            levelName: topDef ? topDef.name : '',
          });
          state.history = state.history.slice(0, 30);
        }
        saveState();
        mergeScore.textContent = String(merge.score); mergeBest.textContent = String(state.merge.best);
        mergeFinalScore.textContent = String(merge.score); mergeFinalBest.textContent = String(state.merge.best);
        mergeResultTitle.textContent = '罐子满啦';
        mergeResult.classList.add('show'); mergeResult.setAttribute('aria-hidden', 'false');
      }

      function drawMergeJar(ctx) {
        const { left, right, bottom, dangerY, w } = merge;
        const br = Math.min(36, (right - left) * .1);
        ctx.save();
        ctx.strokeStyle = 'rgba(112,103,93,.16)'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(left, 24); ctx.lineTo(left, bottom - br);
        ctx.quadraticCurveTo(left, bottom, left + br, bottom); ctx.lineTo(right - br, bottom);
        ctx.quadraticCurveTo(right, bottom, right, bottom - br); ctx.lineTo(right, 24); ctx.stroke();
        ctx.restore();
        const line = ctx.createLinearGradient(left + 14, 0, right - 14, 0);
        line.addColorStop(0, 'rgba(222, 123, 119, 0)');
        line.addColorStop(.13, 'rgba(222, 123, 119, .58)');
        line.addColorStop(.87, 'rgba(222, 123, 119, .58)');
        line.addColorStop(1, 'rgba(222, 123, 119, 0)');
        ctx.save(); ctx.strokeStyle = line; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.moveTo(left + 12, dangerY); ctx.lineTo(right - 12, dangerY); ctx.stroke(); ctx.restore();
      }

      function drawMerge() {
        const ctx = merge.ctx; if (!ctx) return;
        ctx.clearRect(0, 0, merge.w, merge.h);
        drawMergeJar(ctx);
        if (!merge.ended && merge.currentLevel != null) {
          const def = getBall(state.merge.levels[merge.currentLevel]);
          const r = merge.radii[merge.currentLevel];
          const x = clamp(merge.aimX, merge.left + r, merge.right - r);
          const y = r + 16;
          if (def) drawBall(ctx, def, x, y, r);
        }
        for (const b of merge.balls) {
          const def = getBall(state.merge.levels[b.level]);
          const radius = b.r * (1 + .14 * Math.max(0, b.pop || 0));
          drawBallBody(ctx, def, b.x, b.y, radius);
        }
        drawFx(ctx, merge);
      }

      function mergePoint(e) { const r = mergeCanvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }

      function updateMergeAim(e) {
        if (!merge.running || merge.ended || merge.currentLevel == null) return;
        const p = mergePoint(e); const r = merge.radii[merge.currentLevel];
        merge.aimX = clamp(p.x, merge.left + r, merge.right - r);
      }

      function dropMergeCurrent() {
        if (!merge.running || merge.ended || merge.currentLevel == null) return;
        if (performance.now() < merge.lockUntil) return;
        const level = merge.currentLevel, r = merge.radii[level];
        const x = clamp(merge.aimX, merge.left + r, merge.right - r);
        merge.balls.push({ id: ++merge.seq, level, x, y: Math.max(r + 4, r + 12), vx: 0, vy: 20, r, bornAt: performance.now(), pop: 0 });
        merge.currentLevel = null; merge.lockUntil = performance.now() + 460; merge.dragging = false; merge.pointerId = null;
        updateMergeHud();
      }

      /* ───────────────────────── 选球面板 ───────────────────────── */

      let pickerOpen = false, pickerMode = 'pinch', pickerLevel = -1, pickerTab = 'pure';
      let editorId = null, editorDraft = null, roleLineRole = null, roleLineDraft = [];

      function openBallPicker(mode, level = -1) {
        pickerMode = mode; pickerLevel = level; pickerTab = 'pure'; pickerOpen = true;
        roles = loadCharacters();
        ballPickerTitle.textContent = mode === 'merge' ? '选这一阶的球' : '选球';
        ballPickerMask.classList.add('show'); ballPickerMask.setAttribute('aria-hidden', 'false');
        renderBallPicker();
      }

      function closeBallPicker() {
        pickerOpen = false;
        ballPickerMask.classList.remove('show'); ballPickerMask.setAttribute('aria-hidden', 'true');
      }

      function closeAllSheets() {
        closeBallPicker();
        closeBallEditor(); closeRoleLines();
        closeGamesSettings(); closeGamesHistory();
      }

      function isPicked(ball) {
        if (pickerMode === 'pinch') return state.pinch.balls.includes(ball.id);
        return state.merge.levels[pickerLevel] === ball.id;
      }

      function pickerCard(ball, editLabel) {
        const wrap = document.createElement('div'); wrap.className = 'ball-pick-wrap' + (isPicked(ball) ? ' is-selected' : '');
        wrap.dataset.ballId = ball.id;
        const main = document.createElement('button'); main.type = 'button'; main.className = 'ball-pick-main';
        main.append(makeBallVisual(ball, 54));
        const name = document.createElement('span'); name.className = 'ball-pick-name'; name.textContent = ball.name;
        main.append(name);
        main.addEventListener('click', () => chooseBall(ball.id));
        wrap.append(main);
        if (editLabel === '台词' && ball.kind === 'role') {
          const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'ball-mini-btn'; btn.textContent = '台词';
          btn.setAttribute('aria-label', ball.name + ' 的角色台词');
          btn.addEventListener('click', () => openRoleLines(ball.charId));
          wrap.append(btn);
        } else if (editLabel === '编辑' && ball.kind === 'custom') {
          const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'ball-mini-btn'; btn.textContent = '编辑';
          btn.setAttribute('aria-label', '编辑' + ball.name);
          btn.addEventListener('click', () => openBallEditor(ball.id));
          wrap.append(btn);
        }
        return wrap;
      }

      function renderBallPicker() {
        roles = loadCharacters();
        ballTabs.forEach(tab => {
          const on = tab.dataset.ballTab === pickerTab;
          tab.classList.toggle('is-active', on); tab.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        ballPickerGrid.textContent = '';
        if (pickerTab === 'pure') {
          PURE_BALLS.forEach(b => ballPickerGrid.append(pickerCard(b)));
        } else if (pickerTab === 'mood') {
          MOOD_BALLS.forEach(b => ballPickerGrid.append(pickerCard(b)));
        } else if (pickerTab === 'role') {
          if (!roles.length) {
            const empty = document.createElement('div'); empty.className = 'ball-picker-empty';
            const text = document.createElement('div'); text.textContent = '还没有角色';
            const go = document.createElement('button'); go.type = 'button'; go.className = 'ball-empty-go'; go.textContent = '去角色库';
            go.addEventListener('click', () => { closeAllSheets(); if (navigate) navigate('role'); });
            empty.append(text, go); ballPickerGrid.append(empty);
          } else roles.forEach(role => {
            const ball = getBall('role:' + role.id); if (ball) ballPickerGrid.append(pickerCard(ball, '台词'));
          });
        } else {
          const add = document.createElement('button'); add.type = 'button'; add.className = 'ball-new-card';
          const plus = document.createElement('span'); plus.className = 'ball-new-plus'; plus.textContent = '＋';
          const label = document.createElement('span'); label.textContent = '新球';
          add.append(plus, label); add.addEventListener('click', () => openBallEditor(null));
          ballPickerGrid.append(add);
          state.customBalls.forEach(c => { const ball = getBall(c.id); if (ball) ballPickerGrid.append(pickerCard(ball, '编辑')); });
        }
      }

      function chooseBall(id) {
        if (pickerMode === 'pinch') {
          if (!getBall(id)) return;
          const index = state.pinch.balls.indexOf(id);
          if (index >= 0) state.pinch.balls.splice(index, 1);
          else {
            if (state.pinch.balls.length >= 12) { say('最多选 12 种球'); return; }
            state.pinch.balls.push(id);
            ensurePinchCoverage();
          }
          saveState(); renderPinchPrep(); renderBallPicker();
        } else if (pickerMode === 'merge') {
          if (!getBall(id) || pickerLevel < 0) return;
          state.merge.levels[pickerLevel] = id; saveState();
          renderMergePrep(); closeBallPicker();
        }
      }

      /* ───────────────────────── 自定义球 / 台词编辑 ───────────────────────── */

      function renderLineRows(container, lines, focusLast) {
        container.textContent = '';
        lines.forEach((line, index) => {
          const row = document.createElement('div'); row.className = 'ball-line-row';
          const input = document.createElement('input'); input.type = 'text'; input.maxLength = 80; input.value = line;
          input.setAttribute('aria-label', '第 ' + (index + 1) + ' 句');
          input.addEventListener('input', () => { lines[index] = input.value; });
          const del = document.createElement('button'); del.type = 'button'; del.className = 'ball-line-remove'; del.textContent = '×'; del.setAttribute('aria-label', '删掉这一句');
          del.addEventListener('click', () => { lines.splice(index, 1); renderLineRows(container, lines); });
          row.append(input, del); container.append(row);
        });
        if (focusLast) { const inputs = $$('input', container); if (inputs.length) inputs[inputs.length - 1].focus({ preventScroll: true }); }
      }

      function renderColorSwatches() {
        ballColorSwatches.textContent = '';
        BALL_SWATCHES.forEach(color => {
          const b = document.createElement('button'); b.type = 'button'; b.className = 'ball-swatch' + (editorDraft && editorDraft.color.toLowerCase() === color.toLowerCase() ? ' is-active' : '');
          b.style.backgroundColor = color; b.setAttribute('aria-label', color);
          b.addEventListener('click', () => {
            if (!editorDraft) return;
            editorDraft.color = color; ballColorInput.value = color; renderColorSwatches(); updateBallEditorPreview();
          });
          ballColorSwatches.append(b);
        });
      }

      function updateBallEditorPreview() {
        if (!editorDraft) return;
        ballEditorPreview.textContent = '';
        ballEditorPreview.append(makeBallVisual({ color: validHex(editorDraft.color) ? editorDraft.color : '#FFE0EA', text: editorDraft.text }, 86));
      }

      function openBallEditor(id = null) {
        const existing = id ? state.customBalls.find(c => c.id === id) : null;
        editorId = existing ? existing.id : null;
        editorDraft = existing
          ? { name: existing.name, color: existing.color, text: existing.text, lines: existing.lines.slice() }
          : { name: '', color: '#FFE0EA', text: '', lines: [] };
        ballEditorTitle.textContent = existing ? '编辑球' : '新球';
        ballNameInput.value = editorDraft.name; ballColorInput.value = editorDraft.color; ballFaceInput.value = editorDraft.text;
        ballDelete.hidden = !existing;
        renderColorSwatches(); renderLineRows(ballLinesEditor, editorDraft.lines); updateBallEditorPreview();
        ballEditorMask.classList.add('show'); ballEditorMask.setAttribute('aria-hidden', 'false');
        setTimeout(() => ballNameInput.focus({ preventScroll: true }), 110);
      }

      function closeBallEditor() {
        ballEditorMask.classList.remove('show'); ballEditorMask.setAttribute('aria-hidden', 'true');
        editorId = null; editorDraft = null;
      }

      function openRoleLines(roleId) {
        const role = roles.find(r => r.id === roleId) || loadCharacters().find(r => r.id === roleId);
        if (!role) return;
        roleLineRole = role;
        roleLineDraft = (state.roleLines[role.id] || []).slice();
        roleLinesTitle.textContent = role.name + ' · 台词';
        roleLinesPreview.textContent = ''; roleLinesPreview.append(makeBallVisual(getBall('role:' + role.id), 72));
        renderLineRows(roleLinesEditor, roleLineDraft);
        roleLinesMask.classList.add('show'); roleLinesMask.setAttribute('aria-hidden', 'false');
      }

      function closeRoleLines() {
        roleLinesMask.classList.remove('show'); roleLinesMask.setAttribute('aria-hidden', 'true');
        roleLineRole = null; roleLineDraft = [];
      }

      /* ───────────────────────── events ───────────────────────── */

      $id('gameTilePinch').addEventListener('click', () => navigate && navigate('game/pinch'));
      $id('gameTileMerge').addEventListener('click', () => navigate && navigate('game/merge'));
      let soonTimer = 0;
      gamesSoon.addEventListener('click', () => {
        gamesSoon.classList.remove('is-bumped'); void gamesSoon.offsetWidth; gamesSoon.classList.add('is-bumped');
        clearTimeout(soonTimer); soonTimer = setTimeout(() => gamesSoon.classList.remove('is-bumped'), 360);
      });

      $id('gamesSettingsBtn').addEventListener('click', () => { closeAllSheets(); openGamesSettings(); });
      $id('gamesSettingsClose').addEventListener('click', closeGamesSettings);
      $id('gamesSettingsDone').addEventListener('click', closeGamesSettings);
      gamesSettingsMask.addEventListener('click', e => { if (e.target === gamesSettingsMask) closeGamesSettings(); });
      gamesBgColor.addEventListener('input', () => {
        state.ui.bgColor = gamesBgColor.value; saveState(); applyGamesUi();
      });
      gamesBgFile.addEventListener('change', async e => {
        const file = e.target.files && e.target.files[0]; e.target.value = '';
        if (!file) return;
        try {
          state.ui.bgImage = await compressGameImage(file, { maxSide: 1500, quality: .82 });
          saveState(); applyGamesUi();
        } catch (err) { say(gameImageError(err)); }
      });
      gamesBgClear.addEventListener('click', () => {
        state.ui.bgImage = ''; saveState(); applyGamesUi();
      });
      gamesBgReset.addEventListener('click', () => {
        state.ui.bgColor = ''; state.ui.bgImage = ''; saveState(); applyGamesUi();
      });
      [['gamesIconPinchFile', 'iconPinch'], ['gamesIconMergeFile', 'iconMerge']].forEach(([inputId, key]) => {
        $id(inputId).addEventListener('change', async e => {
          const file = e.target.files && e.target.files[0]; e.target.value = '';
          if (!file) return;
          try {
            state.ui[key] = await compressGameImage(file, { maxSide: 512, square: true, quality: .86 });
            saveState(); applyGamesUi();
          } catch (err) { say(gameImageError(err)); }
        });
      });
      $id('gamesIconPinchReset').addEventListener('click', () => { state.ui.iconPinch = ''; saveState(); applyGamesUi(); });
      $id('gamesIconMergeReset').addEventListener('click', () => { state.ui.iconMerge = ''; saveState(); applyGamesUi(); });

      $id('gamesHistoryBtn').addEventListener('click', () => { closeAllSheets(); openGamesHistory(); });
      $id('gamesHistoryClose').addEventListener('click', closeGamesHistory);
      $id('gamesHistoryDone').addEventListener('click', closeGamesHistory);
      gamesHistoryMask.addEventListener('click', e => { if (e.target === gamesHistoryMask) closeGamesHistory(); });
      gamesHistoryClear.addEventListener('click', () => {
        if (!state.history.length) return;
        if (!window.confirm('清空所有历史记录？')) return;
        state.history = []; saveState(); renderGamesHistory();
      });

      pinchPickBtn.addEventListener('click', () => openBallPicker('pinch'));
      pinchCounts.addEventListener('click', e => {
        const btn = e.target.closest('button[data-pinch-size]'); if (!btn || btn.disabled) return;
        const size = btn.dataset.pinchSize, delta = Number(btn.dataset.delta);
        state.pinch[size] = clamp(state.pinch[size] + delta, 0, PINCH_MAX[size]);
        saveState(); renderPinchPrep();
      });
      pinchStart.addEventListener('click', () => {
        if (!pinchSpecs().length) { say('至少放一颗球'); return; }
        showPinchPlay();
      });
      $id('pinchExit').addEventListener('click', showPinchPrep);
      $id('pinchReset').addEventListener('click', startPinchGame);
      pinchAgain.addEventListener('click', startPinchGame);
      pinchPrepBack.addEventListener('click', showPinchPrep);

      mergeLevelsMinus.addEventListener('click', () => {
        if (state.merge.levels.length <= 3) return;
        state.merge.levels.pop(); saveState(); renderMergePrep();
      });
      mergeLevelsPlus.addEventListener('click', () => {
        if (state.merge.levels.length >= 12) return;
        const used = new Set(state.merge.levels);
        const next = PURE_DEFAULT.find(id => !used.has(id)) || PURE_DEFAULT[state.merge.levels.length % PURE_DEFAULT.length];
        state.merge.levels.push(next); saveState(); renderMergePrep();
      });
      mergeStart.addEventListener('click', showMergePlay);
      $id('mergeExit').addEventListener('click', showMergePrep);
      $id('mergeReset').addEventListener('click', startMergeGame);
      $id('mergeAgain').addEventListener('click', startMergeGame);
      mergePrepBack.addEventListener('click', showMergePrep);

      ballTabs.forEach(tab => tab.addEventListener('click', () => { pickerTab = tab.dataset.ballTab; renderBallPicker(); }));
      $id('ballPickerClose').addEventListener('click', closeBallPicker);
      ballPickerMask.addEventListener('click', e => { if (e.target === ballPickerMask) closeBallPicker(); });
      $id('ballEditorClose').addEventListener('click', closeBallEditor);
      $id('ballEditorCancel').addEventListener('click', closeBallEditor);
      ballEditorMask.addEventListener('click', e => { if (e.target === ballEditorMask) closeBallEditor(); });
      $id('roleLinesClose').addEventListener('click', closeRoleLines);
      $id('roleLinesCancel').addEventListener('click', closeRoleLines);
      roleLinesMask.addEventListener('click', e => { if (e.target === roleLinesMask) closeRoleLines(); });
      ballNameInput.addEventListener('input', () => { if (editorDraft) { editorDraft.name = ballNameInput.value; updateBallEditorPreview(); } });
      ballFaceInput.addEventListener('input', () => { if (editorDraft) { editorDraft.text = ballFaceInput.value; updateBallEditorPreview(); } });
      ballColorInput.addEventListener('input', () => {
        if (!editorDraft) return;
        editorDraft.color = validHex(ballColorInput.value) ? ballColorInput.value : '#FFE0EA';
        renderColorSwatches(); updateBallEditorPreview();
      });
      $id('ballAddLine').addEventListener('click', () => {
        if (!editorDraft) return;
        editorDraft.lines.push(''); renderLineRows(ballLinesEditor, editorDraft.lines, true);
      });
      $id('roleAddLine').addEventListener('click', () => {
        if (!roleLineRole) return;
        roleLineDraft.push(''); renderLineRows(roleLinesEditor, roleLineDraft, true);
      });
      ballEditorForm.addEventListener('submit', e => {
        e.preventDefault();
        if (!editorDraft) return;
        const name = editorDraft.name.trim();
        if (!name) { say('先给这个球起个名字'); ballNameInput.focus(); return; }
        if (editorId) {
          const c = state.customBalls.find(item => item.id === editorId); if (c) Object.assign(c, { name, color: editorDraft.color, text: editorDraft.text.trim(), lines: normalizeLines(editorDraft.lines) });
        } else {
          const id = makeId('custom:');
          state.customBalls.push({ id, name, color: editorDraft.color, text: editorDraft.text.trim(), lines: normalizeLines(editorDraft.lines) });
          if (pickerOpen) {
            if (pickerMode === 'pinch') { state.pinch.balls.push(id); ensurePinchCoverage(); }
            else if (pickerMode === 'merge' && pickerLevel >= 0) { state.merge.levels[pickerLevel] = id; renderMergePrep(); }
          }
          editorId = id;
        }
        const saved = saveState(); closeBallEditor();
        if (saved) {
          renderPinchPrep(); renderMergePrep(); if (pickerOpen) renderBallPicker();
          if (pickerOpen && pickerMode === 'merge') closeBallPicker();
        }
      });
      ballDelete.addEventListener('click', () => {
        if (!editorId) return;
        if (!window.confirm('删除这个球？')) return;
        const id = editorId;
        state.customBalls = state.customBalls.filter(c => c.id !== id);
        state.pinch.balls = state.pinch.balls.filter(item => item !== id);
        state.merge.levels = state.merge.levels.map((item, index) => item === id ? PURE_DEFAULT[index % PURE_DEFAULT.length] : item);
        saveState(); closeBallEditor(); renderPinchPrep(); renderMergePrep(); if (pickerOpen) renderBallPicker();
      });
      roleLinesForm.addEventListener('submit', e => {
        e.preventDefault();
        if (!roleLineRole) return;
        const lines = normalizeLines(roleLineDraft);
        if (lines.length) state.roleLines[roleLineRole.id] = lines; else delete state.roleLines[roleLineRole.id];
        saveState(); closeRoleLines(); if (pickerOpen) renderBallPicker();
      });

      pinchCanvas.addEventListener('pointerdown', e => {
        if (!pinch.running || pinch.drag) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        const p = pinchPoint(e), b = pinchHit(p.x, p.y); if (!b) return;
        e.preventDefault(); const now = performance.now();
        try { const sel = window.getSelection && window.getSelection(); if (sel && sel.rangeCount) sel.removeAllRanges(); } catch (_) {}
        pinch.drag = { ball: b, pointerId: e.pointerId, startX: p.x, startY: p.y, dx: 0, dy: 0, dist: 0, startedAt: now, pullStart: 0, threshold: Math.max(18, b.r * .7), pullNeed: 1200 };
        pinch.pointerId = e.pointerId; b.held = true; b.vx = 0; b.vy = 0;
        try { pinchCanvas.setPointerCapture(e.pointerId); } catch (_) {}
      });
      pinchCanvas.addEventListener('pointermove', pinchMove);
      pinchCanvas.addEventListener('pointerup', e => endPinchPointer(e, false));
      pinchCanvas.addEventListener('pointercancel', e => endPinchPointer(e, true));
      [pinchStage, pinchCanvas].forEach(el => {
        el.addEventListener('contextmenu', e => e.preventDefault());
        el.addEventListener('selectstart', e => e.preventDefault());
        el.addEventListener('dragstart', e => e.preventDefault());
      });
      pinchCanvas.addEventListener('touchstart', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
      pinchCanvas.addEventListener('touchmove', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
      [mergeStage, mergeCanvas].forEach(el => {
        el.addEventListener('contextmenu', e => e.preventDefault());
        el.addEventListener('selectstart', e => e.preventDefault());
      });

      mergeCanvas.addEventListener('pointerdown', e => {
        if (!merge.running || merge.ended || merge.currentLevel == null) return;
        if (performance.now() < merge.lockUntil) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault(); merge.dragging = true; merge.pointerId = e.pointerId; updateMergeAim(e);
        try { mergeCanvas.setPointerCapture(e.pointerId); } catch (_) {}
      });
      mergeCanvas.addEventListener('pointermove', e => { if (merge.dragging && e.pointerId === merge.pointerId) updateMergeAim(e); });
      mergeCanvas.addEventListener('pointerup', e => {
        if (!merge.dragging || e.pointerId !== merge.pointerId) return;
        updateMergeAim(e); merge.dragging = false; merge.pointerId = null;
        try { mergeCanvas.releasePointerCapture(e.pointerId); } catch (_) {}
        dropMergeCurrent();
      });
      mergeCanvas.addEventListener('pointercancel', () => { merge.dragging = false; merge.pointerId = null; });

      document.addEventListener('keydown', e => {
        if (!active || e.key !== 'Escape') return;
        if (gamesSettingsMask.classList.contains('show')) { e.preventDefault(); closeGamesSettings(); }
        else if (gamesHistoryMask.classList.contains('show')) { e.preventDefault(); closeGamesHistory(); }
        else if (roleLinesMask.classList.contains('show')) { e.preventDefault(); closeRoleLines(); }
        else if (ballEditorMask.classList.contains('show')) { e.preventDefault(); closeBallEditor(); }
        else if (ballPickerMask.classList.contains('show')) { e.preventDefault(); closeBallPicker(); }
      });

      let resizeTimer = 0;
      window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
          if (!active) return;
          if (currentScreen === 'pinch-play' && pinch.running) resizePinch();
          if (currentScreen === 'merge-play' && merge.running) resizeMerge();
        }, 120);
      });

      function resizePinch() {
        const nw = pinchStage.clientWidth, nh = pinchStage.clientHeight;
        if (nw < 10 || nh < 10 || !pinch.w || !pinch.h) return;
        const sx = nw / pinch.w, sy = nh / pinch.h;
        pinch.w = nw; pinch.h = nh; pinch.ctx = prepareCanvas(pinchCanvas, nw, nh); pinch.radii = pinchRadii(nw, nh);
        pinch.balls.forEach(b => { b.r = pinch.radii[b.slot]; b.x = clamp(b.x * sx, b.r + 6, nw - b.r - 6); b.y = clamp(b.y * sy, b.r + 6, nh - b.r - 6); });
        pinch.drag = null; pinch.pointerId = null;
      }

      function resizeMerge() {
        const nw = mergeStage.clientWidth, nh = mergeStage.clientHeight;
        if (nw < 10 || nh < 10 || !merge.w || !merge.h) return;
        const sx = nw / merge.w, sy = nh / merge.h;
        merge.w = nw; merge.h = nh; merge.ctx = prepareCanvas(mergeCanvas, nw, nh);
        merge.radii = mergeRadii(nw, state.merge.levels.length);
        merge.gravity = Math.max(1050, nh * 1.72);
        const pad = Math.max(10, Math.min(18, nw * .03)); merge.left = pad; merge.right = nw - pad; merge.bottom = nh - 8; merge.dangerY = clamp(nh * .12, 68, 90);
        merge.balls.forEach(b => { b.r = merge.radii[b.level]; b.x = clamp(b.x * sx, merge.left + b.r, merge.right - b.r); b.y = Math.min(b.y * sy, merge.bottom - b.r); });
        merge.aimX = clamp(merge.aimX * sx, merge.left, merge.right); merge.dragging = false; merge.pointerId = null;
        drawMergeNextPreview();
      }

      api._debug = { state, pinch, merge, getBall };
      window.AIMEGames._active = api;
      return api;
    },
  };
})();
