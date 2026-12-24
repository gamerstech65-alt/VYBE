import { supabase } from "./supabase.js";
import { youtubeEmbedUrl } from "./video-url.js";

const el = id => document.getElementById(id);
const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const currentUser = () => window.vybeSession?.user || null;
const notify = message => window.toast ? window.toast(message) : alert(message);

let activeLinkId = null;
let activeWatchId = null;
let linkChannel = null;
let watchChannel = null;

function clearLinkSubscription(){
  if(linkChannel) void supabase.removeChannel(linkChannel);
  linkChannel=null;
  activeLinkId=null;
}
function clearWatchSubscription(){
  if(watchChannel) void supabase.removeChannel(watchChannel);
  watchChannel=null;
  activeWatchId=null;
  const player=el("watchPlayer");
  if(player) player.src="";
}
function clearRoomSubscriptions(){
  clearLinkSubscription();
  clearWatchSubscription();
  const linkPanel=el("linkRoomPanel"),watchPanel=el("watchRoomPanel");
  if(linkPanel) linkPanel.hidden=true;
  if(watchPanel) watchPanel.hidden=true;
  for(const id of ["linkList","watchList","linkChatLog","watchChatLog","watchInviteDisplay"]){
    const node=el(id);
    if(node)node.textContent="";
  }
}
window.vybeCleanupRooms=clearRoomSubscriptions;

function requireRoomLogin(){
  if(!currentUser()){notify("Please log in first.");return false;}
  return true;
}
function roomTime(value){return new Date(value).toLocaleString();}

async function loadLinkExperiences(){
  if(!requireRoomLogin()) return;
  const userId=currentUser().id;
  const box=el("linkList");
  box.innerHTML='<div class="empty">Loading public experiences…</div>';
  const {data,error}=await supabase.from("link_experiences")
    .select("id,title,description,created_by,created_at")
    .eq("is_active",true).order("created_at",{ascending:false}).limit(50);
  if(currentUser()?.id!==userId)return;
  if(error){box.innerHTML='<div class="empty">Could not load LINK experiences. Run VYBE_LINK_WATCH.sql in Supabase first.</div>';return;}
  if(!data?.length){box.innerHTML='<div class="empty">No public experiences yet. Create the first one!</div>';return;}
  box.innerHTML="";
  for(const room of data){
    const card=document.createElement("div");card.className="room-card";
    card.innerHTML='<h3>'+esc(room.title)+'</h3><p>'+esc(room.description||"Open experience")+'</p><div class="room-card-actions"><button class="btn primary">Join experience</button><span class="muted" style="font-size:12px">'+roomTime(room.created_at)+'</span></div>';
    card.querySelector("button").onclick=()=>openLinkExperience(room);
    box.append(card);
  }
}

async function createLinkExperience(event){
  event.preventDefault();
  if(!requireRoomLogin())return;
  const form=event.currentTarget,button=form.querySelector("button[type=submit]");
  const title=form.elements.namedItem("title").value.trim(),description=form.elements.namedItem("description").value.trim();
  if(title.length<3){notify("Give your experience a title (at least 3 characters).");return;}
  button.disabled=true;
  const {data,error}=await supabase.from("link_experiences")
    .insert({title,description,created_by:currentUser().id})
    .select("id,title,description,created_by,created_at").single();
  button.disabled=false;
  if(error){notify("Could not create experience: "+error.message);return;}
  form.reset();notify("Your public VIBE LINK experience is live!");
  await loadLinkExperiences();openLinkExperience(data);
}

