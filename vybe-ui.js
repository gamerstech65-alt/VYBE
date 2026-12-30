// VYBE signature icons, motion and the Stories tab. Loaded before the app module.
(() => {
  // Violet linework follows the text colour; paths with class "vy-a" are the cyan signature stroke.
  const P = {
    home: '<path d="M3.5 10.5 12 3.5l8.5 7V20a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1z"/><path d="M9.5 21v-6h5v6"/><path class="vy-a" d="M16.5 4.8 19 6.9"/>',
    messages: '<path d="M16 4.5H4.5v13H7V21l4.5-3.5h8V9"/><path d="M8 9.5h8M8 13h5"/><path class="vy-a" d="M17 3h4v4"/>',
    stories: '<circle cx="12" cy="12" r="8.5"/><path d="m10 8.5 5.5 3.5-5.5 3.5z"/><path class="vy-a" d="M18 5.9a8.5 8.5 0 0 1 2.3 4.3"/>',
    corner: '<circle cx="12" cy="6" r="3"/><circle cx="5.5" cy="17.5" r="2.5"/><circle cx="18.5" cy="17.5" r="2.5"/><path d="M10.5 8.6 6.8 15.3M13.5 8.6l3.7 6.7M8 17.5h8"/><path class="vy-a" d="M10.7 6h2.6"/>',
    profile: '<circle cx="10.5" cy="8" r="4"/><path d="M3.5 21a7 7 0 0 1 14 0"/><path class="vy-a" d="m16.5 6 2.5-2.5L21.5 6"/>',
    search: '<circle cx="10.5" cy="10.5" r="7"/><path d="m15.8 15.8 4.7 4.7"/><path class="vy-a" d="M7.8 10.5h5.4"/>',
    notifications: '<path d="M18 9a6 6 0 0 0-12 0c0 6-2.5 6.5-2.5 8.5h17C20.5 15.5 18 15 18 9zM12 3V1.8"/><path class="vy-a" d="M9.8 21.2h4.4"/>',
    like: '<path d="M12 20.5S3.5 15.5 3.5 9.3A4.8 4.8 0 0 1 12 6.4a4.8 4.8 0 0 1 8.5 2.9c0 6.2-8.5 11.2-8.5 11.2z"/><path class="vy-a" d="M7 12h3l1.5-3 2 5 1.3-2H17"/>',
    comment: '<path d="M16 4.5H4v13h3V21l4.5-3.5H20V9M8 9.5h7M8 13h8"/><circle class="vy-a" cx="19" cy="5" r="2.3"/>',
    share: '<path d="M21 3 3 10.500l7.5 3 3 7.500z"/><path class="vy-a" d="m10.5 13.5 4.5-4.5"/>',
    bookmark: '<path d="M6 3.5h12V21l-6-4.500L6 21z"/><path class="vy-a" d="M9.5 7.500h5"/>',
    microphone: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.500V21M8.5 21h7"/><path class="vy-a" d="M12 6v4"/>',
    settings: '<path d="m9.7 3 .500 2.2-2 1.2-2.2-.700-2.3 4 1.7 1.500v1.600l-1.7 1.5 2.3 4 2.2-.700 2 1.2-.500 2.200h4.600l-.500-2.2 2-1.2 2.2.700 2.3-4-1.7-1.500v-1.600l1.7-1.5-2.3-4-2.2.700-2-1.2.500-2.200z"/><circle class="vy-a" cx="12" cy="12" r="2.8"/>',
    clips: '<rect x="3" y="4" width="18" height="16" rx="5"/><path d="m10 9 5 3-5 3z"/><path class="vy-a" d="M7 4.3h4"/>',
    create: '<rect x="3" y="3" width="18" height="18" rx="6"/><path d="M12 8v8M8 12h8"/><path class="vy-a" d="M16.500 3.500a6 6 0 0 1 4 4"/>',
    admin: '<path d="M12 3 4.500 6v5.500c0 4.500 3 7.800 7.500 9.500 4.500-1.700 7.500-5 7.500-9.500V6z"/><path class="vy-a" d="m8.800 12 2.300 2.300 4.200-4.300"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    pause: '<path d="M8.500 5v14M15.500 5v14"/>',
    play: '<path d="m8 5 11 7-11 7z"/>',
    more: '<path d="M5 12h.01M12 12h.01M19 12h.01"/>',
    sound: '<path d="M4 9v6h4l5 4V5L8 9z"/><path class="vy-a" d="M16.500 8.500a5 5 0 0 1 0 7"/>',
    muted: '<path d="M4 9v6h4l5 4V5L8 9z"/><path class="vy-a" d="m16.500 9.500 5 5m0-5-5 5"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2.500M12 19.500V22M2 12h2.500M19.5 12H22M4.9 4.900l1.8 1.800M17.3 17.300l1.8 1.800M4.9 19.100l1.8-1.800M17.3 6.700l1.8-1.8"/>',
    moon: '<path d="M20 14.500A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.500z"/>'
  };
  const icon = name => '<svg class="vy vy-' + name + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + P[name] + '</svg>';

  // Replays a one-shot animation.
  const play = (el, cls) => {
    if (!el) return;
    el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
    el.addEventListener('animationend', () => el.classList.remove(cls), { once: true });
  };

  // Put a signature icon into a control, only when it is not already there (safe under MutationObserver).
  const set = (el, name) => {
    if (!el || el.querySelector(':scope > .vy-' + name)) return;
    const old = el.querySelector(':scope > svg');
    if (old) old.outerHTML = icon(name); else el.innerHTML = icon(name);
  };

  const slots = [
    ['[data-view=home] > span', 'home'], ['[data-view=messages] > span', 'messages'],
    ['[data-view=stories] > span', 'stories'], ['.side-link[data-view=notifications] > span', 'notifications'],
    ['.side-link[data-view=explore] > span', 'search'], ['.bottomnav [data-view=profile] > span', 'profile'],
    ['#productSwitcherTrigger', 'corner'], ['.side-corner > span', 'corner'],
    ['.side-link[onclick^="openSettings"] > span', 'settings'],
    ['[data-view=clips] > span', 'clips'], ['.bottomnav [data-view=create] > span', 'create'], ['#adminModeBtn', 'admin'],
    ['#headerExplore', 'search'], ['#headerAlerts', 'notifications'], ['#chatMic', 'microphone']
  ];
  const paint = () => slots.forEach(([selector, name]) => document.querySelectorAll(selector).forEach(el => set(el, name)));

  const themeIcon = () => set(document.getElementById('themeBtn'), document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon');

  // The Stories strip lives on Home; the Stories tab borrows the same element so there is one source of truth.
  function placeStories(name) {
    const panel = document.getElementById('storiesPanel');
    const host = document.getElementById(name === 'stories' ? 'view-stories' : 'view-home');
    if (panel && host && panel.parentElement !== host) host.prepend(panel);
    if (name === 'stories') {
      document.getElementById('storiesLogin').hidden = !!window.vybeSession;
      window.vybeLoadStories?.();
    }
  }

  const go = window.goView;
  window.goView = name => {
    const before = document.querySelector('.view.active')?.id;
    go(name);
    placeStories(name);
    if (before !== 'view-' + name) document.querySelectorAll('[data-view="' + name + '"]').forEach(b => play(b, 'vy-arrive'));
  };

  const theme = window.applyTheme;
  window.applyTheme = t => { theme(t); themeIcon(); };

  window.vyIcon = icon;
  window.vyPop = el => play(el, 'vy-pop');
  window.vyRing = () => document.querySelectorAll('#headerAlerts, .side-link[data-view=notifications]').forEach(el => play(el, 'vy-ring'));

  paint(); themeIcon();
  new MutationObserver(paint).observe(document.body, { childList: true, subtree: true });
})();
