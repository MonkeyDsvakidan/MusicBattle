/* room.js – Raum: Anmeldung, Laden, Beitreten, Erstellen, Verlassen, Sync (Realtime + Poll), Start (init)
   Konsolidiert aus app-1 … app-6d (Roadmap 2.2). Klassisches Skript, globale Namen. */

// GameMaster-Startseite (8.2): ?mode=quiz (auch single/two) öffnet direkt diese Wahl, ?mode=1v1 die 1v1-Startseite (8.3); Parameter danach aus der Adresse entfernen
{const q=new URLSearchParams(location.search),m=q.get("mode");if(["single","two","quiz","1v1"].includes(m)){try{if(m==="1v1")localStorage.removeItem("mb_device_mode_choice");else localStorage.setItem("mb_device_mode_choice",m)}catch{}q.delete("mode");history.replaceState({},"",location.pathname+(q.size?"?"+q:""))}}
// Gruppenmodus (M.2) bis zum Abschluss M.8 nur mit Beta-Schalter: ?gruppe=1 einschalten, ?gruppe=0 aus (bleibt auf dem Gerät)
{const q=new URLSearchParams(location.search),g=q.get("gruppe");if(g==="1"||g==="0"){try{if(g==="1")localStorage.setItem("mb_group_beta","1");else localStorage.removeItem("mb_group_beta")}catch{}q.delete("gruppe");history.replaceState({},"",location.pathname+(q.size?"?"+q:""))}}
function groupEnabled(){try{return localStorage.getItem("mb_group_beta")==="1"}catch{return false}}
window.MB_DEVICE_MODE_CHOICE=localStorage.getItem("mb_device_mode_choice")||"";
if(window.MB_DEVICE_MODE_CHOICE==="group"&&!groupEnabled())window.MB_DEVICE_MODE_CHOICE="";

async function ensureAnon(){const {data:{session}}=await sb.auth.getSession();if(session){S.user=session.user;return true}const {data,error}=await sb.auth.signInAnonymously({options:{data:{app:"music-battle"}}});if(error){S.error=`Der Spiel-Server antwortet gerade nicht. Versuche es in einer Minute nochmals. (Details: ${error.message||error.status||"unbekannt"})`;render();return false}S.user=data.user;return true}

// Einladung per Link/QR (Roadmap 6.2): ?join=CODE&m=single|two → Einladungsseite statt Code abtippen
function readInviteFromUrl(){
  const q=new URLSearchParams(location.search),code=(q.get("join")||"").trim().toUpperCase();
  if(!/^[A-Z0-9]{4,8}$/.test(code))return;
  S.pendingJoin={code,mode:["single","quiz","group"].includes(q.get("m"))?q.get("m"):"two"};
  history.replaceState({},"",location.pathname);
}
// Meldungen von mb_join_room auf Deutsch (6.2)
function joinErrorText(msg){const m=String(msg||"");if(/room not found/i.test(m))return"Diesen Raum gibt es nicht (mehr). Frag nach einem neuen Link oder Code.";if(/one-device/i.test(m))return"Dieses Match läuft auf einem Gerät – du kannst nur als Juror beitreten.";if(/slots full/i.test(m))return"Beide Spielerplätze sind schon besetzt. Du kannst als Juror beitreten.";if(/display name/i.test(m))return"Bitte einen Namen eingeben (höchstens 30 Zeichen).";if(/room is a quiz/i.test(m))return"Das ist ein Quiz-Raum – öffne den Einladungslink oder tritt über „Quiz“ bei.";if(/room is a battle/i.test(m))return"Das ist ein Battle-Raum, kein Quiz.";if(/quiz full/i.test(m))return"Das Quiz ist voll (höchstens 20 Personen).";return m}
function rememberName(name){try{if(name)localStorage.setItem("mb_last_name",name)}catch{}}
function lastName(){try{return localStorage.getItem("mb_last_name")||""}catch{return""}}

async function init(){readInviteFromUrl();await ensureAnon();const saved=roomStorage();if(saved?.room_id){await loadRoom(saved.room_id);subscribeRoom()}await spotifyCallback();if(saved?.room_id){await loadRoom(saved.room_id);await followRematch()}if(S.pendingJoin&&S.room?.code===S.pendingJoin.code)S.pendingJoin=null;render()}

