/* AIME · 元旦限定：跨年小票 + 一朵可点的烟花（本地、无 AI 调用） */
(() => {
  'use strict';
  const now = new Date();
  const month = now.getMonth(), day = now.getDate();
  let lastYear = 0, newYear = 0, phase = '';
  if (month === 11 && day === 31) { lastYear = now.getFullYear(); newYear = lastYear + 1; phase = 'eve'; }
  else if (month === 0 && day === 1) { lastYear = now.getFullYear() - 1; newYear = now.getFullYear(); phase = 'day'; }
  if (!lastYear) return;
  if (document.documentElement.classList.contains('invite-locked')) return;
  const home = document.getElementById('view-home'); if (!home) return;
  const reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const entry = document.createElement('button');
  entry.type = 'button'; entry.id = 'newyearEntry'; entry.className = 'newyear-entry';
  entry.setAttribute('aria-label', '打开跨年小票'); entry.innerHTML = '<span class="newyear-entry-star" aria-hidden="true">✦</span><span>' + newYear + ' · 跨年小票</span>';
  home.appendChild(entry);

  const mask = document.createElement('div');
  mask.className = 'newyear-mask'; mask.id = 'newyearMask'; mask.hidden = true;
  mask.setAttribute('aria-hidden', 'true'); mask.setAttribute('role', 'dialog'); mask.setAttribute('aria-modal', 'true'); mask.setAttribute('aria-labelledby', 'newyearTitle');
  mask.innerHTML = [
    '<canvas class="newyear-canvas" id="newyearCanvas" aria-hidden="true"></canvas>',
    '<article class="newyear-dialog">',
    '<button class="newyear-close" id="newyearClose" type="button" aria-label="收起跨年小票">×</button>',
    '<div class="newyear-kicker"><span>AIME · ' + lastYear + ' 年度小票</span><span class="newyear-no">NO. ' + newYear + '</span></div>',
    '<div class="newyear-year"><span>' + lastYear + '</span><i aria-hidden="true">→</i><span>' + newYear + '</span></div>',
    '<h2 class="newyear-title" id="newyearTitle">' + (phase === 'eve' ? '今晚，谢谢你在这里。' : newYear + '，新年快乐。') + '</h2>',
    '<p class="newyear-lead" id="newyearLead">' + (phase === 'eve' ? '这一年要合上了。你在这里留下了这些。' : '去年写下的字，都还在这里。') + '</p>',
    '<div class="newyear-rule" aria-hidden="true"></div>',
    '<div class="newyear-rows" id="newyearRows"><p class="newyear-loading">正在翻这一年的小票…</p></div>',
    '<div class="newyear-rule" aria-hidden="true"></div>',
    '<p class="newyear-ending">所有爱，都值得被记录。</p>',
    '<p class="newyear-small">谢谢你，把这一年留在这里。</p>',
    '<div class="newyear-actions"><button class="newyear-fire-btn" id="newyearFireBtn" type="button">放一朵烟花</button><button class="newyear-secondary" id="newyearCloseBtn" type="button">收好小票</button></div>',
    '</article>'
  ].join('');
  document.body.appendChild(mask);

  const canvas = document.getElementById('newyearCanvas');
  const ctx = canvas ? canvas.getContext('2d') : null;
  const rowsEl = document.getElementById('newyearRows');
  const fireBtn = document.getElementById('newyearFireBtn');
  let particles = [], raf = 0, lastTick = 0, opened = false, rowsCache = null, autoTimers = [];
  let lastScroll = '';

  function readJson(key, fallback) { try { const v = JSON.parse(localStorage.getItem(key) || 'null'); return v == null ? fallback : v; } catch (_) { return fallback; } }
  function inYear(value, year) { const d = new Date(Number(value)); return Number.isFinite(d.getTime()) && d.getFullYear() === year; }
  function readStore(name, storeName) {
    return new Promise(resolve => {
      let finished = false; const finish = v => { if (!finished) { finished = true; resolve(v); } };
      if (!('indexedDB' in window)) { finish([]); return; }
      let req; try { req = indexedDB.open(name); } catch (_) { finish([]); return; }
      req.onupgradeneeded = () => { try { req.transaction.abort(); } catch (_) { finish([]); } };
      req.onabort = () => finish([]); req.onerror = () => finish([]); req.onblocked = () => finish([]);
      req.onsuccess = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(storeName)) { db.close(); finish([]); return; }
        try {
          const tx = db.transaction(storeName, 'readonly'), q = tx.objectStore(storeName).getAll();
          q.onsuccess = () => { const value = q.result || []; db.close(); finish(value); };
          q.onerror = () => { db.close(); finish([]); };
          tx.onerror = () => { db.close(); finish([]); };
        } catch (_) { db.close(); finish([]); }
      };
    });
  }
  async function collectRows(year) {
    const rows = [];
    const add = (label, count, unit) => { if (count > 0) rows.push({ label, value: count, text: count + ' ' + unit }); };
    const letters = readJson('aime.letters.v1', []);
    add('写下的信', Array.isArray(letters) ? letters.filter(x => x && inYear(x.createdAt, year)).length : 0, '封');
    let mood = readJson('aime.mood.v2', null); if (!mood || typeof mood !== 'object') mood = readJson('aime.mood.v1', {});
    add('记下的心情', Object.keys(mood || {}).filter(k => k.startsWith(year + '-')).length, '天');
    const moments = readJson('aime.moments.v1', {});
    add('发的朋友圈', Array.isArray(moments && moments.posts) ? moments.posts.filter(p => p && inYear(p.createdAt, year)).length : 0, '条');
    const [chats, stories, universe] = await Promise.all([
      readStore('aime-chat', 'messages'), readStore('aime-story', 'stories'), readStore('aime-universe', 'state')
    ]);
    const chatSaid = chats.filter(m => m && (m.sender === 'me' || m.sender === 'user') && inYear(m.createdAt, year)).length;
    const storySaid = stories.reduce((n, s) => n + (Array.isArray(s && s.messages) ? s.messages.filter(m => m && m.role === 'user' && inYear(m.createdAt, year)).length : 0), 0);
    add('说过的话', chatSaid + storySaid, '句');
    add('留下的故事', stories.filter(s => s && inYear(s.createdAt || s.updatedAt, year)).length, '段');
    const main = universe.find(x => x && x.id === 'main');
    add('手账', Array.isArray(main && main.journalPages) ? main.journalPages.length : 0, '页');
    return rows;
  }
  async function fillRows() {
    if (!rowsEl) return;
    if (!rowsCache) rowsCache = await collectRows(lastYear);
    rowsEl.textContent = '';
    if (!rowsCache.length) {
      const p = document.createElement('p'); p.className = 'newyear-empty';
      p.textContent = '这一年，你还没有在这里留下太多字。\n没关系，新的一年，从第一句话开始。'; rowsEl.appendChild(p); return;
    }
    rowsCache.forEach(item => {
      const row = document.createElement('div'); row.className = 'newyear-row';
      const label = document.createElement('span'); label.className = 'newyear-row-label'; label.textContent = item.label;
      const val = document.createElement('strong'); val.className = 'newyear-row-value'; val.textContent = item.text;
      row.append(label, val); rowsEl.appendChild(row);
    });
  }

  function sizeCanvas() {
    if (!canvas || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), w = window.innerWidth, h = window.innerHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px'; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function burst(x, y, hue) {
    if (!ctx || reduceMotion) return;
    for (let i = 0; i < 58; i++) {
      const a = (Math.PI * 2 * i) / 58 + (Math.random() - .5) * .22, speed = 1.2 + Math.random() * 3.8;
      particles.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, life: 1, decay: .012 + Math.random() * .008, hue: hue + (Math.random() - .5) * 38, size: 1.1 + Math.random() * 1.6 });
    }
    if (!raf) { lastTick = 0; raf = requestAnimationFrame(tick); }
  }
  function tick(t) {
    if (!ctx || !opened) { raf = 0; return; }
    if (!lastTick) lastTick = t;
    const dt = Math.min(32, t - lastTick) / 16.67; lastTick = t;
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight); ctx.globalCompositeOperation = 'lighter';
    particles.forEach(p => {
      p.vx *= .987; p.vy = p.vy * .987 + .035 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= p.decay * dt;
      if (p.life > 0) { ctx.beginPath(); ctx.fillStyle = 'hsla(' + p.hue + ',88%,68%,' + Math.max(0, p.life) + ')'; ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill(); }
    });
    ctx.globalCompositeOperation = 'source-over';
    particles = particles.filter(p => p.life > 0);
    if (particles.length) raf = requestAnimationFrame(tick); else { raf = 0; ctx.clearRect(0, 0, window.innerWidth, window.innerHeight); }
  }
  function stopFireworks() { if (raf) cancelAnimationFrame(raf); raf = 0; particles = []; autoTimers.forEach(clearTimeout); autoTimers = []; if (ctx) ctx.clearRect(0, 0, window.innerWidth, window.innerHeight); }
  function fireRandom() { if (reduceMotion) { if (fireBtn) fireBtn.textContent = '新年快乐'; return; } burst(window.innerWidth * (.28 + Math.random() * .44), window.innerHeight * (.2 + Math.random() * .25), 25 + Math.random() * 250); if (fireBtn) fireBtn.textContent = '再放一朵'; }
  function open() {
    if (opened) return;
    opened = true; lastScroll = document.body.style.overflow; document.body.style.overflow = 'hidden';
    mask.hidden = false; mask.setAttribute('aria-hidden', 'false'); sizeCanvas();
    fillRows();
    if (!reduceMotion) {
      autoTimers.push(setTimeout(() => burst(window.innerWidth * .26, window.innerHeight * .27, 43), 300));
      autoTimers.push(setTimeout(() => burst(window.innerWidth * .77, window.innerHeight * .23, 194), 680));
    }
    setTimeout(() => { const close = document.getElementById('newyearClose'); if (close) close.focus({ preventScroll: true }); }, 30);
  }
  function close() {
    if (!opened) return;
    opened = false; stopFireworks(); mask.hidden = true; mask.setAttribute('aria-hidden', 'true'); document.body.style.overflow = lastScroll; entry.focus({ preventScroll: true });
  }
  entry.addEventListener('click', open);
  document.getElementById('newyearClose').addEventListener('click', close);
  document.getElementById('newyearCloseBtn').addEventListener('click', close);
  mask.addEventListener('click', e => { if (e.target === mask || e.target === canvas) close(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && opened) close(); });
  window.addEventListener('resize', () => { if (opened) { sizeCanvas(); if (!particles.length) stopFireworks(); } });
  if (fireBtn) fireBtn.addEventListener('click', fireRandom);
  window.AIMENewYear = { active: true, year: lastYear, newYear, phase, open, close, collectRows: () => collectRows(lastYear) };
})();
