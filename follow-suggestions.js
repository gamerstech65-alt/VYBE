import { supabase } from './supabase.js';
(() => {
  const style = document.createElement('style');
  style.textContent = `
    .follow-suggest-panel{padding:16px}
    .follow-suggest-head{display:flex;align-items:center;justify-content:space-between;gap:10px}
    .follow-suggest-head p{margin:4px 0 0;font-size:12px;color:var(--muted)}
    .follow-suggest-list{display:flex;gap:12px;overflow-x:auto;padding:14px 1px 4px;scroll-snap-type:x mandatory}
    .follow-suggest-card{flex:0 0 174px;min-width:0;border:1px solid var(--line);border-radius:15px;padding:14px 12px;text-align:center;background:var(--card);scroll-snap-align:start}
    .follow-suggest-card .avatar{width:58px;height:58px;margin:0 auto 9px;font-size:20px}
    .follow-suggest-name{font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .follow-suggest-handle{font-size:12px;color:var(--muted);margin:3px 0 10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .follow-suggest-bio{font-size:11px;color:var(--muted);height:30px;overflow:hidden;margin-bottom:10px}
    .follow-suggest-card .follow-button{width:100%}
    @media(max-width:650px){.follow-suggest-card{flex-basis:155px}}
  `;
  document.head.appendChild(style);

  let dismissed = new Set();
  let loading = false;

  function makeCard(profile) {
    const card = document.createElement('article');
    card.className = 'follow-suggest-card';
    const avatar = document.createElement('div');
    avatar.className = 'avatar';
    avatar.textContent = (profile.display_name || profile.username || 'V').trim().slice(0,1).toUpperCase();
    const name = document.createElement('div');
    name.className = 'follow-suggest-name';
    name.textContent = profile.display_name || profile.username || 'VYBE member';
    const handle = document.createElement('div');
    handle.className = 'follow-suggest-handle';
    handle.textContent = '@' + (profile.username || 'member');
    const bio = document.createElement('div');
    bio.className = 'follow-suggest-bio';
    bio.textContent = profile.bio || 'Discover this member on VYBE.';
    const follow = document.createElement('button');
    follow.className = 'follow-button';
    follow.textContent = 'Follow';
    follow.addEventListener('click', async () => {
      if (!window.vybeSession?.user?.id) { if (typeof window.toast === 'function') window.toast('Log in to follow people.'); return; }
      follow.disabled = true;
      const { error } = await supabase.from('follows').insert({
        follower_id: window.vybeSession.user.id,
        following_id: profile.id
      });
      if (error) {
        if (error.code === '23505') {
          dismissed.add(profile.id);
          card.remove();
        } else {
          if (typeof toast === 'function') window.toast('Could not follow this member: ' + error.message);
          follow.disabled = false;
        }
        return;
      }
      follow.textContent = 'Following';
      follow.classList.add('following');
      if (typeof toast === 'function') window.toast('You are now following @' + profile.username + ' 💜');
      setTimeout(() => { dismissed.add(profile.id); card.remove(); }, 650);
    });
    card.append(avatar, name, handle, bio, follow);
    return card;
  }

  async function loadFollowSuggestions() {
    const box = document.getElementById('followSuggestionList');
    if (!box || loading || !window.vybeSession?.user?.id) return;
    loading = true;
    box.textContent = 'Finding people for you…';
    const myId = window.vybeSession.user.id;
    try {
      const { data: follows, error: followError } = await supabase
        .from('follows').select('following_id').eq('follower_id', myId);
      if (followError) throw followError;
      const excluded = new Set([myId, ...(follows || []).map(row => row.following_id), ...dismissed]);
      const { data: profiles, error } = await supabase
        .from('profiles').select('id,username,display_name,bio')
        .limit(60);
      if (error) throw error;
      const candidates = (profiles || []).filter(p => p.id && !excluded.has(p.id));
      const selected = candidates.slice(0, 12);
      box.replaceChildren();
      if (!selected.length) {
        box.textContent = 'You’re all caught up. Explore VYBE to find more people.';
      } else {
        selected.forEach(profile => box.appendChild(makeCard(profile)));
      }
    } catch (error) {
      box.textContent = 'Suggestions are temporarily unavailable.';
      console.error('VYBE follow suggestions:', error);
    } finally {
      loading = false;
    }
  }

  function mount() {
    const feedPanel = document.getElementById('feed')?.closest('.panel');
    if (!feedPanel || document.getElementById('followSuggestionPanel')) return;
    const panel = document.createElement('section');
    panel.id = 'followSuggestionPanel';
    panel.className = 'panel follow-suggest-panel';
    const header = document.createElement('div');
    header.className = 'follow-suggest-head';
    const copy = document.createElement('div');
    const title = document.createElement('h3');
    title.className = 'section-title';
    title.style.margin = '0';
    title.textContent = 'People to follow ✨';
    const subtitle = document.createElement('p');
    subtitle.textContent = 'Discover people and fresh perspectives.';
    copy.append(title, subtitle);
    const refresh = document.createElement('button');
    refresh.className = 'small-btn';
    refresh.type = 'button';
    refresh.textContent = 'Refresh';
    refresh.addEventListener('click', () => { dismissed.clear(); loadFollowSuggestions(); });
    header.append(copy, refresh);
    const list = document.createElement('div');
    list.id = 'followSuggestionList';
    list.className = 'follow-suggest-list';
    list.textContent = 'Log in to discover people on VYBE.';
    panel.append(header, list);
    feedPanel.parentNode.insertBefore(panel, feedPanel);
  }

  mount();
  if (window.vybeSession?.user?.id) loadFollowSuggestions();
  if (typeof supabase !== 'undefined' && supabase.auth) {
    supabase.auth.onAuthStateChange((_event, session) => {
      window.vybeSession = session;
      if (session?.user?.id) loadFollowSuggestions();
      else {
        const box = document.getElementById('followSuggestionList');
        if (box) box.textContent = 'Log in to discover people on VYBE.';
      }
    });
  }
  window.loadFollowSuggestions = loadFollowSuggestions;
})();