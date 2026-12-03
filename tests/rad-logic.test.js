const test=require("node:test");
const assert=require("node:assert/strict");
const {radMod,radAlbum,radPickCover,radAlbums,radSpokeRing,radLayout,radFocusIndex,radBackoffSeconds,radLuckySpin,radEaseOut,radMark,radMarks,radWeight,radSuggest,radSpin,radCountsMap,RAD_OFTEN,radOftenRejected,radNeededTracks,radDetectListens,radAlbumKey,radAlbumAliases,radSavedAlbumOf,radDetectReport,radCount,radCountText,radProtocol,radWhen,RAD_GROUPS,radColorGroup,radWheels,radNextWheel,RAD_SORTS,RAD_LETTERS,radSortName,radLetter,radSort,radLetterIndex}=require("../tools/rad-logic.js");

const imgs=[{url:"big",width:640},{url:"mid",width:300},{url:"small",width:64}];
const item=(id,extra={})=>({added_at:"2026-11-01T10:00:00Z",album:{id,name:`Album ${id}`,album_type:"album",total_tracks:12,release_date:"2020-05-01",artists:[{name:"Eno"}],images:imgs,uri:`spotify:album:${id}`,external_urls:{spotify:`https://open.spotify.com/album/${id}`},...extra}});

test("radMod bleibt auch bei negativen Zahlen im Bereich",()=>{
  assert.equal(radMod(-1,5),4);
  assert.equal(radMod(7,5),2);
});

test("Cover: kleinstes Bild, das gross genug ist, sonst das grösste",()=>{
  assert.equal(radPickCover(imgs,300),"mid");
  assert.equal(radPickCover(imgs,64),"small");
  assert.equal(radPickCover(imgs,301),"big");
  assert.equal(radPickCover([{url:"a",width:64},{url:"b",width:160}],300),"b");
  assert.equal(radPickCover([],300),"");
});

test("Album wird auf das Nötige gekürzt",()=>{
  const a=radAlbum(item("x1"));
  assert.deepEqual(a,{id:"x1",name:"Album x1",artists:["Eno"],year:"2020",type:"album",tracks:12,added:"2026-11-01T10:00:00Z",uri:"spotify:album:x1",url:"https://open.spotify.com/album/x1",cover:"mid",coverSmall:"small"});
});

test("Alben ohne Cover und Doppelte fallen weg, Reihenfolge bleibt",()=>{
  const list=radAlbums([item("a"),item("b",{images:[]}),item("a"),{album:null},item("c")]);
  assert.deepEqual(list.map(a=>a.id),["a","c"]);
});

// Rechte Kante des gewählten Covers (1.25×) auf dem Bildschirm, ohne Perspektive: Mitte + Radius·sin(focus) + halbe Breite
const rightEdge=r=>r.rad*Math.sin(r.focus)+r.size*1.25/2;

test("Speichen-Kreis passt: Handy 375 × 667",()=>{
  const r=radSpokeRing(375,667,200);
  assert.equal(r.mobile,true);
  assert.equal(r.slots,26);
  assert.ok(rightEdge(r)<=375/2,"gewähltes Cover rechts ragt nicht über den Rand");
  assert.ok(r.size>=44,`Cover gross genug zum Tippen (${r.size})`);
  assert.ok(r.markR>r.rad+r.size/2,"Skala ausserhalb der Cover");
  assert.ok(r.stepPx>=40,"Ziehen dreht nicht zu nervös");
});

test("Speichen-Kreis passt: Desktop 1280 × 720",()=>{
  const r=radSpokeRing(1280,720,200);
  assert.equal(r.mobile,false);
  assert.equal(r.slots,36);
  assert.ok(rightEdge(r)<=1280/2-24);
  assert.ok(r.rad<=720*0.42+1e-9,"Kreis nicht höher als die Fläche");
});

test("Handy hochkant: Kreis direkt unter der Sortierung, Titel darunter",()=>{
  const r=radSpokeRing(375,609,200);
  assert.equal(r.mode,"tall");
  const deg=Math.PI/180,above=1.18*(r.size*Math.cos(-r.tilt*deg)+r.rad*Math.sin(-r.tilt*deg));
  assert.ok(r.cy-above>=48,"hinterste Cover nicht unter der Sortierung");
  assert.ok(r.cy-above<=70,"oben kein leerer Streifen");
  assert.equal(r.info.anchor,"top");
  assert.ok(r.info.y>r.cy+r.markR*Math.sin(-r.tilt*deg),"Titel unter der Skala");
  assert.equal(r.dice,null,"Würfel unten in der Mitte (CSS)");
});

