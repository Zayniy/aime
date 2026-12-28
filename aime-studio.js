/*
 * AIME · 设定工坊
 * A local, sectioned setup assistant. It reads the current role cards,
 * story line and layered memory, proposes structured changes, and writes
 * only after the user confirms the proposal.
 */
(() => {
  'use strict';

  const STORE_KEY = 'aime.studio.v1';
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const ZONES = {
    role: { label: '角色', hint: '改性格、说话方式、身份与原设定', focus: '重点看角色卡。如果用户觉得说话像客服、太像 AI 或不像这个人，优先调整 personality（性格与说话方式）、chat.aiSetting（对话补充设定）或 original（原设定）。保留角色的核心。' },
    memory: { label: '记忆', hint: '分清现在、过去、固定记忆和世界观', focus: '重点整理分层记忆。把现在仍然有效的状态写进 memory.current；已经结束的阶段写进 memory.past；不要把它们混在一起，也不要编造没有发生的事。世界观改 story.world。' },
    story: { label: '剧情与玩法', hint: '慢热陪伴、已经在一起、剧情扮演都可以调', focus: '重点整理玩法与剧情：可以用一行“玩法：…”写入 story.world，用 memory.current 写当前关系阶段，用 memory.past 写已经过去的阶段。不要把一个已经过去的背景继续当成现在。' },
    format: { label: '对话格式', hint: '说话长短、旁白、称呼与节奏', focus: '重点调整聊天时的表达格式：优先改 chat.aiSetting，必要时改 role.personality。不要修改已经发生的剧情事实。没有绑定聊天时，告诉用户先建立聊天，或只调整角色卡。' },
    diagnose: { label: '体验诊断', hint: '说不清哪里不对？直接描述你的感受', focus: '先判断问题来自角色语气、对话格式、世界设定还是记忆，再提出最少、最直接的修改。可以修改所有允许字段。先别长篇解释，给出可以执行的改法。' },
  };
  const ROLE_PROPS = { name: ['名字', 30], identity: ['身份 / 关系', 400], personality: ['性格与说话方式', 2000], original: ['原设定', 6000], age: ['年龄', 40], englishName: ['英文名', 60] };
  const STORY_PROPS = { title: ['线路标题', 60], world: ['世界设定 / 故事背景', 3000], minChars: ['每段最少字数', 0], maxChars: ['每段最多字数', 0] };
  const MEMORY_PROPS = { about: ['关于你', 1200], current: ['当前状态', 1600], past: ['过去背景', 2400], summary: ['前情摘要', 1200] };
  const MEMORY_CATS = ['relation', 'event', 'promise', 'foreshadow', 'other'];
  const MEMORY_LABELS = { relation: '人物关系', event: '事件', promise: '约定', foreshadow: '伏笔', other: '其他' };

  let ctx = null, el = null, data = null, state = null, busy = false, active = false;

  function readJSON(key, fallback) { try { const v = JSON.parse(localStorage.getItem(key) || 'null'); return v == null ? fallback : v; } catch (_) { return fallback; } }
  function readState() {
    const raw = readJSON(STORE_KEY, {});
    return { targetId: typeof raw.targetId === 'string' ? raw.targetId : '', zone: ZONES[raw.zone] ? raw.zone : 'role', threads: raw.threads && typeof raw.threads === 'object' && !Array.isArray(raw.threads) ? raw.threads : {} };
  }
  function saveState() { try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (_) {} }
  const newId = prefix => prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const messageTime = ms => { const d = new Date(ms || Date.now()); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };

  async function dbExists(name) {
    try { if (indexedDB.databases) return (await indexedDB.databases()).some(x => x && x.name === name); } catch (_) {}
    return true;
  }
  async function openExistingDb(name) {
    if (!(await dbExists(name))) return null;
    return await new Promise((resolve, reject) => {
      let req;
      try { req = indexedDB.open(name); } catch (err) { reject(err); return; }
      req.onerror = () => reject(req.error || new Error('db-open'));
      req.onsuccess = () => resolve(req.result);
    });
  }
  async function readAllRecords(name, storeName) {
    let db = null;
    try {
      db = await openExistingDb(name); if (!db || !db.objectStoreNames.contains(storeName)) return [];
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readonly'), req = tx.objectStore(storeName).getAll();
        tx.oncomplete = () => resolve(Array.isArray(req.result) ? req.result : []);
        tx.onerror = () => reject(tx.error || new Error('db-read'));
        tx.onabort = () => reject(tx.error || new Error('db-read'));
      });
    } catch (err) { console.error('AIME studio read failed', err); return []; }
    finally { try { db && db.close(); } catch (_) {} }
  }
  async function putRecord(name, storeName, value) {
    const db = await openExistingDb(name);
    if (!db || !db.objectStoreNames.contains(storeName)) throw new Error('studio-store-missing');
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite'); tx.objectStore(storeName).put(value);
        tx.oncomplete = resolve; tx.onerror = () => reject(tx.error || new Error('db-write')); tx.onabort = () => reject(tx.error || new Error('db-write'));
      });
    } finally { db.close(); }
  }

  function targetStory() { return (data && data.stories.find(s => s.id === state.targetId)) || null; }
  function roleIdList(story) {
    if (!story) return [];
    return [...new Set([...(Array.isArray(story.roleIds) ? story.roleIds : []), story.roleId].filter(Boolean))];
  }
  function rolesForStory(story) { return roleIdList(story).map(id => data.roles.find(r => r.id === id) || { id, name: '已移除的角色', original: '' }); }
  function chatForStory(story) { return story && story.linkedChatId ? data.chats.find(c => c.id === story.linkedChatId) || null : null; }
  function threadKey() { return (state.targetId || 'none') + '::' + state.zone; }
  function thread() { return Array.isArray(state.threads[threadKey()]) ? state.threads[threadKey()] : []; }
  function setThread(list) { state.threads[threadKey()] = (Array.isArray(list) ? list : []).slice(-30); saveState(); }

  async function loadData() {
    data.roles = readJSON('aime.characters.v1', []);
    if (!Array.isArray(data.roles)) data.roles = [];
    data.stories = (await readAllRecords('aime-story', 'stories')).sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));
    data.chats = await readAllRecords('aime-chat', 'conversations');
    data.chatMessages = await readAllRecords('aime-chat', 'messages');
    if (!data.stories.some(s => s.id === state.targetId)) state.targetId = data.stories[0] ? data.stories[0].id : '';
    saveState();
  }

  function safeMemory(story) {
    const m = story && story.memory && typeof story.memory === 'object' ? story.memory : {};
    const items = Array.isArray(m.items) ? m.items.filter(x => x && typeof x.text === 'string') : [];
    return { summary: m.summary || '', about: m.about || '', current: m.current || '', past: m.past || '', items, customTags: Array.isArray(m.customTags) ? m.customTags : [] };
  }
  function fieldAllowedForChat(chat) { return !!chat; }

  function fieldInfo(field) {
    const s = String(field || '').trim();
    let m = /^role\.([^.]+)\.(name|identity|personality|original|age|englishName)$/.exec(s);
    if (m) return { kind: 'role', roleId: m[1], prop: m[2] };
    m = /^story\.(title|world|minChars|maxChars)$/.exec(s); if (m) return { kind: 'story', prop: m[1] };
    m = /^memory\.(about|current|past|summary)$/.exec(s); if (m) return { kind: 'memory', prop: m[1] };
    if (s === 'chat.aiSetting') return { kind: 'chat', prop: 'aiSetting' };
    return null;
  }
  function fieldLabel(field) {
    const f = fieldInfo(field); if (!f) return field;
    if (f.kind === 'role') { const r = data.roles.find(x => x.id === f.roleId); return '角色 · ' + (r ? r.name : '已移除') + ' · ' + ROLE_PROPS[f.prop][0]; }
    if (f.kind === 'story') return '线路 · ' + STORY_PROPS[f.prop][0];
    if (f.kind === 'memory') return '记忆档案 · ' + MEMORY_PROPS[f.prop][0];
    return '聊天 · 对话补充设定';
  }
  function currentValue(field, story) {
    const f = fieldInfo(field); if (!f) return '';
    if (f.kind === 'role') { const r = data.roles.find(x => x.id === f.roleId); return r && r[f.prop] != null ? String(r[f.prop]) : ''; }
    if (f.kind === 'story') return story && story[f.prop] != null ? String(story[f.prop]) : '';
    if (f.kind === 'memory') return String(safeMemory(story)[f.prop] || '');
    const chat = chatForStory(story); return chat ? String(chat.aiSetting || '') : '';
  }
  function cleanFieldValue(field, value, story) {
    const f = fieldInfo(field); if (!f) return null;
    if (f.kind === 'role' && !data.roles.some(r => r.id === f.roleId)) return null;
    if (f.kind === 'chat' && !chatForStory(story)) return null;
    if (f.kind === 'role') {
      const s = String(value == null ? '' : value).trim().slice(0, ROLE_PROPS[f.prop][1]);
      if (f.prop === 'name' && (!s || data.roles.some(r => r.id !== f.roleId && r.name === s))) return null;
      return s;
    }
    if (f.kind === 'story') {
      if (f.prop === 'minChars' || f.prop === 'maxChars') { const n = Math.round(Number(value)); if (!Number.isFinite(n)) return null; return Math.max(100, Math.min(3000, n)); }
      const s = String(value == null ? '' : value).trim().slice(0, STORY_PROPS[f.prop][1]);
      return f.prop === 'title' && !s ? null : s;
    }
    if (f.kind === 'memory') return String(value == null ? '' : value).trim().slice(0, MEMORY_PROPS[f.prop][1]);
    return String(value == null ? '' : value).trim().slice(0, 8000);
  }

  function buildContext(story) {
    const chat = chatForStory(story); const mem = safeMemory(story);
    const recentChat = chat ? data.chatMessages.filter(m => m && m.conversationId === chat.id && typeof m.text === 'string' && m.text.trim()).slice(-6).map(m => (m.sender === 'me' ? '用户' : (m.senderName || '角色')) + '：' + m.text.trim().slice(0, 300)) : [];
    return {
      story: { id: story.id, title: story.title || '', world: story.world || '', minChars: story.minChars || 500, maxChars: story.maxChars || 1200 },
      roles: rolesForStory(story).map(r => ({ id: r.id, name: r.name || '', englishName: r.englishName || '', age: r.age || '', identity: r.identity || '', personality: r.personality || '', original: String(r.original || '').slice(0, 6000) })),
      memory: { summary: mem.summary, about: mem.about, current: mem.current, past: mem.past, items: mem.items.map(i => ({ category: i.category || 'other', text: i.text, pinned: !!i.pinned, source: i.source || 'ai' })), customTags: mem.customTags },
      chat: chat ? { id: chat.id, title: chat.title || '', kind: chat.kind || 'dm', aiSetting: chat.aiSetting || '', includeHistory: chat.aiIncludeHistory !== false, useRole: chat.aiUseRole !== false } : null,
      recentChat,
    };
  }

  function systemPrompt(story, zoneKey) {
    const zone = ZONES[zoneKey], context = buildContext(story), roles = rolesForStory(story);
    const hasChat = !!chatForStory(story);
    const cats = [...MEMORY_CATS, ...context.memory.customTags.map(x => 'custom:' + x)].join('|');
    return [
      '你是 AIME 的设定工坊助手，是网站里的设定编辑助手，不是剧情里的角色。',
      '当前分区：' + zone.label + '。' + zone.hint,
      '你懂 AIME 的结构：角色卡是长期共用的人物设定；剧情线路是 lore/世界和一条可以继续聊的记忆线；聊天绑定线路后共享同一份记忆；记忆分层包括关于你、当前状态、过去背景、前情摘要、长期记忆 items 和世界设定。',
      '本次分区重点：' + zone.focus,
      '你要做的是理解用户的想法，帮他把设定变得清楚、一致、好用。不要只说空泛建议，能改就直接给出最小修改。',
      '你只能提出修改建议，不能声称已经修改。系统会在用户点“确认修改”后才真正写入。',
      '规则：',
      '- 没有明确需要时 changes 返回空数组。用户只是问问题时可以只回答。',
      '- 不要把过去的事当成现在。原设定里的旧身份、旧关系、旧地点如果已经过去，要把仍然有效的写在 memory.current，把过去写在 memory.past。',
      '- 记忆类里的关于你、当前状态、过去背景、世界设定是给人看和给模型读的分层档案；别把同一条事实到处重复。',
      '- 角色卡改动会影响所有使用这个角色的线路，除非用户要求，尽量少改名字和原设定。',
      '- chat.aiSetting 只写说话风格、格式、称呼、节奏，不写已经发生的剧情事实。',
      '- 不确定的事实不要编造，可以在 reply 里问一句。',
      '- 回复要自然、直接、简洁；像熟悉的设定搭档，不用“尊敬的用户/亲/为您服务”，不要长篇解释。',
      '只输出一个合法 JSON 对象，不要 Markdown 代码块，不要解释。格式：',
      '{"reply":"给用户看的中文说明，1~3句","changes":[{"field":"允许的字段名","value":"新内容"}],"memories":[{"category":"' + cats + '","text":"要新增的固定记忆，可选","pinned":true}]}',
      '允许修改的字段（field 必须逐字使用这里的格式）：',
      ...(roles.length ? roles.flatMap(r => Object.keys(ROLE_PROPS).map(prop => '- role.' + r.id + '.' + prop + '（' + r.name + ' · ' + ROLE_PROPS[prop][0] + '）')) : ['（当前线路没有可修改的角色）']),
      '- story.title|world|minChars|maxChars',
      '- memory.about|current|past|summary',
      ...(hasChat ? ['- chat.aiSetting'] : ['当前线路没有绑定聊天，不能改 chat.aiSetting。']),
      '各字段含义：' + JSON.stringify({
        role: 'name 名字；identity 身份与和用户的关系；personality 性格与说话方式；original 角色原设定；age 年龄；englishName 英文名',
        story: 'title 线路标题；world 世界设定、玩法、背景；minChars/maxChars 剧情每段建议字数（100~3000）',
        memory: 'about 关于用户；current 现在有效的状态；past 已经过去的事；summary 前情摘要',
        chat: 'aiSetting 用户给这段聊天的补充指令：口吻、长度、是否问句、称呼、叙述方式等',
      }),
      '当前线路的资料（必须以此为准）：',
      JSON.stringify(context),
      '如果用户描述的是一个目前资料里没有的事实，只有用户明确说了才写入；只是你推测的就不要写成事实。',
    ].join('\n');
  }

  function parsePlan(raw, story) {
    let clean = String(raw || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
    if (!clean) return null;
    let obj = null;
    const from = clean.indexOf('{'), to = clean.lastIndexOf('}');
    if (from >= 0 && to > from) { try { obj = JSON.parse(clean.slice(from, to + 1)); } catch (_) {} }
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { reply: clean.slice(0, 1800), changes: [], memories: [], rawFallback: true };
    const reply = typeof obj.reply === 'string' && obj.reply.trim() ? obj.reply.trim().slice(0, 1600) : '';
    const changes = []; const seen = new Set();
    for (const c of Array.isArray(obj.changes) ? obj.changes : []) {
      if (!c || typeof c.field !== 'string') continue;
      const field = c.field.trim(); if (seen.has(field)) continue;
      const value = cleanFieldValue(field, c.value, story); if (value == null) continue;
      const before = currentValue(field, story);
      if (String(before) === String(value)) continue;
      changes.push({ field, value, before: String(before), label: fieldLabel(field) }); seen.add(field);
    }
    const memories = [];
    for (const m of Array.isArray(obj.memories) ? obj.memories : []) {
      if (!m || typeof m.text !== 'string' || !m.text.trim()) continue;
      let cat = typeof m.category === 'string' ? m.category.trim() : 'other';
      if (cat.startsWith('custom:')) { const label = cat.slice(7).trim(); cat = safeMemory(story).customTags.includes(label) ? 'custom:' + label : 'other'; }
      if (!MEMORY_CATS.includes(cat) && !(cat.startsWith('custom:') && cat.length > 7)) cat = 'other';
      const text = m.text.trim().slice(0, 600);
      if (!text || safeMemory(story).items.some(i => i.text === text) || memories.some(i => i.text === text)) continue;
      memories.push({ category: cat, text, pinned: m.pinned !== false });
    }
    if (!reply && !changes.length && !memories.length) return null;
    return { reply: reply || '我整理了一下可以调整的地方。', changes, memories };
  }

  function addMessage(list, msg) { list.push({ ...msg, createdAt: msg.createdAt || Date.now() }); return list; }

  function contextText() {
    const story = targetStory(); const d = new Date();
    return '现在：' + d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') + '。';
  }

  function renderZoneNav() {
    el.zones.textContent = '';
    Object.entries(ZONES).forEach(([key, z]) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'studio-zone-btn' + (state.zone === key ? ' is-active' : ''); b.dataset.zone = key; b.setAttribute('aria-pressed', String(state.zone === key));
      b.innerHTML = '<strong>' + z.label + '</strong><span>' + z.hint + '</span>';
      el.zones.append(b);
    });
    const z = ZONES[state.zone];
    el.zoneTitle.textContent = z.label; el.zoneHint.textContent = z.hint;
  }

  function renderTargets() {
    el.target.textContent = '';
    if (!data.stories.length) {
      const o = document.createElement('option'); o.value = ''; o.textContent = '还没有剧情线路'; el.target.append(o); el.target.disabled = true;
      el.targetMeta.textContent = '先去剧情库建一条线路，再回来调整。';
      el.send.disabled = true; el.input.disabled = true;
      return;
    }
    el.target.disabled = false; el.input.disabled = false;
    data.stories.forEach(s => { const o = document.createElement('option'); o.value = s.id; o.textContent = s.title || '未命名剧情'; el.target.append(o); });
    el.target.value = state.targetId;
    const story = targetStory();
    if (!story) { el.targetMeta.textContent = ''; return; }
    const rs = rolesForStory(story).map(r => r.name).filter(Boolean);
    const chat = chatForStory(story);
    el.targetMeta.textContent = (rs.length ? '角色：' + rs.join('、') : '还没有角色') + (chat ? ' · 已绑定聊天' : ' · 未绑定聊天');
    el.send.disabled = busy;
  }

  function renderEmpty() {
    el.thread.textContent = '';
    const box = document.createElement('div'); box.className = 'studio-empty';
    if (!data.stories.length) {
      box.innerHTML = '<strong>还没有可以调整的线路</strong><p>先去剧情库创建一条剧情，绑定角色；再回来把想法告诉设定工坊。</p><p><a href="#/story">去剧情库</a>　<a href="#/role">去我的角色</a></p>';
    } else { box.textContent = '选择一条线路，开始聊。'; }
    el.thread.append(box);
  }

  function elementFromValue(text) { const p = document.createElement('p'); p.textContent = text || '（空）'; return p; }

  function renderThread() {
    renderZoneNav(); renderTargets();
    const list = thread(); const story = targetStory();
    el.thread.textContent = '';
    const intro = document.createElement('div'); intro.className = 'studio-intro';
    intro.innerHTML = '<span class="studio-intro-mark">A</span><div><strong>' + ZONES[state.zone].label + '</strong><p>' + ZONES[state.zone].hint + '。直接说哪里想改，我会先给你方案。</p></div>';
    el.thread.append(intro);
    if (!story) { renderEmpty(); return; }
    list.forEach((m, idx) => {
      const item = document.createElement('article'); item.className = 'studio-msg ' + (m.role === 'user' ? 'is-user' : 'is-assistant');
      if (m.role === 'user') {
        const b = document.createElement('div'); b.className = 'studio-bubble studio-user-bubble'; b.textContent = m.content || ''; item.append(b);
      } else {
        const b = document.createElement('div'); b.className = 'studio-bubble studio-assistant-bubble'; b.textContent = m.content || ''; item.append(b);
        if (Array.isArray(m.changes) && m.changes.length || Array.isArray(m.memories) && m.memories.length) {
          const p = document.createElement('div'); p.className = 'studio-proposal' + (m.applied ? ' is-applied' : '') + (m.dismissed ? ' is-dismissed' : '');
          const head = document.createElement('div'); head.className = 'studio-proposal-head'; head.textContent = m.applied ? '已应用的修改' : '修改方案'; p.append(head);
          (m.changes || []).forEach(c => {
            const row = document.createElement('div'); row.className = 'studio-change';
            const label = document.createElement('div'); label.className = 'studio-change-label'; label.textContent = c.label || c.field;
            const before = document.createElement('div'); before.className = 'studio-change-before'; before.textContent = '原来：' + (c.before ? c.before.slice(0, 220) + (c.before.length > 220 ? '…' : '') : '（空）');
            const after = document.createElement('div'); after.className = 'studio-change-after'; after.textContent = '改为：' + (String(c.value).slice(0, 300) + (String(c.value).length > 300 ? '…' : ''));
            row.append(label, before, after); p.append(row);
          });
          (m.memories || []).forEach(mem => {
            const row = document.createElement('div'); row.className = 'studio-change';
            const label = document.createElement('div'); label.className = 'studio-change-label'; label.textContent = '新增固定记忆 · ' + (mem.category.startsWith('custom:') ? mem.category.slice(7) : (MEMORY_LABELS[mem.category] || '其他'));
            const after = document.createElement('div'); after.className = 'studio-change-after'; after.textContent = mem.text;
            row.append(label, after); p.append(row);
          });
          if (m.applied) {
            const done = document.createElement('div'); done.className = 'studio-proposal-done'; done.textContent = '已写进角色卡 / 线路 / 记忆。';
            p.append(done);
            const links = document.createElement('div'); links.className = 'studio-proposal-links';
            const roleIds = [...new Set((m.changes || []).filter(c => c.field.startsWith('role.')).map(c => c.field.split('.')[1]))];
            roleIds.forEach(id => { const role = data.roles.find(r => r.id === id); const a = document.createElement('a'); a.href = '#/role/' + encodeURIComponent(id); a.textContent = '查看角色 · ' + (role ? role.name : '已移除'); links.append(a); });
            if ((m.changes || []).some(c => !c.field.startsWith('role.')) || (m.memories || []).length) { const a = document.createElement('a'); a.href = '#/story/' + encodeURIComponent(m.targetStoryId || state.targetId); a.textContent = '打开线路查看'; links.append(a); }
            if (links.children.length) p.append(links);
          } else if (!m.dismissed && !m.rawFallback) {
            const actions = document.createElement('div'); actions.className = 'studio-proposal-actions';
            const ok = document.createElement('button'); ok.type = 'button'; ok.className = 'studio-apply-btn'; ok.dataset.studioAction = 'apply'; ok.dataset.index = String(idx); ok.textContent = '确认修改';
            const no = document.createElement('button'); no.type = 'button'; no.className = 'studio-dismiss-btn'; no.dataset.studioAction = 'dismiss'; no.dataset.index = String(idx); no.textContent = '先不改';
            actions.append(ok, no); p.append(actions);
          } else if (m.dismissed) { const d = document.createElement('div'); d.className = 'studio-proposal-done'; d.textContent = '没有应用这次修改。'; p.append(d); }
          item.append(p);
        }
      }
      el.thread.append(item);
    });
    if (busy) { const p = document.createElement('div'); p.className = 'studio-busy'; p.setAttribute('role', 'status'); p.textContent = '正在整理…'; el.thread.append(p); }
    el.thread.scrollTop = el.thread.scrollHeight;
  }

  function markBusy(value) { busy = value; if (el.send) { el.send.disabled = value || !targetStory(); el.send.textContent = value ? '整理中…' : '发送'; } if (el.input) el.input.disabled = value || !targetStory(); }

  async function send() {
    if (busy) return; const story = targetStory();
    if (!story) { ctx.showToast('先去剧情库创建一条线路'); return; }
    const text = el.input.value.trim(); if (!text) { el.input.focus(); return; }
    if (!window.AIMEAI || !window.AIMEAI.isConfigured()) { ctx.showToast('先去设置 → AI 通道配好模型'); el.status.textContent = '还没有配置 AI 通道'; return; }
    const list = thread(); addMessage(list, { role: 'user', content: text }); setThread(list); el.input.value = ''; el.status.textContent = '';
    const requestKey = threadKey();
    markBusy(true); renderThread();
    try {
      const threadNow = thread(); const sys = systemPrompt(story, state.zone) + '\n' + contextText();
      const messages = [{ role: 'system', content: sys }];
      threadNow.slice(-14).forEach(m => messages.push({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.role === 'assistant' ? (m.content || '好的。') : (m.content || '') }));
      const raw = await window.AIMEAI.requestReply({ messages, scene: 'chat', temperature: 0.35, maxTokens: 1800 });
      if (!active || state.targetId !== story.id || threadKey() !== requestKey) return;
      const plan = parsePlan(raw, story);
      const nowList = thread();
      if (!plan) throw new Error('empty-studio-plan');
      addMessage(nowList, { role: 'assistant', content: plan.reply || '这次没有找到可以修改的地方。', changes: plan.changes || [], memories: plan.memories || [], targetStoryId: story.id, rawFallback: !!plan.rawFallback });
      setThread(nowList); renderThread();
    } catch (err) {
      console.error('AIME studio request failed', err);
      if (!active || state.targetId !== story.id || threadKey() !== requestKey) return;
      const errList = thread(); addMessage(errList, { role: 'assistant', content: '这次没有整理成功，再试一次。', error: true }); setThread(errList); renderThread();
      ctx.showToast(window.AIMEAI && window.AIMEAI.describeError ? window.AIMEAI.describeError(err) : '没有整理成功');
    } finally { markBusy(false); renderThread(); }
  }

  async function applyProposal(index) {
    const list = thread(), m = list[index], story = targetStory(); if (!m || m.applied || !story) return;
    const oldRolesRaw = localStorage.getItem('aime.characters.v1');
    const nextRoles = JSON.parse(JSON.stringify(data.roles)), nextStory = JSON.parse(JSON.stringify(story));
    nextStory.memory = nextStory.memory || {}; nextStory.memory.items = Array.isArray(nextStory.memory.items) ? nextStory.memory.items : [];
    const chats = JSON.parse(JSON.stringify(data.chats)); let chat = chats.find(c => c.id === nextStory.linkedChatId) || null; let chatChanged = false;
    let numericChanged = false;
    for (const c of m.changes || []) {
      const f = fieldInfo(c.field); if (!f) continue;
      if (f.kind === 'role') { const r = nextRoles.find(x => x.id === f.roleId); if (!r) continue; r[f.prop] = c.value; }
      else if (f.kind === 'story') { nextStory[f.prop] = c.value; numericChanged = numericChanged || f.prop === 'minChars' || f.prop === 'maxChars'; }
      else if (f.kind === 'memory') nextStory.memory[f.prop] = c.value;
      else if (f.kind === 'chat' && chat) { chat.aiSetting = c.value; chatChanged = true; }
    }
    if (numericChanged) { nextStory.minChars = Math.max(100, Math.min(3000, Number(nextStory.minChars) || 500)); nextStory.maxChars = Math.max(nextStory.minChars, Math.min(3000, Number(nextStory.maxChars) || 1200)); }
    for (const mem of m.memories || []) {
      if (!mem || !mem.text || nextStory.memory.items.some(i => i && i.text === mem.text)) continue;
      nextStory.memory.items.push({ id: newId('mem'), category: mem.category && (MEMORY_CATS.includes(mem.category) || mem.category.startsWith('custom:')) ? mem.category : 'other', text: String(mem.text).slice(0, 600), source: 'user', pinned: mem.pinned !== false, createdAt: Date.now(), updatedAt: Date.now() });
    }
    try {
      localStorage.setItem('aime.characters.v1', JSON.stringify(nextRoles));
      await putRecord('aime-story', 'stories', nextStory);
      if (chatChanged && chat) await putRecord('aime-chat', 'conversations', chat);
      data.roles = nextRoles; const si = data.stories.findIndex(s => s.id === story.id); if (si >= 0) data.stories[si] = nextStory;
      if (chatChanged && chat) { const ci = data.chats.findIndex(c => c.id === chat.id); if (ci >= 0) data.chats[ci] = chat; }
      m.applied = true; m.appliedAt = Date.now(); m.targetStoryId = story.id; setThread(list); renderThread();
      ctx.showToast('已应用修改');
    } catch (err) {
      console.error('AIME studio apply failed', err);
      try { if (oldRolesRaw == null) localStorage.removeItem('aime.characters.v1'); else localStorage.setItem('aime.characters.v1', oldRolesRaw); } catch (_) {}
      ctx.showToast('没有保存成功，再试一次');
    }
  }

  function zoneThreadClear() {
    if (!thread().length) { ctx.showToast('这个区还没有记录'); return; }
    if (!window.confirm('清空这个分区在本线路的对话记录？')) return;
    delete state.threads[threadKey()]; saveState(); renderThread(); ctx.showToast('本区记录已清空');
  }

  function initDom() {
    el = {
      target: $('#studioTarget'), targetMeta: $('#studioTargetMeta'), zones: $('#studioZones'), zoneTitle: $('#studioZoneTitle'), zoneHint: $('#studioZoneHint'),
      thread: $('#studioMessages'), form: $('#studioForm'), input: $('#studioInput'), send: $('#studioSendBtn'), status: $('#studioStatus'), clear: $('#studioClearChat'),
    };
    el.target.addEventListener('change', () => { state.targetId = el.target.value; saveState(); renderThread(); });
    el.zones.addEventListener('click', e => { const b = e.target.closest('[data-zone]'); if (!b) return; state.zone = b.dataset.zone; saveState(); renderThread(); });
    el.form.addEventListener('submit', e => { e.preventDefault(); send(); });
    el.input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } });
    el.clear.addEventListener('click', zoneThreadClear);
    el.thread.addEventListener('click', e => {
      const btn = e.target.closest('[data-studio-action]'); if (!btn) return;
      const idx = Number(btn.dataset.index); if (!Number.isInteger(idx)) return;
      if (btn.dataset.studioAction === 'apply') applyProposal(idx);
      else if (btn.dataset.studioAction === 'dismiss') { const list = thread(); if (list[idx]) { list[idx].dismissed = true; setThread(list); renderThread(); } }
    });
  }

  window.AIMEStudio = {
    create(context) {
      ctx = context; initDom(); state = readState(); data = { roles: [], stories: [], chats: [], chatMessages: [] };
      const api = { active: false, async enter() { active = true; api.active = true; el.status.textContent = '读取中…'; await loadData(); if (!active) return; renderThread(); el.status.textContent = ''; }, leave() { active = false; api.active = false; } };
      return api;
    },
  };
})();
