/* rad-logic.js – reine Funktionen für das Albumrad (Roadmap W.4), ohne DOM und ohne Netzwerk.
   Im Browser als globale Funktionen, für `node --test` unten exportiert. */

function radMod(n,m){return ((n%m)+m)%m}

// Gespeichertes Album von Spotify (Eintrag aus /me/albums) auf das Nötige kürzen – so landet es auch im Zwischenspeicher
function radAlbum(item){
  const a=item?.album;
  if(!a||!a.id)return null;
  const images=(a.images||[]).filter(i=>i&&i.url);
  if(!images.length)return null;
  return {
    id:a.id,
    name:a.name||"",
    artists:(a.artists||[]).map(x=>x?.name).filter(Boolean),
    year:String(a.release_date||"").slice(0,4),
    type:a.album_type||"",
    tracks:Number(a.total_tracks)||0,
    added:item.added_at||"",
    uri:a.uri||`spotify:album:${a.id}`,
    url:a.external_urls?.spotify||`https://open.spotify.com/album/${a.id}`,
    cover:radPickCover(images,300),
    coverSmall:radPickCover(images,64)
  };
}

// Kleinstes Bild, das mindestens px breit ist; sonst das grösste. Bilder ohne Breitenangabe gelten als gross.
function radPickCover(images,px){
  const list=(images||[]).filter(i=>i&&i.url).map(i=>({url:i.url,w:Number(i.width)||9999}));
  if(!list.length)return "";
  const enough=list.filter(i=>i.w>=px).sort((x,y)=>x.w-y.w);
  return (enough[0]||list.sort((x,y)=>y.w-x.w)[0]).url;
}

// Liste aus Spotify-Einträgen: ohne Doppelte, ohne Alben ohne Cover; Reihenfolge wie von Spotify (neueste zuerst)
function radAlbums(items){
  const seen=new Set(),out=[];
  for(const it of items||[]){
    const a=radAlbum(it);
    if(!a||seen.has(a.id))continue;
    seen.add(a.id);out.push(a);
  }
  return out;
}

// ---------- Speichen-Kreis (W.13) ----------
// Die Cover stehen wie Speichen auf einem Kreis, von leicht oben gesehen (Vorlage des Nutzers, 3.12.2026):
// vorne und hinten sieht man sie von der Kante, an den Seiten von vorne. Das gewählte Album steht rechts.

