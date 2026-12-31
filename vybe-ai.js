// VYBE AI in VYBE Corner: assistant chat and AI photo editor.
import { supabase } from './supabase.js';

const API = location.hostname === 'getvybe.pages.dev' || location.hostname.endsWith('.getvybe.pages.dev') || location.hostname === '127.0.0.1' ? '/api/ai' : 'https://getvybe.pages.dev/api/ai';
const toast = m => window.toast?.(m);
const chat = [];

async function ask(mode, messages) {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error('Please log in first.');
  let res;
  try { res = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + data.session.access_token }, body: JSON.stringify({ mode, messages }) }); }
  catch { throw new Error('Check your internet connection.'); }
  const out = await res.json().catch(() => ({}));
  if (!res.ok || !out.text) throw new Error(out.error || 'VYBE AI is not available right now.');
  return out.text;
}

function screen(title, html) {
  document.querySelector('.vai')?.remove();
  const v = document.createElement('div'); v.className = 'vai'; v.setAttribute('role', 'dialog'); v.setAttribute('aria-label', title);
  v.innerHTML = `<div class="vai-in"><header><button type="button" data-x aria-label="Back">←</button><h2>${title}</h2></header>${html}</div>`;
  const drop = () => { removeEventListener('popstate', drop); document.body.style.overflow = ''; v.remove(); };
  v.close = () => history.state?.vybeAI ? history.back() : drop();
  v.querySelector('[data-x]').onclick = v.close;
  if (!history.state?.vybeAI) history.pushState({ vybeAI: true }, '');
  addEventListener('popstate', drop);
  document.body.style.overflow = 'hidden'; document.body.append(v);
  return v;
}

function openChat() {
  const v = screen('VYBE AI', `<div class="vai-log" aria-live="polite"></div>
    <div class="vai-chips"><button type="button">Caption for my photo</button><button type="button">Story ideas</button><button type="button">Translate to Malayalam</button></div>
    <form class="vai-send"><input maxlength="2000" placeholder="Ask VYBE AI…" aria-label="Ask VYBE AI"><button>Send</button></form>
    <p class="vai-note">AI can be wrong. Messages are sent to Cloudflare AI and are not saved by VYBE.</p>`);
  const log = v.querySelector('.vai-log'), input = v.querySelector('input'), send = v.querySelector('form button');
  const bubble = (role, text) => { const b = document.createElement('div'); b.className = 'vai-msg ' + role; b.textContent = text; log.append(b); log.scrollTop = log.scrollHeight; return b; };
  if (!chat.length) bubble('assistant', 'Hi! I can help with captions, ideas, replies, translations and questions.');
  chat.forEach(m => bubble(m.role, m.content));
  v.querySelectorAll('.vai-chips button').forEach(b => b.onclick = () => { input.value = b.textContent + ': '; input.focus(); });
  v.querySelector('form').onsubmit = async e => {
    e.preventDefault();
    const content = input.value.trim(); if (!content || send.disabled) return;
    input.value = ''; send.disabled = true;
    const mine = bubble('user', content), wait = bubble('assistant', 'Thinking…');
    chat.push({ role: 'user', content });
    try { const text = await ask('chat', chat.slice(-10)); chat.push({ role: 'assistant', content: text }); wait.textContent = text; }
    catch (err) { chat.pop(); mine.remove(); wait.textContent = err.message; input.value = content; }
    send.disabled = false; log.scrollTop = log.scrollHeight;
  };
}

// ---- Photo editor. The photo stays on the phone; only the typed request goes to the AI. ----
const SLIDERS = [['brightness', 'Light', -100], ['contrast', 'Contrast', -100], ['saturation', 'Colour', -100], ['warmth', 'Warmth', -100], ['fade', 'Fade', 0], ['blur', 'Blur', 0], ['vignette', 'Vignette', 0]];
const zero = () => Object.fromEntries(SLIDERS.map(([k]) => [k, 0]));
const clamp = (n, lo) => Math.max(lo, Math.min(100, Math.round(Number(n) || 0)));

