/*
 * AIME · Cloudflare Worker 中转
 *
 * 用途：给不允许浏览器直连（CORS）的第三方 OpenAI 兼容中转站做转发。
 * - 只允许的白名单域名
 * - 只转发请求，不保存 Key、不保存聊天内容、不写日志
 * - 每个用户使用自己的 API Key
 *
 * URL 格式：
 *   https://<你的-worker>.workers.dev/<上游域名>/v1/chat/completions
 * 例如：
 *   https://aime-relay.example.workers.dev/api.aisj.ai/v1/chat/completions
 *
 * 要加其他中转站：在 Cloudflare 的 Worker 环境变量里设置
 * ALLOWED_HOSTS = api.aisj.ai,api.another-relay.example
 * 也可以直接修改下面的 DEFAULT_ALLOWED_HOSTS 后重新部署。
 */

const VERSION = '1.0.0';
const DEFAULT_ALLOWED_HOSTS = ['api.aisj.ai'];
const DEFAULT_ALLOWED_ORIGINS = ['https://zayniy.github.io'];
const LOCAL_ORIGIN = /^http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?$/;
const ALLOWED_METHODS = 'GET, POST, OPTIONS';
const ALLOWED_HEADERS = 'authorization, content-type, accept, x-api-key, x-goog-api-key, http-referer, x-title';
const FORWARD_HEADERS = ['authorization', 'content-type', 'accept', 'x-api-key', 'x-goog-api-key', 'http-referer', 'x-title'];

function parseList(value) {
  return String(value || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
}

function allowedHosts(env) {
  return new Set([...DEFAULT_ALLOWED_HOSTS, ...parseList(env && env.ALLOWED_HOSTS)]);
}

function originAllowed(origin, env) {
  if (!origin) return true;
  if (DEFAULT_ALLOWED_ORIGINS.includes(origin) || LOCAL_ORIGIN.test(origin)) return true;
  return parseList(env && env.ALLOWED_ORIGINS).includes(origin.toLowerCase());
}

function corsHeaders(origin) {
  const h = new Headers();
  h.set('Access-Control-Allow-Origin', origin || '*');
  h.set('Access-Control-Allow-Methods', ALLOWED_METHODS);
  h.set('Access-Control-Allow-Headers', ALLOWED_HEADERS);
  h.set('Access-Control-Max-Age', '86400');
  h.set('Vary', 'Origin');
  return h;
}

function json(data, status, origin) {
  const h = corsHeaders(origin);
  h.set('Content-Type', 'application/json; charset=utf-8');
  h.set('Cache-Control', 'no-store');
  return new Response(JSON.stringify(data), { status, headers: h });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '';

    if (!originAllowed(origin, env)) {
      return json({ error: { message: '这个来源没有被 AIME 中转允许。', code: 'ORIGIN_NOT_ALLOWED' } }, 403, '');
    }

    if (url.pathname === '/health' && request.method === 'GET') {
      return json({ ok: true, service: 'aime-relay', version: VERSION, hosts: [...allowedHosts(env)] }, 200, origin);
    }

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    if (request.method !== 'GET' && request.method !== 'POST') {
      return json({ error: { message: 'AIME 中转只接受 GET 和 POST。', code: 'METHOD_NOT_ALLOWED' } }, 405, origin);
    }

    // 路径第一段是上游域名。只认白名单，不能拿这个 Worker 当任意代理用。
    const raw = url.pathname.replace(/^\/+/, '');
    const slash = raw.indexOf('/');
    const rawHost = slash >= 0 ? raw.slice(0, slash) : raw;
    let host;
    try { host = decodeURIComponent(rawHost).toLowerCase(); } catch (_) { host = ''; }
    if (!host || !allowedHosts(env).has(host)) {
      return json({ error: { message: '这个上游域名不在 AIME 中转的白名单里。', code: 'HOST_NOT_ALLOWED', hosts: [...allowedHosts(env)] } }, 403, origin);
    }

    const upstreamPath = slash >= 0 ? raw.slice(slash) : '/';
    const target = new URL('https://' + host + upstreamPath + url.search);
    if (target.protocol !== 'https:' || target.hostname.toLowerCase() !== host) {
      return json({ error: { message: '上游地址不合法。', code: 'BAD_UPSTREAM' } }, 400, origin);
    }

    const headers = new Headers();
    for (const name of FORWARD_HEADERS) {
      const value = request.headers.get(name);
      if (value) headers.set(name, value);
    }
    headers.set('User-Agent', 'AIME-Relay/' + VERSION);

    const init = { method: request.method, headers, redirect: 'follow' };
    if (request.method === 'POST') init.body = request.body;

    let upstream;
    try {
      upstream = await fetch(target.toString(), init);
    } catch (err) {
      return json({ error: { message: 'AIME 中转连不到上游服务。', code: 'UPSTREAM_UNREACHABLE', detail: String((err && err.message) || '').slice(0, 200) } }, 502, origin);
    }

    const out = new Headers();
    for (const name of ['content-type', 'retry-after', 'x-request-id']) {
      const value = upstream.headers.get(name);
      if (value) out.set(name, value);
    }
    const cors = corsHeaders(origin);
    for (const [name, value] of cors) out.set(name, value);
    out.set('Cache-Control', 'no-store');

    return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: out });
  },
};