test("Handy quer: Kreis links, Titel und Würfel rechts daneben",()=>{
  for(const [w,h] of [[667,262],[740,282],[844,298],[932,338]]){
    const r=radSpokeRing(w,h,200);
    assert.equal(r.mode,"wide",`${w}×${h}`);
    assert.ok(r.size>=44,`Cover gross genug (${r.size})`);
    assert.ok(r.cx-r.markR>=0,"Skala links im Bild");
    assert.ok(r.info.x-r.info.w/2>=r.cx+r.markR,"Titel neben der Skala, nicht darüber");
    assert.ok(r.info.x+r.info.w/2<=w,"Titel rechts im Bild");
    assert.ok(r.dice.x+26<=w&&r.dice.y+26<=h,"Würfel im Bild");
  }
  assert.equal(radSpokeRing(1024,700,200).mode,"desk","Tablet quer bleibt wie am Computer");
});

test("Wenige Alben: so viele Plätze wie Alben",()=>{
  assert.equal(radSpokeRing(1280,720,5).slots,5);
  assert.equal(radSpokeRing(1280,720,0).slots,1);
});

test("Geschlossener Kreis: jedes Album genau einmal, gewähltes beim Fokus-Winkel",()=>{
  const L=radLayout({pos:2,count:6,slots:14,focus:1});
  assert.equal(L.length,6);
  assert.deepEqual(L.map(p=>p.index).sort(),[0,1,2,3,4,5]);
  const front=L.find(p=>p.index===2);
  assert.equal(front.d,0);
  assert.ok(Math.abs(front.phi-1)<1e-9);
  assert.ok(L.every(p=>p.opacity===1));
  // gleichmässig verteilt: Abstand eine Sechstel-Runde
  assert.ok(Math.abs(L.find(p=>p.index===3).phi-1-Math.PI/3)<1e-9);
});

test("Offener Kreis: Ausschnitt um das gewählte Album, gegenüber ausgeblendet, läuft endlos um",()=>{
  const L=radLayout({pos:0,count:100,slots:14});
  assert.ok(L.length<=15&&L.length>=13);
  assert.equal(new Set(L.map(p=>p.key)).size,L.length,"Schlüssel eindeutig");
  assert.equal(new Set(L.map(p=>p.index)).size,L.length,"kein Album doppelt");
  assert.ok(L.some(p=>p.index===99),"vor dem ersten Album kommt das letzte");
  assert.equal(L.find(p=>p.d===0).index,0);
  assert.ok(L.filter(p=>Math.abs(p.d)>6).every(p=>p.opacity<1));
  assert.ok(L.filter(p=>Math.abs(p.d)<=5).every(p=>p.opacity===1));
});

test("Beim Drehen verschiebt sich alles stetig",()=>{
  const at=pos=>radLayout({pos,count:100,slots:14}).find(p=>p.key===11).phi;
  assert.ok(at(10)>at(10.5)&&at(10.5)>at(11));
  assert.ok(Math.abs(at(11))<1e-9);
});

test("Glücksrad: immer vorwärts, mindestens gut eine Runde, landet auf dem Album",()=>{
  for(const rnd of [()=>0,()=>0.999]){
    for(const [pos,index,count] of [[0,5,100],[3,3,100],[10,9,26],[0,1,3],[7,2,500]]){
      const s=radLuckySpin(pos,index,count,26,rnd);
      assert.equal(radMod(s.to,count),index);
      assert.ok(s.to>pos,"vorwärts");
      assert.ok(s.to-s.from>=Math.round(26*1.2),"mindestens eine Runde sichtbar");
      assert.ok(s.to-s.from<=Math.round(26*1.6)*1.6+count,"nicht endlos");
      assert.ok(s.ms>=2400&&s.ms<=3000);
    }
  }
  // weiter Weg: springt vorher heran
  const far=radLuckySpin(0,450,500,26,()=>0);
  assert.equal(far.to-far.from,31);
});

