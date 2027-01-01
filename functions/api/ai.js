// VYBE AI: assistant and photo-editing helper on Cloudflare Workers AI (binding "AI").
// Every request needs a signed-in VYBE user; vybe_ai_take() enforces the daily limits.
const SUPABASE_URL = 'https://xttznlhgwlbaipybrwry.supabase.co';
const KEY = 'sb_publishable_Z1GFa8zhGWr22vMXx33tug_rNGSXV2J';
const ORIGINS = ['https://getvybe.pages.dev', 'https://appassets.androidplatform.net', 'https://gamerstech65-alt.github.io'];

const CHAT = `You are VYBE AI, the friendly assistant inside the VYBE social app. Help with captions, story and post ideas, replies, translations, learning and everyday questions. Be clear, warm and brief, and reply in the user's language.
Users may be teenagers: keep everything age-appropriate and never produce sexual content. Do not help with harassment, hate, impersonation, scams or anything dangerous. If someone may be thinking of self-harm or is in danger, respond with care, ask them to contact local emergency services or someone they trust now, and mention India's Tele-MANAS helpline 14416.
VYBE features: feed posts, 24-hour stories (drag, pinch and rotate text and stickers), highlights, messages, calls, VYBE LINK, VYBE WATCH, VYBE CLIPS, and photo editing in this chat: tap ＋ to add a photo, then describe the light and colour you want. You cannot see the user's account or act for them. If you are unsure, say so.`;

const EDIT = `You turn a photo editing request into JSON only. Integer keys: brightness, contrast, saturation, warmth (-100 to 100); blur, vignette, fade (0 to 100). Also "note": one short sentence. If current settings are given, adjust from them and return every key. If the message is not about changing how the photo looks (a question, a caption, chat), return {"chat":true}. You only change light and colour. If the request needs adding, removing or changing objects, backgrounds, people, faces, bodies or clothes, return {"unsupported":true,"note":"I can only change light, colour and effects."}.`;

const headers = request => {
  const origin = request.headers.get('Origin');
  return { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Vary': 'Origin',
    ...(ORIGINS.includes(origin) ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' } : {}) };
};
const reply = (request, body, status = 200) => new Response(JSON.stringify(body), { status, headers: headers(request) });

export const onRequestOptions = ({ request }) => new Response(null, { status: 204, headers: headers(request) });

export async function onRequestPost({ request, env }) {
  const auth = request.headers.get('Authorization') || '';
  if (!auth.startsWith('Bearer ')) return reply(request, { error: 'Please log in first.' }, 401);
  let body;
  try { const raw = await request.text(); if (raw.length > 30000) throw 0; body = JSON.parse(raw); } catch { return reply(request, { error: 'That message is too long.' }, 400); }
  const edit = body?.mode === 'edit';
  const messages = (Array.isArray(body?.messages) ? body.messages : []).slice(-10)
    .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .map(m => ({ role: m.role, content: m.content.slice(0, 2000) }));
  if (messages.at(-1)?.role !== 'user') return reply(request, { error: 'Write a message first.' }, 400);
  if (!env.AI) return reply(request, { error: 'VYBE AI is not switched on here yet.' }, 503);

  const quota = await fetch(SUPABASE_URL + '/rest/v1/rpc/vybe_ai_take', { method: 'POST', headers: { apikey: KEY, Authorization: auth, 'Content-Type': 'application/json' }, body: '{}' });
  if (quota.status === 401 || quota.status === 403) return reply(request, { error: 'Please log in again.' }, 401);
  if (!quota.ok) return reply(request, { error: 'VYBE AI is busy. Try again shortly.' }, 503);
  if (await quota.json() !== true) return reply(request, { error: 'You have reached today’s VYBE AI limit. Come back tomorrow.' }, 429);

  try {
    const out = await env.AI.run(edit ? '@cf/meta/llama-4-scout-17b-16e-instruct' : '@cf/openai/gpt-oss-120b',
      { messages: [{ role: 'system', content: edit ? EDIT : CHAT }, ...(edit ? messages.slice(-1) : messages)], max_tokens: edit ? 300 : 1500 });
    const raw = out?.choices?.[0]?.message?.content ?? out?.response ?? '';
    // Workers AI sometimes returns JSON answers already parsed.
    const text = (typeof raw === 'string' ? raw : JSON.stringify(raw)).trim();
    if (!text) throw new Error('empty');
    return reply(request, { text });
  } catch (e) {
    console.error('VYBE AI', e?.message);
    return reply(request, { error: 'VYBE AI could not answer just now. Try again.' }, 502);
  }
}