// Masse für eine Fläche w × h (px), je nach Form (mode):
//  "tall" = Handy hochkant: Kreis oben (unter der Sortierung), Titel darunter, Würfel unten in der Mitte;
//  "wide" = Handy quer (niedrig und breit): Kreis links über die ganze Höhe, Titel und Würfel rechts daneben;
//  "desk" = Computer/Tablet: Kreis in der Mitte, Titel in der Mitte des Kreises.
// Liefert Cover-Grösse, Radius, Plätze, Blickwinkel (Grad), Perspektive, Mitte (cx, cy in px), Winkel des gewählten
// Albums (focus, Bogenmass ab vorne), Radius der Skala (markR), Zug-Weg je Album (stepPx) und die Lage des Titels
// (info: x, y, w, anchor "top"|"center"), des Würfels (dice: Mitte, null = unten in der Mitte) und der Perspektive (poY).
// Höhen sind gemessen (Playwright, 3.12.2026): hinterste Cover ragen etwa 1.18 × (size·cos + rad·sin) über die Mitte.
const RAD_INFO_H=190,RAD_INFO_H_WIDE=160;
function radSpokeRing(w,h,count){
  const mode=w>h&&h<520?"wide":w<700?"tall":"desk",mobile=mode!=="desk";
  const slots=Math.max(1,Math.min(count||0,mode==="desk"?36:26));
  const deg=Math.PI/180;
  let size,rad,tilt,cx=w/2,cy,info,dice=null,poY=null;
  if(mode==="desk"){
    size=Math.max(56,Math.round(Math.min(150,w*0.095,h*0.17)));
    rad=Math.max(40,Math.round(Math.min(w/2-size*0.8-24,h*0.42)));
    tilt=-22;cy=Math.round(h*0.52);
  }else if(mode==="tall"){
    size=Math.max(56,Math.round(Math.min(w*0.23,104)));
    rad=Math.max(40,Math.round(w/2-size-14));
    tilt=-40;
  }else{
    size=Math.max(48,Math.round(h*0.27));
    rad=Math.max(40,Math.round(Math.min((h-44-1.25*size)/1.075,w*0.3-size*0.5-46)));
    tilt=-30;
  }
  const sin=Math.sin(-tilt*deg),cos=Math.cos(-tilt*deg);
  const markR=Math.round(rad+size*0.5+(mobile?16:26));
  const above=1.18*(size*cos+rad*sin),below=markR*sin+40;
  if(mode==="tall"){
    // Kreis so weit nach oben wie möglich (Sortierung 48 px), übriger Platz verteilt sich über und unter dem Titel
    const cyMin=56+above,slack=(h-80)-(cyMin+below+RAD_INFO_H);
    cy=Math.round(cyMin+Math.max(0,slack)*0.5);
    info={x:Math.round(w/2),y:Math.round(cy+below),w:w-32,anchor:"top"};
  }else if(mode==="wide"){
    cx=Math.round(markR+28);
    cy=Math.round(8+above+Math.max(0,h-16-above-below)/2);
    // Rechte Spalte neben der Skala: oben Sortierung (sortX) und Menü, darunter der Titel, Würfel unten rechts
    // (neben «Ablehnen», das in der Mitte der Spalte steht)
    const left=cx+markR+20,right=w-12,col=Math.round((left+right)/2);
    dice={x:right-30,y:h-34};
    info={x:col,y:Math.round((52+h-8)/2),w:Math.max(160,Math.min(380,right-left-8)),anchor:"center",sortX:col};
  }else{
    info={x:Math.round(w/2),y:Math.round(cy-size*0.45),w:Math.round(Math.max(200,Math.min(380,2*rad-size*2.4))),anchor:"center"};
  }
  if(mobile)poY=Math.round(cy-size*0.55);
  return {mode,mobile,size,rad,slots,tilt,persp:Math.round(rad*(mobile?10:3.6)),cx,cy,poY,
    focus:Math.PI/2*(mobile?0.92:0.82),markR,info,dice,
    stepPx:Math.max(40,2*Math.PI*rad/Math.max(slots,6)*0.9)};
}

// Welche Alben stehen wo? pos = Album vorne (Kommazahl während des Drehens), count = Anzahl Alben.
// Passen alle Alben auf den Kreis, ist er geschlossen. Sonst zeigt er einen Ausschnitt: gegenüber vom gewählten
// Album blenden Alben ein und aus. Liefert je Platz: key (eindeutig), index (Album), d (Abstand zum gewählten),
// phi (Winkel auf dem Kreis ab vorne, im Uhrzeigersinn von oben gesehen) und opacity.
function radLayout({pos,count,slots,focus=0}){
  if(!count||!slots)return [];
  const n=Math.min(count,slots),closed=count<=slots,step=2*Math.PI/n,out=[];
  const place=(key,index,d,opacity)=>out.push({key,index,d,phi:focus+d*step,opacity});
  if(closed){
    for(let k=0;k<count;k++)place(k,k,radMod(k-pos+count/2,count)-count/2,1);
    return out;
  }
  const center=Math.round(pos),half=Math.ceil(n/2);
  for(let i=center-half;i<=center+half;i++){
    const d=i-pos,edge=n/2-Math.abs(d);
    if(edge<=0)continue;
    place(i,radMod(i,count),d,Math.min(1,edge));
  }
  return out;
}

// Album, das vorne steht
function radFocusIndex(pos,count){return count?radMod(Math.round(pos),count):-1}