test("Glücksrad läuft langsam aus",()=>{
  assert.equal(radEaseOut(0),0);assert.equal(radEaseOut(1),1);assert.equal(radEaseOut(2),1);
  assert.ok(radEaseOut(0.5)>0.9,"in der ersten Hälfte schon fast am Ziel");
});

test("Skala: Buchstabe, Jahr oder Monat je nach Sortierung",()=>{
  const a={artists:["The Beatles"],year:"1969",added:"2026-11-03T10:00:00Z"};
  assert.equal(radMark(a,"artist"),"B");
  assert.equal(radMark(a,"old"),"1969");
  assert.equal(radMark({...a,year:"2004"},"new"),"2004");
  assert.equal(radMark({...a,year:""},"old"),"");
  assert.equal(radMark(a,"added"),"Nov 26");
  assert.equal(radMark({...a,added:""},"added"),"");
});

test("Skala: Markierung nur beim ersten Album jeder Gruppe",()=>{
  const list=[{artists:["Abba"]},{artists:["Air"]},{artists:["Beck"]},{artists:["Blur"]},{artists:["Cher"]}];
  assert.deepEqual(radMarks(list,"artist"),["A","","B","","C"]);
  assert.deepEqual(radMarks([],"artist"),[]);
  // Andere Sortierungen: höchstens alle 2 Alben (sonst überdecken sich die Beschriftungen)
  assert.deepEqual(radMarks(["Abba","Bach","Cher"].map(n=>({artists:[n]})),"artist"),["A","","C"]);
  // Jahre: höchstens alle 3 Alben eine Zahl; übersprungene Wechsel werden nachgeholt
  const ys=["1990","1991","1991","1991","1992","1993","1994","1994"].map(year=>({year}));
  assert.deepEqual(radMarks(ys,"old"),["1990","","","1991","","","1994",""]);
});

test("Vorderes Album",()=>{
  assert.equal(radFocusIndex(-1,10),9);
  assert.equal(radFocusIndex(10.4,10),0);
  assert.equal(radFocusIndex(3,0),-1);
});

test("Wartezeit bei zu vielen Anfragen",()=>{
  assert.equal(radBackoffSeconds(0,null),2);
  assert.equal(radBackoffSeconds(2,null),8);
  assert.equal(radBackoffSeconds(0,"5"),5);
  assert.equal(radBackoffSeconds(0,"600"),null);
  assert.equal(radBackoffSeconds(4,null),null);
});

// ---------- Vorschlag und Protokoll (W.5) ----------
const five=["a","b","c","d","e"].map(id=>({id,name:`Album ${id}`,artists:["Eno"],coverSmall:`c-${id}`}));

test("Vorschlag: nie das aktuelle, nie ein in dieser Sitzung abgelehntes",()=>{
  for(let k=0;k<50;k++){
    const i=radSuggest(five,{exclude:new Set(["b","c"]),currentId:"a",rnd:()=>k/50});
    assert.ok(["d","e"].includes(five[i].id));
  }
});

test("Vorschlag: alles abgelehnt → wieder aus allen ausser dem aktuellen; ein Album → dieses; keine → -1",()=>{
  const i=radSuggest(five,{exclude:new Set(["a","b","c","d","e"]),currentId:"a",rnd:()=>0});
  assert.equal(five[i].id,"b");
  assert.equal(radSuggest([five[0]],{currentId:"a"}),0);
  assert.equal(radSuggest([]),-1);
  assert.equal(radSuggest(five,{rnd:()=>0.9999}),4);
});

test("Dreh zum Vorschlag: immer vorwärts, weite Wege werden abgekürzt",()=>{
  assert.deepEqual(radSpin(3,6,100),{from:3,to:6});
  assert.deepEqual(radSpin(3,60,100),{from:50,to:60});
  assert.deepEqual(radSpin(98,2,100),{from:98,to:102});
  assert.deepEqual(radSpin(-1,0,100),{from:-1,to:0});
  assert.deepEqual(radSpin(4,4,100),{from:94,to:104});
});

