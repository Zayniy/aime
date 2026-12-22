/*
 * AIME · 限时邀请码（静态前端门禁）
 * 这里只是 soft gate：页面和源码仍然是静态公开文件。
 * 通过后，这台浏览器会长期记住；邀请码本身只在一小时批次内接受。
 */
(() => {
  'use strict';

  /* 研发期间保持 enabled:false；发码时改为 true，换新的 releasedAt / codes（hash 是去掉符号并转大写后的 SHA-256）。 */
  const BATCH = {
    enabled: false,
    releasedAt: '',
    durationMinutes: 60,
    codes: [],
  };

  const PASS_KEY = 'aime.invite.pass.v1';
  const gate = document.getElementById('inviteGate');
  const form = document.getElementById('inviteGateForm');
  const input = document.getElementById('inviteCodeInput');
  const errorEl = document.getElementById('inviteGateError');
  const submit = document.getElementById('inviteGateSubmit');

  function normalizeCode(value) {
    return String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  }

  function readPass() {
    try {
      const pass = JSON.parse(localStorage.getItem(PASS_KEY) || 'null');
      return pass && pass.v === 1 ? pass : null;
    } catch (_) { return null; }
  }

  function batchInfo(now = Date.now()) {
    const start = Date.parse(BATCH.releasedAt);
    const end = start + Math.max(1, Number(BATCH.durationMinutes) || 60) * 60000;
    return { start, end, active: BATCH.enabled !== false && !!start && now >= start && now <= end && BATCH.codes.length > 0 };
  }

  async function sha256(text) {
    if (!window.crypto || !window.crypto.subtle) throw new Error('crypto-unavailable');
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
  }

  function setLocked(locked) {
    document.documentElement.classList.toggle('invite-locked', locked);
    gate.hidden = !locked;
  }

  function isLocked() {
    return BATCH.enabled !== false && !readPass();
  }

  function setError(message) {
    errorEl.textContent = message || '';
    input.classList.toggle('has-error', !!message);
  }

  function updateBatchMessage() {
    const info = batchInfo();
    if (info.active) { setError(''); submit.disabled = false; return; }
    if (!BATCH.codes.length) setError('现在没有开放的邀请码，等下一批吧。');
    else if (Date.now() > info.end) setError('这一批邀请码已经过期，向发你链接的人要新的吧。');
    else setError('邀请码还没有到生效时间。');
    submit.disabled = true;
  }

  if (gate && form && input && errorEl) {
    if (isLocked()) {
      setLocked(true);
      updateBatchMessage();
      setTimeout(() => { if (gate.hidden === false) input.focus({ preventScroll: true }); }, 80);

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const raw = normalizeCode(input.value);
        if (!raw) { setError('先输入邀请码。'); input.focus(); return; }
        const info = batchInfo();
        if (!info.active) { updateBatchMessage(); return; }
        submit.disabled = true;
        submit.textContent = '正在确认…';
        setError('');
        try {
          const digest = await sha256(raw);
          const hit = BATCH.codes.find(c => c.hash === digest);
          if (!hit) {
            setError('邀请码不对，检查一下有没有少打或多打。');
            return;
          }
          localStorage.setItem(PASS_KEY, JSON.stringify({ v: 1, grantedAt: Date.now(), batch: BATCH.releasedAt, codeId: hit.id }));
          setLocked(false);
          window.location.reload();
        } catch (_) {
          setError('这个浏览器没法完成邀请码校验，换浏览器或开启无痕模式以外的正常窗口再试。');
        } finally {
          submit.disabled = false;
          submit.textContent = '进入 AIME';
        }
      });
    }
  }

  window.AIMEInviteGate = { isLocked, batchInfo };
})();