// Wartezeit bei „zu viele Anfragen“: Retry-After, sonst 2, 4, 8 s; nach 4 Versuchen oder bei mehr als 60 s aufgeben (null)
function radBackoffSeconds(attempt,retryAfter){
  if(attempt>=4)return null;
  const ra=Number(retryAfter);
  if(Number.isFinite(ra)&&ra>0)return ra>60?null:Math.ceil(ra);
  return 2**(attempt+1);
}

// ---------- Vorschlag und Protokoll (W.5) ----------

// Gewicht eines Albums für den Vorschlag (W.8): seit dem letzten Hören oft Abgelehntes kommt seltener.
// Nie abgelehnt = 1; 3× abgelehnt seit dem letzten Hören = ¼. (Wie oft gehört, entscheidet radSuggest vorher, W.15.)
function radWeight(c){return 1/(1+(c?.since||0))}

// Album vorschlagen: nicht das aktuelle und keines aus exclude (in dieser Sitzung abgelehnt). Vorgeschlagen werden
// nur Alben mit der tiefsten Anzahl «gehört» unter den übrigen (W.15, Wunsch des Nutzers: z. B. nur nie gehörte),
// darunter zufällig nach radWeight. Sind alle ausgeschlossen, zählt nur noch „nicht das aktuelle“.
// Ohne counts sind alle gleich wahrscheinlich. Liefert den Index oder -1.
function radSuggest(albums,{exclude=new Set(),currentId="",counts=null,rnd=Math.random}={}){
  const all=(albums||[]).map((a,i)=>({id:a.id,i,l:counts?.[a.id]?.listens||0,w:counts?radWeight(counts[a.id]):1}));
  if(!all.length)return -1;
  let pool=all.filter(x=>x.id!==currentId&&!exclude.has(x.id));
  if(!pool.length)pool=all.filter(x=>x.id!==currentId);
  if(!pool.length)pool=all;
  const least=Math.min(...pool.map(x=>x.l));
  pool=pool.filter(x=>x.l===least);
  const total=pool.reduce((t,x)=>t+x.w,0);
  let r=rnd()*total;
  for(const x of pool){if(r<x.w)return x.i;r-=x.w}
  return pool[pool.length-1].i;
}

// Weg des Rads zum vorgeschlagenen Album: immer vorwärts; ist es weit weg, springt das Rad kurz davor
// (lead Alben) und dreht nur das letzte Stück sichtbar – sonst müssten hunderte Cover geladen werden.
function radSpin(pos,index,count,lead=10){
  const base=Math.round(pos);
  let forward=radMod(index-base,count);
  if(forward===0)forward=count;
  const to=base+forward;
  return {from:forward>lead?to-lead:pos,to};
}

// Glücksrad (W.13): Weg zum vorgeschlagenen Album, immer vorwärts und mindestens gut eine sichtbare Runde
// (slots × 1.2–1.6). Ist der Weg viel länger, springt das Rad vorher unsichtbar näher heran (wie radSpin).
// ms = Dauer des Auslaufens. rnd ist für Tests austauschbar.
function radLuckySpin(pos,index,count,slots,rnd=Math.random){
  const base=Math.round(pos),lap=Math.max(1,Math.round(slots*(1.2+rnd()*0.4)));
  let dist=radMod(index-base,count);
  if(dist===0)dist=count;
  while(dist<lap)dist+=count;
  const to=base+dist;
  return {from:dist>lap*1.6?to-lap:pos,to,ms:2400+Math.round(rnd()*600)};
}
// Auslaufen des Glücksrads: schnell los, langsam aus (t von 0 bis 1)
function radEaseOut(t){return 1-Math.pow(1-Math.min(1,Math.max(0,t)),4)}

// Zähler aus der Datenbank (Zeilen von mb_rad_stats) als Nachschlagetabelle je Album
function radCountsMap(rows){
  const out={};
  for(const r of rows||[])if(r&&r.album_id)out[r.album_id]={listens:Number(r.listens)||0,rejects:Number(r.rejects)||0,since:Number(r.rejects_since)||0,lastListen:r.last_listen||"",lastReject:r.last_reject||""};
  return out;
}