async function joinRoom(joinRole){S.error="";if(!S.user&&!(await ensureAnon()))return;const code=$("joinCode").value.trim().toUpperCase(),name=$("joinName").value.trim();if(!code||!name){S.error="Raumcode und Name fehlen.";render();return}const {data,error}=await sb.rpc("mb_join_room",{p_room_code:code,p_display_name:name,p_role:joinRole});if(error){S.error=joinErrorText(error.message);render();return}const row=data[0];rememberName(name);S.pendingJoin=null;saveRoom({room_id:row.room_id,code});await loadRoom(row.room_id);subscribeRoom();render();if(joinRole==="quizzer"){await autoQuizSpotify();return}const slot=joinRole==="player"?ownedMemberships().find(m=>m.role==="player")?.player_slot:null;if(slot&&await useSavedSpotify(isGroupRoom()?1:slot))render()}

async function loadRoom(roomId){const [{data:room},{data:members},{data:picks},{data:rounds},{data:subs},{data:scores},votesRes]=await Promise.all([sb.from("mb_rooms").select("*").eq("id",roomId).single(),sb.from("mb_members").select("*").eq("room_id",roomId).order("joined_at"),sb.from("mb_draft_picks").select("*").eq("room_id",roomId).order("created_at"),sb.from("mb_rounds").select("*").eq("room_id",roomId).order("round_number"),sb.from("mb_submissions").select("*").eq("room_id",roomId).order("created_at"),sb.from("mb_jury_scores").select("*").eq("room_id",roomId).order("created_at"),sb.from("mb_category_votes").select("*").eq("room_id",roomId).order("created_at")]);if(!room){clearRoom();return}S.votes=votesRes?.data||[];S.room=room;S.members=members||[];S.picks=picks||[];if(room.draft_hidden&&["draft","sudden_draft"].includes(room.status))await addHiddenPicks();S.rounds=rounds||[];S.subs=subs||[];S.scores=scores||[];S.membership=S.members.find(m=>m.user_id===S.user?.id)||null;if(room.game==="quiz")await loadQuizData(room);else{S.quizQuestions=[];S.quizAnswers=[];S.quizSolutions=[];S.quizSitouts=[]}restoreSpotify(1);restoreSpotify(2);restorePool(1);restorePool(2);if(room.game!=="quiz")applySharedSkipState()}

async function addLocalPlayer2(){
  const name=$("localPlayer2Name")?.value.trim();
  if(!name){S.error="Name für Spieler 2 fehlt.";render();return}
  S.error="";
  const {error}=await sb.rpc("mb_add_local_player2",{p_room_id:S.room.id,p_display_name:name});
  if(error){S.error=error.message;render();return}
  await reloadRoomNow();
  if(!ownsPlayerSlot(2)){S.error="Spieler 2 wurde angelegt, konnte aber in der Lobby nicht geladen werden.";render();return}
  if(S.room?.device_mode==="single"&&membershipForSlot(1)?.spotify_ready){
    mirrorSingleDeviceSpotifyToPlayer2();
    const p=S.spotifyProfiles[1]||await getProfileForSlot(1);
    await sb.rpc("mb_set_spotify_ready_for_slot",{p_room_id:S.room.id,p_slot:2,p_ready:true,p_display_name:p?.display_name||"",p_artist_count:(S.artistPools[1]||[]).length});
    S.notice="Spieler 2 verwendet dasselbe Spotify-Konto wie Spieler 1.";
    await reloadRoomNow();
    return;
  }
  S.notice="Verbinde Spotify einmal bei Spieler 1. Dieses Konto wird im 1-Gerät-Modus automatisch für beide Spieler verwendet.";
  render();
}

function setDeviceModeChoice(mode){
  if(!["single","two","quiz","group"].includes(mode))return;
  window.MB_DEVICE_MODE_CHOICE=mode;
  localStorage.setItem("mb_device_mode_choice",mode);
  renderLanding();
}

function resetDeviceModeChoice(){
  window.MB_DEVICE_MODE_CHOICE="";
  localStorage.removeItem("mb_device_mode_choice");
  renderLanding();
  return true;
}

async function openModeSelection(){
  if(!(await mbConfirmLeave()))return false;
  if(S.room?.id){
    try{await sb.rpc("mb_leave_room",{p_room_id:S.room.id})}catch(e){console.warn("Room leave before mode change failed:",e)}
  }
  resetLocalRoomState();
  window.MB_DEVICE_MODE_CHOICE="";
  localStorage.removeItem("mb_device_mode_choice");
  renderLanding();
  return true;
}

async function createRoom(){
  S.error="";
  const name=$("createName")?.value.trim()||"";
  const mode=window.MB_DEVICE_MODE_CHOICE;
  if(!name){S.error="Name ist erforderlich.";render();return}
  rememberName(name);
  if(!["single","two"].includes(mode)){S.error="Bitte zuerst 1 Gerät oder 2 Geräte wählen.";renderLanding();return}
  if(!S.user&&!(await ensureAnon()))return; // Anmeldung beim Laden fehlgeschlagen (Server-Störung): hier nochmals versuchen
  const {data,error}=await sb.rpc("mb_create_room",{p_display_name:name,p_jury_mode:"auto",p_device_mode:mode,p_draft_hidden:Boolean($("createHidden")?.checked)});
  if(error){S.error=error.message;render();return}
  const row=data[0];
  saveRoom({room_id:row.room_id,code:row.room_code});
  await loadRoom(row.room_id);
  subscribeRoom();
  render();
  if(await useSavedSpotify(1))render();
}

