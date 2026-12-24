/*
 * AIME · 页面自己的背景
 * 朋友圈和角色页各有独立背景（默认白色，不跟统一背景走）。
 * 角色页同时也编辑吧唧外圈的颜色。
 */
(() => {
  'use strict';

  const $ = selector => document.querySelector(selector);
  const appearance = window.AIMEAppearance;
  const mask = $('#pageBgMask');
  const form = $('#pageBgForm');
  if (!appearance || !mask || !form) return;

  const closeBtn = $('#pageBgClose');
  const kicker = $('#pageBgKicker');
  const title = $('#pageBgTitle');
  const note = $('#pageBgNote');
  const preview = $('#pageBgPreview');
  const colorInput = $('#pageBgColor');
  const fileInput = $('#pageBgFile');
  const imageNote = $('#pageBgImageNote');
  const clearBtn = $('#pageBgClear');
  const rimRow = $('#pageBgRimRow');
  const rimInput = $('#pageBgRim');
  const resetBtn = $('#pageBgReset');
  const cancelBtn = $('#pageBgCancel');
  const saveBtn = $('#pageBgSave');
  const toastEl = $('#toast');

  let draft = null;
  let lastFocus = null;
  let imageToken = 0;
  let toastTimer = null;

  function toast(text) {
    if (!toastEl) return;
    toastEl.textContent = text;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 1600);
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

  async function compressBackground(file) {
    if (!file || !file.type || !file.type.startsWith('image/')) throw new Error('not-image');
    if (file.size > 25 * 1024 * 1024) throw new Error('too-big');
    const img = await loadImage(await readFileAsDataURL(file));
    if (!img.naturalWidth || !img.naturalHeight) throw new Error('empty-image');
    const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', .8);
  }

  function defaultsFor(screen) {
    const defaults = appearance.getDefaults();
    return screen === 'roles'
      ? { bg: { ...defaults.roles.bg }, rim: defaults.roles.badgeRim }
      : { bg: { ...defaults.moments.bg }, rim: '#FFFFFF' };
  }

  function syncUi() {
    if (!draft) return;
    colorInput.value = draft.color;
    rimInput.value = draft.rim;
    preview.style.backgroundColor = draft.color;
    preview.style.backgroundImage = draft.image ? `url("${draft.image}")` : 'none';
    clearBtn.disabled = !draft.image;
    imageNote.textContent = draft.image ? '已选图片，会铺满这一页' : '还没有选图片';
    rimRow.hidden = draft.screen !== 'roles';
  }

  function open(screen, config = null) {
    if (screen !== 'moments' && screen !== 'roles' && screen !== 'character') return;
    if (screen === 'character') {
      if (!config) return;
      const color = typeof config.color === 'string' && /^#[0-9a-f]{6}$/i.test(config.color) ? config.color : '#ffffff';
      draft = { screen: 'character', color, image: typeof config.image === 'string' ? config.image : '', rim: '#ffffff', onSave: config.onSave };
      lastFocus = document.activeElement;
      kicker.textContent = 'AIME · 角色朋友圈';
      title.textContent = '角色朋友圈背景';
      note.textContent = '只改这个角色的朋友圈背景。默认纯白，不跟统一背景走。';
      syncUi();
      mask.classList.add('show');
      mask.setAttribute('aria-hidden', 'false');
      setTimeout(() => closeBtn.focus({ preventScroll: true }), 80);
      return;
    }
    const model = appearance.getModel();
    const bg = screen === 'roles' ? model.roles.bg : model.moments.bg;
    draft = { screen, color: bg.color, image: bg.image, rim: model.roles.badgeRim };
    lastFocus = document.activeElement;
    kicker.textContent = screen === 'roles' ? 'AIME · 角色页' : 'AIME · 朋友圈';
    title.textContent = screen === 'roles' ? '角色页背景' : '朋友圈页面背景';
    note.textContent = screen === 'roles'
      ? '角色列表和角色详情共用这张背景。默认纯白，独立保存，不跟统一背景走。'
      : '只改朋友圈整页的背景；顶部封面仍在「编辑资料」里单独换。默认纯白，不跟统一背景走。';
    syncUi();
    mask.classList.add('show');
    mask.setAttribute('aria-hidden', 'false');
    setTimeout(() => closeBtn.focus({ preventScroll: true }), 80);
  }

  function close({ restoreFocus = true } = {}) {
    imageToken++;
    mask.classList.remove('show');
    mask.setAttribute('aria-hidden', 'true');
    draft = null;
    fileInput.value = '';
    if (restoreFocus && lastFocus && typeof lastFocus.focus === 'function') {
      try { lastFocus.focus({ preventScroll: true }); } catch (_) {}
    }
    lastFocus = null;
  }

  $('#momentsBgBtn')?.addEventListener('click', () => open('moments'));
  $('#rolesBgBtn')?.addEventListener('click', () => open('roles'));
  closeBtn.addEventListener('click', () => close());
  cancelBtn.addEventListener('click', () => close());
  mask.addEventListener('click', (e) => { if (e.target === mask) close(); });
  window.addEventListener('hashchange', () => { if (draft) close({ restoreFocus: false }); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && draft) {
      e.preventDefault();
      close();
    }
  });

  colorInput.addEventListener('input', () => {
    if (!draft) return;
    draft.color = colorInput.value;
    preview.style.backgroundColor = draft.color;
  });
  rimInput.addEventListener('input', () => {
    if (!draft) return;
    draft.rim = rimInput.value;
  });
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files && fileInput.files[0];
    if (!file || !draft) return;
    const token = ++imageToken;
    imageNote.textContent = '正在处理图片…';
    try {
      const image = await compressBackground(file);
      if (token !== imageToken || !draft) return;
      draft.image = image;
      syncUi();
    } catch (err) {
      if (token !== imageToken) return;
      imageNote.textContent = '这张图片没读出来，换一张试试';
      toast(err && err.message === 'too-big' ? '这张图太大了，换张小一点的吧' : '这张图片读不出来，换一张试试');
    } finally {
      fileInput.value = '';
    }
  });
  clearBtn.addEventListener('click', () => {
    if (!draft) return;
    imageToken++;
    draft.image = '';
    syncUi();
  });
  resetBtn.addEventListener('click', () => {
    if (!draft) return;
    const defaults = defaultsFor(draft.screen);
    draft.color = defaults.bg.color;
    draft.image = defaults.bg.image;
    draft.rim = defaults.rim;
    syncUi();
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!draft) return;
    if (draft.screen === 'character') {
      let ok = false;
      try { ok = typeof draft.onSave === 'function' && !!draft.onSave({ color: draft.color, image: draft.image }); }
      catch (err) { console.error(err); }
      if (!ok) { toast('没保存成功，浏览器空间可能满了，换张小一点的图片试试'); return; }
      close();
      toast('已保存这一页的背景');
      return;
    }
    const next = appearance.getModel();
    if (draft.screen === 'roles') {
      next.roles.bg = { color: draft.color, image: draft.image };
      next.roles.badgeRim = draft.rim;
    } else {
      next.moments.bg = { color: draft.color, image: draft.image };
    }
    const result = appearance.saveModel(next);
    if (!result.ok) { toast('没保存成功，浏览器空间可能满了，换张小一点的图片试试'); return; }
    close();
    toast('已保存这一页的背景');
  });
  window.AIMEPageBg = {
    openCharacter({ color = '#ffffff', image = '', onSave } = {}) {
      if (typeof onSave !== 'function') return;
      open('character', { color, image, onSave });
    },
  };
})();
