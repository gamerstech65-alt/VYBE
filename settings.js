// VYBE Settings 2.0: settings service + two-level settings screen.
import { supabase } from "./supabase.js";

const DEFAULTS = { theme: "dark", accent: "violet", text: "normal", motion: false, contrast: false, snap: true, rotate: true, haptic: true };
const ACCENTS = { violet: ["", ""], cyan: ["#0e7490", "#67e8f9"], rose: ["#be185d", "#f9a8d4"], green: ["#047857", "#6ee7b7"] };
const SIZES = { small: 0.92, normal: 1, large: 1.1 };
const dark = matchMedia("(prefers-color-scheme: dark)");
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} }
};
const uid = () => window.vybeSession?.user.id;
const toast = m => window.vybeToast?.(m);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");

function cached() { try { return JSON.parse(store.get("vybePrefs")) || {}; } catch { return {}; } }
let owner = cached().uid || null;
let prefs = { ...DEFAULTS, theme: store.get("vybeTheme") || DEFAULTS.theme, ...cached().prefs };

function apply() {
  const root = document.documentElement;
  const theme = prefs.theme === "system" ? (dark.matches ? "dark" : "light") : prefs.theme;
  window.applyTheme?.(theme);
  const colour = (ACCENTS[prefs.accent] || ACCENTS.violet)[theme === "dark" ? 1 : 0];
  colour ? root.style.setProperty("--purple", colour) : root.style.removeProperty("--purple");
  root.style.zoom = SIZES[prefs.text] || 1;
  root.classList.toggle("vybe-still", !!prefs.motion);
  root.classList.toggle("vybe-contrast", !!prefs.contrast);
}
const cache = () => store.set("vybePrefs", JSON.stringify({ uid: owner, prefs }));
async function save(change) {
  prefs = { ...prefs, ...change }; owner = uid() || owner; apply(); cache();
  if (!uid()) return;
  const { error } = await supabase.from("user_settings").upsert({ user_id: uid(), prefs, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) toast("Saved on this device only: " + error.message);
}
// Touch settings used by the story editor.
window.vyTouchPrefs = () => ({ snap: prefs.snap !== false, rotate: prefs.rotate !== false, haptic: prefs.haptic !== false });
window.vySetTouch = (key, value) => save({ [key]: !!value });
async function load() {
  const id = uid(); if (!id) return;
  const { data, error } = await supabase.from("user_settings").select("prefs").eq("user_id", id).maybeSingle();
  if (error) return;
  const server = data?.prefs && Object.keys(data.prefs).length ? data.prefs : null;
  // Another account's cached look must not carry over.
  if (server) prefs = { ...DEFAULTS, ...server };
  else if (owner && owner !== id) prefs = { ...DEFAULTS };
  owner = id; apply(); cache();
}

const toggle = (key, title, note, on) => `<label class="vs-row" data-search="${title} ${note}"><span><b>${title}</b><small>${note}</small></span><input type="checkbox" role="switch" data-set="${key}" ${on ? "checked" : ""}></label>`;
const select = (key, title, note, value, options) => `<label class="vs-row" data-search="${title} ${note}"><span><b>${title}</b><small>${note}</small></span><select data-set="${key}">${options.map(([v, l]) => `<option value="${v}" ${v === value ? "selected" : ""}>${l}</option>`).join("")}</select></label>`;
const action = (key, title, note, danger) => `<button type="button" class="vs-row${danger ? " vs-danger" : ""}" data-act="${key}" data-search="${title} ${note}"><span><b>${title}</b><small>${note}</small></span><i>›</i></button>`;

const line = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const PAGES = {
  account: { icon: line('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>'), title: "Account & identity", words: "edit profile switch account download data log out devices", body: () =>
    action("edit", "Edit profile", "Name, bio and account type") + action("switch", "Switch account", "Use another saved account") +
    (window.VybeNative ? "" : action("download", "Download my data", "Your profile, posts and messages as a file")) +
    action("others", "Log out other devices", "Keeps you signed in here", true) + action("logout", "Log out", "Sign out on this device", true) },
  appearance: { icon: line('<circle cx="12" cy="12" r="9"/><path d="M12 3v18M12 7l6 3M12 12l8 3"/>'), title: "Appearance", words: "theme dark light system accent colour text size animation", body: () =>
    select("theme", "Theme", "Midnight Aurora or Lavender Cloud", prefs.theme, [["dark", "Midnight Aurora"], ["light", "Lavender Cloud"], ["system", "System default"]]) +
    select("accent", "Accent colour", "Highlights and links", prefs.accent, [["violet", "Electric Violet"], ["cyan", "Aurora Cyan"], ["rose", "Rose"], ["green", "Green"]]) +
    toggle("splash", "Opening animation", "On this device", !store.get("vybeNoSplash")) },
  privacy: { icon: line('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'), title: "Privacy & security", words: "private follow requests message call blocked accounts", body: ctx =>
    toggle("private", "Private account", "You approve who follows you", ctx.isPrivate) + `<div id="vsRequests"></div>` +
    select("dm", "Who can message and call me", "People you have messaged can always reply", ctx.dm, [["everyone", "Everyone"], ["following", "People I follow"]]) +
    `<h4>Blocked accounts</h4><div id="vsBlocked" class="vs-empty">None</div>` },
  notifications: { icon: line('<path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>'), title: "Notifications", words: "message alerts push", body: () => window.VybeNative
    ? toggle("push", "Message alerts", "On this phone", !store.get("vybePushOff"))
    : `<p class="vs-empty">Message alerts are available in the Android app.</p>` },
  accessibility: { icon: line('<circle cx="12" cy="4" r="2"/><path d="M5 9h14M12 9v5m0 0-4 7m4-7 4 7"/>'), title: "Accessibility", words: "text size reduce motion high contrast", body: () =>
    select("text", "Text size", "Makes the whole interface larger or smaller", prefs.text, [["small", "Small"], ["normal", "Default"], ["large", "Large"]]) +
    toggle("motion", "Reduce motion", "Turns off transitions", prefs.motion) + toggle("contrast", "High contrast", "Stronger secondary text and lines", prefs.contrast) },
  touch: { icon: line('<path d="M9 11V5a1.5 1.5 0 0 1 3 0v5l5 1.5c1.3.4 2 1.4 1.8 2.7L18 20h-7l-5-6c-.8-1.2.8-2.5 2-1.3z"/>'), title: "Stories & touch", words: "story gesture drag pinch rotate snap vibration haptic", body: () =>
    toggle("snap", "Snap to centre", "Guides help you line things up", prefs.snap !== false) + toggle("rotate", "Two-finger rotate", "Twist text and stickers", prefs.rotate !== false) +
    toggle("haptic", "Vibration", "A light tap when something snaps", prefs.haptic !== false) },
  about: { icon: line('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/>'), title: "About VYBE", words: "version what's new", body: () =>
    `<p><b>VYBE Community</b><br><span class="vs-empty">Your space. Your rules. Your VYBE.</span></p><h4>What's new</h4><p>Settings 2.0, follow requests, blocking, and message controls.</p>` }
};

let screen = null, context = {};
function shell(title, html) {
  screen.innerHTML = `<div class="vs-in"><header><button type="button" class="vs-back" aria-label="Back">←</button><h2>${title}</h2></header>${html}</div>`;
  screen.querySelector(".vs-back").onclick = () => history.back();
  screen.scrollTop = 0;
}
function home() {
  const name = window.vybeUsername || "";
  shell("Settings", `<input class="vs-search" type="search" placeholder="Search settings" aria-label="Search settings">
    <button type="button" class="vs-profile" data-act="edit"><span class="vs-avatar">${esc(name.slice(0, 1).toUpperCase())}</span><span><b>${esc(context.name || name)}</b><small>@${esc(name)} · ${context.isPrivate ? "Private" : "Public"} account</small></span><i>Manage</i></button>
    <div class="vs-quick">${["appearance", "notifications", "privacy"].map(k => `<button type="button" data-page="${k}"><span>${PAGES[k].icon}</span>${PAGES[k].title.split(" ")[0]}</button>`).join("")}</div>
    <nav>${Object.entries(PAGES).map(([k, p]) => `<button type="button" class="vs-row" data-page="${k}" data-search="${p.title} ${p.words}"><span><b>${p.icon} ${p.title}</b></span><i>›</i></button>`).join("")}</nav>`);
  screen.querySelector(".vs-search").oninput = e => {
    const q = e.target.value.trim().toLowerCase();
    screen.querySelectorAll("nav .vs-row").forEach(r => r.hidden = !r.dataset.search.toLowerCase().includes(q));
  };
}
async function page(key) {
  shell(PAGES[key].title, PAGES[key].body(context));
  if (key !== "privacy") return;
  window.showFollowRequests?.(screen.querySelector("#vsRequests"));
  const { data } = await supabase.from("blocks").select("blocked_id").eq("blocker_id", uid());
  if (!data?.length) return;
  const { data: people } = await supabase.from("profiles").select("id,username").in("id", data.map(b => b.blocked_id));
  const box = screen?.querySelector("#vsBlocked"); if (!box) return;
  box.textContent = "";
  (people || []).forEach(person => {
    const row = document.createElement("div"); row.className = "vs-row";
    row.innerHTML = `<b>@${esc(person.username)}</b><button type="button" class="btn soft">Unblock</button>`;
    row.querySelector("button").onclick = async () => {
      const { error } = await supabase.from("blocks").delete().eq("blocker_id", uid()).eq("blocked_id", person.id);
      error ? toast("Could not unblock: " + error.message) : row.remove();
    };
    box.append(row);
  });
}
function show() {
  const key = history.state?.vybeSettings;
  if (key === undefined) { screen?.remove(); screen = null; document.body.style.overflow = ""; return; }
  if (!screen) { screen = document.createElement("div"); screen.id = "vybeSettings"; screen.onclick = click; screen.onchange = change; document.body.append(screen); document.body.style.overflow = "hidden"; }
  key === "home" ? home() : page(key);
}
const go = key => { history.pushState({ vybeSettings: key }, ""); show(); };
const leave = then => { const steps = history.state?.vybeSettings === "home" ? 1 : 2; addEventListener("popstate", () => setTimeout(then), { once: true }); history.go(-steps); };

async function download() {
  const id = uid(), own = (t, col) => supabase.from(t).select("*").eq(col, id);
  const results = await Promise.all([own("profiles", "id"), own("posts", "user_id"), supabase.from("messages").select("*").or(`sender_id.eq.${id},receiver_id.eq.${id}`), own("follows", "follower_id")]);
  if (results.some(r => r.error)) return toast("Could not collect your data. Try again.");
  const [profile, posts, messages, following] = results.map(r => r.data);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ profile, posts, messages, following }, null, 2)], { type: "application/json" }));
  a.download = "vybe-my-data.json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