// Einen Eintrag dazuzählen; verändert counts nicht. since = Ablehnungen seit dem letzten Hören oder Behalten:
// reject zählt hoch, listen und keep setzen auf 0. (Zurücknehmen nach einem Fehler: alten Stand wiederherstellen.)
function radCount(counts,albumId,kind){
  const c={listens:0,rejects:0,since:0,lastListen:"",lastReject:"",...(counts||{})[albumId]};
  if(kind==="listen"){c.listens++;c.since=0}
  else if(kind==="reject"){c.rejects++;c.since++}
  else if(kind==="keep")c.since=0;
  return {...counts,[albumId]:c};
}

// Oft abgelehnt (W.8): Alben mit mindestens min Ablehnungen seit dem letzten Hören oder Behalten, die meisten zuerst
const RAD_OFTEN=3;
function radOftenRejected(albums,counts,min=RAD_OFTEN){
  return (albums||[]).filter(a=>(counts?.[a.id]?.since||0)>=min).sort((x,y)=>counts[y.id].since-counts[x.id].since);
}

// Zeile unter dem Titel: „3× gehört · 1× abgelehnt“
function radCountText(c){
  const l=c?.listens||0,r=c?.rejects||0;
  if(!l&&!r)return "Noch nie gehört";
  return [l?`${l}× gehört`:"Noch nie gehört",r?`${r}× abgelehnt`:""].filter(Boolean).join(" · ");
}

// Protokoll-Zeilen: Einträge (neueste zuerst) mit Albumdaten; nicht mehr gespeicherte Alben bleiben als solche sichtbar
function radProtocol(events,albums){
  const byId=new Map((albums||[]).map(a=>[a.id,a]));
  return (events||[]).filter(e=>e&&e.album_id&&["listen","reject","keep"].includes(e.kind)).map(e=>{
    const a=byId.get(e.album_id);
    return {id:e.id,kind:e.kind,auto:e.source==="auto",at:e.created_at||"",name:a?a.name:"Nicht mehr gespeichertes Album",artists:a?a.artists.join(", "):"",cover:a?a.coverSmall:""};
  });
}

// Datum fürs Protokoll: „heute 14:05“, „gestern 09:30“, sonst „12.11.2026“
function radWhen(iso,now=new Date()){
  const d=new Date(iso);
  if(!iso||Number.isNaN(d.getTime()))return "";
  const p=n=>String(n).padStart(2,"0"),day=x=>new Date(x.getFullYear(),x.getMonth(),x.getDate()).getTime();
  const diff=Math.round((day(now)-day(d))/86400000),time=`${p(d.getHours())}:${p(d.getMinutes())}`;
  if(diff===0)return `heute ${time}`;
  if(diff===1)return `gestern ${time}`;
  return `${p(d.getDate())}.${p(d.getMonth()+1)}.${d.getFullYear()}`;
}

// ---------- Farb-Räder (W.7) ----------

// Die vier Farbgruppen (Entscheid des Nutzers 16.11.2026, Violett/Pink am 20.11.2026 mit Kalt zusammengelegt); „all“ ist kein Eintrag hier, sondern das Rad mit allen Alben
const RAD_GROUPS=[{key:"warm",name:"Warm"},{key:"cold",name:"Kalt"},{key:"dark",name:"Dunkel"},{key:"light",name:"Hell"}];
function radIsGroup(key){return RAD_GROUPS.some(g=>g.key===key)}

