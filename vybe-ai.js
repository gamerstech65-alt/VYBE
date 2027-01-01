// VYBE AI in VYBE Corner: one assistant chat that can also edit a photo.
import { supabase } from './supabase.js';

const API = location.hostname === 'getvybe.pages.dev' || location.hostname.endsWith('.getvybe.pages.dev') || location.hostname === '127.0.0.1' ? '/api/ai' : 'https://getvybe.pages.dev/api/ai';
const toast = m => window.toast?.(m);
const chat = [];

async function call(payload) {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error('Please log in first.');
  let res;
  try { res = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + data.session.access_token }, body: JSON.stringify(payload) }); }
  catch { throw new Error('Check your internet connection.'); }
  if (res.ok && res.headers.get('Content-Type')?.startsWith('audio/')) return { audio: await res.blob() };
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out.error || 'VYBE AI is not available right now.');
  return out;
}
async function ask(mode, messages, extra) {
  const out = await call({ mode, messages, ...extra });
  if (!out.text) throw new Error(out.error || 'VYBE AI is not available right now.');
  return out.text;
}

// Memory: only what the user adds, kept in their own account, removable any time.
let memory = [];
async function loadMemory() {
  const { data, error } = await supabase.from('ai_memory').select('id,note').order('created_at').limit(20);
  if (!error) memory = data || [];
}
async function remember(note) {
  if (memory.length >= 20) throw new Error('Memory is full. Delete something first.');
  const { error } = await supabase.from('ai_memory').insert({ note: note.slice(0, 200), user_id: window.vybeSession.user.id });
  if (error) throw new Error('Could not save that.');
  await loadMemory();
}
function showMemory(v) {
  v.querySelector('.vai-memory')?.remove();
  const box = document.createElement('div'); box.className = 'vai-memory';
  box.innerHTML = '<div><h3>Memory</h3><p class="vai-note">VYBE AI only remembers what you add here, or say after “remember”.</p><ul></ul><button type="button" data-done>Done</button></div>';
  const list = box.querySelector('ul');
  if (!memory.length) list.textContent = 'Nothing saved yet.';
  memory.forEach(m => {
    const li = document.createElement('li'), text = document.createElement('span'), del = document.createElement('button');
    text.textContent = m.note; del.type = 'button'; del.textContent = '✕'; del.setAttribute('aria-label', 'Forget this');
    del.onclick = async () => { const { error } = await supabase.from('ai_memory').delete().eq('id', m.id); if (error) return toast('Could not delete.'); await loadMemory(); showMemory(v); };
    li.append(text, del); list.append(li);
  });
  box.querySelector('[data-done]').onclick = () => box.remove();
  v.append(box);
}

const WANTS_IMAGE = /^\s*(please\s+)?(create|generate|draw|make|design)\b[^.?!]{0,40}\b(image|picture|photo|art|artwork|logo|wallpaper|poster|illustration)\b/i;
async function imageCanvas(base64) {
  const image = await createImageBitmap(await (await fetch('data:image/jpeg;base64,' + base64)).blob());
  const c = document.createElement('canvas'); c.width = image.width; c.height = image.height; c.getContext('2d').drawImage(image, 0, 0); image.close();
  return c;
}

function screen(title, html) {
  document.querySelector('.vai')?.remove();
  const v = document.createElement('div'); v.className = 'vai'; v.setAttribute('role', 'dialog'); v.setAttribute('aria-label', title);
  v.innerHTML = `<div class="vai-in"><header><button type="button" data-x aria-label="Back">←</button><h2>${title}</h2><button type="button" data-memory>Memory</button></header>${html}</div>`;
  const drop = () => { removeEventListener('popstate', drop); document.body.style.overflow = ''; v.remove(); };
  v.close = () => history.state?.vybeAI ? history.back() : drop();
  v.querySelector('[data-x]').onclick = v.close;
  if (!history.state?.vybeAI) history.pushState({ vybeAI: true }, '');
  addEventListener('popstate', drop);
  document.body.style.overflow = 'hidden'; document.body.append(v);
  return v;
}

// ---- Photo editing. The photo stays on the phone; only the typed request and slider numbers go to the AI. ----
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

let photo = null; // { source, values, card } for the photo being edited in the chat.