test("Zähler: aus der Datenbank, dazuzählen und zurücknehmen",()=>{
  const m=radCountsMap([{album_id:"a",listens:"3",rejects:1,rejects_since:"1",last_listen:"2026-11-14T10:00:00Z",last_reject:null}]);
  assert.deepEqual(m.a,{listens:3,rejects:1,since:1,lastListen:"2026-11-14T10:00:00Z",lastReject:""});
  const m2=radCount(m,"a","listen");
  assert.equal(m2.a.listens,4);
  assert.equal(m.a.listens,3,"Original bleibt");
  assert.equal(radCount(m2,"b","reject").b.rejects,1);
});

test("Zählertext",()=>{
  assert.equal(radCountText(undefined),"Noch nie gehört");
  assert.equal(radCountText({listens:3,rejects:1}),"3× gehört · 1× abgelehnt");
  assert.equal(radCountText({listens:0,rejects:2}),"Noch nie gehört · 2× abgelehnt");
  assert.equal(radCountText({listens:1,rejects:0}),"1× gehört");
});

test("Protokoll: Albumdaten dazu, unbekannte Alben bleiben sichtbar, kaputte Einträge fallen weg",()=>{
  const rows=radProtocol([{id:2,album_id:"b",kind:"reject",created_at:"x"},{id:1,album_id:"zz",kind:"listen",created_at:"y"},{id:0,album_id:"a",kind:"anderes"},null],five);
  assert.equal(rows.length,2);
  assert.deepEqual(rows[0],{id:2,kind:"reject",auto:false,at:"x",name:"Album b",artists:"Eno",cover:"c-b"});
  assert.equal(rows[1].name,"Nicht mehr gespeichertes Album");
});

test("Datum im Protokoll",()=>{
  const now=new Date(2026,10,14,18,0);
  assert.equal(radWhen(new Date(2026,10,14,9,5).toISOString(),now),"heute 09:05");
  assert.equal(radWhen(new Date(2026,10,13,23,59).toISOString(),now),"gestern 23:59");
  assert.equal(radWhen(new Date(2026,10,2,12,0).toISOString(),now),"02.11.2026");
  assert.equal(radWhen("",now),"");
});

// ---------- Farb-Räder (W.7) ----------
const fill=(...colors)=>colors.flatMap(([r,g,b,count])=>Array.from({length:count},()=>[r,g,b,255])).flat();

test("Farbgruppe: klare Farben",()=>{
  assert.equal(radColorGroup(fill([220,30,30,16])),"warm","Rot");
  assert.equal(radColorGroup(fill([240,150,20,16])),"warm","Orange");
  assert.equal(radColorGroup(fill([240,220,40,16])),"warm","Gelb");
  assert.equal(radColorGroup(fill([120,70,30,16])),"warm","Braun");
  assert.equal(radColorGroup(fill([40,160,70,16])),"cold","Grün");
  assert.equal(radColorGroup(fill([30,90,220,16])),"cold","Blau");
  assert.equal(radColorGroup(fill([30,200,200,16])),"cold","Türkis");
  assert.equal(radColorGroup(fill([150,50,220,16])),"cold","Violett");
  assert.equal(radColorGroup(fill([240,60,160,16])),"cold","Pink");
});

test("Farbgruppe: ohne Farbe entscheidet die Helligkeit",()=>{
  assert.equal(radColorGroup(fill([10,10,10,16])),"dark");
  assert.equal(radColorGroup(fill([250,250,250,16])),"light");
  assert.equal(radColorGroup(fill([90,90,90,16])),"dark","dunkles Grau");
  assert.equal(radColorGroup(fill([190,190,190,16])),"light","helles Grau");
});

test("Farbgruppe: wenig Farbe auf Schwarz bleibt dunkel, viel Farbe gewinnt",()=>{
  assert.equal(radColorGroup(fill([10,10,10,14],[220,30,30,2])),"dark","ein Achtel rot");
  assert.equal(radColorGroup(fill([10,10,10,10],[220,30,30,6])),"warm","über ein Viertel rot");
  assert.equal(radColorGroup(fill([30,90,220,9],[220,30,30,7])),"cold","mehr Blau als Rot");
});

test("Farbgruppe: durchsichtige Punkte zählen nicht, leeres Bild hat keine Gruppe",()=>{
  assert.equal(radColorGroup([220,30,30,0,10,10,10,255]),"dark");
  assert.equal(radColorGroup([]),"");
  assert.equal(radColorGroup([220,30,30,0]),"");
});