// Farbgruppe eines Covers aus seinen Bildpunkten (RGBA-Werte hintereinander, wie von canvas.getImageData).
// Bunte Punkte stimmen nach Farbton ab (gewichtet mit der Sättigung): Rot/Orange/Gelb = warm, Grün/Blau/Violett/Pink = kalt.
// Ist weniger als ein Viertel des Covers bunt, entscheidet die Helligkeit: dunkel oder hell.
function radColorGroup(px){
  const votes={warm:0,cold:0};
  let n=0,colorful=0,lightSum=0;
  for(let i=0;i+3<px.length;i+=4){
    if(px[i+3]<128)continue;
    const r=px[i]/255,g=px[i+1]/255,b=px[i+2]/255,max=Math.max(r,g,b),min=Math.min(r,g,b),l=(max+min)/2,d=max-min;
    n++;lightSum+=l;
    const sat=d===0?0:d/(1-Math.abs(2*l-1));
    if(sat<0.25||l<0.12||l>0.92)continue; // grau, fast schwarz oder fast weiss: zählt nicht als bunt
    let h=max===r?((g-b)/d)%6:max===g?(b-r)/d+2:(r-g)/d+4;
    h=(h*60+360)%360;
    votes[h<70||h>=345?"warm":"cold"]+=sat; // Grün, Blau, Violett, Pink = kalt
    colorful++;
  }
  if(!n)return "";
  if(colorful/n>=0.25)return Object.keys(votes).reduce((best,k)=>votes[k]>votes[best]?k:best,"warm");
  return lightSum/n<0.5?"dark":"light";
}

// Räder bilden: zuerst „Alle“, dann jede Farbgruppe, die Alben hat. Eine Verschiebung von Hand (moves) geht der
// berechneten Farbe (colors) vor; „auto“ oder Unbekanntes heisst: berechnete Farbe. Alben ohne Farbe stehen nur in „Alle“.
function radWheels(albums,colors={},moves={}){
  const of=a=>radIsGroup(moves[a.id])?moves[a.id]:radIsGroup(colors[a.id])?colors[a.id]:"";
  const list=albums||[];
  return [{key:"all",name:"Alle",albums:list},...RAD_GROUPS.map(g=>({...g,albums:list.filter(a=>of(a)===g.key)})).filter(w=>w.albums.length)];
}

// Nachbar-Rad beim Wischen (dir +1/-1), am Ende geht es von vorne weiter
function radNextWheel(wheels,key,dir){
  const i=Math.max(0,wheels.findIndex(w=>w.key===key));
  return wheels.length?wheels[radMod(i+dir,wheels.length)].key:"all";
}

// ---------- Sortieren und Buchstaben (W.10) ----------

const RAD_SORTS=[{key:"added",name:"Neu gespeichert"},{key:"artist",name:"Künstler A–Z"},{key:"old",name:"Jahr alt → neu"},{key:"new",name:"Jahr neu → alt"}];
const RAD_LETTERS=["#",..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];