// A photo in the chat, with its own sliders and buttons.
function photoCard(source) {
  const card = document.createElement('div'); card.className = 'vai-photo';
  card.innerHTML = `<canvas></canvas>
    <div class="vai-chips"><button type="button" data-auto>✨ Auto</button><button type="button" data-hold>Hold to compare</button><button type="button" data-adjust aria-expanded="false">Adjust</button><button type="button" data-reset>Reset</button></div>
    <div class="vai-sliders" hidden>${SLIDERS.map(([k, n, min]) => `<label><span>${n}</span><input type="range" min="${min}" max="100" value="0" data-k="${k}"></label>`).join('')}</div>
    <div class="vai-actions"><button type="button" data-story>Use in story</button><button type="button" data-save>Save</button></div>`;
  const q = s => card.querySelector(s), canvas = q('canvas'), item = { source, values: zero(), card };
  let frame = 0;
  const draw = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => render(canvas, source, item.values)); };
  item.set = next => { item.values = next; card.querySelectorAll('[data-k]').forEach(i => i.value = next[i.dataset.k]); draw(); };
  const file = () => { cancelAnimationFrame(frame); render(canvas, source, item.values); return picture(canvas); };
  card.querySelectorAll('[data-k]').forEach(i => i.oninput = () => { item.values[i.dataset.k] = Number(i.value); draw(); });
  q('[data-auto]').onclick = () => item.set(autoLevels(source));
  q('[data-reset]').onclick = () => item.set(zero());
  q('[data-adjust]').onclick = e => { const box = q('.vai-sliders'); box.hidden = !box.hidden; e.target.setAttribute('aria-expanded', String(!box.hidden)); };
  const hold = q('[data-hold]');
  hold.onpointerdown = () => { cancelAnimationFrame(frame); render(canvas, source, zero()); };
  hold.onpointerup = hold.onpointerleave = hold.onpointercancel = draw;
  // The Android app cannot download from the page, so it offers "Use in story" only.
  q('[data-save]').hidden = !!window.VybeNative;
  q('[data-save]').onclick = async () => {
    const out = await file(), a = document.createElement('a');
    a.href = URL.createObjectURL(out); a.download = out.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  q('[data-story]').onclick = async () => useInStory(await file(), card.closest('.vai'));
  draw();
  return item;
}

function useInStory(file, v) {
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
}

