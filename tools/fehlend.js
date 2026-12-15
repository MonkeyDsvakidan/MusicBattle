/* fehlend.js – Werkzeug «Fehlende Alben» (Roadmap W.17): eigene Seite ?tool=fehlend, kein Teil des Spiels.
   Zeigt Alben, die nicht in der Bibliothek gespeichert sind, aber mit mindestens N Liedern in einer der
   gewählten Playlists vorkommen. Nur lesen. Gleiche Spotify-App wie Alben-Fix, eigene Anmeldung, kein Supabase.
   Logik in tools/fehlend-logic.js; albBackoffSeconds kommt aus tools/alben-logic.js (wird mitgeladen). */

const FA_CLIENT_ID="173f861652ae4b668769c76f0adab3a1"; // = SPOTIFY_CLIENT_ID in js/config.js
const FA_AUTH="https://accounts.spotify.com/authorize",FA_TOKEN="https://accounts.spotify.com/api/token",FA_API="https://api.spotify.com/v1";
const FA_SCOPES="user-library-read playlist-read-private playlist-read-collaborative";
const FA_KEYS={state:"mb_fehlend_state",verifier:"mb_fehlend_pkce",access:"mb_fehlend_access",expires:"mb_fehlend_expires",refresh:"mb_fehlend_refresh",sel:"mb_fehlend_sel"};

// view: init | start (Playlists wählen) | scan | result
const FA={view:"init",me:null,error:"",progress:"",playlists:[],selected:new Set(),rows:[],skipped:[],min:FA_DEFAULT_MIN};

function faEsc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function faGet(store,k){try{return store.getItem(k)}catch{return null}}
function faSet(store,k,v){try{store.setItem(k,v)}catch{}}
function faDel(store,k){try{store.removeItem(k)}catch{}}
function faRedirect(){return `${location.origin}${location.pathname}`}
function faToolUrl(){return `${location.pathname}?tool=fehlend`}

// ---------- Anmeldung (PKCE) ----------
function faRandom(n){const c="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";return [...crypto.getRandomValues(new Uint8Array(n))].map(x=>c[x%c.length]).join("")}
async function faChallenge(v){const d=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v));return btoa(String.fromCharCode(...new Uint8Array(d))).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_")}

async function faLogin(){
  const v=faRandom(64),st="fehlend-"+faRandom(24);
  faSet(sessionStorage,FA_KEYS.verifier,v);faSet(sessionStorage,FA_KEYS.state,st);
  const p=new URLSearchParams({response_type:"code",client_id:FA_CLIENT_ID,scope:FA_SCOPES,code_challenge_method:"S256",code_challenge:await faChallenge(v),redirect_uri:faRedirect(),state:st});
  location.href=`${FA_AUTH}?${p}`;
}

async function faCallback(){
  const q=new URLSearchParams(location.search);
  if(!q.get("state"))return;
  const ok=q.get("state")===faGet(sessionStorage,FA_KEYS.state),v=faGet(sessionStorage,FA_KEYS.verifier);
  faDel(sessionStorage,FA_KEYS.state);faDel(sessionStorage,FA_KEYS.verifier);
  history.replaceState({},"",faToolUrl());
  if(q.get("error")){FA.error=q.get("error")==="access_denied"?"Anmeldung abgebrochen.":`Spotify-Anmeldung fehlgeschlagen (${q.get("error")}).`;return}
  if(!ok||!v||!q.get("code")){FA.error="Anmeldung ungültig. Bitte nochmals anmelden.";return}
  const r=await fetch(FA_TOKEN,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({client_id:FA_CLIENT_ID,grant_type:"authorization_code",code:q.get("code"),redirect_uri:faRedirect(),code_verifier:v})});
  if(!r.ok){FA.error=`Spotify-Token konnte nicht erstellt werden (${r.status}).`;return}
  faStoreToken(await r.json());
}

function faStoreToken(t){
  faSet(sessionStorage,FA_KEYS.access,t.access_token);
  faSet(sessionStorage,FA_KEYS.expires,String(Date.now()+((t.expires_in||3600)-60)*1000));
  if(t.refresh_token)faSet(localStorage,FA_KEYS.refresh,t.refresh_token);
}