// Künstlername zum Sortieren: klein, ohne Akzente/Umlaut-Punkte, ohne „The “ am Anfang
function radSortName(a){
  return String(a?.artists?.[0]||"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/^the\s+/,"").trim();
}
// Buchstabe für die Buchstabenreihe: A–Z, alles andere (Ziffern, Zeichen, kein Künstler) unter „#“
function radLetter(a){const c=radSortName(a).charAt(0).toUpperCase();return c>="A"&&c<="Z"?c:"#"}

// Alben eines Rads ordnen; verändert die Liste nicht. „added“ = Reihenfolge von Spotify (zuletzt gespeichert zuerst).
// Künstler: „#“ zuerst, dann A–Z, innerhalb eines Künstlers nach Jahr. Jahr: Alben ohne Jahr stehen am Schluss.
function radSort(albums,key){
  const list=[...(albums||[])];
  const byArtist=(x,y)=>(radLetter(x)==="#")-(radLetter(y)==="#")?(radLetter(x)==="#"?-1:1):radSortName(x).localeCompare(radSortName(y))||String(x.year).localeCompare(String(y.year))||String(x.name).localeCompare(String(y.name));
  if(key==="artist")return list.sort(byArtist);
  if(key==="old"||key==="new"){
    const dir=key==="old"?1:-1;
    return list.sort((x,y)=>(!x.year)-(!y.year)||dir*(Number(x.year)-Number(y.year))||byArtist(x,y));
  }
  return list;
}

// Für eine nach Künstler sortierte Liste: Buchstabe → Platz des ersten Albums mit diesem Buchstaben
function radLetterIndex(albums){
  const out={};
  (albums||[]).forEach((a,i)=>{const l=radLetter(a);if(!(l in out))out[l]=i});
  return out;
}

// ---------- Skala am Boden (W.13) ----------
const RAD_MONTHS=["Jan","Feb","Mär","Apr","Mai","Jun","Jul","Aug","Sep","Okt","Nov","Dez"];
// Beschriftung eines Albums auf der Skala, passend zur Sortierung: Buchstabe (Künstler), Jahr (Jahr) oder
// Monat (neu gespeichert). Ohne Jahr bzw. Datum: "".
function radMark(a,sort){
  if(sort==="artist")return radLetter(a);
  if(sort==="old"||sort==="new"){const y=Number(a?.year);return y?String(y):""}
  const t=new Date(a?.added||"");
  return Number.isNaN(t.getTime())?"":`${RAD_MONTHS[t.getMonth()]} ${String(t.getFullYear()).slice(2)}`;
}
// Beschriftungen der Skala für alle Alben (Liste gleich lang wie albums, "" = keine): beim ersten Album jeder Gruppe,
// aber höchstens alle gap Alben, damit sich die Beschriftungen nicht überdecken (W.15; Jahre wechseln oft, darum
// dort 3, sonst 2). Ein übersprungener Wechsel wird nachgeholt, sobald wieder Platz ist (mit dem Wert des Albums dort).
function radMarks(albums,sort,gap=sort==="old"||sort==="new"?3:2){
  const list=albums||[],out=new Array(list.length).fill("");
  let last=-Infinity,pending=false;
  for(let i=0;i<list.length;i++){
    const m=radMark(list[i],sort);
    if(i===0||m!==radMark(list[i-1],sort))pending=true;
    if(!pending||!m)continue;
    if(i-last<gap)continue;
    out[i]=m;last=i;pending=false;
  }
  return out;
}

// ---------- Automatisch erkennen (W.9) ----------

// Ein Album gilt als gehört, wenn innerhalb von 24 Stunden mindestens die Hälfte seiner Songs lief (höchstens 8 nötig).
const RAD_AUTO_MAX=8,RAD_DAY_MS=24*3600*1000;
function radNeededTracks(total){return Math.max(1,Math.min(RAD_AUTO_MAX,Math.ceil((Number(total)||0)/2)))}

// Schlüssel für «dasselbe Album in anderer Fassung» (W.15): Name ohne Zusätze wie (Deluxe Edition), [Remastered],
// «- 2011 Remaster» und erster Künstler, klein und ohne Satzzeichen. "" wenn etwas fehlt.
const RAD_VERSION=/deluxe|remaster|edition|version|expanded|anniversary|bonus|mono|stereo/;
function radAlbumKey(name,artist){
  let n=String(name||"").toLowerCase();
  n=n.replace(/\s*[([][^)\]]*[)\]]/g,m=>RAD_VERSION.test(m)?"":m).replace(/\s+-\s+[^-]*$/,m=>RAD_VERSION.test(m)?"":m);
  const norm=x=>x.normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[^\p{L}\p{N}]+/gu," ").trim();
  n=norm(n);const a=norm(String(artist||"").toLowerCase());
  return n&&a?`${n}|${a}`:"";
}
// Nachschlagetabelle Schlüssel → Album-ID der gespeicherten Alben (bei gleichem Schlüssel gilt das erste)
function radAlbumAliases(albums){
  const m=new Map();
  for(const a of albums||[]){const k=radAlbumKey(a.name,a.artists?.[0]);if(k&&!m.has(k))m.set(k,a.id)}
  return m;
}
// Welches gespeicherte Album ist ein gespielter Song? Gleiche ID, sonst gleicher Schlüssel (andere Fassung). "" = keines.
function radSavedAlbumOf(album,saved,alias){
  if(!album?.id)return "";
  if(saved?.has(album.id))return album.id;
  return alias?.get(radAlbumKey(album.name,album.artists?.[0]?.name))||"";
}