test("Räder: Alle zuerst, leere Gruppen fehlen, Verschiebung geht vor, auto nimmt die berechnete Farbe",()=>{
  const w=radWheels(five,{a:"warm",b:"warm",c:"cold",d:"dark"},{b:"light",c:"auto",d:"pink"});
  assert.deepEqual(w.map(x=>x.key),["all","warm","cold","dark","light"]);
  assert.deepEqual(w[0].albums.map(a=>a.id),["a","b","c","d","e"]);
  assert.deepEqual(w.find(x=>x.key==="warm").albums.map(a=>a.id),["a"]);
  assert.deepEqual(w.find(x=>x.key==="light").albums.map(a=>a.id),["b"]);
  assert.deepEqual(w.find(x=>x.key==="dark").albums.map(a=>a.id),["d"],"alte Verschiebung „pink“ gilt als automatisch");
  assert.deepEqual(w.find(x=>x.key==="cold").albums.map(a=>a.id),["c"]);
  assert.equal(w.find(x=>x.key==="light").name,"Hell");
  assert.deepEqual(radWheels(five).map(x=>x.key),["all"],"ohne Farben nur Alle");
  assert.equal(RAD_GROUPS.length,4);
});

test("Nachbar-Rad: vor und zurück, am Ende von vorne",()=>{
  const w=radWheels(five,{a:"warm",c:"cold"});
  assert.equal(radNextWheel(w,"all",1),"warm");
  assert.equal(radNextWheel(w,"cold",1),"all");
  assert.equal(radNextWheel(w,"all",-1),"cold");
  assert.equal(radNextWheel(w,"gibt-es-nicht",1),"warm");
});

// ---------- Sortieren und Buchstaben (W.10) ----------
const al=(id,artist,year)=>({id,name:`Album ${id}`,artists:artist?[artist]:[],year});
const mixed=[al("1","The Roots","1999"),al("2","Élodie","2010"),al("3","2Pac","1996"),al("4","Nas","1994"),al("5","nas","2001"),al("6","Beyoncé",""),al("7","","2005")];

test("Sortiername und Buchstabe: The, Akzente, Ziffern, kein Künstler",()=>{
  assert.equal(radSortName(mixed[0]),"roots");
  assert.equal(radLetter(mixed[0]),"R");
  assert.equal(radLetter(mixed[1]),"E");
  assert.equal(radLetter(mixed[2]),"#");
  assert.equal(radLetter(mixed[6]),"#");
  assert.equal(radLetter(al("x","Ärzte","")),"A");
  assert.equal(radLetter(al("x","Theodor","")),"T","nur „The “ mit Leerzeichen fällt weg");
});

test("Sortieren nach Künstler: # zuerst, dann A–Z, gleicher Künstler nach Jahr",()=>{
  const ids=radSort(mixed,"artist").map(a=>a.id);
  assert.deepEqual(ids.slice(0,2).sort(),["3","7"],"Ziffern und ohne Künstler vorne");
  assert.deepEqual(ids.slice(2),["6","2","4","5","1"]);
  assert.deepEqual(mixed.map(a=>a.id),["1","2","3","4","5","6","7"],"Original bleibt");
});

test("Sortieren nach Jahr: alt → neu und neu → alt, ohne Jahr am Schluss",()=>{
  assert.deepEqual(radSort(mixed,"old").map(a=>a.id),["4","3","1","5","7","2","6"]);
  assert.deepEqual(radSort(mixed,"new").map(a=>a.id),["2","7","5","1","3","4","6"]);
});

test("Sortieren: gespeichert und Unbekanntes lassen die Reihenfolge",()=>{
  assert.deepEqual(radSort(mixed,"added").map(a=>a.id),["1","2","3","4","5","6","7"]);
  assert.deepEqual(radSort(mixed,"quatsch").map(a=>a.id),["1","2","3","4","5","6","7"]);
  assert.deepEqual(radSort(undefined,"artist"),[]);
});

test("Buchstabenreihe: erster Platz je Buchstabe",()=>{
  const idx=radLetterIndex(radSort(mixed,"artist"));
  assert.deepEqual(idx,{"#":0,B:2,E:3,N:4,R:6});
  assert.equal(RAD_LETTERS.length,27);
  assert.equal(RAD_SORTS.length,4);
});

