import { supabase } from "./supabase.js";

const el = id => document.getElementById(id);
const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const currentUser = () => window.vybeSession?.user || null;
const notify = message => window.toast ? window.toast(message) : alert(message);

let activeLinkId = null;
let activeWatchId = null;
let linkChannel = null;
let watchChannel = null;

function requireRoomLogin(){
  if(!currentUser()){notify("Please log in first.");return false;}
  return true;
}
function roomTime(value){return new Date(value).toLocaleString();}

async function loadLinkExperiences(){
  if(!requireRoomLogin()) return;
  const box=el("linkList");
  box.innerHTML='<div class="empty">Loading public experiences…</div>';
  const {data,error}=await supabase.from("link_experiences")
    .select("id,title,description,created_by,created_at")
    .eq("is_active",true).order("created_at",{ascending:false}).limit(50);
  if(error){box.innerHTML='<div class="empty">Could not load LINK experiences. Run VYBE_LINK_WATCH.sql in Supabase first.</div>';return;}
  if(!data?.length){box.innerHTML='<div class="empty">No public experiences yet. Create the first one!</div>';return;}
  box.innerHTML="";
  for(const room of data){
    const card=document.createElement("div");card.className="room-card";
    const isOwner=room.created_by===currentUser().id,canDelete=isOwner||window.vybeIsAdmin===true;
    card.innerHTML='<h3>'+esc(room.title)+'</h3><p>'+esc(room.description||"Open experience")+'</p><div class="room-card-actions"><button class="btn primary join-room">Join experience</button>'+(canDelete?'<button class="btn delete-room" type="button">Delete</button>':'')+'<span class="muted" style="font-size:12px">'+roomTime(room.created_at)+'</span></div>';
    card.querySelector(".join-room").onclick=()=>openLinkExperience(room);
    const deleteButton=card.querySelector(".delete-room");
    if(deleteButton)deleteButton.onclick=()=>deleteLinkExperience(room,deleteButton);
    box.append(card);
  }
}

