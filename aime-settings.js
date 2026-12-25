/*
 * AIME · 设置中心
 * Splash, my ball, home and my space appearance all share one model.
 * Uploaded pictures are compressed and saved only in this browser.
 */
(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const HOME_SMALL = [
    ['zayniy', 'Zayniy', '左上角 · 你的公开页入口'],
    ['role', '角色', '右上角 · 角色吧唧列表'],
    ['settings', '设置', '左下角 · 外观设置中心'],
    ['game', '小游戏', '右下角 · 捏捏屋 · 合合罐'],
    ['more', '…（更多）', '最下方 · 待安排'],
  ];
  const SPACE_ORBS = [
    ['mood', '心情', '活页心情纸'],
    ['moments', '朋友圈', '我的朋友圈'],
    ['chat', '聊天', '本地聊天本'],
    ['universe', '爱宇宙', '小球的小空间'],
    ['letter', '信件', '信封和信纸'],
  ];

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
  async function compressImage(file, { maxSide = 1600, quality = .8, square = false, preserveAlpha = false } = {}) {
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
    const canvas = document.createElement('canvas'); canvas.width = cw; canvas.height = ch;
    const c = canvas.getContext('2d');
    if (!preserveAlpha) { c.fillStyle = '#FFFFFF'; c.fillRect(0, 0, cw, ch); }
    c.drawImage(img, sx, sy, sw, sh, 0, 0, cw, ch);
    return canvas.toDataURL(preserveAlpha ? 'image/webp' : 'image/jpeg', quality);
  }
  function imageError(err) { return err && err.message === 'too-big' ? '这张图太大了，换张小一点的吧' : '这张图片读不出来，换一张试试'; }

  window.AIMESettings = {
    create(ctx) {
      const { navigate, showToast, goBack, exitSite } = ctx;
      const view = $('#view-settings');
      const backBtn = $('#apeBack');
      const tabs = $$('#apeTabs button', view);
      const panels = $$('.ape-panel', view);
      const splashPreview = $('#apeSplashPreview');
      const splashBgColor = $('#apeSplashBgColor');
      const splashBgInput = $('#apeSplashBgInput');
      const splashBgClear = $('#apeSplashBgClear');
      const letterInputs = $$('#apeLetterInputs input[type="color"]', view);
      const unifyLetterColor = $('#apeUnifyLetterColor');
      const splashSubColor = $('#apeSplashSubColor');
      const resetSplash = $('#apeResetSplash');
      const commonBgColor = $('#apeCommonBgColor');
      const commonBgInput = $('#apeCommonBgInput');
      const commonBgClear = $('#apeCommonBgClear');
      const commonBgSummary = $('#apeCommonBgSummary');
      const settingsBgColor = $('#apeSettingsBgColor');
      const settingsBgInput = $('#apeSettingsBgInput');
      const settingsBgClear = $('#apeSettingsBgClear');
      const settingsBgFollowBtn = $('#apeSettingsBgFollowBtn');
      const settingsBgCustomBtn = $('#apeSettingsBgCustomBtn');
      const settingsBgFollowNote = $('#apeSettingsBgFollowNote');
      const settingsBgEditor = $('#apeSettingsBgEditor');
      const fontOptions = $$('#apeFontOptions .ape-font-option', view);
      const accentColor = $('#apeAccentColor');
      const textColor = $('#apeTextColor');
      const glassColor = $('#apeGlassColor');
      const contrastNote = $('#apeContrastNote');
      const accentDemoBtn = $('#apeAccentDemoBtn');
      const accentDemoTab = $('#apeAccentDemoTab');
      const resetGlobal = $('#apeResetGlobal');
      const mePreview = $('#apeMePreview');
      const meEditor = $('#apeMeEditor');
      const resetMe = $('#apeResetMe');
      const homeFollow = $('#apeHomeCenterFollowBtn');
      const homeCustom = $('#apeHomeCenterCustomBtn');
      const homeFollowNote = $('#apeHomeCenterFollowNote');
      const homeCenterEditor = $('#apeHomeCenterEditor');
      const homeBalls = $('#apeHomeBalls');
      const homeLabelColors = $('#apeHomeLabelColors');
      const homeBgColor = $('#apeHomeBgColor');
      const homeBgInput = $('#apeHomeBgInput');
      const homeBgClear = $('#apeHomeBgClear');
      const homeBgFollowBtn = $('#apeHomeBgFollowBtn');
      const homeBgCustomBtn = $('#apeHomeBgCustomBtn');
      const homeBgFollowNote = $('#apeHomeBgFollowNote');
      const homeBgEditor = $('#apeHomeBgEditor');
      const resetHome = $('#apeResetHome');
      const resetPositions = $('#apeResetPositions');
      const spaceFollow = $('#apeSpaceCenterFollowBtn');
      const spaceCustom = $('#apeSpaceCenterCustomBtn');
      const spaceFollowNote = $('#apeSpaceCenterFollowNote');
      const spaceCenterEditor = $('#apeSpaceCenterEditor');
      const spaceBalls = $('#apeSpaceBalls');
      const spaceLabelColors = $('#apeSpaceLabelColors');
      const spaceBgColor = $('#apeSpaceBgColor');
      const spaceBgInput = $('#apeSpaceBgInput');
      const spaceBgClear = $('#apeSpaceBgClear');
      const spaceBgFollowBtn = $('#apeSpaceBgFollowBtn');
      const spaceBgCustomBtn = $('#apeSpaceBgCustomBtn');
      const spaceBgFollowNote = $('#apeSpaceBgFollowNote');
      const spaceBgEditor = $('#apeSpaceBgEditor');
      const resetSpace = $('#apeResetSpace');
      const aiEndpointInput = $('#apeAiEndpoint');
      const aiKeyInput = $('#apeAiKey');
      const aiKeyToggle = $('#apeAiKeyToggle');
      const aiProvider = $('#apeAiProvider');
      const aiModelInput = $('#apeAiModel');
      const aiModelList = $('#apeAiModelList');
      const aiModelSelect = $('#apeAiModelSelect');
      const aiFetchModels = $('#apeAiFetchModels');
      const aiTestBtn = $('#apeAiTestBtn');
      const aiSaveBtn = $('#apeAiSaveBtn');
      const aiClearBtn = $('#apeAiClearBtn');
      const aiFillDeepSeek = $('#apeAiFillDeepSeek');
      const aiStatus = $('#apeAiStatus');
      const saveBtn = $('#apeSaveBtn');
      const saveStatus = $('#apeSaveStatus');
      const exitBtn = $('#apeExitBtn');
      const api = { active: false, enter() {}, leave() {} };

      let active = false;
      let draft = null;
      let dirty = false;
      let aiDirty = false;
      let activeTab = 'splash';
      const updaters = [];

      function markDirty() {
        dirty = true;
        updateStatus();
      }
      function updateStatus() {
        saveStatus.textContent = (dirty || aiDirty) ? '有改动，还没有保存' : '已保存';
        saveStatus.classList.toggle('is-dirty', dirty || aiDirty);
        saveBtn.disabled = !dirty && !aiDirty;
      }
      function backTarget() {
        const from = history.state && history.state.aimeFrom;
        return from === 'zayniy' ? 'zayniy' : 'home';
      }
      function showTab(tab) {
        activeTab = tab;
        tabs.forEach(btn => btn.setAttribute('aria-selected', btn.dataset.tab === tab ? 'true' : 'false'));
        panels.forEach(panel => { panel.hidden = panel.dataset.panel !== tab; });
      }

      function setLookSwatch(el, look) {
        el.style.backgroundColor = look.color;
        if (look.image) el.style.backgroundImage = `url("${look.image}")`;
        else el.style.removeProperty('background-image');
      }
      function updateMePreview() {
        if (!draft) return;
        setLookSwatch(mePreview, draft.meBall);
      }
      function updateSplashPreview() {
        if (!draft) return;
        splashPreview.style.backgroundColor = draft.splash.bg;
        if (draft.splash.image) {
          splashPreview.style.backgroundImage = `url("${draft.splash.image}")`;
          splashPreview.style.backgroundSize = 'cover';
          splashPreview.style.backgroundPosition = 'center';
        } else {
          splashPreview.style.removeProperty('background-image');
          splashPreview.style.removeProperty('background-size');
          splashPreview.style.removeProperty('background-position');
        }
        $$('#apeSplashPreview .ape-preview-letters span', view).forEach((span, i) => { span.style.color = draft.splash.letters[i]; });
        $('.ape-preview-sub', view).style.color = draft.splash.subColor;
      }
      function updateThemeControls() {
        if (!draft) return;
        accentColor.value = draft.theme.accent;
        const info = window.AIMEAppearance.accentInfo(draft.theme.accent);
        accentDemoBtn.style.backgroundColor = draft.theme.accent;
        accentDemoBtn.style.color = info.ink;
        accentDemoTab.style.backgroundColor = draft.theme.accent;
        accentDemoTab.style.color = info.ink;
        textColor.value = draft.theme.text;
        glassColor.value = draft.theme.glass;
        const lum = value => {
          const parts = [1, 3, 5].map(i => parseInt(value.slice(i, i + 2), 16) / 255).map(c => c <= .03928 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4));
          return parts[0] * .2126 + parts[1] * .7152 + parts[2] * .0722;
        };
        const la = lum(draft.theme.text), lb = lum(draft.theme.glass);
        contrastNote.hidden = (Math.max(la, lb) + .05) / (Math.min(la, lb) + .05) >= 3;
        fontOptions.forEach(btn => btn.setAttribute('aria-pressed', btn.dataset.font === draft.theme.font ? 'true' : 'false'));
      }
      function updateBackgroundSummary() {
        if (!draft) return;
        const followers = [];
        if (draft.home.bg.follow) followers.push('主界面');
        if (draft.space.bg.follow) followers.push('我的空间');
        if (draft.settings.bg.follow) followers.push('设置页');
        commonBgSummary.textContent = followers.length
          ? `${followers.join('、')}正在跟随统一背景。`
          : '现在没有页面跟随统一背景。到「主界面」或「我的空间」里打开跟随，这里选的背景才会用上。';
      }
      function setAiStatus(text, tone = '') {
        aiStatus.textContent = text;
        aiStatus.classList.toggle('is-ok', tone === 'ok');
        aiStatus.classList.toggle('is-error', tone === 'error');
      }
      function setAiModelDatalist(models = []) {
        aiModelList.textContent = '';
        [...new Set(models)].forEach(id => {
          const o = document.createElement('option'); o.value = id; aiModelList.append(o);
        });
      }
      function findAiProviderByEndpoint(endpoint) {
        const target = String(endpoint || '').trim().replace(/\/+$/, '');
        const entries = Object.entries((window.AIMEAI && window.AIMEAI.PROVIDERS) || {});
        const found = entries.find(([key, p]) => key !== 'custom' && p.endpoint.replace(/\/+$/, '') === target);
        return found ? found[0] : 'custom';
      }
      function syncAiProviderFromInput() {
        if (!window.AIMEAI) return;
        const key = findAiProviderByEndpoint(aiEndpointInput.value);
        aiProvider.value = key;
        const p = window.AIMEAI.PROVIDERS[key];
        setAiModelDatalist(p ? p.models : []);
        aiModelInput.placeholder = p && p.models.length ? `例如 ${p.models[0]}` : '例如 deepseek-flash';
      }
      function applyAiProvider(key) {
        if (!window.AIMEAI) return;
        const p = window.AIMEAI.PROVIDERS[key] || window.AIMEAI.PROVIDERS.custom;
        aiProvider.value = key in window.AIMEAI.PROVIDERS ? key : 'custom';
        if (aiProvider.value === 'custom') { setAiModelDatalist([]); return; }
        aiEndpointInput.value = p.endpoint;
        aiModelInput.value = p.models.length ? p.models[0] : '';
        setAiModelDatalist(p.models);
        aiModelInput.placeholder = p.models.length ? `例如 ${p.models[0]}` : '填这个服务的模型名';
        aiModelSelect.hidden = true; aiModelSelect.textContent = '';
        aiFieldChanged();
        if (p.models.length) setAiStatus(`已填入 ${p.name} 的地址和常用模型。接着粘贴 API Key，再点「测试连接」。`);
        else setAiStatus(`已填入 ${p.name} 的地址。粘贴 Key 后点「从接口获取模型」，或手动填模型名。`);
      }
      function loadAiFields() {
        if (!window.AIMEAI) return;
        const cfg = window.AIMEAI.getConfig();
        aiEndpointInput.value = cfg.endpoint;
        aiKeyInput.value = cfg.apiKey;
        aiModelInput.value = cfg.model;
        aiKeyInput.type = 'password';
        aiKeyToggle.textContent = '显示';
        aiModelSelect.hidden = true;
        aiModelSelect.textContent = '';
        syncAiProviderFromInput();
        aiDirty = false;
        if (window.AIMEAI.isConfigured(cfg)) setAiStatus('已配置 · 聊天里切到「按设定」或「直聊 AI」才会使用', 'ok');
        else setAiStatus('还没有配置');
      }
      function readAiFields() {
        return { endpoint: aiEndpointInput.value.trim(), apiKey: aiKeyInput.value.trim(), model: aiModelInput.value.trim() };
      }
      function aiValidationMessage(cfg) {
        if (!cfg.endpoint) return 'API 地址要填。';
        if (!/^https?:\/\//i.test(cfg.endpoint)) return 'API 地址要以 http:// 或 https:// 开头。';
        if (!cfg.model) return '模型名要填。';
        return '';
      }
      function saveAiFromUi() {
        if (!window.AIMEAI) return false;
        const cfg = readAiFields();
        const bad = aiValidationMessage(cfg);
        if (bad) { setAiStatus(bad, 'error'); showToast(bad); return false; }
        try {
          window.AIMEAI.saveConfig(cfg);
          aiDirty = false;
          updateStatus();
          setAiStatus('已保存在这个浏览器 · 去聊天里切到「按设定」或「直聊 AI」就可以用', 'ok');
          return true;
        } catch (err) {
          console.error(err);
          setAiStatus('没有保存下来：浏览器存储空间可能满了。', 'error');
          return false;
        }
      }

      /*
       * makeBallRow() builds one reusable editor for a ball: swatch, arbitrary
       * colour, square picture upload and a clear-picture action.
       */
      function makeBallRow(parent, { label, sub, getLook, onChange }) {
        const row = document.createElement('div'); row.className = 'ape-ball-row';
        const swatch = document.createElement('div'); swatch.className = 'ape-ball-swatch'; swatch.setAttribute('aria-hidden', 'true');
        const info = document.createElement('div'); info.className = 'ape-ball-info';
        const name = document.createElement('span'); name.className = 'ape-ball-name'; name.textContent = label;
        const subEl = document.createElement('span'); subEl.className = 'ape-ball-sub'; subEl.textContent = sub || '';
        info.append(name); if (sub) info.append(subEl);
        const colorInput = document.createElement('input'); colorInput.type = 'color'; colorInput.className = 'ape-color-input';
        colorInput.setAttribute('aria-label', `${label}的颜色`);
        const fileLabel = document.createElement('label'); fileLabel.className = 'ape-file-button'; fileLabel.textContent = '换图';
        fileLabel.setAttribute('aria-label', `给${label}换图片`);
        const fileInput = document.createElement('input'); fileInput.type = 'file'; fileInput.accept = 'image/*'; fileInput.hidden = true;
        fileLabel.append(fileInput);
        const clearBtn = document.createElement('button'); clearBtn.type = 'button'; clearBtn.className = 'ape-ball-clear'; clearBtn.textContent = '清除'; clearBtn.setAttribute('aria-label', `清除${label}的图片`);
        row.append(swatch, info, colorInput, fileLabel, clearBtn);
        parent.append(row);

        const update = () => {
          if (!draft) return;
          const look = getLook(); if (!look) return;
          setLookSwatch(swatch, look);
          colorInput.value = look.color;
          clearBtn.hidden = !look.image;
        };
        updaters.push(update);

        colorInput.addEventListener('input', () => {
          if (!draft) return;
          const look = getLook(); if (!look) return;
          look.color = colorInput.value;
          setLookSwatch(swatch, look);
          markDirty();
          if (onChange) onChange();
        });
        fileInput.addEventListener('change', async (e) => {
          const f = e.target.files && e.target.files[0]; e.target.value = '';
          if (!f) return;
          try {
            const src = window.AIMECrop
              ? await window.AIMECrop.open(f, { title: `裁剪「${label}」图片` })
              : await compressImage(f, { maxSide: 460, square: true, quality: .85, preserveAlpha: true });
            if (!src) return;
            if (!draft || !active) return;
            const look = getLook(); if (!look) return;
            look.image = src;
            setLookSwatch(swatch, look);
            clearBtn.hidden = false;
            markDirty();
            if (onChange) onChange();
          } catch (err) { showToast(imageError(err)); }
        });
        clearBtn.addEventListener('click', () => {
          if (!draft) return;
          const look = getLook(); if (!look) return;
          look.image = '';
          setLookSwatch(swatch, look);
          clearBtn.hidden = true;
          markDirty();
          if (onChange) onChange();
        });
      }

      function buildEditors() {
        makeBallRow(meEditor, { label: '我的球', sub: '任意颜色，或者上传一张自己的图', getLook: () => draft && draft.meBall, onChange: updateMePreview });
        makeBallRow(homeCenterEditor, { label: '主界面 · 我的球', sub: '只替换这一页的中间球', getLook: () => draft && draft.home.center });
        makeBallRow(spaceCenterEditor, { label: '我的空间 · 我的球', sub: '只替换这一页的中间球', getLook: () => draft && draft.space.center });
        HOME_SMALL.forEach(([key, label, sub]) => {
          makeBallRow(homeBalls, { label, sub, getLook: () => draft && draft.home.small[key] });
        });
        SPACE_ORBS.forEach(([key, label, sub]) => {
          makeBallRow(spaceBalls, { label, sub, getLook: () => draft && draft.space.orbs[key] });
        });
      }
      function makeLabelColorRow(parent, { label, getLook }) {
        const row = document.createElement('div'); row.className = 'ape-label-color-row';
        const name = document.createElement('span'); name.className = 'ape-label-color-name'; name.textContent = `${label} 下面的小字`;
        const input = document.createElement('input'); input.type = 'color'; input.className = 'ape-color-input';
        input.setAttribute('aria-label', `${label}下面的小字颜色`);
        row.append(name, input); parent.append(row);
        const update = () => {
          if (!draft) return;
          const look = getLook(); if (look) input.value = look.label;
        };
        updaters.push(update);
        input.addEventListener('input', () => {
          if (!draft) return;
          const look = getLook(); if (!look) return;
          look.label = input.value;
          markDirty();
        });
      }
      function buildLabelEditors() {
        HOME_SMALL.forEach(([key, label]) => {
          makeLabelColorRow(homeLabelColors, { label, getLook: () => draft && draft.home.small[key] });
        });
        SPACE_ORBS.forEach(([key, label]) => {
          makeLabelColorRow(spaceLabelColors, { label, getLook: () => draft && draft.space.orbs[key] });
        });
      }

      function syncUiFromDraft() {
        if (!draft) return;
        splashBgColor.value = draft.splash.bg;
        splashBgClear.disabled = !draft.splash.image;
        letterInputs.forEach((input, i) => { input.value = draft.splash.letters[i]; });
        unifyLetterColor.value = draft.splash.letters[0];
        splashSubColor.value = draft.splash.subColor;
        updateSplashPreview();
        commonBgColor.value = draft.commonBg.color;
        commonBgClear.disabled = !draft.commonBg.image;
        settingsBgColor.value = draft.settings.bg.color;
        settingsBgClear.disabled = !draft.settings.bg.image;
        updateThemeControls();
        updaters.forEach(update => update());
        updateMePreview();
        homeBgColor.value = draft.home.bg.color;
        homeBgClear.disabled = !draft.home.bg.image;
        spaceBgColor.value = draft.space.bg.color;
        spaceBgClear.disabled = !draft.space.bg.image;

        const homeIsFollow = draft.home.center.follow !== false;
        homeFollow.setAttribute('aria-pressed', homeIsFollow ? 'true' : 'false');
        homeCustom.setAttribute('aria-pressed', homeIsFollow ? 'false' : 'true');
        homeFollowNote.hidden = !homeIsFollow;
        homeCenterEditor.hidden = homeIsFollow;
        const spaceIsFollow = draft.space.center.follow !== false;
        spaceFollow.setAttribute('aria-pressed', spaceIsFollow ? 'true' : 'false');
        spaceCustom.setAttribute('aria-pressed', spaceIsFollow ? 'false' : 'true');
        spaceFollowNote.hidden = !spaceIsFollow;
        spaceCenterEditor.hidden = spaceIsFollow;
        const homeBgIsFollow = draft.home.bg.follow !== false;
        homeBgFollowBtn.setAttribute('aria-pressed', homeBgIsFollow ? 'true' : 'false');
        homeBgCustomBtn.setAttribute('aria-pressed', homeBgIsFollow ? 'false' : 'true');
        homeBgFollowNote.hidden = !homeBgIsFollow;
        homeBgEditor.hidden = homeBgIsFollow;
        const spaceBgIsFollow = draft.space.bg.follow !== false;
        spaceBgFollowBtn.setAttribute('aria-pressed', spaceBgIsFollow ? 'true' : 'false');
        spaceBgCustomBtn.setAttribute('aria-pressed', spaceBgIsFollow ? 'false' : 'true');
        spaceBgFollowNote.hidden = !spaceBgIsFollow;
        spaceBgEditor.hidden = spaceBgIsFollow;
        const settingsBgIsFollow = draft.settings.bg.follow !== false;
        settingsBgFollowBtn.setAttribute('aria-pressed', settingsBgIsFollow ? 'true' : 'false');
        settingsBgCustomBtn.setAttribute('aria-pressed', settingsBgIsFollow ? 'false' : 'true');
        settingsBgFollowNote.hidden = !settingsBgIsFollow;
        settingsBgEditor.hidden = settingsBgIsFollow;
        updateBackgroundSummary();
        updateStatus();
      }

      /* splash */
      splashBgColor.addEventListener('input', () => {
        if (!draft) return;
        draft.splash.bg = splashBgColor.value;
        updateSplashPreview(); markDirty();
      });
      splashBgInput.addEventListener('change', async (e) => {
        const f = e.target.files && e.target.files[0]; e.target.value = '';
        if (!f) return;
        try {
          const src = await compressImage(f, { maxSide: 1600, quality: .8 });
          if (!draft || !active) return;
          draft.splash.image = src;
          splashBgClear.disabled = false;
          updateSplashPreview(); markDirty();
        } catch (err) { showToast(imageError(err)); }
      });
      splashBgClear.addEventListener('click', () => {
        if (!draft) return;
        draft.splash.image = '';
        splashBgClear.disabled = true;
        updateSplashPreview(); markDirty();
      });
      letterInputs.forEach(input => {
        input.addEventListener('input', () => {
          if (!draft) return;
          draft.splash.letters[Number(input.dataset.letterIndex)] = input.value;
          updateSplashPreview(); markDirty();
        });
      });
      unifyLetterColor.addEventListener('input', () => {
        if (!draft) return;
        draft.splash.letters = [unifyLetterColor.value, unifyLetterColor.value, unifyLetterColor.value, unifyLetterColor.value];
        syncUiFromDraft();
        markDirty();
      });
      splashSubColor.addEventListener('input', () => {
        if (!draft) return;
        draft.splash.subColor = splashSubColor.value;
        updateSplashPreview(); markDirty();
      });
      resetSplash.addEventListener('click', () => {
        if (!draft) return;
        draft.splash = window.AIMEAppearance.getDefaults().splash;
        syncUiFromDraft(); markDirty();
      });

      /* global: common background, main font and accent */
      fontOptions.forEach(btn => {
        btn.addEventListener('click', () => {
          if (!draft) return;
          draft.theme.font = btn.dataset.font;
          updateThemeControls();
          markDirty();
        });
      });
      accentColor.addEventListener('input', () => {
        if (!draft) return;
        draft.theme.accent = accentColor.value;
        updateThemeControls();
        markDirty();
      });
      textColor.addEventListener('input', () => {
        if (!draft) return;
        draft.theme.text = textColor.value;
        updateThemeControls();
        markDirty();
      });
      glassColor.addEventListener('input', () => {
        if (!draft) return;
        draft.theme.glass = glassColor.value;
        updateThemeControls();
        markDirty();
      });
      resetGlobal.addEventListener('click', () => {
        if (!draft) return;
        const defaults = window.AIMEAppearance.getDefaults();
        draft.commonBg = defaults.commonBg;
        draft.theme = defaults.theme;
        draft.settings.bg = defaults.settings.bg;
        syncUiFromDraft();
        markDirty();
      });

      /* my ball + centre follow toggles */
      resetMe.addEventListener('click', () => {
        if (!draft) return;
        draft.meBall = window.AIMEAppearance.getDefaults().meBall;
        syncUiFromDraft(); markDirty();
      });
      function setCenterMode(screen, follow) {
        if (!draft) return;
        const center = draft[screen].center;
        if (follow) center.follow = true;
        else if (center.follow !== false) {
          center.follow = false;
          center.color = draft.meBall.color;
          center.image = draft.meBall.image;
        }
        syncUiFromDraft(); markDirty();
      }
      homeFollow.addEventListener('click', () => setCenterMode('home', true));
      homeCustom.addEventListener('click', () => setCenterMode('home', false));
      spaceFollow.addEventListener('click', () => setCenterMode('space', true));
      spaceCustom.addEventListener('click', () => setCenterMode('space', false));
      resetHome.addEventListener('click', () => {
        if (!draft) return;
        draft.home = window.AIMEAppearance.getDefaults().home;
        syncUiFromDraft(); markDirty();
      });
      resetPositions.addEventListener('click', () => {
        window.dispatchEvent(new Event('aime:reset-home-positions'));
        showToast('小球已回到原位');
      });
      resetSpace.addEventListener('click', () => {
        if (!draft) return;
        draft.space = window.AIMEAppearance.getDefaults().space;
        syncUiFromDraft(); markDirty();
      });
      function aiFieldChanged() {
        aiDirty = true;
        setAiStatus('有改动，还没有保存');
        updateStatus();
      }
      [aiEndpointInput, aiKeyInput, aiModelInput].forEach(el => el.addEventListener('input', aiFieldChanged));
      aiEndpointInput.addEventListener('input', () => {
        syncAiProviderFromInput();
        aiModelSelect.hidden = true;
        aiModelSelect.textContent = '';
      });
      aiProvider.addEventListener('change', () => applyAiProvider(aiProvider.value));
      aiModelSelect.addEventListener('change', () => {
        if (!aiModelSelect.value) return;
        aiModelInput.value = aiModelSelect.value;
        aiModelSelect.hidden = true;
        aiFieldChanged();
        setAiStatus('模型已选为 ' + aiModelSelect.value + '。');
      });
      aiFillDeepSeek.addEventListener('click', () => {
        applyAiProvider('deepseek');
        aiKeyInput.focus({ preventScroll: true });
      });
      aiKeyToggle.addEventListener('click', () => {
        const show = aiKeyInput.type === 'password';
        aiKeyInput.type = show ? 'text' : 'password';
        aiKeyToggle.textContent = show ? '隐藏' : '显示';
      });
      aiSaveBtn.addEventListener('click', () => {
        if (!saveAiFromUi()) return;
        showToast('AI 通道已保存');
      });
      aiClearBtn.addEventListener('click', () => {
        if (!window.confirm('清空这个浏览器里的 AI 地址、Key 和模型名？')) return;
        try { window.AIMEAI.saveConfig({}); }
        catch (_) { showToast('没有清空成功，再试一次'); return; }
        loadAiFields();
        updateStatus();
        showToast('AI 通道已清空');
      });
      aiTestBtn.addEventListener('click', async () => {
        if (aiTestBtn.disabled) return;
        if (!window.AIMEAI) { setAiStatus('AI 通道脚本没有加载。', 'error'); return; }
        const cfg = readAiFields();
        const bad = aiValidationMessage(cfg);
        if (bad) { setAiStatus(bad, 'error'); showToast(bad); return; }
        aiTestBtn.disabled = true; aiTestBtn.textContent = '测试中…';
        setAiStatus('正在连接 API…');
        try {
          const reply = await window.AIMEAI.testConnection(cfg);
          setAiStatus('连接成功 · ' + reply.slice(0, 24), 'ok');
          showToast('AI 通道连通了');
        } catch (err) {
          console.error(err);
          const message = window.AIMEAI.describeError(err);
          setAiStatus(message, 'error');
          showToast('没连上：' + message);
        } finally {
          aiTestBtn.disabled = false; aiTestBtn.textContent = '测试连接';
        }
      });
      aiFetchModels.addEventListener('click', async () => {
        if (aiFetchModels.disabled) return;
        if (!window.AIMEAI) { setAiStatus('AI 通道脚本没有加载。', 'error'); return; }
        const cfg = readAiFields();
        if (!cfg.endpoint) { setAiStatus('先填 API 地址。', 'error'); showToast('先填 API 地址'); return; }
        if (!/^https?:\/\//i.test(cfg.endpoint)) { setAiStatus('API 地址要以 http:// 或 https:// 开头。', 'error'); return; }
        aiFetchModels.disabled = true; aiFetchModels.textContent = '读取中…';
        setAiStatus('正在从接口读取模型列表…');
        try {
          const models = await window.AIMEAI.listModels(cfg);
          aiModelSelect.textContent = '';
          const placeholder = document.createElement('option'); placeholder.value = ''; placeholder.textContent = `选择一个模型（共 ${models.length} 个）`;
          aiModelSelect.append(placeholder);
          models.forEach(id => { const o = document.createElement('option'); o.value = id; o.textContent = id; aiModelSelect.append(o); });
          if (models.includes(aiModelInput.value.trim())) aiModelSelect.value = aiModelInput.value.trim();
          setAiModelDatalist(models);
          aiModelSelect.hidden = false;
          setAiStatus(`读取到 ${models.length} 个模型，从下面的下拉里选一个；也可以继续手动输入。`, 'ok');
        } catch (err) {
          console.error(err);
          const message = window.AIMEAI.describeError(err);
          setAiStatus(message, 'error');
        } finally {
          aiFetchModels.disabled = false; aiFetchModels.textContent = '从接口获取模型';
        }
      });

      /* backgrounds: colour or a full-screen picture */
      function bindBackgroundControls(getBg, colorInput, fileInput, clearBtn) {
        colorInput.addEventListener('input', () => {
          if (!draft) return;
          const bg = getBg(); if (!bg) return;
          bg.color = colorInput.value;
          markDirty();
        });
        fileInput.addEventListener('change', async (e) => {
          const f = e.target.files && e.target.files[0]; e.target.value = '';
          if (!f) return;
          try {
            const src = await compressImage(f, { maxSide: 1600, quality: .8 });
            if (!draft || !active) return;
            const bg = getBg(); if (!bg) return;
            bg.image = src;
            clearBtn.disabled = false;
            markDirty();
          } catch (err) { showToast(imageError(err)); }
        });
        clearBtn.addEventListener('click', () => {
          if (!draft) return;
          const bg = getBg(); if (!bg) return;
          bg.image = '';
          clearBtn.disabled = true;
          markDirty();
        });
      }
      bindBackgroundControls(() => draft && draft.home.bg, homeBgColor, homeBgInput, homeBgClear);
      bindBackgroundControls(() => draft && draft.space.bg, spaceBgColor, spaceBgInput, spaceBgClear);
      bindBackgroundControls(() => draft && draft.commonBg, commonBgColor, commonBgInput, commonBgClear);
      bindBackgroundControls(() => draft && draft.settings.bg, settingsBgColor, settingsBgInput, settingsBgClear);
      function setBackgroundMode(screen, follow) {
        if (!draft) return;
        const bg = draft[screen].bg;
        if (follow) bg.follow = true;
        else if (bg.follow !== false) {
          bg.follow = false;
          bg.color = draft.commonBg.color;
          bg.image = draft.commonBg.image;
        }
        syncUiFromDraft();
        markDirty();
      }
      homeBgFollowBtn.addEventListener('click', () => setBackgroundMode('home', true));
      homeBgCustomBtn.addEventListener('click', () => setBackgroundMode('home', false));
      spaceBgFollowBtn.addEventListener('click', () => setBackgroundMode('space', true));
      spaceBgCustomBtn.addEventListener('click', () => setBackgroundMode('space', false));
      settingsBgFollowBtn.addEventListener('click', () => setBackgroundMode('settings', true));
      settingsBgCustomBtn.addEventListener('click', () => setBackgroundMode('settings', false));

      /* tabs / back / save */
      tabs.forEach(btn => btn.addEventListener('click', () => showTab(btn.dataset.tab)));
      backBtn.addEventListener('click', () => {
        if ((dirty || aiDirty) && !window.confirm('设置有改动没有保存，确定离开吗？')) return;
        const target = backTarget();
        if (goBack) goBack(target); else navigate(target);
      });
      exitBtn.addEventListener('click', () => { if (exitSite) exitSite(); });
      saveBtn.addEventListener('click', () => {
        if (!draft) return;
        if (aiDirty && !saveAiFromUi()) return;
        if (dirty) {
          const result = window.AIMEAppearance.saveModel(draft);
          if (!result.ok) { showToast('外观没保存成功，浏览器空间可能满了，换张小一点的图试试'); return; }
          draft = result.model;
          dirty = false;
          syncUiFromDraft();
        }
        updateStatus();
        if (dirty === false) showToast('设置已保存');
      });
      document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' || !active) return;
        if (!dirty) { const target = backTarget(); if (goBack) goBack(target); else navigate(target); }
      });

      api.enter = () => {
        active = true; api.active = true;
        draft = window.AIMEAppearance.getModel();
        dirty = false;
        aiDirty = false;
        showTab('splash');
        syncUiFromDraft();
        loadAiFields();
        updateStatus();
        view.scrollTop = 0;
        const target = backTarget();
        backBtn.textContent = target === 'zayniy' ? '← Zayniy' : '← 主界面';
        backBtn.setAttribute('aria-label', target === 'zayniy' ? '返回 Zayniy' : '返回主界面');
        document.title = 'AIME · 设置';
      };
      api.leave = () => {
        active = false; api.active = false;
        draft = null; dirty = false; aiDirty = false;
      };
      api.openTab = (tab) => {
        if (tabs.some(btn => btn.dataset.tab === tab)) showTab(tab);
      };

      buildEditors();
      buildLabelEditors();
      return api;
    },
  };
})();
