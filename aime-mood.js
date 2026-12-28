/*
 * AIME · 心情拍立得
 * 六种定稿心情、小小月度拍立得、当日大拍立得。
 * 照片区默认使用心情底色，也可换图片或自选底色；记录只保存在本机。
 */
(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const OLD_KEY = 'aime.mood.v1';
  const STORAGE_KEY = 'aime.mood.v2';
  const ROLE_MOOD_KEY = 'aime.mood.roles.v1';
  const OLD_MOOD_MAP = { happy: 'happy', calm: 'calm', flutter: 'happyLove', tired: 'depressed', sad: 'wronged' };

const S = '#4A4038';

  /* 生成唯一渐变ID，防止同一页多个SVG冲突 */
  let uidCounter = 0;
  function uid() {
    uidCounter++;
    return 'u' + uidCounter;
  }

  /* 最终定稿的 6 个心情 SVG */
  function buildMoodSvg(key) {
    const id = uid();

    const defs = `
      <defs>
        <radialGradient id="bl_${id}" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#FF8FA8" stop-opacity="0.50"/>
          <stop offset="55%" stop-color="#FFB3C4" stop-opacity="0.22"/>
          <stop offset="100%" stop-color="#FFD4DE" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="warm_${id}" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#FFF2B8" stop-opacity="0.9"/>
          <stop offset="100%" stop-color="#FFF2B8" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="gray_${id}" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#D9D3EA" stop-opacity="0.75"/>
          <stop offset="100%" stop-color="#D9D3EA" stop-opacity="0"/>
        </radialGradient>
      </defs>
    `;

    const blush = (y, rx = 18, ry = 10) => `
      <ellipse cx="58" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#bl_${id})"/>
      <ellipse cx="142" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#bl_${id})"/>
    `;

    let inner = '';

    if (key === 'happy') {
      inner = `
        <circle cx="100" cy="102" r="76" fill="url(#warm_${id})"/>
        <g class="mp-breathe">
          <circle cx="100" cy="104" r="62" fill="#FFE794"/>
          <circle cx="100" cy="104" r="62" fill="none" stroke="#FFFDF5" stroke-width="3" stroke-opacity="0.7"/>
          ${blush(118)}
          <g class="mp-blink">
            <path d="M64 98 Q78 79 92 98" fill="none" stroke="${S}" stroke-width="6.5" stroke-linecap="round"/>
            <path d="M108 98 Q122 79 136 98" fill="none" stroke="${S}" stroke-width="6.5" stroke-linecap="round"/>
          </g>
          <path d="M88 116 Q100 130 112 116" fill="none" stroke="${S}" stroke-width="5.5" stroke-linecap="round"/>
        </g>
      `;
    } else if (key === 'calm') {
      inner = `
        <g class="mp-float">
          <path d="M42 118 C42 88 64 66 94 66 C122 66 144 84 150 108 C160 110 168 119 166 131 C164 144 151 152 136 152 L56 152 C40 152 30 142 30 130 C30 122 35 119 42 118 Z"
                fill="#DDF2E9"/>
          ${blush(125, 16, 9)}
          <circle cx="78" cy="108" r="5" fill="#4D5A54"/>
          <circle cx="122" cy="108" r="5" fill="#4D5A54"/>
          <path d="M92 122 L108 122" fill="none" stroke="#4D5A54" stroke-width="4.5" stroke-linecap="round"/>
        </g>
      `;
    } else if (key === 'wronged') {
      inner = `
        <g class="mp-float">
          <circle cx="100" cy="108" r="60" fill="#E2DCFF"/>
          <path d="M68 98 Q78 104 88 98" fill="none" stroke="#4F4862" stroke-width="5" stroke-linecap="round"/>
          <path d="M112 98 Q122 104 132 98" fill="none" stroke="#4F4862" stroke-width="5" stroke-linecap="round"/>
          <path d="M94 121 Q100 115 106 121" fill="none" stroke="#4F4862" stroke-width="4.5" stroke-linecap="round"/>
          <path d="M60 112 C65 120 65 124 60 127 C55 124 55 120 60 112 Z" fill="#B6DCFF"/>
          <path d="M140 112 C145 120 145 124 140 127 C135 124 135 120 140 112 Z" fill="#B6DCFF"/>
        </g>
      `;
    } else if (key === 'angry') {
      inner = `
        <g class="mp-wiggle">
          <path d="M52 96 L64 82 L76 92 L92 76 L108 92 L124 78 L136 92 L148 82 L150 104 C158 122 146 152 100 154 C54 152 42 122 52 96 Z"
                fill="#FFB9C0"/>
          ${blush(122)}
          <path d="M70 104 L88 112 L70 120" fill="none" stroke="#573F43" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M130 104 L112 112 L130 120" fill="none" stroke="#573F43" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M92 130 Q100 124 108 130" fill="none" stroke="#573F43" stroke-width="4.5" stroke-linecap="round"/>
          <g stroke="#E27A62" stroke-width="5" stroke-linecap="round">
            <path d="M139 74 L147 67"/>
            <path d="M145 84 L155 81"/>
            <path d="M133 63 L136 54"/>
          </g>
        </g>
      `;
    } else if (key === 'depressed') {
      inner = `
        <circle cx="100" cy="108" r="66" fill="url(#gray_${id})"/>
        <g class="mp-float">
          <ellipse cx="100" cy="114" rx="58" ry="50" fill="#DAD5EC"/>
          ${blush(126, 16, 8)}
          <path d="M66 106 Q78 116 90 106" fill="none" stroke="#514A60" stroke-width="5" stroke-linecap="round"/>
          <path d="M110 106 Q122 116 134 106" fill="none" stroke="#514A60" stroke-width="5" stroke-linecap="round"/>
          <path d="M92 130 Q96 126 100 130 Q104 134 108 130" fill="none" stroke="#514A60" stroke-width="4.2" stroke-linecap="round"/>
        </g>
      `;
    } else if (key === 'happyLove') {
      inner = `
        <g class="mp-pulse">
          <path d="M100 164 C50 132 32 104 44 78 C56 53 84 56 100 79 C116 56 144 53 156 78 C168 104 150 132 100 164 Z"
                fill="#FFC2D4"/>
          ${blush(115, 17, 10)}
          <path d="M68 102 Q79 112 90 102" fill="none" stroke="#64464F" stroke-width="5" stroke-linecap="round"/>
          <path d="M110 102 Q121 112 132 102" fill="none" stroke="#64464F" stroke-width="5" stroke-linecap="round"/>
          <path d="M93 120 Q100 126 107 120" fill="none" stroke="#64464F" stroke-width="4.5" stroke-linecap="round"/>
        </g>
        <g class="mp-heartFloat">
          <path d="M48 54 C42 46 32 48 31 56 C30 63 40 70 48 76 C56 70 66 63 65 56 C64 48 54 46 48 54 Z" fill="#FFF" stroke="#F3A7BE" stroke-width="2.5"/>
        </g>
        <g class="mp-heartFloat2">
          <path d="M154 60 C150 55 143 56 142 61 C141 66 148 71 154 75 C160 71 167 66 166 61 C165 56 158 55 154 60 Z" fill="#FFF3F7" stroke="#F3A7BE" stroke-width="2.2"/>
        </g>
        <g class="mp-heartFloat3">
          <path d="M150 128 C146 123 139 124 138 129 C137 134 144 139 150 143 C156 139 163 134 162 129 C161 124 154 123 150 128 Z" fill="#FFFFFF" stroke="#F3A7BE" stroke-width="2"/>
        </g>
        <circle cx="56" cy="126" r="4" fill="#FFFFFF" opacity="0.7"/>
      `;
    }

    return `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">
        ${defs}
        ${inner}
      </svg>
    `;
  }

  const MOODS = [
    { key: 'happy', name: '开心', photoBg: '#FFF6DC' },
    { key: 'calm', name: '平静', photoBg: '#F2F8F5' },
    { key: 'wronged', name: '委屈', photoBg: '#F4F0FF' },
    { key: 'angry', name: '愤怒', photoBg: '#FFF0F0' },
    { key: 'depressed', name: '沮丧', photoBg: '#F2F1F8' },
    { key: 'happyLove', name: '幸福', photoBg: '#FFF0F5' },
  ];
  const MOOD_MAP = Object.fromEntries(MOODS.map(m => [m.key, m]));
  try {
    window.AIMEMoodStickerIcons = MOODS.map(m => ({
      key: m.key, name: m.name,
      image: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(buildMoodSvg(m.key)),
    }));
  } catch (_) {}
  const WEEK_NAMES = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  const pad = n => String(n).padStart(2, '0');
  const makeKey = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
  const validHex = value => /^#[0-9a-f]{6}$/i.test(value || '');

  function normalizeRecords(raw) {
    const out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    Object.entries(raw).forEach(([key, rec]) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !rec || typeof rec !== 'object' || !MOOD_MAP[rec.mood]) return;
      out[key] = {
        mood: rec.mood,
        image: typeof rec.image === 'string' ? rec.image : '',
        note: typeof rec.note === 'string' ? rec.note : '',
        bg: validHex(rec.bg) ? rec.bg : '',
        replies: Array.isArray(rec.replies) ? rec.replies.filter(r => r && typeof r.content === 'string').map(r => ({ content: r.content, createdAt: Number(r.createdAt) || Date.now(), roleName: r.roleName || '' })) : [],
      };
    });
    return out;
  }

  function migrateOld(raw) {
    const out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    Object.entries(raw).forEach(([key, rec]) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !rec || typeof rec !== 'object') return;
      const parts = [];
      if (typeof rec.line === 'string' && rec.line.trim()) parts.push(rec.line.trim());
      if (typeof rec.note === 'string' && rec.note.trim()) parts.push(rec.note.trim());
      out[key] = { mood: OLD_MOOD_MAP[rec.mood] || 'calm', image: '', note: parts.join('\n'), bg: '' };
    });
    return out;
  }

  window.AIMEMood = {
    create(ctx = {}) {
      const showToast = typeof ctx.showToast === 'function' ? ctx.showToast : () => {};
      const view = $('#view-mood');
      const monthTitle = $('#moodMonthTitle');
      const calendarGrid = $('#moodCalendarGrid');
      const bigPhoto = $('#moodBigPhoto');
      const bigFace = $('#moodBigFace');
      const bigImg = $('#moodBigImg');
      const photoBadge = $('#moodPhotoBadge');
      const detailDate = $('#moodDetailDate');
      const detailMoodName = $('#moodDetailMoodName');
      const noteTextarea = $('#moodNoteTextarea');
      const moodStrip = $('#moodStrip');
      const useFaceBtn = $('#moodUseFaceBtn');
      const fileInput = $('#moodFileInput');
      const bgColorInput = $('#moodBgColorInput');
      const detailModal = $('#moodDetailModal');
      const modalPhoto = $('#moodModalPhoto');
      const modalDate = $('#moodModalDate');
      const modalMoodName = $('#moodModalMoodName');
      const modalNote = $('#moodModalNote');
      const modalReplies = $('#moodModalReplies');
      const modalSend = $('#moodModalSend');
      const sideSwitch = $('#moodSideSwitch');
      const roleBar = $('#moodRoleBar');
      const themRole = $('#moodThemRole');
      const themGenerate = $('#moodThemGenerate');
      const modalEditBtn = $('#moodModalEditBtn');
      const api = { active: false, enter() {}, leave() {} };

      let active = false;
      let initialized = false;
      let records = {};
      let todayDate = new Date();
      let viewYear = todayDate.getFullYear();
      let viewMonth = todayDate.getMonth();
      let selectedKey = makeKey(viewYear, viewMonth, todayDate.getDate());
      let editing = { mood: 'happy', image: '', note: '', bg: MOOD_MAP.happy.photoBg };
      let modalOpen = false;
      let moodSide = 'me';
      let themBusy = false;
      let roleMoods = loadRoleMoods();

      function loadRoleMoods() { try { const raw = JSON.parse(localStorage.getItem(ROLE_MOOD_KEY) || '{}'); return raw && typeof raw === 'object' ? raw : {}; } catch (_) { return {}; } }
      function saveRoleMoods() { try { localStorage.setItem(ROLE_MOOD_KEY, JSON.stringify(roleMoods)); return true; } catch (_) { return false; } }
      function loadThemRoles() { try { const raw = JSON.parse(localStorage.getItem('aime.characters.v1') || '[]'); return Array.isArray(raw) ? raw.filter(r => r && r.id && r.name) : []; } catch (_) { return []; } }
      function currentRole() { return loadThemRoles().find(r => r.id === themRole.value) || null; }
      function populateThemRoles(selectedId) {
        const roles = loadThemRoles(); let keep = selectedId || themRole.value; try { keep = keep || localStorage.getItem('aime.mood.role.v1') || ''; } catch (_) {}
        themRole.textContent = '';
        if (!roles.length) { const o = document.createElement('option'); o.value = ''; o.textContent = '角色库里还没有角色'; themRole.append(o); return; }
        roles.forEach(r => { const o = document.createElement('option'); o.value = r.id; o.textContent = r.name; themRole.append(o); });
        if (roles.some(r => r.id === keep)) themRole.value = keep; else themRole.value = roles[0].id;
        try { localStorage.setItem('aime.mood.role.v1', themRole.value); } catch (_) {}
      }
      function visibleRecord(key) { if (moodSide !== 'them') return records[key]; const rec = roleMoods[key]; return rec && rec.roleId === themRole.value ? rec : null; }
      function setRoleBarVisible() { if (roleBar) roleBar.hidden = moodSide !== 'them'; }
      function readRoleStories() {
        return new Promise(resolve => {
          let req; try { req = indexedDB.open('aime-story'); } catch (_) { resolve([]); return; }
          req.onupgradeneeded = () => { const db = req.result; if (!db.objectStoreNames.contains('stories')) db.createObjectStore('stories', { keyPath: 'id' }); };
          req.onsuccess = () => { const db = req.result; try { if (!db.objectStoreNames.contains('stories')) { db.close(); resolve([]); return; } const tx = db.transaction('stories', 'readonly'); const q = tx.objectStore('stories').getAll(); tx.oncomplete = () => { db.close(); resolve(q.result || []); }; tx.onerror = () => { db.close(); resolve([]); }; } catch (_) { try { db.close(); } catch (_) {} resolve([]); } };
          req.onerror = () => resolve([]);
        });
      }
      async function appendRoleMoodToMemory(roleId, text) {
        try {
          const stories = (await readRoleStories()).filter(s => s && s.roleId === roleId).sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));
          const line = stories[0]; if (!line) return;
          line.memory = line.memory || { summary: '', items: [], coveredCount: 0, updatedAt: 0 }; line.memory.items = Array.isArray(line.memory.items) ? line.memory.items : [];
          line.memory.items.push({ id: 'mem_' + Date.now().toString(36), category: 'other', text, source: 'ai', pinned: false, createdAt: Date.now(), updatedAt: Date.now() });
          const autoItems = line.memory.items.filter(i => i && i.source === 'ai' && !i.pinned);
          if (autoItems.length > 12) { const drop = new Set(autoItems.slice(0, autoItems.length - 12).map(i => i.id)); line.memory.items = line.memory.items.filter(i => !i || !drop.has(i.id)); }
          line.memory.updatedAt = Date.now(); line.updatedAt = Date.now();
          const db = await new Promise((resolve, reject) => { const r = indexedDB.open('aime-story'); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
          await new Promise((resolve, reject) => { const tx = db.transaction('stories', 'readwrite'); tx.objectStore('stories').put(line); tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); }); db.close();
        } catch (err) { console.error('role mood memory write failed', err); }
      }

      function loadRecords() {
        try {
          const stored = localStorage.getItem(STORAGE_KEY);
          if (stored !== null) return normalizeRecords(JSON.parse(stored));
          const old = JSON.parse(localStorage.getItem(OLD_KEY) || '{}');
          const migrated = migrateOld(old);
          try { localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated)); } catch (_) {}
          return migrated;
        } catch (_) {
          return {};
        }
      }

      function saveRecords() {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(records)); return true; }
        catch (_) { showToast('图片较大，本地保存失败，请换小一点的图'); return false; }
      }

      function paintPhotoBg(el, color) {
        const safe = validHex(color) ? color : '#FFF6DC';
        el.style.backgroundColor = safe;
        el.style.backgroundImage = 'radial-gradient(circle at 50% 36%, rgba(255,255,255,.58), transparent 68%)';
      }

      function renderCalendar() {
        monthTitle.textContent = `${viewYear}年${viewMonth + 1}月`;
        calendarGrid.textContent = '';
        const firstDay = new Date(viewYear, viewMonth, 1);
        const startOffset = (firstDay.getDay() + 6) % 7;
        const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
        const prevDays = new Date(viewYear, viewMonth, 0).getDate();
        function outsideTile(day) {
          const tile = document.createElement('div');
          tile.className = 'mp-tile is-empty is-outside';
          tile.setAttribute('aria-hidden', 'true');
          const photo = document.createElement('div'); photo.className = 'mp-tile-photo';
          const dateEl = document.createElement('div'); dateEl.className = 'mp-tile-date'; dateEl.textContent = day;
          tile.append(photo, dateEl); calendarGrid.append(tile);
        }
        for (let i = 0; i < startOffset; i++) outsideTile(prevDays - startOffset + i + 1);
        for (let d = 1; d <= daysInMonth; d++) {
          const key = makeKey(viewYear, viewMonth, d);
          const rec = visibleRecord(key);
          const isToday = viewYear === todayDate.getFullYear() && viewMonth === todayDate.getMonth() && d === todayDate.getDate();
          const tile = document.createElement('button');
          tile.type = 'button';
          tile.className = 'mp-tile' + (rec ? '' : ' is-empty') + (key === selectedKey ? ' is-selected' : '') + (isToday ? ' is-today' : '');
          tile.dataset.moodDate = key;
          tile.setAttribute('aria-pressed', key === selectedKey ? 'true' : 'false');
          const photo = document.createElement('div'); photo.className = 'mp-tile-photo';
          if (rec) {
            const mood = MOOD_MAP[rec.mood] || MOODS[0];
            paintPhotoBg(photo, rec.bg || mood.photoBg);
            photo.innerHTML = buildMoodSvg(mood.key);
            tile.setAttribute('aria-label', `${viewMonth + 1}月${d}日，${mood.name}${rec.note ? '，有记录' : ''}`);
          } else {
            tile.setAttribute('aria-label', `${viewMonth + 1}月${d}日，没有记录`);
          }
          const dateEl = document.createElement('div'); dateEl.className = 'mp-tile-date'; dateEl.textContent = d;
          tile.append(photo, dateEl);
          if (rec && rec.note) { const dot = document.createElement('span'); dot.className = 'mp-tile-dot'; tile.append(dot); }
          tile.addEventListener('click', () => handleDayClick(key, viewYear, viewMonth, d));
          calendarGrid.append(tile);
        }
        const total = startOffset + daysInMonth;
        const remain = (7 - (total % 7)) % 7;
        for (let i = 1; i <= remain; i++) outsideTile(i);
      }

      function handleDayClick(key, y, m, d) {
        const rec = visibleRecord(key);
        selectedKey = key;
        loadSelectedIntoEditor(y, m, d, rec);
        renderCalendar();
        if (rec) openDetailModal(key, y, m, d, rec);
      }

      function loadSelectedIntoEditor(y, m, d, rec) {
        const moodKey = rec && MOOD_MAP[rec.mood] ? rec.mood : 'happy';
        editing = {
          mood: moodKey,
          image: rec && rec.image ? rec.image : '',
          note: rec && rec.note ? rec.note : '',
          bg: rec && rec.bg ? rec.bg : MOOD_MAP[moodKey].photoBg,
        };
        const dateObj = new Date(y, m, d);
        const label = `${m + 1}月${d}日`;
        photoBadge.textContent = label;
        const roleNow = moodSide === 'them' ? currentRole() : null;
        detailDate.textContent = `${label} ${WEEK_NAMES[dateObj.getDay()]}${roleNow ? ' · ' + roleNow.name : ''}`;
        noteTextarea.value = editing.note;
        refreshEditorUI();
      }

      function refreshEditorUI() {
        const mood = MOOD_MAP[editing.mood] || MOODS[0];
        detailMoodName.textContent = mood.name;
        paintPhotoBg(bigPhoto, editing.bg || mood.photoBg);
        bigFace.innerHTML = buildMoodSvg(mood.key);
        moodStrip.querySelectorAll('.mp-sticker').forEach(el => el.classList.toggle('is-active', el.dataset.key === editing.mood));
        if (editing.image) {
          bigImg.src = editing.image;
          bigPhoto.classList.add('has-image');
          useFaceBtn.hidden = false;
        } else {
          bigImg.removeAttribute('src');
          bigPhoto.classList.remove('has-image');
          useFaceBtn.hidden = true;
        }
        bgColorInput.value = editing.bg || mood.photoBg;
      }

      function buildMoodStrip() {
        MOODS.forEach(mood => {
          const btn = document.createElement('button');
          btn.type = 'button'; btn.className = 'mp-sticker'; btn.dataset.key = mood.key;
          btn.setAttribute('aria-label', mood.name);
          btn.innerHTML = `${buildMoodSvg(mood.key)}<span>${mood.name}</span>`;
          btn.addEventListener('click', () => {
            editing.mood = mood.key;
            editing.bg = mood.photoBg;
            refreshEditorUI();
          });
          moodStrip.append(btn);
        });
      }

      function renderMoodReplies(key) {
        const rec = records[key]; const list = rec && Array.isArray(rec.replies) ? rec.replies : [];
        modalReplies.textContent = ''; modalReplies.hidden = list.length === 0;
        list.forEach(r => { const box = document.createElement('div'); box.className = 'mp-modal-reply'; const who = document.createElement('strong'); who.textContent = (r.roleName || 'TA') + ' 的回应'; const p = document.createElement('p'); p.textContent = r.content || ''; box.append(who, p); modalReplies.append(box); });
      }
      function setMoodSide(side) {
        moodSide = side === 'them' ? 'them' : 'me';
        sideSwitch.querySelectorAll('[data-mood-side]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.moodSide === moodSide)));
        setRoleBarVisible();
        if (moodSide === 'them') populateThemRoles();
        renderCalendar();
        const [y, m, d] = selectedKey.split('-').map(Number);
        loadSelectedIntoEditor(y, m - 1, d, visibleRecord(selectedKey));
      }
      async function generateThemMood() {
        if (themBusy) return;
        const role = currentRole(), key = selectedKey;
        if (!role) { showToast('先选一个角色'); return; }
        if (!window.AIMEAI || !window.AIMEAI.isConfigured()) { showToast('先在 设置 → AI 里配好模型。'); return; }
        const old = roleMoods[key];
        if (old && old.roleId !== role.id && !window.confirm('这一天已经记录了「' + old.roleName + '」的心情，换成「' + role.name + '」吗？')) { themRole.value = old.roleId; try { localStorage.setItem('aime.mood.role.v1', themRole.value); } catch (_) {} renderCalendar(); const [yy, mm, dd] = key.split('-').map(Number); loadSelectedIntoEditor(yy, mm - 1, dd, visibleRecord(key)); return; }
        themBusy = true; themGenerate.disabled = true; showToast(role.name + ' 正在写这一天的心情…');
        try {
          const stories = (await readRoleStories()).filter(s => s && s.roleId === role.id).sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0)); const line = stories[0];
          let context = ''; if (line) { const mem = line.memory || {}; if (mem.summary) context += '\n前情摘要：' + mem.summary; if (Array.isArray(mem.items) && mem.items.length) context += '\n长期记忆：' + mem.items.slice(-10).map(i => i.text).join('；'); const last = (line.messages || []).slice(-3).map(m => m.text).join('\n'); if (last) context += '\n最近剧情：' + last.slice(0, 1200); }
          const keys = MOODS.map(m => m.key + '（' + m.name + '）').join('、');
          const system = '你是「' + role.name + '」。请严格按角色身份、性格与经历，写你在 ' + key + ' 这天自己的心情。\n' + [role.identity ? '身份：' + role.identity : '', role.personality ? '性格：' + role.personality : '', role.original ? '原设定：' + String(role.original).slice(0, 2200) : ''].filter(Boolean).join('\n') + (context ? '\n这条线路的实时记忆：' + context : '') + '\n\n只输出 JSON，不要代码块：{"mood":"六种之一","note":"角色当天第一人称心情，30到80字，自然具体，不要旁白和解释"}。mood 只能是：' + keys;
          const raw = await window.AIMEAI.requestReply({ messages: [{ role: 'system', content: system }], scene: 'mood', temperature: 0.85, maxTokens: 500 });
          const clean = String(raw || '').replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim(); const from = clean.indexOf('{'), to = clean.lastIndexOf('}');
          if (from < 0 || to <= from) throw new Error('bad-mood-json'); const parsed = JSON.parse(clean.slice(from, to + 1));
          if (!MOOD_MAP[parsed.mood]) throw new Error('bad-mood-key'); const note = String(parsed.note || '').trim().slice(0, 180); if (!note) throw new Error('empty-mood-note');
          const same = old && old.roleId === role.id ? old : null;
          roleMoods[key] = { roleId: role.id, roleName: role.name, mood: parsed.mood, note, image: same && same.image ? same.image : '', bg: same && same.bg ? same.bg : MOOD_MAP[parsed.mood].photoBg, createdAt: Date.now() };
          saveRoleMoods(); renderCalendar(); if (key === selectedKey) { const [y, m, d] = key.split('-').map(Number); loadSelectedIntoEditor(y, m - 1, d, roleMoods[key]); }
          await appendRoleMoodToMemory(role.id, key + ' · ' + role.name + '的心情：' + MOOD_MAP[parsed.mood].name + '。' + note);
          showToast('拍立得已保存');
        } catch (err) { console.error('AIME role mood failed', err); showToast('这次没有写成功，稍后再试。'); }
        finally { themBusy = false; themGenerate.disabled = false; }
      }

      function openDetailModal(key, y, m, d, rec) {
        detailModal.dataset.moodKey = key;
        modalSend.hidden = !!rec.roleName;
        const mood = MOOD_MAP[rec.mood] || MOODS[0];
        paintPhotoBg(modalPhoto, rec.bg || mood.photoBg);
        modalPhoto.textContent = '';
        if (rec.image) {
          const img = document.createElement('img'); img.src = rec.image; img.alt = '这一天的照片';
          const corner = document.createElement('div'); corner.className = 'mp-modal-corner-face'; corner.innerHTML = buildMoodSvg(mood.key);
          modalPhoto.append(img, corner);
        } else {
          modalPhoto.innerHTML = buildMoodSvg(mood.key);
        }
        const dateObj = new Date(y, m, d);
        modalDate.textContent = `${y}.${pad(m + 1)}.${pad(d)} ${WEEK_NAMES[dateObj.getDay()]}${rec.roleName ? ' · ' + rec.roleName : ''}`;
        modalMoodName.textContent = mood.name;
        const text = rec.note || '';
        modalNote.textContent = text || '这一天只留下了心情。';
        modalNote.classList.toggle('is-empty', !text);
        if (rec.roleName) { modalReplies.hidden = true; modalReplies.textContent = ''; } else renderMoodReplies(key);
        detailModal.classList.add('show'); detailModal.setAttribute('aria-hidden', 'false');
        modalOpen = true;
      }

      function closeDetailModal() {
        detailModal.classList.remove('show'); detailModal.setAttribute('aria-hidden', 'true');
        modalOpen = false;
      }

      function resizeImage(file) {
        return new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onerror = () => reject(new Error('read'));
          reader.onload = () => {
            const img = new Image();
            img.onload = () => {
              const maxSide = 720;
              let w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
              if (!w || !h) { reject(new Error('empty')); return; }
              if (w > h && w > maxSide) { h = Math.round(h * (maxSide / w)); w = maxSide; }
              else if (h >= w && h > maxSide) { w = Math.round(w * (maxSide / h)); h = maxSide; }
              const canvas = document.createElement('canvas');
              canvas.width = w; canvas.height = h;
              const c = canvas.getContext('2d');
              c.fillStyle = '#FFFFFF'; c.fillRect(0, 0, w, h);
              c.drawImage(img, 0, 0, w, h);
              resolve(canvas.toDataURL('image/jpeg', 0.84));
            };
            img.onerror = () => reject(new Error('decode'));
            img.src = reader.result;
          };
          reader.readAsDataURL(file);
        });
      }

      $('#moodPrevMonth').addEventListener('click', () => {
        viewMonth--; if (viewMonth < 0) { viewMonth = 11; viewYear--; }
        renderCalendar();
      });
      $('#moodNextMonth').addEventListener('click', () => {
        viewMonth++; if (viewMonth > 11) { viewMonth = 0; viewYear++; }
        renderCalendar();
      });
      $('#moodTodayBtn').addEventListener('click', () => {
        todayDate = new Date();
        viewYear = todayDate.getFullYear(); viewMonth = todayDate.getMonth();
        selectedKey = makeKey(viewYear, viewMonth, todayDate.getDate());
        renderCalendar(); loadSelectedIntoEditor(viewYear, viewMonth, todayDate.getDate(), visibleRecord(selectedKey));
      });
      $('#moodPickImgBtn').addEventListener('click', () => { fileInput.value = ''; fileInput.click(); });
      fileInput.addEventListener('change', async () => {
        const file = fileInput.files && fileInput.files[0];
        if (!file) return;
        try {
          editing.image = await resizeImage(file);
          refreshEditorUI();
        } catch (_) { showToast('这张图片读不出来，换一张试试'); }
        fileInput.value = '';
      });
      useFaceBtn.addEventListener('click', () => { editing.image = ''; refreshEditorUI(); });
      $('#moodBgBtn').addEventListener('click', () => {
        const mood = MOOD_MAP[editing.mood] || MOODS[0];
        bgColorInput.value = editing.bg || mood.photoBg;
        bgColorInput.click();
      });
      bgColorInput.addEventListener('input', () => {
        editing.bg = bgColorInput.value;
        editing.image = '';
        refreshEditorUI();
      });
      noteTextarea.addEventListener('input', () => { editing.note = noteTextarea.value; });
      $('#moodSaveBtn').addEventListener('click', () => {
        const note = noteTextarea.value.trim();
        const mood = MOOD_MAP[editing.mood] || MOODS[0];
        editing.note = note;
        if (moodSide === 'them') {
          const role = currentRole(); if (!role) { showToast('先选一个角色'); return; }
          const old = roleMoods[selectedKey]; if (old && old.roleId !== role.id && !window.confirm('这一天已经记录了「' + old.roleName + '」的心情，换成「' + role.name + '」吗？')) { themRole.value = old.roleId; try { localStorage.setItem('aime.mood.role.v1', themRole.value); } catch (_) {} renderCalendar(); loadSelectedIntoEditor(...selectedKey.split('-').map((v,i)=>i===1?Number(v)-1:Number(v)), visibleRecord(selectedKey)); return; }
          const rec = { roleId: role.id, roleName: role.name, mood: mood.key, image: editing.image || '', note, bg: editing.bg || mood.photoBg, createdAt: Date.now() };
          roleMoods[selectedKey] = rec; saveRoleMoods(); renderCalendar(); 
          if (!old || old.roleId !== role.id || old.mood !== mood.key || old.note !== note || old.image !== rec.image || old.bg !== rec.bg) appendRoleMoodToMemory(role.id, selectedKey + ' · ' + role.name + '的心情：' + mood.name + '。' + note);
          showToast('拍立得已保存'); return;
        }
        records[selectedKey] = { mood: mood.key, image: editing.image || '', note, bg: editing.bg || mood.photoBg };
        if (saveRecords()) { renderCalendar(); showToast('拍立得已保存'); }
      });
      $('#moodClearBtn').addEventListener('click', () => {
        if (moodSide === 'them') {
          const role = currentRole(), old = roleMoods[selectedKey]; if (!role || !old || old.roleId !== role.id) return;
          delete roleMoods[selectedKey]; saveRoleMoods();
          editing = { mood: 'happy', image: '', note: '', bg: MOOD_MAP.happy.photoBg }; noteTextarea.value = ''; refreshEditorUI(); renderCalendar(); showToast('已清空这一天'); return;
        }
        delete records[selectedKey];
        editing = { mood: 'happy', image: '', note: '', bg: MOOD_MAP.happy.photoBg };
        noteTextarea.value = '';
        refreshEditorUI(); renderCalendar(); saveRecords(); showToast('已清空这一天');
      });
      $('#moodViewCurrentBtn').addEventListener('click', () => {
        const [y, m, d] = selectedKey.split('-').map(Number); const roleNow = moodSide === 'them' ? currentRole() : null;
        const rec = { mood: editing.mood, image: editing.image, note: noteTextarea.value.trim(), bg: editing.bg }; if (roleNow) { rec.roleId = roleNow.id; rec.roleName = roleNow.name; }
        openDetailModal(selectedKey, y, m - 1, d, rec);
      });
      $('#moodModalCloseBtn').addEventListener('click', closeDetailModal);
      sideSwitch.addEventListener('click', e => { const btn = e.target.closest('[data-mood-side]'); if (btn) setMoodSide(btn.dataset.moodSide); });
      themRole.addEventListener('change', () => { try { localStorage.setItem('aime.mood.role.v1', themRole.value); } catch (_) {} renderCalendar(); const [y, m, d] = selectedKey.split('-').map(Number); loadSelectedIntoEditor(y, m - 1, d, visibleRecord(selectedKey)); });
      themGenerate.addEventListener('click', generateThemMood);
      modalSend.addEventListener('click', () => { const key = detailModal.dataset.moodKey; const rec = records[key]; if (!key || !rec || !window.AIMEInbox) return; window.AIMEInbox.openComposer('mood', rec.note || '这一天只留下了心情。', { sourceKind: 'mood', sourceId: key }); });
      window.addEventListener('aime:inbox-reply', e => { const d = e.detail || {}; if (d.sourceKind !== 'mood') return; const rec = records[d.sourceId]; if (!rec) return; rec.replies = Array.isArray(rec.replies) ? rec.replies : []; rec.replies.push({ content: d.reply || '', createdAt: Date.now(), roleName: d.roleName || '' }); saveRecords(); if (detailModal.classList.contains('show') && detailModal.dataset.moodKey === d.sourceId) renderMoodReplies(d.sourceId); });
      detailModal.addEventListener('click', e => { if (e.target === detailModal) closeDetailModal(); });
      $('#moodModalEditBtn').addEventListener('click', () => {
        closeDetailModal();
        $('#moodEditorSection').scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && active && modalOpen) closeDetailModal();
      });

      api.enter = () => {
        active = true; api.active = true;
        todayDate = new Date();
        records = loadRecords();
        if (!initialized) {
          initialized = true;
          viewYear = todayDate.getFullYear(); viewMonth = todayDate.getMonth();
          selectedKey = makeKey(viewYear, viewMonth, todayDate.getDate());
          buildMoodStrip();
        }
        if (moodSide === 'them') populateThemRoles(); setRoleBarVisible();
        renderCalendar();
        const [y, m, d] = selectedKey.split('-').map(Number);
        loadSelectedIntoEditor(y, m - 1, d, visibleRecord(selectedKey));
        closeDetailModal();
        view.scrollTop = 0;
      };
      api.leave = () => { active = false; api.active = false; closeDetailModal(); };
      return api;
    },
  };
})();