function openChat() {
  const v = screen('VYBE AI', `<div class="vai-log" aria-live="polite"></div>
    <div class="vai-chips vai-ideas"><button type="button">Create an image of</button><button type="button">Write a caption</button><button type="button">Write an email</button><button type="button">Story ideas</button><button type="button">Translate to Malayalam</button></div>
    <div class="vai-attached" hidden><span>Editing your photo</span><button type="button" data-drop>Done ✕</button></div>
    <form class="vai-send"><label class="vai-add" aria-label="Add a photo">＋<input type="file" accept="image/*" hidden></label><button type="button" class="vai-mic" aria-label="Talk to VYBE AI" aria-pressed="false">🎤</button><input maxlength="2000" placeholder="Ask VYBE AI…" aria-label="Ask VYBE AI"><button>Send</button></form>
    <p class="vai-note">AI can be wrong. Messages and voice are sent to Cloudflare AI. Chats are not saved by VYBE. Photos you add stay on this phone.</p>`);
  const log = v.querySelector('.vai-log'), input = v.querySelector('form input:not([type=file])'), picker = v.querySelector('input[type=file]'), attached = v.querySelector('.vai-attached'), send = v.querySelector('form button:not([type])');
  const bubble = (role, text) => { const b = document.createElement('div'); b.className = 'vai-msg ' + role; b.textContent = text; log.append(b); log.scrollTop = log.scrollHeight; return b; };
  if (!chat.length) bubble('assistant', 'Hi! I can help with captions, ideas, replies, translations and questions. Tap ＋ to add a photo and edit it.');
  chat.forEach(m => bubble(m.role, m.content));
  const editing = on => { attached.hidden = !on; v.querySelector('.vai-ideas').hidden = on; input.placeholder = on ? 'Try: warm golden hour' : 'Ask VYBE AI…'; };
  if (photo) { log.append(photo.card); editing(true); }
  attached.querySelector('button').onclick = () => { photo = null; editing(false); };
  loadMemory();
  v.querySelector('[data-memory]').onclick = async () => { await loadMemory(); showMemory(v); };
  const mic = v.querySelector('.vai-mic'), player = new Audio();
  let recorder = null, voiced = false, limit = 0;
  const say = async text => {
    try { const out = await call({ mode: 'speak', messages: [{ role: 'user', content: text.slice(0, 600) }] }); if (!out.audio || !v.isConnected) return; player.src = URL.createObjectURL(out.audio); await player.play(); }
    catch { /* The written answer is already on screen. */ }
  };
  const stopVoice = () => { clearTimeout(limit); if (recorder?.state === 'recording') recorder.stop(); };
  mic.onclick = async () => {
    if (recorder?.state === 'recording') return stopVoice();
    player.pause();
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { toast('Allow the microphone to talk to VYBE AI.'); return; }
    const parts = []; recorder = new MediaRecorder(stream);
    recorder.ondataavailable = e => parts.push(e.data);
    recorder.onstop = async () => {
      stream.getTracks().forEach(t => t.stop()); mic.setAttribute('aria-pressed', 'false');
      if (!v.isConnected) return;
      mic.disabled = true; input.placeholder = 'Listening back…';
      try {
        const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = no; r.readAsDataURL(new Blob(parts, { type: recorder.mimeType })); });
        const text = await ask('voice', [], { audio: data });
        input.value = text; voiced = true; v.querySelector('form').requestSubmit();
      } catch (err) { toast(err.message); }
      mic.disabled = false; input.placeholder = 'Ask VYBE AI…';
    };
    recorder.start(); mic.setAttribute('aria-pressed', 'true'); input.placeholder = 'Listening… tap 🎤 to send';
    limit = setTimeout(stopVoice, 30000);
  };
  addEventListener('popstate', () => { stopVoice(); player.pause(); }, { once: true });
  picker.onchange = async () => {
    const file = picker.files[0]; picker.value = ''; if (!file) return;
    let image;
    try { image = await createImageBitmap(file); } catch { toast('This photo could not be opened.'); return; }
    const k = Math.min(1, 1440 / Math.max(image.width, image.height)), source = document.createElement('canvas');
    source.width = Math.round(image.width * k); source.height = Math.round(image.height * k);
    source.getContext('2d').drawImage(image, 0, 0, source.width, source.height); image.close();
    photo = photoCard(source); log.append(photo.card); editing(true);
    bubble('assistant', 'Photo added. Tell me the look you want, or tap Auto.'); photo.card.scrollIntoView({ block: 'nearest' });
  };
  v.querySelectorAll('.vai-ideas button').forEach(b => b.onclick = () => { input.value = b.textContent + (b.textContent.endsWith(' of') ? ' ' : ': '); input.focus(); });
  v.querySelector('form').onsubmit = async e => {
    e.preventDefault();
    const content = input.value.trim(); if (!content || send.disabled) return;
    input.value = ''; send.disabled = true;
    const spoken = voiced; voiced = false;
    const mine = bubble('user', content), wait = bubble('assistant', 'Thinking…');
    try {
      const note = content.match(/^\s*remember( that)?[:,]?\s+(.{3,})/i);
      let edit = null;
      if (note) { await remember(note[2]); wait.textContent = 'Saved to Memory. You can remove it there any time.'; }
      else if (!photo && WANTS_IMAGE.test(content)) {
        wait.textContent = 'Creating your picture…';
        const out = await call({ mode: 'image', messages: [{ role: 'user', content }] });
        if (!out.image) throw new Error('No picture came back. Try again.');
        photo = photoCard(await imageCanvas(out.image)); log.insertBefore(photo.card, wait); editing(true);
        wait.textContent = 'Here it is. Describe a change of colour or light, or tap Done.';
      }
      else {
      if (photo) {
        const text = await ask('edit', [{ role: 'user', content: 'Current settings: ' + JSON.stringify(photo.values) + '. Request: ' + content.slice(0, 500) }]);
        try { edit = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)); } catch { throw new Error('Try describing the look another way.'); }
      }
      if (edit && !edit.chat) {
        if (!edit.unsupported) { photo.set(Object.fromEntries(SLIDERS.map(([k, , min]) => [k, clamp(edit[k] ?? photo.values[k], min)]))); log.insertBefore(photo.card, wait); }
        wait.textContent = String(edit.note || 'Done.').slice(0, 160);
      } else {
        // A normal question, even while a photo is open.
        chat.push({ role: 'user', content });
        try { const text = await ask('chat', chat.slice(-10), { memory: memory.map(m => m.note) }); chat.push({ role: 'assistant', content: text }); wait.textContent = text; if (spoken) say(text); }
        catch (err) { chat.pop(); throw err; }
      }
      }
    } catch (err) { mine.remove(); wait.textContent = err.message; input.value = content; }
    send.disabled = false; log.scrollTop = log.scrollHeight;
  };
}

