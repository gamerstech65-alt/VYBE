// Story editor extras: touch gestures (drag, pinch, rotate), safe-area guide, drawing and stickers, with undo.
// Marks are flattened into the photo before upload, so no database change is needed.
(() => {
  const W = 720, STICKERS = ['GOOD VIBES', 'MOOD', 'TODAY', 'WEEKEND', 'NEW'];
  const PENS = ['#ffffff', '#7c3aed', '#22d3ee', '#fb7185', '#111827'];

  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  const touchPrefs = () => window.vyTouchPrefs?.() || { snap: true, haptic: true, rotate: true };

  window.vyStoryTools = (v, d, moveText) => {
    const q = s => v.querySelector(s), stage = q('[data-edit]');
    const layer = document.createElement('canvas'); layer.className = 'vy-layer'; layer.width = W; layer.height = 1280;
    const guide = document.createElement('div'); guide.className = 'vy-safe'; guide.setAttribute('aria-hidden', 'true');
    const bar = document.createElement('div'); bar.className = 'se-row vy-tools'; bar.hidden = true;
    bar.innerHTML = '<button type="button" data-draw aria-pressed="false">Draw</button><button type="button" data-sticker>Sticker</button><button type="button" data-undo disabled>Undo</button><span class="vy-pens" hidden></span>';
    stage.append(layer, guide);
    q('[data-photo-row]').after(bar);
    const g = layer.getContext('2d'), history = [];
    let pen = PENS[0], drawing = false, last = null, next = 0, source = null;
    let stickers = [];
    const text = stage.querySelector('.st-text');
    const bin = document.createElement('div'); bin.className = 'vy-bin'; bin.textContent = 'Drop here to remove'; bin.hidden = true;
    const hint = document.createElement('p'); hint.className = 'vy-hint'; hint.textContent = 'Drag to move · pinch to resize · twist to rotate';
    const lines = ['v', 'h'].map(k => { const l = document.createElement('i'); l.className = 'vy-line ' + k; l.hidden = true; return l; });
    stage.append(bin, ...lines); q('.se-fit').after(hint);
    const size = () => {
      const r = stage.getBoundingClientRect();
      const h = r.width ? Math.round(W * r.height / r.width) : 1280;
      if (!history.length && layer.height !== h) layer.height = h;
    };
    const snapshot = () => { history.push(g.getImageData(0, 0, layer.width, layer.height)); if (history.length > 15) history.shift(); q('[data-undo]').disabled = false; layer.dataset.marked = '1'; };
    const clear = () => { stickers.forEach(s => s.el.remove()); stickers = []; history.length = 0; g.clearRect(0, 0, layer.width, layer.height); delete layer.dataset.marked; q('[data-undo]').disabled = true; };
    const setDraw = on => { q('[data-draw]').setAttribute('aria-pressed', String(on)); layer.classList.toggle('on', on); q('.vy-pens').hidden = !on; };
    const point = e => { const r = layer.getBoundingClientRect(); return { x: (e.clientX - r.left) * layer.width / r.width, y: (e.clientY - r.top) * layer.height / r.height }; };
    const line = (a, b) => { g.strokeStyle = pen; g.lineWidth = 12; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); };

    layer.onpointerdown = e => { e.preventDefault(); e.stopPropagation(); size(); snapshot(); drawing = true; last = point(e); layer.setPointerCapture(e.pointerId); line(last, last); };
    layer.onpointermove = e => { if (!drawing) return; const p = point(e); line(last, p); last = p; };
    layer.onpointerup = layer.onpointercancel = () => { drawing = false; };
    layer.onclick = e => e.stopPropagation();

    PENS.forEach((c, n) => {
      const b = document.createElement('button'); b.type = 'button'; b.style.background = c; b.setAttribute('aria-label', 'Pen colour ' + (n + 1));
      b.onclick = () => { pen = c; }; q('.vy-pens').append(b);
    });
    q('[data-draw]').onclick = () => setDraw(!layer.classList.contains('on'));
    q('[data-undo]').onclick = () => { const back = history.pop(); if (back) g.putImageData(back, 0, 0); if (!history.length) { delete layer.dataset.marked; q('[data-undo]').disabled = true; } };
    const placeSticker = s => Object.assign(s.el.style, { left: s.x * 100 + '%', top: s.y * 100 + '%', transform: `translate(-50%,-50%) rotate(${s.r}deg) scale(${s.k})` });
    q('[data-sticker]').onclick = () => {
      setDraw(false);
      const el = document.createElement('div'); el.className = 'vy-stk'; el.textContent = STICKERS[next % STICKERS.length];
      const s = { el, x: .5, y: .22 + (next % 4) * .16, k: 1, r: 0 }; next++;
      stickers.push(s); stage.insertBefore(el, text); placeSticker(s);
    };

    // One finger moves; two fingers resize and rotate. The text and each sticker are separate items.
    const points = new Map();
    let item = null, start = null, moved = false, snapped = '', tapped = false;
    const read = s => s ? { x: s.x, y: s.y, size: s.k, r: s.r } : { x: d.style.x, y: d.style.y, size: d.style.s, r: d.style.r || 0 };
    const write = n => {
      const o = touchPrefs(); let { x, y, r } = n, key = '';
      x = clamp(x, .05, .95); y = clamp(y, .05, .95); r = ((r + 540) % 360) - 180;
      if (o.snap) {
        if (Math.abs(x - .5) < .025) { x = .5; key += 'v'; }
        if (Math.abs(y - .5) < .02) { y = .5; key += 'h'; }
        if (Math.abs(r) < 4) { r = 0; if (points.size > 1) key += 'r'; }
      }
      if (key.length > snapped.length && o.haptic) navigator.vibrate?.(8);
      snapped = key; lines[0].hidden = !key.includes('v'); lines[1].hidden = !key.includes('h');
      const round = n => Math.round(n * 1000) / 1000;
      if (item) { Object.assign(item, { x, y, r, k: clamp(n.size, .5, 3) }); placeSticker(item); }
      else { Object.assign(d.style, { x: round(x), y: round(y), r: Math.round(r), s: round(clamp(n.size, 4, 20)) }); moveText(); }
    };
    const gesture = () => {
      const [a, b] = [...points.values()];
      return b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, dist: Math.hypot(b.x - a.x, b.y - a.y) || 1, angle: Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI }
        : { x: a.x, y: a.y, dist: 0, angle: 0 };
    };
    // Re-baseline whenever a finger lands or lifts, so nothing jumps.
    const rebase = () => { start = points.size ? { g: gesture(), v: read(item) } : null; };
    const binned = y => { const r = stage.getBoundingClientRect(); return y > r.bottom - r.height * .1; };
    stage.addEventListener('pointerdown', e => {
      if (points.size >= 2 || (e.pointerType === 'mouse' && e.button)) return;
      if (!points.size) { item = stickers.find(s => s.el === e.target) || null; moved = false; tapped = true; }
      else tapped = false;
      points.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY });
      stage.setPointerCapture(e.pointerId); rebase();
    });
    stage.addEventListener('pointermove', e => {
      const p = points.get(e.pointerId); if (!p) return;
      p.x = e.clientX; p.y = e.clientY;
      if (!moved && points.size < 2 && Math.hypot(p.x - p.x0, p.y - p.y0) < 8) return;
      moved = true; text.blur();
      const now = gesture(), r = stage.getBoundingClientRect(), two = points.size > 1;
      const turn = two && touchPrefs().rotate ? ((now.angle - start.g.angle + 540) % 360) - 180 : 0;
      write({ x: start.v.x + (now.x - start.g.x) / r.width, y: start.v.y + (now.y - start.g.y) / r.height, size: start.v.size * (two ? now.dist / start.g.dist : 1), r: start.v.r + turn });
      bin.hidden = !item || two; bin.classList.toggle('over', !!item && binned(p.y));
    });
    const lift = e => {
      if (!points.delete(e.pointerId)) return;
      if (points.size) { rebase(); return; }
      if (item && moved && e.type === 'pointerup' && binned(e.clientY)) { item.el.remove(); stickers = stickers.filter(s => s !== item); }
      else if (!item && tapped && !moved && e.type === 'pointerup') text.focus();
      bin.hidden = lines[0].hidden = lines[1].hidden = true; snapped = '';
    };
    stage.addEventListener('pointerup', lift);
    stage.addEventListener('pointercancel', lift);
    // Mouse and trackpad: scroll resizes, Shift + scroll rotates.
    stage.addEventListener('wheel', e => {
      e.preventDefault(); item = stickers.find(s => s.el === e.target) || null;
      const n = read(item), step = Math.sign(e.deltaY || e.deltaX);
      if (e.shiftKey) n.r += step * 5; else n.size *= step > 0 ? .94 : 1.06;
      write(n); lines[0].hidden = lines[1].hidden = true;
    }, { passive: false });

    // Drawing and stickers as one picture, for preview and upload.
    const marked = () => !!layer.dataset.marked || stickers.length > 0;
    const marks = () => {
      size();
      const out = document.createElement('canvas'); out.className = 'vy-layer'; out.width = layer.width; out.height = layer.height;
      const c = out.getContext('2d');
      c.font = '800 46px system-ui,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      stickers.forEach(s => {
        const w = c.measureText(s.el.textContent).width + 60;
        c.save(); c.translate(s.x * out.width, s.y * out.height); c.rotate(s.r * Math.PI / 180); c.scale(s.k, s.k);
        c.fillStyle = '#6d3df5'; c.beginPath(); c.roundRect(-w / 2, -42, w, 84, 42); c.fill();
        c.fillStyle = '#fff'; c.fillText(s.el.textContent, 0, 2); c.restore();
      });
      c.drawImage(layer, 0, 0);
      return out;
    };

    // Small settings sheet, opened from the gear.
    const sheet = document.createElement('div'); sheet.className = 'vy-sheet'; sheet.hidden = true;
    sheet.innerHTML = '<div role="group" aria-label="Touch settings"><h2>Touch</h2>'
      + [['snap', 'Snap to centre'], ['rotate', 'Two-finger rotate'], ['haptic', 'Vibration']].map(([k, n]) => `<label><span>${n}</span><input type="checkbox" role="switch" data-k="${k}"></label>`).join('')
      + '<button type="button">Done</button></div>';
    v.append(sheet);
    q('[data-touch]').onclick = () => { const o = touchPrefs(); sheet.querySelectorAll('input').forEach(i => i.checked = o[i.dataset.k]); text.blur(); sheet.hidden = false; };
    sheet.onchange = e => window.vySetTouch?.(e.target.dataset.k, e.target.checked);
    sheet.onclick = e => { if (e.target === sheet || e.target.tagName === 'BUTTON') sheet.hidden = true; };

    // Called after every editor refresh.
    return {
      sync() {
        const photo = d.mode === 'photo' && d.kind === 'photo' && !!d.url;
        if (source !== d.url) { source = d.url; clear(); }
        bar.hidden = !photo; layer.hidden = !photo; stickers.forEach(s => s.el.hidden = !photo);
        if (!photo) setDraw(false);
      },
      preview(target) {
        if (d.mode !== 'photo' || !marked()) return;
        target.insertBefore(marks(), target.querySelector('.st-text'));
      },
      // The photo to upload: untouched (original ratio) unless something was drawn on it.
      async file() {
        if (!marked()) return d.file;
        const image = await createImageBitmap(d.file), out = document.createElement('canvas');
        out.width = layer.width; out.height = layer.height;
        const c = out.getContext('2d');
        c.fillStyle = '#0b0718'; c.fillRect(0, 0, out.width, out.height);
        const scale = (d.style.fit ? Math.min : Math.max)(out.width / image.width, out.height / image.height);
        c.drawImage(image, (out.width - image.width * scale) / 2, (out.height - image.height * scale) / 2, image.width * scale, image.height * scale);
        image.close(); c.drawImage(marks(), 0, 0);
        return new Promise((ok, no) => out.toBlob(b => b ? ok(b) : no(new Error('Could not prepare this photo')), 'image/jpeg', .9));
      }
    };
  };
})();