async function deleteLinkExperience(room,button){
  const admin=window.vybeIsAdmin===true;if(room.created_by!==currentUser()?.id&&!admin){notify("Only the creator or a VYBE admin can delete this experience.");return;}
  if(!confirm('Delete "'+room.title.replace(/"/g,'\\"')+'" and its community chat? This cannot be undone.'))return;
  button.disabled=true;button.textContent="Deleting…";
  let query=supabase.from("link_experiences").delete().eq("id",room.id);if(!admin)query=query.eq("created_by",currentUser().id);const {data,error}=await query.select("id");
  if(error||!data?.length){button.disabled=false;button.textContent="Delete";notify("Could not delete experience: "+(error?.message||"database permission denied"));return;}
  if(activeLinkId===room.id){activeLinkId=null;if(linkChannel){await supabase.removeChannel(linkChannel);linkChannel=null;}el("linkRoomPanel").hidden=true;}
  notify("Community experience deleted.");await loadLinkExperiences();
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
  activeLinkId=room.id;
  const mode=confirm("Join anonymously?\n\nOK = Anonymous\nCancel = Use your VYBE identity");
  const identity_mode=mode?"anonymous":"real";
  const {error:joinError}=await supabase.from("link_participants").upsert(
    {experience_id:room.id,user_id:currentUser().id,identity_mode},
    {onConflict:"experience_id,user_id"}
  );
  if(joinError){notify("Could not join experience: "+joinError.message);return;}
  el("linkRoomTitle").textContent=room.title;
  el("linkRoomDescription").textContent=room.description||"A public VIBE LINK experience.";
  el("linkRoomPanel").hidden=false;
  el("linkRoomPanel").scrollIntoView({behavior:"smooth",block:"start"});
  await loadLinkMessages();
  if(linkChannel) await supabase.removeChannel(linkChannel);
  linkChannel=supabase.channel("link-"+room.id)
    .on("postgres_changes",{event:"INSERT",schema:"public",table:"link_messages",filter:"experience_id=eq."+room.id},loadLinkMessages)
    .subscribe();
}
async function loadLinkMessages(){
  if(!activeLinkId)return;
  const box=el("linkChatLog");box.innerHTML='<div class="muted">Loading chat…</div>';
  const {data,error}=await supabase.from("link_messages")
    .select("id,user_id,identity_label,content,created_at")
    .eq("experience_id",activeLinkId).order("created_at",{ascending:true}).limit(150);
  if(error){box.textContent="Could not load chat: "+error.message;return;}
  box.innerHTML="";
  (data||[]).forEach(m=>{
    const line=document.createElement("div");line.className="room-chat-line";
    line.innerHTML="<b>"+esc(m.identity_label||"VYBE member")+"</b>"+esc(m.content);
    if(window.vybeIsAdmin===true){const del=document.createElement("button");del.type="button";del.className="room-admin-delete";del.textContent="Delete";del.onclick=()=>deleteRoomMessage("link_messages",m.id,del);line.append(del);}
    box.append(line);
  });
  if(!data?.length)box.innerHTML='<div class="empty">Say hello and start the conversation 👋</div>';
  box.scrollTop=box.scrollHeight;
}
async function deleteRoomMessage(table,messageId,button){
  if(window.vybeIsAdmin!==true){notify("Admin access required.");return;}
  if(!confirm("Delete this message for everyone?"))return;
  button.disabled=true;
  const {data,error}=await supabase.from(table).delete().eq("id",messageId).select("id");
  if(error||!data?.length){button.disabled=false;notify("Could not delete message: "+(error?.message||"database permission denied"));return;}
  notify("Message deleted.");if(table==="link_messages")await loadLinkMessages();else await loadWatchMessages();
}
async function sendLinkMessage(event){
  event.preventDefault();if(!activeLinkId||!requireRoomLogin())return;
  const input=el("linkMessageInput"),content=input.value.trim();if(!content)return;
  const {data:participant}=await supabase.from("link_participants")
    .select("identity_mode").eq("experience_id",activeLinkId).eq("user_id",currentUser().id).maybeSingle();
  const label=participant?.identity_mode==="anonymous"?"Anonymous":(window.vybeUsername||currentUser().user_metadata?.username||"VYBE member");
  const {error}=await supabase.from("link_messages").insert({experience_id:activeLinkId,user_id:currentUser().id,identity_label:label,content});
  if(error){notify("Message failed: "+error.message);return;}
  input.value="";await loadLinkMessages();
}

function youtubeEmbed(url){
  try{
    const u=new URL(url);
    if(!["https:","http:"].includes(u.protocol))return null;
    let id="";
    if(u.hostname==="youtu.be")id=u.pathname.slice(1);
    else if(u.hostname.includes("youtube.com")){
      if(u.pathname==="/watch")id=u.searchParams.get("v")||"";
      else {const parts=u.pathname.split("/").filter(Boolean);id=parts[0]==="live"||parts[0]==="embed"||parts[0]==="shorts"?parts[1]||"":"";}
    }
    if(id)return "https://www.youtube-nocookie.com/embed/"+encodeURIComponent(id)+"?rel=0";
    return u.href;
  }catch{return null;}
}
async function loadWatchRooms(){
  if(!requireRoomLogin())return;
  const box=el("watchList");box.innerHTML='<div class="empty">Loading Watch Rooms…</div>';
  const {data,error}=await supabase.from("watch_rooms")
    .select("id,title,video_url,is_private,created_by,created_at")
    .order("created_at",{ascending:false}).limit(50);
  if(error){box.innerHTML='<div class="empty">Could not load Watch Rooms. Run VYBE_LINK_WATCH.sql in Supabase first.</div>';return;}
  if(!data?.length){box.innerHTML='<div class="empty">No Watch Rooms yet. Create a public or private room.</div>';return;}
  box.innerHTML="";
  data.forEach(room=>{
    const card=document.createElement("div");card.className="room-card";
    const isOwner=room.created_by===currentUser().id,canDelete=isOwner||window.vybeIsAdmin===true;
    card.innerHTML='<h3>'+esc(room.title)+' '+(room.is_private?'🔒':'🌐')+'</h3><p>'+(room.is_private?'Private Watch Room':'Public Watch Room')+' · '+roomTime(room.created_at)+'</p><div class="room-card-actions"><button class="btn primary join-room">'+(room.is_private?'Open room':'Join room')+'</button>'+(canDelete?'<button class="btn delete-room" type="button">Delete</button>':'')+'</div>';
    card.querySelector(".join-room").onclick=async()=>{
      let code=null;
      const admin=window.vybeIsAdmin===true;
      if(room.is_private&&room.created_by!==currentUser().id&&!admin)code=prompt("Enter the private room invite code:");
      if(room.is_private&&room.created_by!==currentUser().id&&!admin&&!code)return;
      if(!(admin&&room.is_private&&room.created_by!==currentUser().id)){const {error:joinError}=await supabase.rpc("vybe_join_watch_room",{p_room_id:room.id,p_invite_code:code});if(joinError){notify(joinError.message);return;}}
      openWatchRoom(room);
    };
    const deleteButton=card.querySelector(".delete-room");
    if(deleteButton)deleteButton.onclick=()=>deleteWatchRoom(room,deleteButton);
    box.append(card);
  });
}
async function deleteWatchRoom(room,button){
  const admin=window.vybeIsAdmin===true;if(room.created_by!==currentUser()?.id&&!admin){notify("Only the creator or a VYBE admin can delete this Watch Room.");return;}
  if(!confirm('Delete "'+room.title.replace(/"/g,'\\"')+'" and its Watch Room chat? This cannot be undone.'))return;
  button.disabled=true;button.textContent="Deleting…";
  let query=supabase.from("watch_rooms").delete().eq("id",room.id);if(!admin)query=query.eq("created_by",currentUser().id);const {data,error}=await query.select("id");
  if(error||!data?.length){button.disabled=false;button.textContent="Delete";notify("Could not delete Watch Room: "+(error?.message||"database permission denied"));return;}
  if(activeWatchId===room.id){activeWatchId=null;if(watchChannel){await supabase.removeChannel(watchChannel);watchChannel=null;}el("watchPlayer").src="";el("watchRoomPanel").hidden=true;}
  notify("Watch Room deleted.");await loadWatchRooms();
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
  activeWatchId=room.id;
  const {data:latest,error}=await supabase.from("watch_rooms")
    .select("id,title,video_url,is_private,created_by,invite_code").eq("id",room.id).single();
  if(error){notify(error.message);return;}
  el("watchRoomTitle").textContent=latest.title;
  el("watchRoomPanel").hidden=false;
  el("watchPlayer").src=youtubeEmbed(latest.video_url)||"";
  const owner=latest.created_by===currentUser().id;
  const {data:member}=await supabase.from("watch_room_members").select("role").eq("room_id",room.id).eq("user_id",currentUser().id).maybeSingle();
  const canControl=owner||window.vybeIsAdmin===true||["owner","moderator"].includes(member?.role);
  el("watchControlPanel").hidden=!canControl;
  el("watchVideoUrl").value=latest.video_url;
  el("watchInviteDisplay").textContent=owner&&latest.is_private?"Invite code: "+latest.invite_code:"";
  el("watchModeratorPanel").hidden=!(owner||window.vybeIsAdmin===true);
  el("watchRoomPanel").scrollIntoView({behavior:"smooth",block:"start"});
  await loadWatchMessages();
  if(watchChannel)await supabase.removeChannel(watchChannel);
  watchChannel=supabase.channel("watch-"+room.id)
    .on("postgres_changes",{event:"INSERT",schema:"public",table:"watch_room_messages",filter:"room_id=eq."+room.id},loadWatchMessages)
    .subscribe();
}
async function loadWatchMessages(){
  if(!activeWatchId)return;
  const box=el("watchChatLog");box.innerHTML='<div class="muted">Loading chat…</div>';
  const {data,error}=await supabase.from("watch_room_messages").select("id,user_id,content,created_at").eq("room_id",activeWatchId).order("created_at",{ascending:true}).limit(150);
  if(error){box.textContent="Could not load chat: "+error.message;return;}
  const ids=[...new Set((data||[]).map(m=>m.user_id))];
  const {data:profiles}=ids.length?await supabase.from("profiles").select("id,username,display_name").in("id",ids):{data:[]};
  const names=new Map((profiles||[]).map(p=>[p.id,p.display_name||p.username]));
  box.innerHTML="";
  (data||[]).forEach(m=>{const line=document.createElement("div");line.className="room-chat-line";line.innerHTML="<b>"+esc(names.get(m.user_id)||"VYBE member")+"</b>"+esc(m.content);if(window.vybeIsAdmin===true){const del=document.createElement("button");del.type="button";del.className="room-admin-delete";del.textContent="Delete";del.onclick=()=>deleteRoomMessage("watch_room_messages",m.id,del);line.append(del);}box.append(line);});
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
  el("linkClose")?.addEventListener("click",()=>{el("linkRoomPanel").hidden=true;activeLinkId=null;if(linkChannel)supabase.removeChannel(linkChannel);});
  el("watchClose")?.addEventListener("click",()=>{el("watchRoomPanel").hidden=true;activeWatchId=null;if(watchChannel)supabase.removeChannel(watchChannel);});
  document.querySelectorAll('[data-view="link"]').forEach(b=>b.addEventListener("click",loadLinkExperiences));
  document.querySelectorAll('[data-view="watch"]').forEach(b=>b.addEventListener("click",loadWatchRooms));
  document.addEventListener("vybe:roles-ready",()=>{if(window.vybeIsAdmin){loadLinkExperiences();loadWatchRooms();}});
  supabase.auth.onAuthStateChange(()=>{if(currentUser()){if(!el("view-link").classList.contains("active")&&!el("view-watch").classList.contains("active"))return;loadLinkExperiences();loadWatchRooms();}});
});
