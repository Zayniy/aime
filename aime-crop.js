/*
 * AIME · 换球图片裁剪
 * One square, circular-preview cropper shared by every ball image upload.
 */
(() => {
  'use strict';

  const $ = selector => document.querySelector(selector);
  const mask = $('#cropMask');
  const panel = $('.crop-panel', mask);
  const titleEl = $('#cropTitle');
  const closeBtn = $('#cropClose');
  const canvas = $('#cropCanvas');
  const stage = $('#cropStage');
  const zoomInput = $('#cropZoom');
  const resetBtn = $('#cropReset');
  const confirmBtn = $('#cropConfirm');
  const ctx = canvas.getContext('2d');
  const SIZE = 512;
  let state = null;
  let drag = null;
  let lastFocus = null;

  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  function sideOf() { return Math.min(state.img.naturalWidth, state.img.naturalHeight) / state.zoom; }
  function clampCenter() {
    const side = sideOf();
    state.cx = clamp(state.cx, side / 2, state.img.naturalWidth - side / 2);
    state.cy = clamp(state.cy, side / 2, state.img.naturalHeight - side / 2);
  }
  function draw() {
    if (!state) return;
    const img = state.img, side = sideOf();
    const sx = clamp(state.cx - side / 2, 0, img.naturalWidth - side);
    const sy = clamp(state.cy - side / 2, 0, img.naturalHeight - side);
    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, side, side, 0, 0, SIZE, SIZE);
    zoomInput.value = String(state.zoom);
  }
  function setZoom(value) {
    if (!state) return;
    state.zoom = clamp(Number(value) || 1, 1, 4);
    clampCenter();
    draw();
  }
  function resetView() {
    if (!state) return;
    state.zoom = 1;
    state.cx = state.img.naturalWidth / 2;
    state.cy = state.img.naturalHeight / 2;
    draw();
  }
  function close(result) {
    if (!state) return;
    const resolve = state.resolve;
    state = null;
    drag = null;
    mask.classList.remove('show');
    mask.setAttribute('aria-hidden', 'true');
    if (lastFocus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
    resolve(result);
  }

  function open(file, { title = '裁剪图片' } = {}) {
    if (state) close(null);
    if (!file || !file.type || !file.type.startsWith('image/')) return Promise.resolve(null);
    return new Promise(resolve => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          if (!img.naturalWidth || !img.naturalHeight) { resolve(null); return; }
          lastFocus = document.activeElement;
          titleEl.textContent = title;
          state = { img, zoom: 1, cx: img.naturalWidth / 2, cy: img.naturalHeight / 2, resolve };
          mask.classList.add('show');
          mask.setAttribute('aria-hidden', 'false');
          draw();
          try { zoomInput.focus({ preventScroll: true }); } catch (_) {}
        };
        img.onerror = () => resolve(null);
        img.src = reader.result;
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    });
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (!state || e.button > 0) return;
    e.preventDefault();
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, cx: state.cx, cy: state.cy };
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!state || !drag || e.pointerId !== drag.id) return;
    const rect = canvas.getBoundingClientRect();
    const scale = sideOf() / Math.max(1, rect.width);
    state.cx = drag.cx - (e.clientX - drag.x) * scale;
    state.cy = drag.cy - (e.clientY - drag.y) * scale;
    clampCenter();
    draw();
  });
  function endDrag(e) {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    try { if (canvas.hasPointerCapture(drag.id)) canvas.releasePointerCapture(drag.id); } catch (_) {}
    drag = null;
  }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('wheel', (e) => {
    if (!state) return;
    e.preventDefault();
    setZoom(state.zoom * Math.exp(-e.deltaY * 0.0014));
  }, { passive: false });

  zoomInput.addEventListener('input', () => setZoom(zoomInput.value));
  resetBtn.addEventListener('click', resetView);
  closeBtn.addEventListener('click', () => close(null));
  mask.addEventListener('click', (e) => { if (e.target === mask) close(null); });
  confirmBtn.addEventListener('click', () => {
    if (!state) return;
    close(canvas.toDataURL('image/webp', 0.88));
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && mask.classList.contains('show')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      close(null);
    }
  }, true);

  window.AIMECrop = { open };
})();