async function openLinkExperience(room){
  if(!requireRoomLogin())return;
  const userId=currentUser().id;
  activeLinkId=room.id;
  const mode=confirm("Join anonymously?\n\nOK = Anonymous\nCancel = Use your VYBE identity");
  const identity_mode=mode?"anonymous":"real";
  const {error:joinError}=await supabase.from("link_participants").upsert(
    {experience_id:room.id,user_id:userId,identity_mode},
    {onConflict:"experience_id,user_id"}
  );
  if(joinError){if(activeLinkId===room.id)activeLinkId=null;notify("Could not join experience: "+joinError.message);return;}
  if(activeLinkId!==room.id||currentUser()?.id!==userId)return;
  el("linkRoomTitle").textContent=room.title;
  el("linkRoomDescription").textContent=room.description||"A public VIBE LINK experience.";
  el("linkRoomPanel").hidden=false;
  el("linkRoomPanel").scrollIntoView({behavior:"smooth",block:"start"});
  clearLinkSubscription();
  activeLinkId=room.id;
  await loadLinkMessages();
  if(activeLinkId!==room.id||currentUser()?.id!==userId)return;
  linkChannel=supabase.channel("link-"+room.id)
    .on("postgres_changes",{event:"INSERT",schema:"public",table:"link_messages",filter:"experience_id=eq."+room.id},loadLinkMessages)
    .subscribe();
}
async function loadLinkMessages(){
  const roomId=activeLinkId;
  if(!roomId||!currentUser())return;
  const box=el("linkChatLog");box.innerHTML='<div class="muted">Loading chat…</div>';
  const {data,error}=await supabase.from("link_messages")
    .select("id,user_id,identity_label,content,created_at")
    .eq("experience_id",roomId).order("created_at",{ascending:true}).limit(150);
  if(activeLinkId!==roomId)return;
  if(error){box.textContent="Could not load chat: "+error.message;return;}
  box.innerHTML="";
  (data||[]).forEach(m=>{
    const line=document.createElement("div");line.className="room-chat-line";
    line.innerHTML="<b>"+esc(m.identity_label||"VYBE member")+"</b>"+esc(m.content);
    box.append(line);
  });
  if(!data?.length)box.innerHTML='<div class="empty">Say hello and start the conversation 👋</div>';
  box.scrollTop=box.scrollHeight;
}
async function sendLinkMessage(event){
  event.preventDefault();if(!activeLinkId||!requireRoomLogin())return;
  const roomId=activeLinkId,user=currentUser(),input=el("linkMessageInput"),content=input.value.trim();if(!content)return;
  const {data:participant}=await supabase.from("link_participants")
    .select("identity_mode").eq("experience_id",roomId).eq("user_id",user.id).maybeSingle();
  if(activeLinkId!==roomId||currentUser()?.id!==user.id)return;
  const label=participant?.identity_mode==="anonymous"?"Anonymous":(window.vybeUsername||user.user_metadata?.username||"VYBE member");
  const {error}=await supabase.from("link_messages").insert({experience_id:roomId,user_id:user.id,identity_label:label,content});
  if(error){notify("Message failed: "+error.message);return;}
  input.value="";await loadLinkMessages();
}