// Aus Spotifys „zuletzt gespielt“ (items: {played_at, track:{id, album:{id,name,artists,total_tracks}}}) die gehörten
// Alben bestimmen. Nur Alben aus saved (Map Album-ID → Anzahl Songs; fehlt die Zahl, gilt total_tracks von Spotify),
// auch in anderer Fassung über alias (radAlbumAliases, W.15). Gezählt werden verschiedene Songs; ist die Regel erfüllt,
// entsteht ein Eintrag zum Zeitpunkt dieses Songs, danach wird neu gezählt.
// Liefert [{album_id, at}] (album_id = gespeichertes Album, at = ISO-Zeit). Doppelte am selben Tag filtert die Datenbank.
function radDetectListens(items,saved,alias=null){
  const byAlbum=new Map();
  for(const it of items||[]){
    const id=radSavedAlbumOf(it?.track?.album,saved,alias),t=Date.parse(it?.played_at||""),track=it?.track?.id;
    if(!id||!track||!Number.isFinite(t))continue;
    if(!byAlbum.has(id))byAlbum.set(id,{total:saved.get(id)||it.track.album.total_tracks,plays:[]});
    byAlbum.get(id).plays.push({t,track});
  }
  const out=[];
  for(const [id,{total,plays}] of byAlbum){
    const need=radNeededTracks(total);
    plays.sort((a,b)=>a.t-b.t);
    let win=[];
    for(const p of plays){
      win=win.filter(x=>p.t-x.t<RAD_DAY_MS);
      win.push(p);
      if(new Set(win.map(x=>x.track)).size>=need){out.push({album_id:id,at:new Date(p.t).toISOString()});win=[]}
    }
  }
  return out.sort((a,b)=>a.at.localeCompare(b.at));
}

// Bericht für «Erkennung prüfen» (W.15): je gespieltem Album aus „zuletzt gespielt“, neuestes zuerst:
// {id, name, artists, cover, savedId ("" = nicht gespeichert), other (andere Fassung eines gespeicherten), played
// (verschiedene Songs), need, counted (zählt als gehört), last (ISO)}.
function radDetectReport(items,saved,alias=null){
  const found=new Set(radDetectListens(items,saved,alias).map(x=>x.album_id));
  const groups=new Map();
  for(const it of items||[]){
    const al=it?.track?.album,t=it?.played_at||"";
    if(!al?.id||!it?.track?.id)continue;
    if(!groups.has(al.id)){
      const savedId=radSavedAlbumOf(al,saved,alias);
      groups.set(al.id,{id:al.id,name:al.name||"",artists:(al.artists||[]).map(x=>x?.name).filter(Boolean).join(", "),
        cover:(al.images||[]).at(-1)?.url||"",savedId,other:!!savedId&&savedId!==al.id,tracks:new Set(),
        need:radNeededTracks(saved?.get(savedId)||al.total_tracks),last:t});
    }
    const g=groups.get(al.id);g.tracks.add(it.track.id);if(t>g.last)g.last=t;
  }
  return [...groups.values()].map(({tracks,...g})=>({...g,played:tracks.size,counted:!!g.savedId&&found.has(g.savedId)}))
    .sort((a,b)=>b.last.localeCompare(a.last));
}

if(typeof module!=="undefined")module.exports={radMod,radAlbum,radPickCover,radAlbums,radSpokeRing,radLayout,radFocusIndex,radBackoffSeconds,radLuckySpin,radEaseOut,radMark,radMarks,radWeight,radSuggest,radSpin,radCountsMap,RAD_OFTEN,radOftenRejected,radNeededTracks,radDetectListens,radAlbumKey,radAlbumAliases,radSavedAlbumOf,radDetectReport,radCount,radCountText,radProtocol,radWhen,RAD_GROUPS,radIsGroup,radColorGroup,radWheels,radNextWheel,RAD_SORTS,RAD_LETTERS,radSortName,radLetter,radSort,radLetterIndex};