async function faToken(){
  const access=faGet(sessionStorage,FA_KEYS.access),exp=Number(faGet(sessionStorage,FA_KEYS.expires)||0);
  if(access&&Date.now()<exp)return access;
  const refresh=faGet(localStorage,FA_KEYS.refresh);
  if(!refresh)return "";
  const r=await fetch(FA_TOKEN,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"refresh_token",refresh_token:refresh,client_id:FA_CLIENT_ID})});
  if(!r.ok){faDel(localStorage,FA_KEYS.refresh);return ""}
  faStoreToken(await r.json());
  return faGet(sessionStorage,FA_KEYS.access)||"";
}

function faLogout(){
  for(const k of [FA_KEYS.access,FA_KEYS.expires])faDel(sessionStorage,k);
  faDel(localStorage,FA_KEYS.refresh);
  Object.assign(FA,{view:"start",me:null,playlists:[],rows:[],skipped:[],error:""});faRender();
}

// ---------- Spotify-Aufrufe (nur lesen) ----------
const faSleep=ms=>new Promise(r=>setTimeout(r,ms));

// 429: warten und nochmals (albBackoffSeconds); QUOTA_EXCEEDED = Kontingent aufgebraucht → laut Spotify nicht wiederholen
async function faApi(path,attempt=0){
  const t=await faToken();
  if(!t)throw Error("Nicht bei Spotify angemeldet.");
  const r=await fetch(path.startsWith("http")?path:FA_API+path,{headers:{Authorization:`Bearer ${t}`}});
  if(r.status===429){
    let reason="";try{reason=(await r.clone().json())?.error?.reason||""}catch{}
    const wait=albBackoffSeconds(attempt,r.headers.get("Retry-After"));
    if(wait!==null&&reason!=="QUOTA_EXCEEDED"){
      const base=FA.progress;
      for(let s=wait;s>0;s--){FA.progress=`${base} – Spotify bremst, nächster Versuch in ${s} s`;faRender();await faSleep(1000)}
      FA.progress=base;faRender();
      return faApi(path,attempt+1);
    }
    const e=Error(reason==="QUOTA_EXCEEDED"?"Spotify-Kontingent aufgebraucht – bitte später nochmals versuchen.":"Spotify lässt gerade keine weiteren Anfragen zu – bitte später nochmals versuchen.");e.status=429;throw e;
  }
  if(!r.ok){let detail="";try{detail=(await r.json())?.error?.message||""}catch{}const e=Error(`Spotify ${r.status}${detail?`: ${detail}`:""}`);e.status=r.status;throw e}
  return r.status===204?null:r.json();
}

async function faPaged(path,onPage){
  const all=[];let next=path;
  while(next){const page=await faApi(next);all.push(...(page?.items||[]));onPage?.(all.length,page?.total);next=page?.next||null}
  return all;
}

async function faLoadPlaylists(){
  FA.progress="Playlists laden…";faRender();
  const lists=(await faPaged("/me/playlists?limit=50")).filter(p=>p?.id);
  FA.playlists=lists.map(p=>({id:p.id,name:p.name||"(ohne Namen)",own:p.owner?.id===FA.me.id||!!p.collaborative,total:p.items?.total??p.tracks?.total??null}));
  // Zuletzt gewählte Playlists wieder anhaken
  let saved=[];try{saved=JSON.parse(faGet(localStorage,FA_KEYS.sel)||"[]")}catch{}
  FA.selected=new Set(saved.filter(id=>FA.playlists.some(p=>p.id===id)));
}