// ---------- Vorschlag gewichtet und „Oft abgelehnt“ (W.8) ----------
test("Zähler: Ablehnungen seit dem letzten Hören – reject zählt, listen und keep setzen zurück",()=>{
  let m=radCount({},"a","reject");m=radCount(m,"a","reject");
  assert.deepEqual([m.a.rejects,m.a.since],[2,2]);
  m=radCount(m,"a","listen");
  assert.deepEqual([m.a.listens,m.a.rejects,m.a.since],[1,2,0]);
  m=radCount(radCount(m,"a","reject"),"a","keep");
  assert.deepEqual([m.a.listens,m.a.rejects,m.a.since],[1,3,0],"keep zählt nicht als gehört");
});

test("Gewicht: oft Abgelehntes seltener, gehört zählt hier nicht",()=>{
  assert.equal(radWeight(undefined),1);
  assert.equal(radWeight({listens:1,since:0}),1);
  assert.equal(radWeight({listens:0,since:3}),0.25);
});

test("Vorschlag: nur Alben mit der tiefsten Anzahl gehört (W.15)",()=>{
  const counts={a:{listens:2,since:0},b:{listens:0,since:0},c:{listens:1,since:0},d:{listens:0,since:3}};
  const four=five.slice(0,4);
  const got=new Set();
  for(let k=0;k<100;k++)got.add(radSuggest(four,{counts,rnd:()=>(k+0.5)/100}));
  assert.deepEqual([...got].sort(),[1,3],"nur die nie gehörten b und d");
  // d ist oft abgelehnt: kommt seltener als b
  let b=0;for(let k=0;k<100;k++)if(radSuggest(four,{counts,rnd:()=>(k+0.5)/100})===1)b++;
  assert.equal(b,80);
  // Sind die nie gehörten in dieser Sitzung abgelehnt, kommt die nächste Stufe (1× gehört)
  assert.equal(radSuggest(four,{counts,exclude:new Set(["b","d"]),rnd:()=>0.5}),2);
  // Alle gleich oft gehört: alle möglich
  assert.equal(radSuggest(five,{counts:{},rnd:()=>0.9999}),4);
});

test("Oft abgelehnt: ab 3 seit dem letzten Hören, die meisten zuerst",()=>{
  const counts={a:{since:3},b:{since:5},c:{since:2},d:{since:0}};
  assert.deepEqual(radOftenRejected(five,counts).map(x=>x.id),["b","a"]);
  assert.deepEqual(radOftenRejected(five,null),[]);
  assert.equal(RAD_OFTEN,3);
});

test("Protokoll zeigt auch Behalten",()=>{
  assert.equal(radProtocol([{id:3,album_id:"a",kind:"keep",created_at:"z"}],five)[0].kind,"keep");
});

// ---------- Automatisch erkennen (W.9) ----------
const play=(album,track,iso,total=10)=>({played_at:iso,track:{id:track,album:{id:album,total_tracks:total}}});
const h=n=>new Date(Date.UTC(2026,10,20,8)+n*3600*1000).toISOString();

test("Nötige Songs: Hälfte, höchstens 8, mindestens 1",()=>{
  assert.equal(radNeededTracks(10),5);
  assert.equal(radNeededTracks(7),4);
  assert.equal(radNeededTracks(30),8);
  assert.equal(radNeededTracks(1),1);
  assert.equal(radNeededTracks(undefined),1);
});

test("Erkennen: Hälfte der Songs innerhalb eines Tages zählt, Zeitpunkt = Song, der die Regel erfüllt",()=>{
  const saved=new Map([["A",10]]);
  const items=[play("A","1",h(0)),play("A","2",h(0.1)),play("A","3",h(0.2)),play("A","4",h(0.3)),play("A","5",h(0.4))];
  assert.deepEqual(radDetectListens(items.reverse(),saved),[{album_id:"A",at:h(0.4)}]);
  assert.deepEqual(radDetectListens(items.slice(1),saved),[],"4 von 10 reicht nicht");
});