window.openVybeAI = () => {
  window.toggleProductMenu?.(false);
  if (!window.vybeSession) { toast('Please log in to use VYBE AI.'); return; }
  openChat();
};

const style = document.createElement('style');
style.textContent = `
.corner-ai .corner-card-icon{background:linear-gradient(145deg,#0891b2,#7c3aed)}
.vai{position:fixed;inset:0;z-index:5500;overflow:auto;background:#0b0d1c;color:#fff}
.vai-in{max-width:560px;height:100%;margin:0 auto;display:flex;flex-direction:column;gap:10px;box-sizing:border-box;padding:calc(env(safe-area-inset-top) + 10px) 14px calc(env(safe-area-inset-bottom) + 12px)}
.vai header{display:flex;align-items:center;gap:12px}.vai h2{margin:0;font-size:19px}
.vai [hidden]{display:none!important}
.vai button{border:0;border-radius:24px;background:#181a2f;color:#fff;font-weight:600;font-size:14px;font-family:inherit;min-height:42px;padding:0 16px;cursor:pointer}
.vai header [data-x]{width:42px;padding:0;font-size:20px}.vai header [data-memory]{margin-left:auto;font-size:13px}
.vai .vai-mic{width:46px;flex:none;padding:0;font-size:18px}.vai .vai-mic[aria-pressed=true]{background:#e11d48}
.vai-memory{position:fixed;inset:0;z-index:2;display:flex;align-items:flex-end;justify-content:center;background:#000a}
.vai-memory>div{width:100%;max-width:560px;max-height:75dvh;overflow:auto;box-sizing:border-box;padding:18px;border-radius:24px 24px 0 0;background:#14162a;display:grid;gap:10px}
.vai-memory h3{margin:0}.vai-memory ul{list-style:none;margin:0;padding:0}.vai-memory li{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid #ffffff14}.vai button:disabled{opacity:.5}
.vai-log{flex:1;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:8px}
.vai-msg{max-width:86%;padding:11px 14px;border-radius:18px;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.5;font-size:15px;background:#181a2f;align-self:flex-start}
.vai-msg.user{background:#7c3aed;align-self:flex-end}
.vai-chips{display:flex;gap:8px;overflow-x:auto;flex:none}.vai-chips button{white-space:nowrap;min-height:36px;font-size:13px;touch-action:manipulation;user-select:none;-webkit-user-select:none}
.vai-send{display:flex;gap:8px}.vai-send input{flex:1;min-width:0;border:1px solid #ffffff26;border-radius:24px;background:#14182a;color:#fff;padding:12px 16px;font:inherit}
.vai-send button,.vai .vai-actions button:first-child{background:#7c3aed}
.vai-add{display:grid;place-items:center;flex:none;width:46px;border-radius:50%;background:#181a2f;font-size:22px;cursor:pointer}
.vai-attached{display:flex;justify-content:space-between;align-items:center;font-size:13px;color:#a7a3c2}.vai-attached button{min-height:32px;font-size:12px}
.vai-photo{display:flex;flex-direction:column;gap:8px;flex:none;width:100%}.vai-photo canvas{align-self:center;max-width:100%;max-height:42dvh;border-radius:18px}
.vai-note{margin:0;font-size:12px;color:#a7a3c2;text-align:center}
.vai-sliders{display:grid;gap:4px}.vai-sliders label{display:grid;grid-template-columns:72px 1fr;align-items:center;font-size:13px}.vai-sliders input{accent-color:#8b5cf6;width:100%}
.vai-actions{display:flex;gap:8px}.vai-actions button{flex:1}`;
document.head.append(style);