const youtubeEmbed = youtubeEmbedUrl;
async function loadWatchRooms(){
  if(!requireRoomLogin())return;
  const userId=currentUser().id;
  const box=el("watchList");box.innerHTML='<div class="empty">Loading Watch Rooms…</div>';
  const {data,error}=await supabase.from("watch_rooms")
    .select("id,title,video_url,is_private,created_by,created_at")
    .order("created_at",{ascending:false}).limit(50);
  if(currentUser()?.id!==userId)return;
  if(error){box.innerHTML='<div class="empty">Could not load Watch Rooms. Run VYBE_LINK_WATCH.sql in Supabase first.</div>';return;}
  if(!data?.length){box.innerHTML='<div class="empty">No Watch Rooms yet. Create a public or private room.</div>';return;}
  box.innerHTML="";
  data.forEach(room=>{
    const card=document.createElement("div");card.className="room-card";
    card.innerHTML='<h3>'+esc(room.title)+' '+(room.is_private?'🔒':'🌐')+'</h3><p>'+(room.is_private?'Private Watch Room':'Public Watch Room')+' · '+roomTime(room.created_at)+'</p><div class="room-card-actions"><button class="btn primary">'+(room.is_private?'Open room':'Join room')+'</button></div>';
    card.querySelector("button").onclick=async()=>{
      let code=null;
      if(room.is_private&&room.created_by!==currentUser().id)code=prompt("Enter the private room invite code:");
      if(room.is_private&&room.created_by!==currentUser().id&&!code)return;
      const {error:joinError}=await supabase.rpc("vybe_join_watch_room",{p_room_id:room.id,p_invite_code:code});
      if(joinError){notify(joinError.message);return;}
      openWatchRoom(room);
    };
    box.append(card);
  });
}
async function createWatchRoom(event){
  event.preventDefault();if(!requireRoomLogin())return;
  const form=event.currentTarget,button=form.querySelector("button[type=submit]");
  const title=form.elements.namedItem("title").value.trim(),video_url=form.elements.namedItem("video_url").value.trim();
  const is_private=form.elements.namedItem("visibility").value==="private",invite_code=form.elements.namedItem("invite_code").value.trim();
  if(!youtubeEmbed(video_url)){notify("Enter a valid video URL beginning with https://");return;}
  if(is_private&&invite_code.length<4){notify("Private room invite code must be at least 4 characters.");return;}
  button.disabled=true;
  const {data,error}=await supabase.from("watch_rooms")
    .insert({title,video_url,is_private,invite_code:is_private?invite_code:null,created_by:currentUser().id})
    .select("id,title,video_url,is_private,created_by,created_at").single();
  if(error){button.disabled=false;notify("Could not create Watch Room: "+error.message);return;}
  const {error:memberError}=await supabase.rpc("vybe_join_watch_room",{p_room_id:data.id,p_invite_code:null});
  button.disabled=false;
  if(memberError){notify("Room created, but owner join failed: "+memberError.message);return;}
  form.reset();notify(is_private?"Private Watch Room created. Share its invite code with friends.":"Public Watch Room created!");
  await loadWatchRooms();openWatchRoom(data);
  if(is_private)notify("Private room invite code: "+invite_code);
}
async function joinPrivateByCode(){
  if(!requireRoomLogin())return;
  const code=el("watchInviteCode").value.trim();if(!code){notify("Enter an invite code.");return;}
  const {data,error}=await supabase.rpc("vybe_join_watch_room_by_code",{p_invite_code:code});
  if(error){notify(error.message);return;}
  el("watchInviteCode").value="";await loadWatchRooms();
  const {data:room, error:roomError}=await supabase.from("watch_rooms").select("id,title,video_url,is_private,created_by,created_at").eq("id",data.room_id).single();
  if(roomError){notify(roomError.message);return;}openWatchRoom(room);
}
async function openWatchRoom(room){
  if(!requireRoomLogin())return;
  const userId=currentUser().id;
  activeWatchId=room.id;
  const {data:latest,error}=await supabase.from("watch_rooms")
    .select("id,title,video_url,is_private,created_by,invite_code").eq("id",room.id).single();
  if(error){notify(error.message);return;}
  if(currentUser()?.id!==userId||activeWatchId!==room.id)return;
  el("watchRoomTitle").textContent=latest.title;
  el("watchRoomPanel").hidden=false;
  el("watchPlayer").src=youtubeEmbed(latest.video_url)||"";
  const owner=latest.created_by===userId;
  const {data:member}=await supabase.from("watch_room_members").select("role").eq("room_id",room.id).eq("user_id",userId).maybeSingle();
  if(currentUser()?.id!==userId||activeWatchId!==room.id)return;
  if(!owner&&!member){notify("You must join this Watch Room before opening it.");activeWatchId=null;el("watchRoomPanel").hidden=true;el("watchPlayer").src="";return;}
  const canControl=owner||["owner","moderator"].includes(member?.role);
  el("watchControlPanel").hidden=!canControl;
  el("watchVideoUrl").value=latest.video_url;
  el("watchInviteDisplay").textContent=owner&&latest.is_private?"Invite code: "+latest.invite_code:"";
  el("watchModeratorPanel").hidden=!owner;
  el("watchRoomPanel").scrollIntoView({behavior:"smooth",block:"start"});
  if(watchChannel)void supabase.removeChannel(watchChannel);
  watchChannel=null;
  await loadWatchMessages();
  if(activeWatchId!==room.id||currentUser()?.id!==userId)return;
  watchChannel=supabase.channel("watch-"+room.id)
    .on("postgres_changes",{event:"INSERT",schema:"public",table:"watch_room_messages",filter:"room_id=eq."+room.id},loadWatchMessages)
    .subscribe();
}
async function loadWatchMessages(){
  const roomId=activeWatchId;
  if(!roomId||!currentUser())return;
  const box=el("watchChatLog");box.innerHTML='<div class="muted">Loading chat…</div>';
  const {data,error}=await supabase.from("watch_room_messages").select("id,user_id,content,created_at").eq("room_id",roomId).order("created_at",{ascending:true}).limit(150);
  if(activeWatchId!==roomId)return;
  if(error){box.textContent="Could not load chat: "+error.message;return;}
  const ids=[...new Set((data||[]).map(m=>m.user_id))];
  const {data:profiles}=ids.length?await supabase.from("profiles").select("id,username,display_name").in("id",ids):{data:[]};
  if(activeWatchId!==roomId)return;
  const names=new Map((profiles||[]).map(p=>[p.id,p.display_name||p.username]));
  box.innerHTML="";
  (data||[]).forEach(m=>{const line=document.createElement("div");line.className="room-chat-line";line.innerHTML="<b>"+esc(names.get(m.user_id)||"VYBE member")+"</b>"+esc(m.content);box.append(line);});
  if(!data?.length)box.innerHTML='<div class="empty">Chat with everyone in this Watch Room.</div>';
  box.scrollTop=box.scrollHeight;
}
async function sendWatchMessage(event){
  event.preventDefault();if(!activeWatchId||!requireRoomLogin())return;
  const input=el("watchMessageInput"),content=input.value.trim();if(!content)return;
  const {error}=await supabase.from("watch_room_messages").insert({room_id:activeWatchId,user_id:currentUser().id,content});
  if(error){notify(error.message);return;}input.value="";await loadWatchMessages();
}
async function updateWatchVideo(event){
  event.preventDefault();if(!activeWatchId)return;
  const url=el("watchVideoUrl").value.trim(),embed=youtubeEmbed(url);
  if(!embed){notify("Enter a valid https video URL.");return;}
  const {error}=await supabase.from("watch_rooms").update({video_url:url}).eq("id",activeWatchId);
  if(error){notify("Only the room owner or appointed moderators can change the video.");return;}
  el("watchPlayer").src=embed;notify("Watch Room video updated for everyone.");
}
async function appointModerator(event){
  event.preventDefault();if(!activeWatchId)return;
  const username=el("watchModeratorUserId").value.trim().replace(/^@/,"").toLowerCase();
  if(!/^[a-z0-9_]{3,20}$/.test(username)){notify("Enter a valid VYBE username.");return;}
  const {data:profile,error:lookupError}=await supabase.from("profiles").select("id,username").eq("username",username).maybeSingle();
  if(lookupError||!profile){notify("Could not find that VYBE user.");return;}
  const {error}=await supabase.rpc("vybe_set_watch_moderator",{p_room_id:activeWatchId,p_user_id:profile.id,p_make_moderator:true});
  if(error){notify(error.message);return;}
  el("watchModeratorUserId").value="";notify("@"+profile.username+" is now a moderator.");
}