function render(canvas, source, a) {
  const w = source.width, h = source.height; canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  if (a.blur) {
    const k = 1 + a.blur / 8, small = document.createElement('canvas');
    small.width = Math.max(1, Math.round(w / k)); small.height = Math.max(1, Math.round(h / k));
    small.getContext('2d').drawImage(source, 0, 0, small.width, small.height); g.drawImage(small, 0, 0, w, h);
  } else g.drawImage(source, 0, 0);
  const img = g.getImageData(0, 0, w, h), p = img.data;
  const light = a.brightness * .9, con = 1 + a.contrast / 160, sat = 1 + a.saturation / 100, warm = a.warmth * .4, fade = a.fade / 100;
  for (let i = 0; i < p.length; i += 4) {
    const l = p[i] * .299 + p[i + 1] * .587 + p[i + 2] * .114;
    for (let c = 0; c < 3; c++) {
      let x = l + (p[i + c] - l) * sat;
      x = (x - 128) * con + 128 + light + (c === 0 ? warm : c === 2 ? -warm : 0);
      p[i + c] = x + (80 - x * .3) * fade;
    }
  }
  g.putImageData(img, 0, 0);
  if (a.vignette) {
    const r = Math.hypot(w, h) / 2, v = g.createRadialGradient(w / 2, h / 2, r * .4, w / 2, h / 2, r);
    v.addColorStop(0, '#0000'); v.addColorStop(1, `rgba(0,0,0,${a.vignette / 125})`); g.fillStyle = v; g.fillRect(0, 0, w, h);
  }
}

// Auto: stretch the light range and balance exposure, worked out on the phone.
function autoLevels(source) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(source, 0, 0, 64, 64);
  const p = g.getImageData(0, 0, 64, 64).data, l = [];
  for (let i = 0; i < p.length; i += 4) l.push(p[i] * .299 + p[i + 1] * .587 + p[i + 2] * .114);
  l.sort((a, b) => a - b);
  const at = f => l[Math.floor(f * (l.length - 1))], range = at(.95) - at(.05), mid = at(.5);
  return { ...zero(), brightness: clamp((120 - mid) * .35, -100), contrast: clamp((200 - range) * .25, 0), saturation: 12 };
}

const picture = canvas => new Promise((ok, no) => canvas.toBlob(b => b ? ok(new File([b], 'vybe-edit.jpg', { type: 'image/jpeg' })) : no(new Error('Could not save this photo.')), 'image/jpeg', .92));

function openPhoto() {
  const v = screen('AI Photo Editor', `<label class="vai-pick">Choose a photo<input type="file" accept="image/*" hidden></label>
    <div class="vai-edit" hidden><div class="vai-stage"><canvas></canvas></div>
    <form class="vai-send"><input maxlength="200" placeholder="Try: warm golden hour" aria-label="Describe the look you want"><button>Apply</button></form>
    <p class="vai-note" data-note>Describe a look, or tap Auto. Your photo stays on this phone.</p>
    <div class="vai-chips"><button type="button" data-auto>✨ Auto</button><button type="button" data-hold>Hold to compare</button><button type="button" data-reset>Reset</button></div>
    <div class="vai-sliders">${SLIDERS.map(([k, n, min]) => `<label><span>${n}</span><input type="range" min="${min}" max="100" value="0" data-k="${k}"></label>`).join('')}</div>
    <div class="vai-actions"><button type="button" data-story>Use in story</button><button type="button" data-save>Save</button></div></div>`);
  const q = s => v.querySelector(s), canvas = q('canvas'), source = document.createElement('canvas'), note = q('[data-note]');
  let values = zero(), frame = 0;
  const draw = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => render(canvas, source, values)); };
  const set = next => { values = next; v.querySelectorAll('[data-k]').forEach(i => i.value = values[i.dataset.k]); draw(); };
  q('input[type=file]').onchange = async e => {
    const file = e.target.files[0]; if (!file) return;
    let image;
    try { image = await createImageBitmap(file); } catch { toast('This photo could not be opened.'); return; }
    const k = Math.min(1, 1440 / Math.max(image.width, image.height));
    source.width = Math.round(image.width * k); source.height = Math.round(image.height * k);
    source.getContext('2d').drawImage(image, 0, 0, source.width, source.height); image.close();
    q('.vai-edit').hidden = false; q('.vai-pick').firstChild.textContent = 'Change photo'; set(zero());
  };
  v.querySelectorAll('[data-k]').forEach(i => i.oninput = () => { values[i.dataset.k] = Number(i.value); draw(); });
  q('[data-auto]').onclick = () => { set(autoLevels(source)); note.textContent = 'Auto balanced light and colour.'; };
  q('[data-reset]').onclick = () => set(zero());
  const hold = q('[data-hold]');
  hold.onpointerdown = () => { cancelAnimationFrame(frame); render(canvas, source, zero()); };
  hold.onpointerup = hold.onpointerleave = hold.onpointercancel = draw;
  q('form').onsubmit = async e => {
    e.preventDefault();
    const input = q('form input'), button = q('form button'), content = input.value.trim(); if (!content || button.disabled) return;
    button.disabled = true; note.textContent = 'Working on your look…';
    try {
      const text = await ask('edit', [{ role: 'user', content }]);
      let out; try { out = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)); } catch { throw new Error('Try describing the look another way.'); }
      if (!out.unsupported) set(Object.fromEntries(SLIDERS.map(([k, , min]) => [k, clamp(out[k], min)])));
      note.textContent = String(out.note || 'Done. Fine-tune with the sliders.').slice(0, 160);
    } catch (err) { note.textContent = err.message; }
    button.disabled = false;
  };
  // The Android app cannot download from the page, so it offers "Use in story" only.
  q('[data-save]').hidden = !!window.VybeNative;
  q('[data-save]').onclick = async () => {
    render(canvas, source, values);
    const file = await picture(canvas), a = document.createElement('a');
    a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  q('[data-story]').onclick = async () => {
    render(canvas, source, values);
    const file = await picture(canvas);
    addEventListener('popstate', () => setTimeout(() => {
      window.goView?.('home');
      let tries = 0, opened = false;
      const timer = setInterval(() => {
        const add = document.querySelector('#storyStrip .st-plus');
        if (!opened && add) { add.click(); opened = true; }
        const input = document.querySelector('.se [data-file="g"]');
        if (input) { const d = new DataTransfer(); d.items.add(file); input.files = d.files; input.dispatchEvent(new Event('change')); }
        if (input || ++tries > 30) clearInterval(timer);
      }, 100);
    }), { once: true });
    v.close();
  };
}