async function click(e) {
  const to = e.target.closest("[data-page]"); if (to) return go(to.dataset.page);
  const act = e.target.closest("[data-act]")?.dataset.act; if (!act) return;
  if (act === "edit") return leave(window.editMyProfile);
  if (act === "switch") return leave(window.openAccounts);
  if (act === "logout" && confirm("Log out of this device?")) return window.logOut();
  if (act === "download") return download();
  if (act === "others" && confirm("Log out every other device? They may stay signed in for up to an hour.")) {
    const { error } = await supabase.auth.signOut({ scope: "others" });
    toast(error ? "Could not log out others: " + error.message : "Other devices logged out.");
  }
}
async function change(e) {
  const el = e.target, key = el.dataset.set; if (!key) return;
  const value = el.type === "checkbox" ? el.checked : el.value;
  const undo = error => { toast("Could not save: " + error.message); if (el.type === "checkbox") el.checked = !value; };
  if (["theme", "accent", "text", "motion", "contrast", "snap", "rotate", "haptic"].includes(key)) return save({ [key]: value });
  if (key === "splash") return store.set("vybeNoSplash", value ? null : "1");
  if (key === "private") {
    const { error } = await supabase.from("profiles").update({ is_private: value }).eq("id", uid());
    return error ? undo(error) : (context.isPrivate = value, toast("Saved."));
  }
  if (key === "dm") {
    const { error } = await supabase.from("user_settings").upsert({ user_id: uid(), dm_from: value }, { onConflict: "user_id" });
    return error ? undo(error) : (context.dm = value, toast("Saved."));
  }
  if (key === "push") {
    store.set("vybePushOff", value ? null : "1");
    if (value) return window.syncVybePushToken(uid());
    const token = window.VybeNative.getFcmToken?.();
    if (token) { const { error } = await supabase.from("device_tokens").delete().eq("token", token); if (error) undo(error); }
  }
}