document.addEventListener("DOMContentLoaded",()=>{
  el("linkCreateForm")?.addEventListener("submit",createLinkExperience);
  el("linkMessageForm")?.addEventListener("submit",sendLinkMessage);
  el("watchCreateForm")?.addEventListener("submit",createWatchRoom);
  el("watchMessageForm")?.addEventListener("submit",sendWatchMessage);
  el("watchVideoForm")?.addEventListener("submit",updateWatchVideo);
  el("watchModeratorForm")?.addEventListener("submit",appointModerator);
  el("watchJoinCodeButton")?.addEventListener("click",joinPrivateByCode);
  el("linkRefresh")?.addEventListener("click",loadLinkExperiences);
  el("watchRefresh")?.addEventListener("click",loadWatchRooms);
  el("linkClose")?.addEventListener("click",()=>{el("linkRoomPanel").hidden=true;clearLinkSubscription();});
  el("watchClose")?.addEventListener("click",()=>{el("watchRoomPanel").hidden=true;clearWatchSubscription();});
  document.querySelectorAll('[data-view="link"]').forEach(b=>b.addEventListener("click",loadLinkExperiences));
  document.querySelectorAll('[data-view="watch"]').forEach(b=>b.addEventListener("click",loadWatchRooms));
  supabase.auth.onAuthStateChange((_event,session)=>{
    if(!session){clearRoomSubscriptions();return;}
    setTimeout(()=>{
      if(!currentUser())return;
      if(!el("view-link").classList.contains("active")&&!el("view-watch").classList.contains("active"))return;
      loadLinkExperiences();loadWatchRooms();
    },0);
  });
});