async function faScan(){
  const chosen=FA.playlists.filter(p=>FA.selected.has(p.id));
  if(!chosen.length)return;
  faSet(localStorage,FA_KEYS.sel,JSON.stringify([...FA.selected]));
  Object.assign(FA,{view:"scan",error:"",progress:"Gespeicherte Alben laden…"});faRender();
  try{
    const saved=await faPaged("/me/albums?limit=50",n=>{FA.progress=`Gespeicherte Alben laden… ${n}`;faRender()});
    const savedIds=new Set(saved.map(it=>it?.album?.id).filter(Boolean));
    const read=[],skipped=[];
    for(let i=0;i<chosen.length;i++){
      const p=chosen[i];FA.progress=`Playlists lesen… ${i+1}/${chosen.length}`;faRender();
      try{
        const items=await faPaged(`/playlists/${p.id}/items?limit=100`);
        read.push({id:p.id,name:p.name,tracks:items.map(it=>it?.item??it?.track??null)});
      }catch(e){if(e.status===429)throw e;skipped.push(`${p.name} (${e.status===404||e.status===403?"Spotify gibt den Inhalt nicht heraus":e.message})`)}
    }
    FA.rows=faAlbumRows(read,savedIds);FA.skipped=skipped;FA.savedCount=savedIds.size;FA.readCount=read.length;
    FA.min=Math.min(FA.min,Math.max(FA_DEFAULT_MIN,faMaxCount(FA.rows)));
    FA.view="result";
  }catch(e){FA.error=e.message;FA.view="start"}
  faRender();
}

// ---------- Anzeige ----------
function faCover(album){
  const imgs=album?.images||[];const img=(imgs.find(i=>i.width&&i.width<=300)||imgs[imgs.length-1])?.url;
  return img?`<img class="fa-cover" src="${faEsc(img)}" alt="" loading="lazy">`:`<span class="fa-cover"></span>`;
}

function faAlbumCard(r){
  const a=r.album,url=a.external_urls?.spotify;
  const name=url?`<a href="${faEsc(url)}" target="_blank" rel="noopener">${faEsc(a.name||"(ohne Namen)")}</a>`:faEsc(a.name||"(ohne Namen)");
  const of=a.total_tracks?` von ${a.total_tracks}`:"";
  return `<li class="fa-row">${faCover(a)}<div class="fa-txt"><span class="fa-title">${name}</span><span class="fa-artist">${faEsc(faArtist(a))}</span>
    <span class="fa-count"><b>${r.total}</b>${of} ${a.total_tracks?"Liedern":r.total===1?"Lied":"Lieder"} in deinen Playlists</span>
    <span class="fa-where">${r.per.map(p=>`${faEsc(p.name)} <b>${p.count}</b>`).join(" · ")}</span></div></li>`;
}

function faResultList(){
  const shown=faFilter(FA.rows,FA.min);
  if(!shown.length)return `<div class="notice">Kein fehlendes Album mit ${FA.min} oder mehr Liedern in einer Playlist.</div>`;
  return `<ul class="fa-list">${shown.map(faAlbumCard).join("")}</ul>`;
}