// Gruppe (M.2): Raum erstellen – Host sitzt auf Platz 1, Einstellungen Runden 3/5, Teams, verdeckter Draft
async function createGroupRoom(){
  S.error="";
  const name=$("createName")?.value.trim()||"";
  if(!name){S.error="Name ist erforderlich.";render();return}
  rememberName(name);
  const rounds=Number(document.querySelector('input[name="groupRounds"]:checked')?.value||5);
  if(!S.user&&!(await ensureAnon()))return;
  const {data,error}=await sb.rpc("mb_create_group_room",{p_display_name:name,p_team_mode:Boolean($("createTeams")?.checked),p_round_count:rounds,p_draft_hidden:Boolean($("createHidden")?.checked)});
  if(error){S.error=error.message;render();return}
  const row=data[0];
  saveRoom({room_id:row.room_id,code:row.room_code});
  await loadRoom(row.room_id);
  subscribeRoom();
  render();
  if(await useSavedSpotify(1))render();
}

// Teams einteilen (Host, Lobby): ein Mitglied in ein Team, oder alle zufällig mischen
async function setMemberTeam(memberId,team){
  S.error="";
  const {error}=await sb.rpc("mb_set_member_corner",{p_room_id:S.room.id,p_member_id:memberId,p_corner:team});
  if(error)S.error=error.message;
  await reloadRoomNow();
}
async function shuffleTeams(){
  const st=groupLobbyStatus(S.members,true);S.error="";
  for(const t of shuffledTeams(st.players,st.teams.length)){
    const {error}=await sb.rpc("mb_set_member_corner",{p_room_id:S.room.id,p_member_id:t.id,p_corner:t.corner});
    if(error){S.error=error.message;break}
  }
  await reloadRoomNow();
}

async function leaveCurrentRoom(opts={}){if(!S.room?.id){resetLocalRoomState();render();return}if(!opts.skipConfirm&&!(await mbConfirmLeave()))return;const roomId=S.room.id;try{const {error}=await sb.rpc("mb_leave_room",{p_room_id:roomId});if(error)throw error}catch(e){console.warn("Room leave failed:",e)}resetLocalRoomState();render()}

async function openNewRoom(){await leaveCurrentRoom()}

// Rematch (6.6): Host startet vom Endstand ein neues Match mit denselben Leuten, direkt im Draft.
function rematchErrorText(msg){const m=String(msg||"");if(/players missing/i.test(m))return"Für ein Rematch müssen beide Spieler noch im Raum sein und Spotify verbunden haben.";if(/only host/i.test(m))return"Nur der Host kann ein Rematch starten.";return m}
async function startRematch(){
  if(!isHost()||S.room?.status!=="finished"||S.rematchBusy)return;
  S.rematchBusy=true;S.error="";
  try{
    const {error}=await sb.rpc("mb_rematch",{p_room_id:S.room.id});
    if(error){S.error=rematchErrorText(error.message);render();return}
    await reloadRoomNow();
  }finally{S.rematchBusy=false}
}
// Zeigt der Raum auf ein Rematch, wechseln alle Geräte automatisch dorthin. Spotify-Anmeldung und
// Künstler-Pools hängen am Gerät/Spielerplatz und bleiben erhalten (nicht resetLocalRoomState verwenden).
async function followRematch(){
  const next=S.room?.rematch_room_id;
  if(!next||S.followingRematch)return false;
  S.followingRematch=true;
  try{
    const {data}=await sb.from("mb_rooms").select("id,code").eq("id",next).maybeSingle();
    if(!data)return false;
    saveRoom({room_id:data.id,code:data.code});
    S.currentArtist=null;S.currentArtistSlot=null;S.ballot={};S.voteHandover="";S.voteEditing="";S.notice="";S.error="";S.searchResults={1:[],2:[]};S.searchQuery={1:"",2:""};
    await loadRoom(data.id);
    subscribeRoom();
    return true;
  }finally{S.followingRematch=false}
}

let channel=null;

 let refreshTimer=null;

let mbFallbackPoll=null,mbPendingRender=false,mbLastFingerprint="";

function mbEditingActive(){
  const el=document.activeElement;
  return Boolean(el&&(el.matches?.("input, textarea, select")||el.isContentEditable));
}