test("Erkennen: gleicher Song mehrfach zählt einmal, über 24 Stunden verteilt zählt nicht",()=>{
  const saved=new Map([["A",4]]);
  assert.deepEqual(radDetectListens([play("A","1",h(0)),play("A","1",h(1)),play("A","1",h(2))],saved),[]);
  assert.deepEqual(radDetectListens([play("A","1",h(0)),play("A","2",h(25))],saved),[]);
  assert.equal(radDetectListens([play("A","1",h(0)),play("A","2",h(23))],saved).length,1);
});

test("Erkennen: nur gespeicherte Alben, Anzahl Songs aus der eigenen Liste, kaputte Einträge fallen weg",()=>{
  const saved=new Map([["A",2],["B",0]]);
  const items=[play("A","1",h(0),30),play("C","9",h(0)),play("B","7",h(1),2),{played_at:"kaputt",track:{id:"x",album:{id:"A"}}},null];
  assert.deepEqual(radDetectListens(items,saved).map(x=>x.album_id),["A","B"],"A braucht 1 von 2 (eigene Liste), B 1 von 2 (Spotify)");
});

test("Erkennen: zweimal ganz gehört gibt zwei Einträge",()=>{
  const saved=new Map([["A",4]]);
  const items=[play("A","1",h(0)),play("A","2",h(1)),play("A","1",h(30)),play("A","2",h(31))];
  assert.deepEqual(radDetectListens(items,saved).map(x=>x.at),[h(1),h(31)]);
});

test("Andere Fassung: gleicher Name ohne Zusatz und gleicher Künstler",()=>{
  assert.equal(radAlbumKey("Abbey Road (Remastered 2019)","The Beatles"),radAlbumKey("Abbey Road","The Beatles"));
  assert.equal(radAlbumKey("Rumours - 2004 Remaster","Fleetwood Mac"),"rumours|fleetwood mac");
  assert.equal(radAlbumKey("Café [Deluxe]","Zoë"),"cafe|zoe");
  assert.notEqual(radAlbumKey("Live at Leeds (Live)","The Who"),radAlbumKey("Live at Leeds","The Who"),"Live ist ein anderes Album");
  assert.equal(radAlbumKey("","X"),"");
});

const vplay=(album,name,artist,track,iso,total=4)=>({played_at:iso,track:{id:track,album:{id:album,name,artists:[{name:artist}],total_tracks:total,images:[{url:"g"},{url:"k"}]}}});
test("Erkennen: andere Fassung eines gespeicherten Albums zählt für das gespeicherte",()=>{
  const saved=new Map([["S",4]]);
  const alias=radAlbumAliases([{id:"S",name:"Blue",artists:["Joni"]}]);
  const items=[vplay("D","Blue (Deluxe Edition)","Joni","1",h(0)),vplay("D","Blue (Deluxe Edition)","Joni","2",h(1))];
  assert.deepEqual(radDetectListens(items,saved).map(x=>x.album_id),[],"ohne alias nicht");
  assert.deepEqual(radDetectListens(items,saved,alias).map(x=>x.album_id),["S"]);
  assert.equal(radSavedAlbumOf({id:"S"},saved,alias),"S");
  assert.equal(radSavedAlbumOf({id:"X",name:"Other",artists:[{name:"Joni"}]},saved,alias),"");
});

test("Bericht «Erkennung prüfen»: je Album gespielt/nötig/zählt, neuestes zuerst",()=>{
  const saved=new Map([["S",4],["T",10]]);
  const alias=radAlbumAliases([{id:"S",name:"Blue",artists:["Joni"]},{id:"T",name:"Ten",artists:["PJ"]}]);
  const items=[vplay("D","Blue (Deluxe Edition)","Joni","1",h(0)),vplay("D","Blue (Deluxe Edition)","Joni","2",h(1)),
    vplay("T","Ten","PJ","9",h(2),10),vplay("N","Nope","Z","7",h(3))];
  const r=radDetectReport(items,saved,alias);
  assert.deepEqual(r.map(x=>x.id),["N","T","D"]);
  assert.deepEqual(r.map(x=>[x.savedId,x.other,x.played,x.need,x.counted]),[["",false,1,2,false],["T",false,1,5,false],["S",true,2,2,true]]);
  assert.equal(r[0].cover,"k","kleinstes Bild");
  assert.deepEqual(radDetectReport(null,saved),[]);
});
