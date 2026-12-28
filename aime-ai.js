/*
 * AIME · 自带 API 通道
 * The key and endpoint live only in this browser. Requests go straight from
 * this page to the tester's OpenAI-compatible /chat/completions endpoint.
 */
(() => {
  'use strict';

  const KEY = 'aime.ai.v1';
  const PROFILES_KEY = 'aime.ai.profiles.v1';
  const USAGE_KEY = 'aime.ai.usage.v1';
  const ASSIGN_KEY = 'aime.ai.assign.v1';
  const PROVIDERS = {
    custom: { name: '自定义', endpoint: '', models: [] },
    deepseek: { name: 'DeepSeek', endpoint: 'https://api.deepseek.com/chat/completions', models: ['deepseek-flash', 'deepseek-v4-pro'] },
    openrouter: { name: 'OpenRouter', endpoint: 'https://openrouter.ai/api/v1/chat/completions', models: [] },
    moonshot: { name: 'Moonshot Kimi', endpoint: 'https://api.moonshot.cn/v1/chat/completions', models: [] },
    qwen: { name: '通义千问', endpoint: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions', models: [] },
    siliconflow: { name: '硅基流动', endpoint: 'https://api.siliconflow.cn/v1/chat/completions', models: [] },
  };

  function normalize(raw) {
    const c = raw && typeof raw === 'object' ? raw : {};
    return {
      endpoint: typeof c.endpoint === 'string' ? c.endpoint.trim() : '',
      apiKey: typeof c.apiKey === 'string' ? c.apiKey.trim() : '',
      model: typeof c.model === 'string' ? c.model.trim() : '',
    };
  }

  function getConfig() {
    try { const store = readProfileStore(); const profile = store.profiles.find(p => p.id === store.defaultId) || store.profiles[0]; if (profile) return normalize(profile); } catch (_) {}
    try { return normalize(JSON.parse(localStorage.getItem(KEY) || 'null')); }
    catch (_) { return normalize(null); }
  }

  function saveConfig(config) {
    const clean = normalize(config);
    localStorage.setItem(KEY, JSON.stringify(clean));
    try {
      const store = readProfileStore();
      let profile = store.profiles.find(p => p.id === store.defaultId);
      if (!profile) { profile = { id: 'ai_default', name: '默认 AI', ...clean }; store.profiles.push(profile); store.defaultId = profile.id; }
      else Object.assign(profile, clean);
      writeProfileStore(store);
    } catch (_) {}
    return clean;
  }

  function normalizeProfile(raw, index = 0) {
    const c = normalize(raw);
    const p = raw && typeof raw === 'object' ? raw : {};
    return { ...c, id: typeof p.id === 'string' && p.id ? p.id : 'ai_' + Date.now().toString(36) + '_' + index, name: typeof p.name === 'string' && p.name.trim() ? p.name.trim().slice(0, 30) : ('AI 配置 ' + (index + 1)), priceIn: Math.max(0, Number(p.priceIn) || 0), priceOut: Math.max(0, Number(p.priceOut) || 0) };
  }
  function readProfileStore() {
    let store = null;
    try { store = JSON.parse(localStorage.getItem(PROFILES_KEY) || 'null'); } catch (_) {}
    if (!store || !Array.isArray(store.profiles)) {
      const legacy = normalize(JSON.parse(localStorage.getItem(KEY) || 'null'));
      store = { profiles: [], defaultId: '' };
      if (legacy.endpoint || legacy.model) { const p = normalizeProfile({ ...legacy, id: 'ai_default', name: '默认 AI' }); store.profiles.push(p); store.defaultId = p.id; }
      store = { profiles: store.profiles.map(normalizeProfile), defaultId: store.defaultId };
      writeProfileStore(store);
    } else {
      store = { profiles: store.profiles.map(normalizeProfile).filter(p => p.id), defaultId: typeof store.defaultId === 'string' ? store.defaultId : '' };
      if (!store.profiles.length || !store.profiles.some(p => p.id === store.defaultId)) store.defaultId = store.profiles[0] ? store.profiles[0].id : '';
    }
    return store;
  }
  function writeProfileStore(store) { localStorage.setItem(PROFILES_KEY, JSON.stringify(store)); }

  function isConfigured(config) {
    const c = normalize(config === undefined ? getConfig() : config);
    return !!(c.endpoint && c.model);
  }
  function listProfiles() { return readProfileStore().profiles.map(p => ({ ...p })); }
  function getDefaultProfileId() { return readProfileStore().defaultId; }
  function getProfile(id) { const p = readProfileStore().profiles.find(x => x.id === id); return p ? { ...p } : null; }
  function saveProfile(input) {
    const store = readProfileStore(); const idx = store.profiles.findIndex(p => p.id === input.id);
    const p = normalizeProfile(input, store.profiles.length);
    if (!p.name || !p.endpoint || !p.model) throw new Error('profile-incomplete');
    if (idx >= 0) store.profiles[idx] = p; else store.profiles.push(p);
    if (!store.defaultId || store.profiles.length === 1) store.defaultId = p.id;
    writeProfileStore(store); const current = store.profiles.find(x => x.id === store.defaultId);
    if (current) localStorage.setItem(KEY, JSON.stringify(normalize(current)));
    return p;
  }
  function deleteProfile(id) { const store = readProfileStore(); if (store.profiles.length <= 1) throw new Error('last-profile'); store.profiles = store.profiles.filter(p => p.id !== id); if (store.defaultId === id) store.defaultId = store.profiles[0].id; writeProfileStore(store); const cur = store.profiles.find(x => x.id === store.defaultId); if (cur) localStorage.setItem(KEY, JSON.stringify(normalize(cur))); }
  function setDefaultProfile(id) { const store = readProfileStore(); if (!store.profiles.some(p => p.id === id)) throw new Error('profile-missing'); store.defaultId = id; writeProfileStore(store); const cur = store.profiles.find(p => p.id === id); localStorage.setItem(KEY, JSON.stringify(normalize(cur))); }
  const ASSIGN_PURPOSES = ['chat', 'story', 'memory', 'studio', 'letter', 'mood', 'moments', 'journal'];
  function getAssignments() { try { const raw = JSON.parse(localStorage.getItem(ASSIGN_KEY) || '{}'); const out = {}; ASSIGN_PURPOSES.forEach(k => out[k] = raw && raw[k] || ''); return out; } catch (_) { const out = {}; ASSIGN_PURPOSES.forEach(k => out[k] = ''); return out; } }
  function setAssignment(purpose, profileId) { if (!ASSIGN_PURPOSES.includes(purpose)) return; const a = getAssignments(); a[purpose] = profileId && getProfile(profileId) ? profileId : ''; try { localStorage.setItem(ASSIGN_KEY, JSON.stringify(a)); } catch (_) {} }
  function getAssignedProfileId(purpose) { const a = getAssignments(); return a[purpose] && getProfile(a[purpose]) ? a[purpose] : ''; }
  function readUsage() { try { const raw = JSON.parse(localStorage.getItem(USAGE_KEY) || '[]'); return Array.isArray(raw) ? raw : []; } catch (_) { return []; } }
  function recordUsage(entry) {
    try {
      const list = readUsage(); const profile = entry.profileId ? getProfile(entry.profileId) : null;
      const inputTokens = Math.max(0, Math.round(Number(entry.inputTokens) || 0)), outputTokens = Math.max(0, Math.round(Number(entry.outputTokens) || 0)), cacheTokens = Math.max(0, Math.round(Number(entry.cacheTokens) || 0));
      list.push({ id: 'use_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), ts: Date.now(), scene: entry.scene || 'other', profileId: entry.profileId || '', profileName: entry.profileName || (profile ? profile.name : ''), model: entry.model || (profile ? profile.model : ''), inputTokens, outputTokens, cacheTokens, ok: entry.ok !== false, error: entry.error || '' });
      while (list.length > 1000) list.shift();
      localStorage.setItem(USAGE_KEY, JSON.stringify(list));
    } catch (_) {}
  }
  function getUsage() { return readUsage(); }
  function clearUsage() { try { localStorage.removeItem(USAGE_KEY); } catch (_) {} }
  function usageSummary() {
    const list = readUsage(); const profiles = new Map(listProfiles().map(p => [p.id, p]));
    let calls = 0, ok = 0, input = 0, output = 0, cached = 0, cost = 0;
    list.forEach(e => {
      calls++; if (e.ok !== false) ok++; input += Number(e.inputTokens) || 0; output += Number(e.outputTokens) || 0; cached += Number(e.cacheTokens) || 0;
      const p = profiles.get(e.profileId); if (p) cost += ((Number(e.inputTokens) || 0) - (Number(e.cacheTokens) || 0)) / 1e6 * (Number(p.priceIn) || 0) + (Number(e.outputTokens) || 0) / 1e6 * (Number(p.priceOut) || 0);
    });
    return { calls, ok, input, output, cached, cost };
  }

  function makeError(code, userMessage) {
    const err = new Error(code);
    err.code = code;
    err.userMessage = userMessage;
    return err;
  }

  function describeError(err) {
    if (err && err.userMessage) return err.userMessage;
    return 'API 没有成功回复，检查地址、Key、模型名，或换一个支持浏览器直连的服务。';
  }

  async function requestReply({ messages, config, profileId, scene = 'other', temperature = 0.88, maxTokens = 900 } = {}) {
    const assigned = ['chat', 'story', 'memory', 'studio'].includes(scene) ? getAssignedProfileId(scene) : '';
    const profile = profileId ? getProfile(profileId) : (assigned ? getProfile(assigned) : null);
    const cfg = normalize(config || profile || getConfig());
    if (!cfg.endpoint) throw makeError('missing-endpoint', '还没有填写 API 地址（设置 → AI 通道）。');
    if (!cfg.model) throw makeError('missing-model', '还没有填写模型名（设置 → AI 通道）。');
    if (!/^https?:\/\//i.test(cfg.endpoint)) throw makeError('bad-endpoint', 'API 地址需要以 http:// 或 https:// 开头。');
    if (!Array.isArray(messages) || !messages.length) throw makeError('empty-request', '没有可以发给 AI 的内容。');

    const headers = { 'Content-Type': 'application/json' };
    if (cfg.apiKey) headers.Authorization = 'Bearer ' + cfg.apiKey;
    const body = { model: cfg.model, messages, stream: false };
    if (typeof temperature === 'number') body.temperature = temperature;
    if (Number.isFinite(maxTokens) && maxTokens > 0) body.max_tokens = Math.trunc(maxTokens);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 90000);
    let resp, text;
    try {
      resp = await fetch(cfg.endpoint, { method: 'POST', headers, body: JSON.stringify(body), signal: controller.signal });
      text = await resp.text();
    } catch (err) {
      if (err && err.name === 'AbortError') throw makeError('timeout', 'AI 等太久没有回话，稍后再试一次。');
      throw makeError('network', '连不上这个 API。地址可能不对，或者该服务不允许浏览器直接调用（CORS）。第三方中转站可以改用 Cloudflare Worker 中转地址（设置 → AI 通道里有说明）。');
    } finally {
      clearTimeout(timer);
    }

    let data = null;
    try { data = JSON.parse(text); } catch (_) {}
    if (!resp.ok) {
      const detail = data && data.error && typeof data.error.message === 'string'
        ? data.error.message
        : (data && typeof data.message === 'string' ? data.message : '');
      let hint = 'API 返回了 ' + resp.status + '。';
      if (resp.status === 401 || resp.status === 403) hint = 'API Key 不对，或者这个 Key 没有权限。';
      else if (resp.status === 404) hint = 'API 地址不对，检查是不是完整的 /chat/completions 地址。';
      else if (resp.status === 429) hint = 'API 额度用完或请求太快，稍后再试。';
      else if (resp.status >= 500) hint = 'API 服务暂时出错，稍后再试。';
      throw makeError('http-' + resp.status, hint + (detail ? ' ' + detail.slice(0, 120) : ''));
    }

    const choice = data && Array.isArray(data.choices) ? data.choices[0] : null;
    let content = choice && choice.message ? choice.message.content : (choice ? choice.text : '');
    if (Array.isArray(content)) content = content.map(part => (typeof part === 'string' ? part : (part && part.text) || '')).join('');
    if (typeof content !== 'string' || !content.trim()) throw makeError('empty-reply', 'AI 返回了空内容，换个模型或稍后再试。');
    const usage = data && data.usage ? data.usage : {};
    recordUsage({ scene, profileId: profile ? profile.id : '', profileName: profile ? profile.name : '', model: cfg.model, inputTokens: usage.prompt_tokens || usage.input_tokens || 0, outputTokens: usage.completion_tokens || usage.output_tokens || 0, cacheTokens: usage.prompt_cache_hit_tokens || (usage.prompt_tokens_details && usage.prompt_tokens_details.cached_tokens) || 0, ok: true });
    return content.trim();
  }

  function replyTextFromChoice(choice) {
    let content = choice && choice.message ? choice.message.content : (choice ? choice.text : '');
    if (Array.isArray(content)) content = content.map(part => (typeof part === 'string' ? part : (part && part.text) || '')).join('');
    return typeof content === 'string' ? content : '';
  }

  /*
   * SSE streaming for single chats. If the provider does not support stream,
   * or the stream fails before producing any text, fall back to the ordinary
   * request. A stream that already produced text is never retried silently,
   * otherwise the user would see the same reply twice.
   */
  async function requestReplyStream({ messages, config, profileId, scene = 'other', temperature = 0.88, maxTokens = 900, onText = null } = {}) {
    const assigned = ['chat', 'story', 'memory', 'studio'].includes(scene) ? getAssignedProfileId(scene) : '';
    const profile = profileId ? getProfile(profileId) : (assigned ? getProfile(assigned) : null);
    const cfg = normalize(config || profile || getConfig());
    if (!cfg.endpoint) throw makeError('missing-endpoint', '还没有填写 API 地址（设置 → AI 通道）。');
    if (!cfg.model) throw makeError('missing-model', '还没有填写模型名（设置 → AI 通道）。');
    if (!/^https?:\/\//i.test(cfg.endpoint)) throw makeError('bad-endpoint', 'API 地址需要以 http:// 或 https:// 开头。');
    if (!Array.isArray(messages) || !messages.length) throw makeError('empty-request', '没有可以发给 AI 的内容。');

    const headers = { 'Content-Type': 'application/json' };
    if (cfg.apiKey) headers.Authorization = 'Bearer ' + cfg.apiKey;
    const body = { model: cfg.model, messages, stream: true };
    if (typeof temperature === 'number') body.temperature = temperature;
    if (Number.isFinite(maxTokens) && maxTokens > 0) body.max_tokens = Math.trunc(maxTokens);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 90000);
    let sawText = false, content = '', usage = {};
    try {
      const resp = await fetch(cfg.endpoint, { method: 'POST', headers, body: JSON.stringify(body), signal: controller.signal });
      if (!resp.ok) {
        const text = await resp.text(); let data = null; try { data = JSON.parse(text); } catch (_) {}
        const detail = data && data.error && typeof data.error.message === 'string' ? data.error.message : (data && typeof data.message === 'string' ? data.message : '');
        let hint = 'API 返回了 ' + resp.status + '。';
        if (resp.status === 401 || resp.status === 403) hint = 'API Key 不对，或者这个 Key 没有权限。';
        else if (resp.status === 404) hint = 'API 地址不对，检查是不是完整的 /chat/completions 地址。';
        else if (resp.status === 429) hint = 'API 额度用完或请求太快，稍后再试。';
        else if (resp.status >= 500) hint = 'API 服务暂时出错，稍后再试。';
        throw makeError('http-' + resp.status, hint + (detail ? ' ' + detail.slice(0, 120) : ''));
      }

      const contentType = String(resp.headers.get('content-type') || '').toLowerCase();
      if (!contentType.includes('text/event-stream')) {
        // Some relays ignore stream:true and return a normal JSON response.
        const text = await resp.text(); let data = null; try { data = JSON.parse(text); } catch (_) {}
        if (!data) throw makeError('stream-unsupported', '这个接口没有返回流式内容，改用普通请求。');
        const full = replyTextFromChoice(data && Array.isArray(data.choices) ? data.choices[0] : null);
        if (!full.trim()) throw makeError('empty-reply', 'AI 返回了空内容，换个模型或稍后再试。');
        content = full; usage = data.usage || {}; sawText = true;
        if (onText) await onText(content, content);
      } else {
        if (!resp.body) throw makeError('stream-unsupported', '这个接口没有可读取的流式内容，改用普通请求。');
        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        const handleBlock = async block => {
          const dataLines = block.split(/\r?\n/).filter(line => line.startsWith('data:')).map(line => line.slice(5).trimStart());
          if (!dataLines.length) return;
          const payload = dataLines.join('\n').trim();
          if (!payload || payload === '[DONE]') return;
          let obj = null;
          try { obj = JSON.parse(payload); } catch (_) { return; }
          if (obj && obj.error) {
            const msg = typeof obj.error === 'string' ? obj.error : String(obj.error.message || 'API stream error');
            throw makeError('stream-upstream', 'AI 流式回复出错：' + msg.slice(0, 120));
          }
          const choice = obj && Array.isArray(obj.choices) ? obj.choices[0] : null;
          const delta = choice && choice.delta;
          let piece = '';
          if (delta) {
            if (typeof delta.content === 'string') piece = delta.content;
            else if (Array.isArray(delta.content)) piece = delta.content.map(part => typeof part === 'string' ? part : (part && part.text) || '').join('');
          } else if (choice && choice.message) piece = replyTextFromChoice(choice);
          if (piece) {
            content += piece; sawText = true;
            if (onText) await onText(content, piece);
          }
          if (obj && obj.usage) usage = obj.usage;
        };
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let match;
          while ((match = /\r?\n\r?\n/.exec(buffer))) {
            const block = buffer.slice(0, match.index);
            buffer = buffer.slice(match.index + match[0].length);
            await handleBlock(block);
          }
        }
        buffer += decoder.decode();
        if (buffer.trim()) await handleBlock(buffer);
      }
      if (!sawText || !content.trim()) throw makeError('empty-reply', 'AI 返回了空内容，换个模型或稍后再试。');
      recordUsage({ scene, profileId: profile ? profile.id : '', profileName: profile ? profile.name : '', model: cfg.model, inputTokens: usage.prompt_tokens || usage.input_tokens || 0, outputTokens: usage.completion_tokens || usage.output_tokens || 0, cacheTokens: usage.prompt_cache_hit_tokens || (usage.prompt_tokens_details && usage.prompt_tokens_details.cached_tokens) || 0, ok: true });
      return content.trim();
    } catch (err) {
      if (err && err.name === 'AbortError') throw makeError('timeout', 'AI 等太久没有回话，稍后再试一次。');
      if (!sawText && !(err && /^http-(401|402|403|429)$/.test(String(err.code || '')))) {
        return await requestReply({ messages, config: cfg, profileId: profile ? profile.id : undefined, scene, temperature, maxTokens });
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  async function testConnection(config) {
    return await requestReply({
      config,
      messages: [
        { role: 'system', content: '这是一次 API 连通性测试。只回复 OK，不要解释。' },
        { role: 'user', content: 'ping' },
      ],
      temperature: 0,
      maxTokens: 64,
    });
  }

  function modelsUrl(endpoint) {
    try {
      const url = new URL(String(endpoint || '').trim());
      let p = url.pathname.replace(/\/+$/, '');
      if (/\/chat\/completions$/i.test(p)) p = p.replace(/\/chat\/completions$/i, '/models');
      else if (/\/completions$/i.test(p)) p = p.replace(/\/completions$/i, '/models');
      else p += '/models';
      url.pathname = p; url.search = ''; url.hash = '';
      return url.toString();
    } catch (_) { return ''; }
  }

  async function listModels(config) {
    const cfg = normalize(config || getConfig());
    if (!cfg.endpoint) throw makeError('missing-endpoint', '先填 API 地址。');
    const url = modelsUrl(cfg.endpoint);
    if (!url) throw makeError('bad-endpoint', 'API 地址需要以 http:// 或 https:// 开头。');
    const headers = { Accept: 'application/json' };
    if (cfg.apiKey) headers.Authorization = 'Bearer ' + cfg.apiKey;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    let resp, text;
    try {
      resp = await fetch(url, { method: 'GET', headers, signal: controller.signal });
      text = await resp.text();
    } catch (err) {
      if (err && err.name === 'AbortError') throw makeError('models-timeout', '读取模型列表等太久了，稍后再试，或直接手填模型名。');
      throw makeError('models-network', '读不到模型列表。可能是这个服务不允许浏览器直连，或者地址不对；也可以直接手填模型名。');
    } finally { clearTimeout(timer); }
    let data = null;
    try { data = JSON.parse(text); } catch (_) {}
    if (!resp.ok) {
      if (resp.status === 401 || resp.status === 403) throw makeError('models-auth', '读取模型列表需要有效的 API Key，先把 Key 填上再试。');
      if (resp.status === 404) throw makeError('models-404', '这个地址没有模型列表接口，直接手填模型名吧。');
      throw makeError('models-http', '模型列表返回 ' + resp.status + '，可以直接手填模型名。');
    }
    const items = Array.isArray(data) ? data : (Array.isArray(data && data.data) ? data.data : (Array.isArray(data && data.models) ? data.models : []));
    const ids = items.map(item => typeof item === 'string' ? item : (item && (item.id || item.name || item.model))).filter(x => typeof x === 'string' && x.trim());
    const unique = [...new Set(ids.map(x => x.trim()))].sort((a, b) => a.localeCompare(b)).slice(0, 500);
    if (!unique.length) throw makeError('models-empty', '这个接口没有返回可选模型，直接手填模型名吧。');
    return unique;
  }

  window.AIMEAI = { PROVIDERS, getConfig, saveConfig, isConfigured, requestReply, requestReplyStream, describeError, testConnection, listModels, modelsUrl, listProfiles, getProfile, saveProfile, deleteProfile, setDefaultProfile, getDefaultProfileId, getAssignments, setAssignment, getAssignedProfileId, getUsage, clearUsage, usageSummary };
})();
