/*
 * AIME · 剧情
 * A local, AI-driven story layer alongside the everyday chat. The user writes
 * actions, dialogue or time jumps; the model writes the scene, including
 * actions and replies. Stories live in their own IndexedDB database.
 */
(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const DB_NAME = 'aime-story';
  const DB_VERSION = 1;
  const STORE = 'stories';
  const MAX_CONTEXT_CHARS = 18000;
  const AVATAR_BG = ['#E5F2FC', '#FFE4EB', '#FFF2C6', '#E1F3E8', '#ECE6FC', '#F9E8D9'];
  let dbPromise = null;

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) { reject(new Error('indexeddb-unavailable')); return; }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => { dbPromise = null; reject(req.error || new Error('indexeddb-open')); };
      req.onblocked = () => reject(new Error('indexeddb-blocked'));
    });
    return dbPromise;
  }
  async function dbGetAll() {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const req = db.transaction(STORE, 'readonly').objectStore(STORE).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }
  async function dbGet(id) {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(id);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  async function dbPut(story) {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.oncomplete = () => resolve(story);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('transaction-aborted'));
      tx.objectStore(STORE).put(story);
    });
  }
  async function dbDelete(id) {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('transaction-aborted'));
      tx.objectStore(STORE).delete(id);
    });
  }

  function newId(prefix) {
    return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }
  function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
  function loadCharacters() {
    try {
      const raw = JSON.parse(localStorage.getItem('aime.characters.v1') || '[]');
      return Array.isArray(raw) ? raw.filter(c => c && typeof c.id === 'string' && typeof c.name === 'string') : [];
    } catch (_) { return []; }
  }
  function loadMe() {
    try {
      const raw = JSON.parse(localStorage.getItem('aime.moments.v1') || 'null');
      const p = raw && typeof raw.profile === 'object' ? raw.profile : {};
      return { name: typeof p.name === 'string' && p.name.trim() ? p.name.trim() : '我' };
    } catch (_) { return { name: '我' }; }
  }
  function paintAvatar(el, name, avatar, seed) {
    el.style.backgroundImage = '';
    el.style.backgroundColor = '';
    if (avatar) {
      el.style.backgroundImage = `url("${avatar}")`;
      el.style.backgroundColor = '#E1E8E4';
      el.textContent = '';
      return;
    }
    let h = 0; const s = String(seed || name || 'a');
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    el.style.backgroundColor = AVATAR_BG[h % AVATAR_BG.length];
    el.textContent = (String(name || '角').trim().charAt(0) || '角');
  }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function localInputValue(ms) {
    const d = new Date(ms);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }
  function clockLabel(ms) {
    const d = new Date(ms);
    return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }
  function shortClockLabel(ms) {
    const d = new Date(ms);
    return `${d.getMonth() + 1}月${d.getDate()}日 ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }
  function parseLocalInput(value) {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(String(value || ''));
    if (!m) return NaN;
    const d = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], 0, 0);
    if (d.getFullYear() !== +m[1] || d.getMonth() !== +m[2] - 1 || d.getDate() !== +m[3]) return NaN;
    return d.getTime();
  }
  function storyNow(story, now = Date.now()) {
    if (!story) return now;
    if (story.timeMode !== 'virtual') return now;
    return Math.round(Number(story.virtualTime) + Math.max(0, now - Number(story.virtualRealAt)) * Number(story.rate || 1));
  }
  function normalizeStory(raw) {
    const s = raw && typeof raw === 'object' ? raw : {};
    const now = Date.now();
    const messages = Array.isArray(s.messages) ? s.messages.filter(m => m && typeof m === 'object' && typeof m.text === 'string' && m.text.trim()).map(m => ({
      id: typeof m.id === 'string' && m.id ? m.id : newId('sm'),
      role: m.role === 'assistant' ? 'assistant' : 'user',
      kind: m.kind === 'continue' ? 'continue' : (m.kind === 'action' ? 'action' : (m.role === 'assistant' ? 'narration' : 'action')),
      text: m.text,
      createdAt: Number(m.createdAt) || now,
    })) : [];
    return {
      id: typeof s.id === 'string' && s.id ? s.id : newId('story'),
      title: typeof s.title === 'string' && s.title.trim() ? s.title.trim().slice(0, 60) : '未命名剧情',
      roleId: typeof s.roleId === 'string' ? s.roleId : '',
      world: typeof s.world === 'string' ? s.world.trim() : '',
      timeMode: s.timeMode === 'virtual' ? 'virtual' : 'realtime',
      rate: clamp(Number.isFinite(Number(s.rate)) ? Number(s.rate) : 1, 1, 720),
      virtualTime: Number.isFinite(Number(s.virtualTime)) ? Number(s.virtualTime) : now,
      virtualRealAt: Number.isFinite(Number(s.virtualRealAt)) ? Number(s.virtualRealAt) : now,
      createdAt: Number(s.createdAt) || now,
      updatedAt: Number(s.updatedAt) || now,
      messages,
    };
  }
  function previewOf(story) {
    const last = story.messages && story.messages.length ? story.messages[story.messages.length - 1] : null;
    if (!last) return '故事还没开始 · 点进去写第一幕';
    const text = String(last.text || '').replace(/\s+/g, ' ').trim();
    return text.length > 68 ? text.slice(0, 68) + '…' : text;
  }
  function roleBasics(role) {
    return [
      ['名字', role.name], ['英文名', role.englishName], ['年龄', role.age], ['身份 / 关系', role.identity],
      ['性格', role.personality], ['身高', role.height], ['星座', role.zodiac], ['生日', role.birthday],
    ].map(([label, value]) => [label, String(value || '').trim()]).filter(([, value]) => value).map(([label, value]) => label + '：' + value);
  }
  function storySystemPrompt(story, role, me) {
    const blocks = [
      '你现在不是普通聊天助手，而是一场互动小说的旁白，同时也是故事里角色的声音。请和「我」一起把故事写下去。',
      '不要在段首写“旁白：”或“AI：”之类标签，不要写 Markdown 标题或列表。',
    ];
    if (story.world) blocks.push('【故事背景】\n' + story.world.trim());
    if (role) {
      const basics = roleBasics(role);
      blocks.push('【角色资料】\n' + (basics.length ? basics.join('\n') : '名字：' + role.name) + '\n\n【角色原设定】\n' + (String(role.original || '').trim() || '（原设定留空，请按角色名字和上面的资料自然演绎。）'));
      blocks.push('【主角】\n正在参与故事的人叫「' + (me.name || '我') + '」。故事里用“你”称呼这位主角。');
    } else {
      blocks.push('【角色】\n这位故事角色已经不在当前角色库里，请只根据已有的故事内容继续保持故事连贯。');
    }
    const mode = story.timeMode === 'virtual'
      ? '虚拟时间（独立时钟，现实 1 小时 = 故事 ' + story.rate + ' 小时）'
      : '现实时间（与现实时间同步，对话再多也不额外快进）';
    blocks.push('【故事时间】\n' + clockLabel(storyNow(story)) + '\n时间模式：' + mode + '\n故事里的时间按这个时钟推进；除非用户要求时间跳转，不要擅自跳过大段时间。');
    blocks.push('【写法】\n- 像小说一样写：场景、动作、神态、对白、气氛。用第二人称“你”指代主角，第三人称写其他角色。\n- 每次回复写一段连贯的剧情，通常 250～600 个汉字，内容多时可稍长。\n- 用户可以写自己的动作、对白、时间跳转或希望发生的事；把用户明确写出的内容写进剧情。\n- 不要替主角（“你”）新增没写过的决定、想法或行动，也不要替用户选择下一句台词。\n- 不要输出与故事无关的解释，不要问我“需要我继续吗”；每次停在主角可以行动、回话或选择的地方。\n- 保持角色资料里的口吻、关系和经历。不要自称 AI 或语言模型。');
    return blocks.join('\n\n');
  }
  function apiContent(msg) {
    if (msg.kind === 'continue') return '继续。请接着上一段自然往下写，不要重复已经写过的内容。';
    return msg.text;
  }
  function recentStoryMessages(story) {
    const out = []; let total = 0;
    for (let i = story.messages.length - 1; i >= 0; i--) {
      const m = story.messages[i];
      const text = apiContent(m);
      if (out.length && total + text.length > MAX_CONTEXT_CHARS) break;
      out.unshift({ role: m.role === 'assistant' ? 'assistant' : 'user', content: text });
      total += text.length;
    }
    return out;
  }

  window.AIMEStory = {
    create(ctx) {
      const { navigate, showToast, goBack } = ctx;
      const view = $('#view-story');
      const storyShell = $('#storyShell');
      const listPane = $('#storyListPane');
      const listScroll = $('#storyListScroll');
      const list = $('#storyList');
      const listEmpty = $('#storyEmpty');
      const room = $('#storyRoom');
      const roomAvatar = $('#storyRoomAvatar');
      const roomTitle = $('#storyRoomTitle');
      const roomMeta = $('#storyRoomMeta');
      const clockMode = $('#storyClockMode');
      const clockDate = $('#storyClockDate');
      const clockRate = $('#storyClockRate');
      const scroll = $('#storyScroll');
      const composer = $('#storyComposer');
      const input = $('#storyInput');
      const continueBtn = $('#storyContinueBtn');
      const sendBtn = $('#storySendBtn');
      const errorBar = $('#storyError');
      const editorMask = $('#storyEditorMask');
      const editorForm = $('#storyEditorForm');
      const editorTitle = $('#storyEditorTitle');
      const roleSection = $('#storyRoleSection');
      const roleChoices = $('#storyRoleChoices');
      const titleInput = $('#storyTitleInput');
      const worldInput = $('#storyWorldInput');
      const timeButtons = $$('[data-story-time]', editorMask);
      const virtualFields = $('#storyVirtualFields');
      const rateInput = $('#storyRateInput');
      const clockInput = $('#storyClockInput');
      const timeHint = $('#storyTimeHint');
      const deleteBtn = $('#storyDeleteBtn');

      let active = false;
      let mode = 'list';
      let stories = [];
      let characters = [];
      let me = { name: '我' };
      let currentStory = null;
      let busy = false;
      let requestSeq = 0;
      let clockTimer = null;
      let editingId = null;
      let editorRoleId = '';
      let editorTimeMode = 'realtime';

      function stopClock() { if (clockTimer) { clearInterval(clockTimer); clockTimer = null; } }
      function scrollToBottom() { requestAnimationFrame(() => { scroll.scrollTop = scroll.scrollHeight; }); }
      function setError(text) {
        if (!errorBar) return;
        if (!text) { errorBar.hidden = true; errorBar.textContent = ''; return; }
        errorBar.hidden = false; errorBar.textContent = text;
      }
      function closeEditor() {
        editorMask.classList.remove('show'); editorMask.setAttribute('aria-hidden', 'true');
        editingId = null;
      }
      function hideMasks() { editorMask.classList.remove('show'); editorMask.setAttribute('aria-hidden', 'true'); }

      function updateClockDisplay() {
        if (!currentStory) return;
        const ms = storyNow(currentStory);
        clockMode.textContent = currentStory.timeMode === 'virtual' ? '虚拟时间' : '现实时间';
        clockDate.textContent = shortClockLabel(ms);
        clockRate.textContent = currentStory.timeMode === 'virtual'
          ? '现实 1 小时 = 故事 ' + currentStory.rate + ' 小时'
          : '与现实同步';
      }
      function updateComposerState() {
        if (!currentStory) return;
        const hasStory = currentStory.messages.length > 0;
        continueBtn.textContent = busy ? (hasStory ? '续写中…' : '开场中…') : (hasStory ? '继续' : '开始第一幕');
        continueBtn.disabled = busy;
        sendBtn.disabled = busy || !input.value.trim();
        input.disabled = busy;
        if (typeof input.focus === 'function' && !busy && active && mode === 'room') {
          // Keep focus quiet: only the explicit focus after a successful submit can open the keyboard.
        }
      }
      function setBusy(value) {
        busy = !!value;
        if (active && mode === 'room' && currentStory) renderStoryMessages();
        else updateComposerState();
      }
      function syncEditorTimeUi() {
        timeButtons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.storyTime === editorTimeMode)));
        virtualFields.hidden = editorTimeMode !== 'virtual';
        timeHint.textContent = editorTimeMode === 'virtual'
          ? '虚拟时间是一个独立时钟，流速可以自己定。'
          : '故事时间和现实一起走，聊得再多，故事里也还停留在同一段时间。';
      }
      function renderRoleChoices() {
        roleChoices.textContent = '';
        characters.forEach(role => {
          const btn = document.createElement('button');
          btn.type = 'button'; btn.className = 'story-role-choice'; btn.dataset.roleId = role.id;
          btn.setAttribute('aria-pressed', String(role.id === editorRoleId));
          const av = document.createElement('span'); av.className = 'story-choice-avatar'; av.setAttribute('aria-hidden', 'true');
          paintAvatar(av, role.name, role.avatar || '', role.id);
          const name = document.createElement('span'); name.className = 'story-choice-name'; name.textContent = role.name;
          const tick = document.createElement('span'); tick.className = 'story-choice-tick'; tick.textContent = '✓';
          btn.append(av, name, tick);
          btn.addEventListener('click', () => {
            editorRoleId = role.id;
            $$('.story-role-choice', roleChoices).forEach(x => x.setAttribute('aria-pressed', String(x.dataset.roleId === editorRoleId)));
          });
          roleChoices.append(btn);
        });
      }
      function openEditor(storyId = null) {
        if (!storyId && !characters.length) {
          showToast('先新建一个角色，再来开剧情');
          navigate('role');
          return;
        }
        editingId = storyId || null;
        const existing = storyId ? stories.find(s => s.id === storyId) || currentStory : null;
        editorTitle.textContent = existing ? '剧情设置' : '新开剧情';
        $('#storyEditorSubmit').textContent = existing ? '保存设置' : '开始故事';
        deleteBtn.hidden = !existing;
        roleSection.hidden = !!existing;
        if (existing) {
          editorRoleId = existing.roleId;
          titleInput.value = existing.title;
          worldInput.value = existing.world || '';
          editorTimeMode = existing.timeMode === 'virtual' ? 'virtual' : 'realtime';
          rateInput.value = String(existing.rate || 1);
          clockInput.value = localInputValue(storyNow(existing));
        } else {
          editorRoleId = characters[0].id;
          titleInput.value = '';
          worldInput.value = '';
          editorTimeMode = 'realtime';
          rateInput.value = '24';
          clockInput.value = localInputValue(Date.now());
          renderRoleChoices();
        }
        syncEditorTimeUi();
        editorMask.classList.add('show'); editorMask.setAttribute('aria-hidden', 'false');
      }

      function renderStoryList() {
        list.textContent = '';
        listEmpty.hidden = stories.length > 0;
        const sorted = [...stories].sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));
        sorted.forEach(story => {
          const role = characters.find(c => c.id === story.roleId) || null;
          const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'story-card'; btn.dataset.storyId = story.id;
          const av = document.createElement('span'); av.className = 'story-card-avatar'; av.setAttribute('aria-hidden', 'true');
          paintAvatar(av, role ? role.name : '故事', role ? role.avatar || '' : '', story.roleId || story.id);
          const main = document.createElement('span'); main.className = 'story-card-main';
          const title = document.createElement('strong'); title.className = 'story-card-title'; title.textContent = story.title;
          const meta = document.createElement('span'); meta.className = 'story-card-meta';
          meta.textContent = (role ? role.name : '角色已不在角色库') + ' · ' + (story.timeMode === 'virtual' ? '虚拟时间' : '现实时间') + ' · ' + shortClockLabel(storyNow(story));
          const preview = document.createElement('span'); preview.className = 'story-card-preview'; preview.textContent = previewOf(story);
          main.append(title, meta, preview);
          const arrow = document.createElement('span'); arrow.className = 'story-card-arrow'; arrow.textContent = '›';
          btn.append(av, main, arrow);
          btn.addEventListener('click', () => navigate('story/' + story.id));
          list.append(btn);
        });
      }

      function renderEmptyRoom() {
        const role = currentStory ? characters.find(c => c.id === currentStory.roleId) || null : null;
        const wrap = document.createElement('div'); wrap.className = 'story-start-card';
        const overline = document.createElement('span'); overline.className = 'story-start-kicker'; overline.textContent = 'STORY NOT STARTED';
        const title = document.createElement('h2'); title.textContent = currentStory ? currentStory.title : '未命名剧情';
        const p = document.createElement('p');
        p.textContent = currentStory && currentStory.world ? currentStory.world : '点左边的「开始第一幕」，让 AI 写出开场；也可以直接在下面写下你的第一个动作或对白。';
        const tip = document.createElement('small'); tip.textContent = role ? '与 ' + role.name + ' 一起写下去' : '写下第一幕，故事就开始了';
        wrap.append(overline, title, p, tip);
        scroll.append(wrap);
      }
      function renderStoryMessages() {
        if (!currentStory) return;
        scroll.textContent = '';
        setError('');
        if (!currentStory.messages.length) {
          renderEmptyRoom();
        } else {
          currentStory.messages.forEach(msg => {
            if (msg.role === 'assistant') {
              const block = document.createElement('section'); block.className = 'story-block narration'; block.dataset.mid = msg.id;
              block.textContent = msg.text; scroll.append(block);
            } else if (msg.kind === 'continue') {
              const mark = document.createElement('div'); mark.className = 'story-continue-mark'; mark.textContent = '继续'; scroll.append(mark);
            } else {
              const block = document.createElement('section'); block.className = 'story-block action'; block.dataset.mid = msg.id;
              const label = document.createElement('span'); label.className = 'story-action-label'; label.textContent = '你的行动';
              const text = document.createElement('div'); text.className = 'story-action-text'; text.textContent = msg.text;
              block.append(label, text); scroll.append(block);
            }
          });
        }
        if (busy) {
          const pending = document.createElement('div'); pending.className = 'story-pending'; pending.id = 'storyPending';
          pending.setAttribute('role', 'status'); pending.textContent = '正在把这一段写下去…'; scroll.append(pending);
        }
        updateComposerState();
        scrollToBottom();
      }
      function renderRoom() {
        if (!currentStory) return;
        const role = characters.find(c => c.id === currentStory.roleId) || null;
        paintAvatar(roomAvatar, role ? role.name : '故事', role ? role.avatar || '' : '', currentStory.roleId || currentStory.id);
        roomAvatar.setAttribute('aria-hidden', 'true');
        roomTitle.textContent = currentStory.title;
        roomMeta.textContent = role ? '与 ' + role.name + ' 的故事' : '角色已不在角色库';
        updateClockDisplay();
        renderStoryMessages();
      }
      function storyRequestMessages(story, kind) {
        const role = characters.find(c => c.id === story.roleId) || null;
        const messages = [{ role: 'system', content: storySystemPrompt(story, role, me) }];
        if (kind === 'opening') {
          messages.push({ role: 'user', content: '请现在写出这个故事的第一幕。把场景、气氛、' + (role ? role.name : '角色') + ' 的动作或对白写出来，停在主角可以行动或回应的位置。' });
        } else {
          messages.push(...recentStoryMessages(story));
        }
        return messages;
      }
      async function persistStory(story) {
        story.updatedAt = Date.now();
        await dbPut(story);
        const i = stories.findIndex(x => x.id === story.id);
        if (i >= 0) stories[i] = story; else stories.push(story);
      }
      async function runTurn(kind, actionText = '') {
        if (!currentStory || busy) return;
        const text = String(actionText || '').trim();
        if (kind === 'action' && !text) return;
        if (!window.AIMEAI || !window.AIMEAI.isConfigured()) {
          showToast('先到 设置 → AI 配好模型，再来开始剧情。');
          return;
        }
        const story = currentStory;
        const seq = ++requestSeq;
        const sid = story.id;
        let added = null;
        busy = true;
        updateComposerState();
        if (kind !== 'opening') {
          added = { id: newId('sm'), role: 'user', kind: kind === 'continue' ? 'continue' : 'action', text: kind === 'continue' ? '继续' : text, createdAt: Date.now() };
          story.messages.push(added);
          try { await persistStory(story); }
          catch (err) {
            story.messages = story.messages.filter(m => m.id !== added.id);
            busy = false; updateComposerState(); showToast('没存到本地，再试一次'); return;
          }
          if (seq !== requestSeq) return;
        }
        renderStoryMessages();
        try {
          const messages = storyRequestMessages(story, kind);
          const raw = await window.AIMEAI.requestReply({ messages, temperature: 0.94, maxTokens: 1400 });
          if (seq !== requestSeq) return;
          if (!active || !currentStory || currentStory.id !== sid) return;
          const reply = String(raw || '').trim();
          if (!reply) throw new Error('empty-reply');
          if (seq !== requestSeq) return;
          story.messages.push({ id: newId('sm'), role: 'assistant', kind: 'narration', text: reply, createdAt: Date.now() });
          await persistStory(story);
          if (seq !== requestSeq) return;
          busy = false; setBusy(false); updateClockDisplay();
        } catch (err) {
          console.error('AIME story turn failed', err);
          if (seq !== requestSeq) return;
          if (added) {
            // Remove the optimistic user turn so a retry doesn't duplicate it.
            if (story.messages.length && story.messages[story.messages.length - 1].id === added.id) {
              story.messages.pop();
              try { await persistStory(story); } catch (_) {}
              if (kind === 'action') input.value = actionText;
            }
          }
          busy = false; setBusy(false);
          const msg = window.AIMEAI ? window.AIMEAI.describeError(err) : 'AI 没有成功回复';
          setError(msg); showToast(msg);
          if (kind === 'opening') scroll.scrollTop = scroll.scrollHeight;
        }
      }

      async function enterList() {
        active = true; mode = 'list'; requestSeq++; busy = false; currentStory = null; stopClock(); hideMasks();
        refreshPeople();
        try { stories = (await dbGetAll()).map(normalizeStory); } catch (err) { console.error(err); stories = []; showToast('剧情数据打不开'); }
        if (!active || mode !== 'list') return;
        listPane.hidden = false; room.hidden = true;
        renderStoryList(); listScroll.scrollTop = 0;
        document.title = 'AIME · 剧情';
      }
      async function enterRoom(id) {
        active = true; mode = 'room'; requestSeq++; busy = false; hideMasks(); stopClock();
        refreshPeople();
        let raw = null;
        try { raw = await dbGet(id); } catch (err) { console.error(err); }
        if (!raw) { showToast('这段剧情找不到了'); navigate('story', { replace: true }); return; }
        currentStory = normalizeStory(raw);
        listPane.hidden = true; room.hidden = false;
        renderRoom();
        document.title = 'AIME · ' + currentStory.title;
        clockTimer = setInterval(updateClockDisplay, 30000);
      }
      function refreshPeople() { characters = loadCharacters(); me = loadMe(); }

      /* list & room events */
      $('#storyListBack').addEventListener('click', () => goBack('chat'));
      $('#storyNewOpen').addEventListener('click', () => openEditor());
      $('#storyEmptyNewBtn').addEventListener('click', () => openEditor());
      $('#storyRoomBack').addEventListener('click', () => goBack('story'));
      $('#storyRoomMenu').addEventListener('click', () => { if (currentStory) openEditor(currentStory.id); });
      $('#storyEditorClose').addEventListener('click', closeEditor);
      $('#storyEditorCancel').addEventListener('click', closeEditor);
      editorMask.addEventListener('click', e => { if (e.target === editorMask) closeEditor(); });
      timeButtons.forEach(btn => btn.addEventListener('click', () => { editorTimeMode = btn.dataset.storyTime === 'virtual' ? 'virtual' : 'realtime'; syncEditorTimeUi(); }));
      input.addEventListener('input', () => { autoGrow(); updateComposerState(); });
      input.addEventListener('keydown', e => {
        if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); sendAction(); }
      });
      function autoGrow() { input.style.height = 'auto'; input.style.height = Math.min(130, Math.max(42, input.scrollHeight)) + 'px'; }
      function sendAction() {
        const text = input.value.trim(); if (!text || busy || !currentStory) return;
        input.value = ''; autoGrow(); updateComposerState();
        runTurn(currentStory.messages.length ? 'action' : 'action', text);
      }
      continueBtn.addEventListener('click', () => {
        if (!currentStory || busy) return;
        runTurn(currentStory.messages.length ? 'continue' : 'opening');
      });
      sendBtn.addEventListener('click', sendAction);
      editorForm.addEventListener('submit', async e => {
        e.preventDefault();
        const existing = editingId ? stories.find(s => s.id === editingId) || currentStory : null;
        const role = characters.find(c => c.id === (existing ? existing.roleId : editorRoleId));
        if (!existing && !role) { showToast('先选一个角色'); return; }
        if (!existing && !characters.length) { showToast('先新建一个角色'); return; }
        const nowMs = Date.now();
        const parsedClock = parseLocalInput(clockInput.value);
        const rate = clamp(Number(rateInput.value) || 1, 1, 720);
        if (!existing) {
          const id = newId('story');
          const story = normalizeStory({
            id, roleId: editorRoleId, title: titleInput.value.trim() || ('与 ' + role.name + ' 的故事'), world: worldInput.value,
            timeMode: editorTimeMode, rate, virtualTime: Number.isFinite(parsedClock) ? parsedClock : nowMs,
            virtualRealAt: nowMs, createdAt: nowMs, updatedAt: nowMs, messages: [],
          });
          try { await dbPut(story); stories.push(story); closeEditor(); navigate('story/' + id); }
          catch (err) { console.error(err); showToast('没存下，再试一次'); }
          return;
        }
        existing.title = titleInput.value.trim() || existing.title;
        existing.world = worldInput.value.trim();
        existing.timeMode = editorTimeMode;
        existing.rate = rate;
        if (editorTimeMode === 'virtual') {
          existing.virtualTime = Number.isFinite(parsedClock) ? parsedClock : storyNow(existing);
          existing.virtualRealAt = nowMs;
        }
        try { await persistStory(existing); currentStory = existing; closeEditor(); renderRoom(); }
        catch (err) { console.error(err); showToast('没存下，再试一次'); }
      });
      deleteBtn.addEventListener('click', async () => {
        const story = editingId ? (stories.find(s => s.id === editingId) || currentStory) : null;
        if (!story || !window.confirm('删除这段剧情和里面的全部内容？')) return;
        try {
          await dbDelete(story.id);
          stories = stories.filter(s => s.id !== story.id);
          currentStory = null; closeEditor(); navigate('story');
          showToast('这段剧情已删除');
        } catch (err) { console.error(err); showToast('没删掉，再试一次'); }
      });
      document.addEventListener('keydown', e => {
        if (e.key !== 'Escape' || !active) return;
        if (editorMask.classList.contains('show')) { closeEditor(); }
      });

      return {
        get active() { return active; },
        enterList,
        enterRoom,
        leave() { active = false; requestSeq++; busy = false; stopClock(); hideMasks(); setError(''); },
      };
    },
  };
})();