function faRender(){
  const app=document.getElementById("app");if(!app)return;
  const err=FA.error?`<div class="notice error">${faEsc(FA.error)}</div>`:"";
  const head=`<div class="eyebrow">WERKZEUG · KEIN TEIL DES SPIELS</div><h2>Fehlende Alben</h2>`;
  if(FA.view==="init"||FA.view==="scan"){
    app.innerHTML=`<section class="card stack">${head}<p class="fa-progress">${faEsc(FA.progress)}</p>${FA.view==="scan"?`<p class="muted">Seite bitte offen lassen.</p>`:""}</section>`;
  }else if(FA.view==="start"&&!FA.me){
    app.innerHTML=`<section class="card stack">${head}<p class="muted">Wähle Playlists – du siehst Alben, die du nicht gespeichert hast, von denen aber mehrere Lieder in einer dieser Playlists sind. Es wird nichts geändert.</p>${err}<button class="btn primary" id="faLogin">Mit Spotify anmelden</button></section>`;
  }else if(FA.view==="start"){
    const n=FA.selected.size;
    const box=p=>`<label class="fa-pl"><input type="checkbox" class="fa-check" data-id="${faEsc(p.id)}" ${FA.selected.has(p.id)?"checked":""}><span>${faEsc(p.name)}</span>${p.total!=null?`<span class="muted">${p.total}</span>`:""}</label>`;
    const own=FA.playlists.filter(p=>p.own),other=FA.playlists.filter(p=>!p.own);
    app.innerHTML=`<section class="card stack">${head}<p class="muted">Angemeldet als <b>${faEsc(FA.me.display_name||FA.me.id)}</b>. Wähle die Playlists, die geprüft werden.</p>${err}
      <div class="fa-tools"><button class="btn ghost" id="faAll">Alle eigenen</button><button class="btn ghost" id="faNone">Keine</button></div>
      ${own.length?`<div class="fa-pls">${own.map(box).join("")}</div>`:`<div class="notice">Keine eigenen Playlists gefunden.</div>`}
      ${other.length?`<details><summary>Gefolgte Playlists anderer (${other.length})</summary><p class="muted">Spotify gibt den Inhalt fremder Playlists nicht immer heraus – nicht lesbare werden übersprungen.</p><div class="fa-pls">${other.map(box).join("")}</div></details>`:""}
      <button class="btn primary" id="faScan" ${n?"":"disabled"}>Prüfen (${n} Playlist${n===1?"":"s"})</button>
      <button class="btn ghost" id="faLogout">Abmelden</button></section>`;
  }else if(FA.view==="result"){
    const max=Math.max(FA_DEFAULT_MIN,faMaxCount(FA.rows));
    app.innerHTML=`<section class="card stack">${head}<p class="muted">${FA.readCount} Playlist${FA.readCount===1?"":"s"} gelesen · ${FA.savedCount===1?"1 gespeichertes Album":`${FA.savedCount} gespeicherte Alben`}. Gezählt wird je Playlist, dasselbe Lied nur einmal.</p>
      <div class="fa-slider"><label for="faMin">Mindestens <b id="faMinVal">${FA.min}</b> Lieder in einer Playlist</label><input type="range" id="faMin" min="1" max="${max}" step="1" value="${FA.min}"></div>
      <p class="fa-progress" id="faCount"></p>
      <div id="faList">${faResultList()}</div>
      ${FA.skipped.length?`<details><summary>Nicht lesbare Playlists (${FA.skipped.length})</summary><p class="muted">${FA.skipped.map(faEsc).join("<br>")}</p></details>`:""}
      ${err}<button class="btn ghost" id="faBack">Andere Playlists wählen</button></section>`;
    faUpdateCount();
  }
  faBind();
}

function faUpdateCount(){
  const el=document.getElementById("faCount");if(!el)return;
  const n=faFilter(FA.rows,FA.min).length;
  el.textContent=n===1?"1 Album":`${n} Alben`;
}

function faBind(){
  const on=(id,fn)=>{const el=document.getElementById(id);if(el)el.onclick=fn};
  on("faLogin",faLogin);
  on("faLogout",faLogout);
  on("faScan",faScan);
  on("faAll",()=>{FA.selected=new Set(FA.playlists.filter(p=>p.own).map(p=>p.id));faRender()});
  on("faNone",()=>{FA.selected=new Set();faRender()});
  on("faBack",()=>{Object.assign(FA,{view:"start",error:""});faRender()});
  for(const box of document.querySelectorAll(".fa-check"))box.onchange=()=>{
    if(box.checked)FA.selected.add(box.dataset.id);else FA.selected.delete(box.dataset.id);
    const n=FA.selected.size,btn=document.getElementById("faScan");
    if(btn){btn.disabled=!n;btn.textContent=`Prüfen (${n} Playlist${n===1?"":"s"})`}
  };
  // Regler filtert nur die Anzeige (kein neues Laden); nur die Liste neu zeichnen, damit der Regler nicht springt
  const slider=document.getElementById("faMin");
  if(slider)slider.oninput=()=>{
    FA.min=Number(slider.value);
    document.getElementById("faMinVal").textContent=FA.min;
    document.getElementById("faList").innerHTML=faResultList();
    faUpdateCount();
  };
}

async function faInit(){
  document.title="Fehlende Alben · GameMaster";
  const home=document.getElementById("brandHome");if(home)home.onclick=()=>{location.href=location.pathname};
  FA.progress="Verbinde mit Spotify…";faRender();
  await faCallback();
  if(await faToken()){
    try{FA.me=await faApi("/me");await faLoadPlaylists()}
    catch(e){FA.error=`Spotify konnte nicht geladen werden (${e.message}).`}
  }
  FA.view="start";
  faRender();
}

faInit();