window.openSettings = async () => {
  if (!uid()) return toast("Please log in first.");
  const [p, s] = await Promise.all([
    supabase.from("profiles").select("display_name,is_private").eq("id", uid()).maybeSingle(),
    supabase.from("user_settings").select("dm_from").eq("user_id", uid()).maybeSingle()
  ]);
  context = { name: p.data?.display_name, isPrivate: !!p.data?.is_private, dm: s.data?.dm_from || "everyone" };
  go("home");
};
addEventListener("popstate", () => { if (screen || history.state?.vybeSettings !== undefined) show(); });
dark.addEventListener("change", () => prefs.theme === "system" && apply());
document.getElementById("themeBtn")?.addEventListener("click", () => save({ theme: document.documentElement.dataset.theme }));

const style = document.createElement("style");
style.textContent = `
#vybeSettings{position:fixed;inset:0;z-index:900;overflow:auto;background:var(--bg);color:var(--ink)}
.vs-in{max-width:620px;margin:0 auto;padding:16px 18px 60px;animation:vsIn .22s ease both}
@keyframes vsIn{from{opacity:0;translate:14px 0}}
.vs-in header{display:flex;align-items:center;gap:12px}.vs-in h2{margin:8px 0}.vs-in h4{margin:22px 0 4px;color:var(--muted)}
.vs-back{border:0;background:none;color:inherit;font-size:24px;padding:6px 10px 6px 0;cursor:pointer}
.vs-search{width:100%;box-sizing:border-box;margin:10px 0 16px;padding:13px 16px;border:0;border-radius:16px;background:var(--card);color:inherit;font:inherit}
.vs-profile{display:flex;width:100%;align-items:center;gap:13px;padding:14px;border:0;border-radius:20px;background:var(--card);color:inherit;text-align:left;font:inherit}
.vs-profile span:nth-child(2){flex:1}.vs-profile i{font-style:normal;color:var(--purple)}
.vs-avatar{width:48px;height:48px;border-radius:50%;display:grid;place-items:center;background:var(--purple);color:var(--bg);font-weight:800;font-size:20px}
.vs-in svg{width:20px;height:20px;vertical-align:-4px;margin-right:8px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}.vs-quick svg{display:block;margin:0 auto 6px}
.vs-in small{display:block;color:var(--muted);margin-top:2px}
.vs-quick{display:flex;gap:10px;margin:14px 0}.vs-quick button{flex:1;border:0;border-radius:18px;background:var(--card);color:inherit;padding:12px 4px;font:inherit;font-size:13px}.vs-quick span{display:block;font-size:22px}
.vs-row{display:flex;width:100%;box-sizing:border-box;justify-content:space-between;align-items:center;gap:14px;padding:15px 2px;border:0;border-bottom:1px solid var(--line);background:none;color:inherit;text-align:left;font:inherit;cursor:pointer}
.vs-row[hidden]{display:none}.vs-row i{font-style:normal;color:var(--muted)}.vs-row select{max-width:46%;padding:9px;border:1px solid var(--line);border-radius:12px;background:var(--card);color:inherit;font:inherit}
.vs-row input{width:22px;height:22px;accent-color:var(--purple)}.vs-danger b{color:#e11d48}.vs-empty{color:var(--muted)}
html.vybe-still *{animation-duration:.01ms!important;animation-delay:0s!important;transition:none!important;scroll-behavior:auto!important}
html.vybe-still #vybeSplash{display:none}
html.vybe-contrast{--muted:#57516b;--line:#b9b0d6}html.vybe-contrast[data-theme=dark]{--muted:#d3ccef;--line:#6d60a0}`;
document.head.append(style);
apply();
window.addEventListener("vybe-signed-in", load);
if (uid()) load();
