/*
 * AIME · 全站外观
 * One local appearance model for splash, home and the user's space.
 * Per-screen centres may follow the shared "my ball" or override it.
 */
(() => {
  'use strict';

  const KEY = 'aime.appearance.v1';
  const OLD_THEME_KEY = 'aime.theme.v1';
  const HOME_SMALL_KEYS = ['zayniy', 'role', 'settings', 'game', 'more'];
  const SPACE_ORB_KEYS = ['mood', 'moments', 'chat', 'universe', 'letter'];
  const HOME_SMALL_DEFAULTS = {
    zayniy: '#FFF5C7', role: '#FFE0EA', settings: '#DCF8EE', game: '#EFE7FF', more: '#F7F2EB',
  };
  const SPACE_ORB_DEFAULTS = {
    mood: '#FFE0EA', moments: '#FFF4C4', chat: '#D8EEFF', universe: '#ECE4FF', letter: '#DCF8E9',
  };
  const HOME_LABEL_DEFAULTS = {
    zayniy: '#A78B3A', role: '#C67B94', settings: '#69AE96', game: '#8A76C5', more: '#9C9184',
  };
  const SPACE_LABEL_DEFAULTS = {
    mood: '#B57488', moments: '#A38A3C', chat: '#5A86B0', universe: '#8270B8', letter: '#5F9B84',
  };
  const FONT_KEYS = ['system', 'serif', 'kai', 'mono'];
  const DEFAULT_ACCENT = '#586A5E';
  const DEFAULT_ZAYNIY_PHRASES = [
    '感谢支持₌᳐･֊･₌᳐੭',
    '天天开心呀！',
    '嘿嘿嘿',
    '我这么好捏吗？哼꒰ *•ɷ•* ꒱',
    '要不要玩玩我写的设定呢！',
    '愿你和你的爱人幸福美满呢！',
    'love you ♡︎',
  ];
  const LEGACY_HOME_SMALL = {
    warm: { zayniy: '#FFF5C7', role: '#FFE0EA', settings: '#DCF8EE', game: '#EFE7FF', more: '#F7F2EB' },
    peach: { zayniy: '#FFF6D6', role: '#FFE4E8', settings: '#E0F6EA', game: '#EFEAFF', more: '#F7F3ED' },
    mint: { zayniy: '#FAF3CE', role: '#FFE2EC', settings: '#DDF7F0', game: '#E9EEFF', more: '#F6F2EC' },
    lilac: { zayniy: '#FFF4CE', role: '#FFE1EE', settings: '#E0F7EC', game: '#EFE6FF', more: '#F7F2ED' },
  };

  const isHex = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
  const isImage = value => typeof value === 'string' && (value.startsWith('data:image/') || /^(\.\/)?(?:images\/)?[A-Za-z0-9._-]+\.(?:png|jpe?g|webp|gif)$/i.test(value));
  const color = (value, fallback) => isHex(value) ? value.toLowerCase() : fallback;
  const clone = obj => JSON.parse(JSON.stringify(obj));
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];

  function defaults() {
    const small = {}, orbs = {};
    HOME_SMALL_KEYS.forEach(key => { small[key] = { color: HOME_SMALL_DEFAULTS[key], image: '', label: HOME_LABEL_DEFAULTS[key] }; });
    SPACE_ORB_KEYS.forEach(key => { orbs[key] = { color: SPACE_ORB_DEFAULTS[key], image: '', label: SPACE_LABEL_DEFAULTS[key] }; });
    return {
      v: 1,
      splash: { bg: '#FDFBF8', image: '', letters: ['#FFFFFF', '#FFFFFF', '#FFFFFF', '#FFFFFF'], subColor: '#988D83' },
      commonBg: { color: '#FFFFFF', image: '' },
      theme: { font: 'system', accent: DEFAULT_ACCENT, text: '#3A3530', glass: '#FFFFFF' },
      meBall: { color: '#D6EDFF', image: '' },
      zayniy: { ball: { color: '#FFF5C7', image: '' }, phrases: [...DEFAULT_ZAYNIY_PHRASES] },
      home: { bg: { follow: true, color: '#FFFFFF', image: '' }, center: { follow: true, color: '#D6EDFF', image: '' }, small },
      space: { bg: { follow: true, color: '#FFFFFF', image: '' }, center: { follow: true, color: '#D6EDFF', image: '' }, orbs },
      settings: { bg: { follow: true, color: '#F6F3ED', image: '' } },
      moments: { bg: { color: '#FFFFFF', image: '' } },
      roles: { bg: { color: '#FFFFFF', image: '' }, badgeRim: '#FFFFFF' },
    };
  }

  function normalizeLook(raw, fallback) {
    const look = raw && typeof raw === 'object' ? raw : {};
    const out = { color: color(look.color, fallback.color), image: isImage(look.image) ? look.image : '' };
    if ('label' in fallback) out.label = color(look.label, fallback.label);
    return out;
  }
  function normalizeCenter(raw, fallback) {
    const center = normalizeLook(raw, fallback);
    center.follow = !(raw && raw.follow === false);
    return center;
  }
  function normalizeScreenBg(raw, fallback) {
    const hasSavedBg = !!raw && typeof raw === 'object';
    const bg = normalizeLook(raw, fallback);
    const explicit = hasSavedBg && typeof raw.follow === 'boolean';
    const customized = !!bg.image || bg.color.toLowerCase() !== '#ffffff';
    // Older saves did not have a "follow" flag. Keep their custom page
    // backgrounds as per-page overrides instead of replacing them silently.
    // A screen added later (no saved bg object at all) uses its default,
    // e.g. the settings page follows the unified background from day one.
    if (explicit) bg.follow = raw.follow;
    else if (!hasSavedBg) bg.follow = fallback.follow !== false;
    else bg.follow = !customized;
    return bg;
  }
  function normalize(raw) {
    const fallback = defaults();
    if (!raw || typeof raw !== 'object') return fallback;
    const out = clone(fallback);
    const splash = raw.splash && typeof raw.splash === 'object' ? raw.splash : {};
    out.splash.bg = color(splash.bg, fallback.splash.bg);
    out.splash.image = isImage(splash.image) ? splash.image : '';
    out.splash.subColor = color(splash.subColor, fallback.splash.subColor);
    if (Array.isArray(splash.letters)) {
      out.splash.letters = [0, 1, 2, 3].map(i => color(splash.letters[i], fallback.splash.letters[i]));
    }
    out.commonBg = normalizeLook(raw.commonBg, fallback.commonBg);
    const rawTheme = raw.theme && typeof raw.theme === 'object' ? raw.theme : {};
    out.theme.font = FONT_KEYS.includes(rawTheme.font) ? rawTheme.font : fallback.theme.font;
    out.theme.accent = color(rawTheme.accent, fallback.theme.accent);
    out.theme.text = color(rawTheme.text, fallback.theme.text);
    out.theme.glass = color(rawTheme.glass, fallback.theme.glass);
    out.meBall = normalizeLook(raw.meBall, fallback.meBall);
    const zayniy = raw.zayniy && typeof raw.zayniy === 'object' ? raw.zayniy : {};
    out.zayniy.ball = normalizeLook(zayniy.ball, fallback.zayniy.ball);
    if (Array.isArray(zayniy.phrases)) {
      out.zayniy.phrases = zayniy.phrases.filter(x => typeof x === 'string' && x.trim()).map(x => x.trim()).slice(0, 60);
    }
    const home = raw.home && typeof raw.home === 'object' ? raw.home : {};
    out.home.bg = normalizeScreenBg(home.bg, fallback.home.bg);
    out.home.center = normalizeCenter(home.center, fallback.home.center);
    const homeSmall = home.small && typeof home.small === 'object' ? home.small : {};
    HOME_SMALL_KEYS.forEach(key => { out.home.small[key] = normalizeLook(homeSmall[key], fallback.home.small[key]); });
    const space = raw.space && typeof raw.space === 'object' ? raw.space : {};
    out.space.bg = normalizeScreenBg(space.bg, fallback.space.bg);
    out.space.center = normalizeCenter(space.center, fallback.space.center);
    const spaceOrbs = space.orbs && typeof space.orbs === 'object' ? space.orbs : {};
    SPACE_ORB_KEYS.forEach(key => { out.space.orbs[key] = normalizeLook(spaceOrbs[key], fallback.space.orbs[key]); });
    const settings = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
    out.settings.bg = normalizeScreenBg(settings.bg, fallback.settings.bg);
    const moments = raw.moments && typeof raw.moments === 'object' ? raw.moments : {};
    out.moments.bg = normalizeLook(moments.bg, fallback.moments.bg);
    const roles = raw.roles && typeof raw.roles === 'object' ? raw.roles : {};
    out.roles.bg = normalizeLook(roles.bg, fallback.roles.bg);
    out.roles.badgeRim = color(roles.badgeRim, fallback.roles.badgeRim);
    return out;
  }

  function legacyModel() {
    const out = defaults();
    try {
      const old = JSON.parse(localStorage.getItem(OLD_THEME_KEY) || 'null');
      if (old && Array.isArray(old.center) && isHex(old.center[0])) out.meBall.color = old.center[0].toLowerCase();
      const palette = old && LEGACY_HOME_SMALL[old.palette];
      if (palette) HOME_SMALL_KEYS.forEach(key => { out.home.small[key].color = palette[key]; });
    } catch (_) {}
    return out;
  }

  function shade(value) {
    const m = /^#([0-9a-f]{6})$/i.exec(value || '');
    if (!m) return '#C4E3FC';
    const n = parseInt(m[1], 16);
    const rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    const avg = (rgb[0] + rgb[1] + rgb[2]) / 3;
    const shift = avg < 90 ? .16 : -.11;
    const v = rgb.map(c => Math.max(0, Math.min(255, Math.round(c + 255 * shift))));
    return '#' + v.map(c => c.toString(16).padStart(2, '0')).join('');
  }
  function rgbOf(value) {
    const m = /^#([0-9a-f]{6})$/i.exec(value || '');
    if (!m) return [88, 106, 94];
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function brightness(value) {
    const rgb = rgbOf(value);
    return (rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722) / 255;
  }
  function accentInfo(value) {
    const accent = isHex(value) ? value.toLowerCase() : DEFAULT_ACCENT;
    const reference = rgbOf(accent);
    const ink = brightness(accent) > .62 ? '#302A24' : '#FFFDF8';
    let deep = reference.slice();
    for (let i = 0; i < 24 && (deep[0] * 0.2126 + deep[1] * 0.7152 + deep[2] * 0.0722) / 255 > .46; i++) {
      deep = deep.map(c => Math.round(c * .88));
    }
    return { ink, deep: '#' + deep.map(c => Math.max(0, c).toString(16).padStart(2, '0')).join('') };
  }

  function setBallLook(el, look) {
    if (!el) return;
    el.style.setProperty('--b', look.color);
    el.style.setProperty('--s', shade(look.color));
    if (look.image) {
      el.classList.add('ball-photo');
      el.style.backgroundImage = `url("${look.image}")`;
      el.style.backgroundSize = 'cover';
      el.style.backgroundPosition = 'center';
      el.style.backgroundRepeat = 'no-repeat';
    } else {
      el.classList.remove('ball-photo');
      el.style.removeProperty('background-image');
      el.style.removeProperty('background-size');
      el.style.removeProperty('background-position');
      el.style.removeProperty('background-repeat');
    }
  }
  function setScreenBackground(el, bg) {
    if (!el) return;
    el.style.backgroundColor = bg.color;
    if (bg.image) {
      el.style.backgroundImage = `url("${bg.image}")`;
      el.style.backgroundSize = 'cover';
      el.style.backgroundPosition = 'center';
      el.style.backgroundRepeat = 'no-repeat';
    } else {
      el.style.removeProperty('background-image');
      el.style.removeProperty('background-size');
      el.style.removeProperty('background-position');
      el.style.removeProperty('background-repeat');
    }
  }
  function resolveCenter(model, screen) {
    const center = model[screen].center;
    return center.follow ? model.meBall : { color: center.color, image: center.image };
  }
  function resolveBg(model, screen) {
    const bg = model[screen].bg;
    return bg.follow ? model.commonBg : { color: bg.color, image: bg.image };
  }

  function applyModel(model) {
    const splash = $('#view-splash');
    if (splash) {
      splash.style.backgroundColor = model.splash.bg;
      if (model.splash.image) {
        splash.classList.add('has-bg');
        splash.style.backgroundImage = `url("${model.splash.image}")`;
        splash.style.backgroundSize = 'cover';
        splash.style.backgroundPosition = 'center';
        splash.style.backgroundRepeat = 'no-repeat';
      } else {
        splash.classList.remove('has-bg');
        splash.style.removeProperty('background-image');
        splash.style.removeProperty('background-size');
        splash.style.removeProperty('background-position');
        splash.style.removeProperty('background-repeat');
      }
      $$('#view-splash .brand span').forEach((el, i) => { el.style.color = model.splash.letters[i]; });
      $$('#view-splash #subtitle .ch').forEach(el => { el.style.color = model.splash.subColor; });
    }
    setScreenBackground($('#view-home'), resolveBg(model, 'home'));
    setScreenBackground($('#view-space'), resolveBg(model, 'space'));
    const settingsView = $('#view-settings');
    setScreenBackground(settingsView, resolveBg(model, 'settings'));
    if (settingsView) settingsView.classList.toggle('has-bg-image', !!resolveBg(model, 'settings').image);
    // Generic inner pages share the room light; moments and the role pages own their backgrounds.
    ['view-chat', 'view-letter', 'view-mood', 'view-character', 'view-zayniy',
      'view-zayniy-settings', 'view-skeleton'].forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      setScreenBackground(el, model.commonBg);
      el.classList.toggle('has-bg-image', !!model.commonBg.image);
    });
    const momentsView = $('#view-moments');
    setScreenBackground(momentsView, model.moments.bg);
    if (momentsView) momentsView.classList.toggle('has-bg-image', !!model.moments.bg.image);
    const rolesView = $('#view-roles'), roleDetailView = $('#view-role-detail');
    setScreenBackground(rolesView, model.roles.bg);
    setScreenBackground(roleDetailView, model.roles.bg);
    if (rolesView) rolesView.classList.toggle('has-bg-image', !!model.roles.bg.image);
    if (roleDetailView) roleDetailView.classList.toggle('has-bg-image', !!model.roles.bg.image);
    const root = document.documentElement;
    root.style.setProperty('--center', model.meBall.color);
    root.style.setProperty('--center-s', shade(model.meBall.color));
    root.dataset.font = model.theme.font;
    root.style.setProperty('--accent', model.theme.accent);
    const accent = accentInfo(model.theme.accent);
    root.style.setProperty('--accent-ink', accent.ink);
    root.style.setProperty('--accent-deep', accent.deep);
    root.style.setProperty('--ink', model.theme.text);
    root.style.setProperty('--glass-base', model.theme.glass);
    root.style.setProperty('--role-badge-rim', model.roles.badgeRim);
    setBallLook($('#homeCenterBall'), resolveCenter(model, 'home'));
    HOME_SMALL_KEYS.forEach(key => {
      const node = $(`#homeStage .ball-node[data-key="${key}"]`);
      setBallLook(node && node.querySelector('.ball'), model.home.small[key]);
      const note = node && node.querySelector('.note');
      if (note) note.style.color = model.home.small[key].label;
    });
    setBallLook($('#spaceCenterBall'), resolveCenter(model, 'space'));
    // Zayniy 的公开页由站长固定展示；中心只留浅蓝纯色 + 文字，不用照片。
    setBallLook($('#zayniyCenterBall'), { color: '#D7E8F7', image: '' });
    SPACE_ORB_KEYS.forEach(key => {
      const node = $(`#spaceStage .orbit-node[data-key="${key}"]`);
      setBallLook(node && node.querySelector('.ball'), model.space.orbs[key]);
      const note = node && node.querySelector('.note');
      if (note) note.style.color = model.space.orbs[key].label;
    });
  }

  let stored = null;
  try { stored = localStorage.getItem(KEY); } catch (_) {}
  let raw = null, hadStored = false;
  if (stored) { try { raw = JSON.parse(stored); hadStored = true; } catch (_) {} }
  let model = hadStored ? normalize(raw) : legacyModel();
  if (!hadStored) { try { localStorage.setItem(KEY, JSON.stringify(model)); } catch (_) {} }
  applyModel(model);

  window.AIMEAppearance = {
    getModel() { return clone(model); },
    getDefaults() { return defaults(); },
    saveModel(next) {
      const normalized = normalize(next);
      try { localStorage.setItem(KEY, JSON.stringify(normalized)); }
      catch (_) { return { ok: false, error: 'storage' }; }
      model = normalized;
      applyModel(model);
      return { ok: true, model: clone(model) };
    },
    applyModel,
    resolveCenter,
    resolveBg,
    accentInfo,
    shade,
    zayniyPhrases() { return [...DEFAULT_ZAYNIY_PHRASES]; },
  };
})();