window.openVybeAI = kind => {
  window.toggleProductMenu?.(false);
  if (!window.vybeSession) { toast('Please log in to use VYBE AI.'); return; }
  kind === 'photo' ? openPhoto() : openChat();
};

const style = document.createElement('style');
style.textContent = `
.corner-ai .corner-card-icon{background:linear-gradient(145deg,#0891b2,#7c3aed)}
.vai{position:fixed;inset:0;z-index:5500;overflow:auto;background:#0b0d1c;color:#fff}
.vai-in{max-width:560px;min-height:100%;margin:0 auto;display:flex;flex-direction:column;gap:10px;box-sizing:border-box;padding:calc(env(safe-area-inset-top) + 10px) 14px calc(env(safe-area-inset-bottom) + 12px)}
.vai header{display:flex;align-items:center;gap:12px}.vai h2{margin:0;font-size:19px}
.vai [hidden]{display:none!important}
.vai button,.vai-pick{border:0;border-radius:24px;background:#181a2f;color:#fff;font-weight:600;font-size:14px;font-family:inherit;min-height:42px;padding:0 16px;cursor:pointer}
.vai header button{width:42px;padding:0;font-size:20px}.vai button:disabled{opacity:.5}
.vai-log{flex:1;min-height:200px;overflow:auto;display:flex;flex-direction:column;gap:8px}
.vai-msg{max-width:86%;padding:11px 14px;border-radius:18px;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.5;font-size:15px;background:#181a2f;align-self:flex-start}
.vai-msg.user{background:#7c3aed;align-self:flex-end}
.vai-chips{display:flex;gap:8px;overflow-x:auto;flex:none}.vai-chips button{white-space:nowrap;min-height:36px;font-size:13px;touch-action:manipulation;user-select:none;-webkit-user-select:none}
.vai-send{display:flex;gap:8px}.vai-send input{flex:1;min-width:0;border:1px solid #ffffff26;border-radius:24px;background:#14182a;color:#fff;padding:12px 16px;font:inherit}
.vai-send button,.vai .vai-actions button:first-child,.vai-pick{background:#7c3aed}
.vai-pick{display:grid;place-items:center;flex:none}
.vai-edit{display:flex;flex-direction:column;gap:10px}
.vai-stage{display:grid;place-items:center}.vai-stage canvas{max-width:100%;max-height:45dvh;border-radius:18px}
.vai-note{margin:0;font-size:12px;color:#a7a3c2;text-align:center}
.vai-sliders{display:grid;gap:4px}.vai-sliders label{display:grid;grid-template-columns:72px 1fr;align-items:center;font-size:13px}.vai-sliders input{accent-color:#8b5cf6;width:100%}
.vai-actions{display:flex;gap:8px}.vai-actions button{flex:1}`;
document.head.append(style);