// Fingerabdruck der Raumdaten: Sync rendert nur, wenn sich etwas geändert hat.
// Sonst ersetzt der 2,5-s-Poll laufend das DOM und Klicks/Eingaben gehen verloren.
function mbRoomFingerprint(){
  try{return JSON.stringify([S.room,S.members,S.picks,S.rounds,S.subs,S.scores,S.votes,S.quizQuestions,S.quizAnswers,S.quizSolutions,S.quizSitouts])}catch{return String(Date.now())}
}

// Getippten Text über einen Neuaufbau retten (nur innerhalb derselben Phase/Runde).
function mbTextInputs(){
  return [...document.querySelectorAll("#app input:not([type]), #app input[type=text], #app input[type=search], #app textarea")];
}

function mbInputKey(el){return el.id?"#"+el.id:(el.placeholder?"ph:"+el.placeholder:"")}

function mbRenderKeepingInputs(){
  const phase=`${S.room?.id}|${S.room?.status}|${S.room?.current_round}`;
  const saved=mbTextInputs().filter(el=>el.value&&mbInputKey(el)).map(el=>[mbInputKey(el),el.value]);
  mbLastFingerprint=mbRoomFingerprint();
  render();
  if(!saved.length||phase!==`${S.room?.id}|${S.room?.status}|${S.room?.current_round}`)return;
  const fresh=mbTextInputs();
  for(const [key,value] of saved){
    const el=fresh.find(x=>mbInputKey(x)===key);
    if(el&&!el.value)el.value=value;
  }
}

async function mbSafeSync(){
  if(!S.room?.id)return;
  try{
    await loadRoom(S.room.id);
    await followRematch();
    if(!mbPendingRender&&mbRoomFingerprint()===mbLastFingerprint)return;
    if(mbEditingActive()){mbPendingRender=true;return}
    mbPendingRender=false;mbRenderKeepingInputs();
  }catch(e){console.warn("room sync",e)}
}

async function reloadRoomNow(){
  if(!S.room?.id)return;
  await loadRoom(S.room.id);
  await followRematch();
  mbLastFingerprint=mbRoomFingerprint();
  render();
}

function refresh(){
  clearTimeout(refreshTimer);
  refreshTimer=setTimeout(mbSafeSync,120);
}

function startRoomFallbackPoll(){
  if(mbFallbackPoll)clearInterval(mbFallbackPoll);
  if(!S.room?.id)return;
  mbFallbackPoll=setInterval(()=>{
    if(!S.room?.id||document.hidden||mbEditingActive())return;
    mbSafeSync();
  },2500);
}

document.addEventListener("focusout",()=>{
  if(!mbPendingRender)return;
  setTimeout(()=>{if(!mbEditingActive()&&mbPendingRender){mbPendingRender=false;mbRenderKeepingInputs()}},150);
},true);

function subscribeRoom(){
  if(!S.room)return;
  if(channel)sb.removeChannel(channel);
  channel=sb.channel(`mb-${S.room.id}-v2`)
    .on("postgres_changes",{event:"*",schema:"public",table:"mb_rooms",filter:`id=eq.${S.room.id}`},refresh)
    .on("postgres_changes",{event:"*",schema:"public",table:"mb_members",filter:`room_id=eq.${S.room.id}`},refresh)
    .on("postgres_changes",{event:"*",schema:"public",table:"mb_draft_picks",filter:`room_id=eq.${S.room.id}`},refresh)
    .on("postgres_changes",{event:"*",schema:"public",table:"mb_rounds",filter:`room_id=eq.${S.room.id}`},refresh)
    .on("postgres_changes",{event:"*",schema:"public",table:"mb_submissions",filter:`room_id=eq.${S.room.id}`},refresh)
    .on("postgres_changes",{event:"*",schema:"public",table:"mb_jury_scores",filter:`room_id=eq.${S.room.id}`},refresh)
    .on("postgres_changes",{event:"*",schema:"public",table:"mb_category_votes",filter:`room_id=eq.${S.room.id}`},refresh)
    .on("postgres_changes",{event:"*",schema:"public",table:"mb_quiz_questions",filter:`room_id=eq.${S.room.id}`},refresh)
    .on("postgres_changes",{event:"*",schema:"public",table:"mb_quiz_answers",filter:`room_id=eq.${S.room.id}`},refresh)
    .subscribe(status=>{if(status==="SUBSCRIBED")reloadRoomNow()});
  startRoomFallbackPoll();
}

window.addEventListener("focus",()=>{if(S.room?.id&&!mbEditingActive())mbSafeSync()});

document.addEventListener("visibilitychange",()=>{if(!document.hidden&&S.room?.id&&!mbEditingActive())mbSafeSync()});
