/*
 * AIME · 自带 API 通道
 * The key and endpoint live only in this browser. Requests go straight from
 * this page to the tester's OpenAI-compatible /chat/completions endpoint.
 */
(() => {
  'use strict';

  const KEY = 'aime.ai.v1';

  function normalize(raw) {
    const c = raw && typeof raw === 'object' ? raw : {};
    return {
      endpoint: typeof c.endpoint === 'string' ? c.endpoint.trim() : '',
      apiKey: typeof c.apiKey === 'string' ? c.apiKey.trim() : '',
      model: typeof c.model === 'string' ? c.model.trim() : '',
    };
  }

  function getConfig() {
    try { return normalize(JSON.parse(localStorage.getItem(KEY) || 'null')); }
    catch (_) { return normalize(null); }
  }

  function saveConfig(config) {
    const clean = normalize(config);
    localStorage.setItem(KEY, JSON.stringify(clean));
    return clean;
  }

  function isConfigured(config) {
    const c = normalize(config === undefined ? getConfig() : config);
    return !!(c.endpoint && c.model);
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

  async function requestReply({ messages, config, temperature = 0.88, maxTokens = 900 } = {}) {
    const cfg = normalize(config || getConfig());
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
      throw makeError('network', '连不上这个 API。地址可能不对，或者该服务不允许浏览器直接调用（CORS）。');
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
    return content.trim();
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

  window.AIMEAI = { getConfig, saveConfig, isConfigured, requestReply, describeError, testConnection };
})();
