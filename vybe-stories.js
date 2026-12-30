// Story editor extras: safe-area guide, drawing and stickers on photos, with undo.
// Marks are flattened into the photo before upload, so no database change is needed.
(() => {
  const W = 720, STICKERS = ['GOOD VIBES', 'MOOD', 'TODAY', 'WEEKEND', 'NEW'];
  const PENS = ['#ffffff', '#7c3aed', '#22d3ee', '#fb7185', '#111827'];

  window.vyStoryTools = (v, d) => {
    const q = s => v.querySelector(s), stage = q('[data-edit]');
    const layer = document.createElement('canvas'); layer.className = 'vy-layer'; layer.width = W; layer.height = 1280;
    const guide = document.createElement('div'); guide.className = 'vy-safe'; guide.setAttribute('aria-hidden', 'true');
    const bar = document.createElement('div'); bar.className = 'se-row vy-tools'; bar.hidden = true;
    bar.innerHTML = '<button type="button" data-draw aria-pressed="false">Draw</button><button type="button" data-sticker>Sticker</button><button type="button" data-undo disabled>Undo</button><span class="vy-pens" hidden></span>';
    stage.append(layer, guide);
    q('[data-photo-row]').after(bar);
    const g = layer.getContext('2d'), history = [];
    let pen = PENS[0], drawing = false, last = null, next = 0, source = null;
    const size = () => {
      const r = stage.getBoundingClientRect();
      const h = r.width ? Math.round(W * r.height / r.width) : 1280;
      if (!history.length && layer.height !== h) layer.height = h;
    };
    const snapshot = () => { history.push(g.getImageData(0, 0, layer.width, layer.height)); if (history.length > 15) history.shift(); q('[data-undo]').disabled = false; layer.dataset.marked = '1'; };
    const clear = () => { history.length = 0; g.clearRect(0, 0, layer.width, layer.height); delete layer.dataset.marked; q('[data-undo]').disabled = true; };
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
    q('[data-sticker]').onclick = () => {
      size(); snapshot(); setDraw(false);
      const text = STICKERS[next % STICKERS.length], y = layer.height * (.2 + (next % 4) * .17); next++;
      g.font = '800 46px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      const width = g.measureText(text).width + 60;
      g.fillStyle = '#6d3df5'; g.beginPath(); g.roundRect((W - width) / 2, y - 42, width, 84, 42); g.fill();
      g.fillStyle = '#fff'; g.fillText(text, W / 2, y + 2);
    };

    // Called after every editor refresh.
    return {
      sync() {
        const photo = d.mode === 'photo' && d.kind === 'photo' && !!d.url;
        if (source !== d.url) { source = d.url; clear(); }
        bar.hidden = !photo; layer.hidden = !photo;
        if (!photo) setDraw(false);
      },
      preview(target) {
        if (d.mode !== 'photo' || !layer.dataset.marked) return;
        const copy = document.createElement('canvas'); copy.className = 'vy-layer'; copy.width = layer.width; copy.height = layer.height;
        copy.getContext('2d').drawImage(layer, 0, 0); target.append(copy);
      },
      // The photo to upload: untouched (original ratio) unless something was drawn on it.
      async file() {
        if (!layer.dataset.marked) return d.file;
        const image = await createImageBitmap(d.file), out = document.createElement('canvas');
        out.width = layer.width; out.height = layer.height;
        const c = out.getContext('2d');
        c.fillStyle = '#0b0718'; c.fillRect(0, 0, out.width, out.height);
        const scale = (d.style.fit ? Math.min : Math.max)(out.width / image.width, out.height / image.height);
        c.drawImage(image, (out.width - image.width * scale) / 2, (out.height - image.height * scale) / 2, image.width * scale, image.height * scale);
        image.close(); c.drawImage(layer, 0, 0);
        return new Promise((ok, no) => out.toBlob(b => b ? ok(b) : no(new Error('Could not prepare this photo')), 'image/jpeg', .9));
      }
    };
  };
})();
