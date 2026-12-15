const test=require("node:test");
const assert=require("node:assert/strict");
const {faAlbumRows,faFilter,faMaxCount,faArtist}=require("../tools/fehlend-logic.js");

const art={id:"r",name:"Rin"};
const albA={id:"A",name:"Eros",artists:[art],total_tracks:14};
const albB={id:"B",name:"Planet Megatron",artists:[art,{name:"Bausa"}],total_tracks:12};
const albSaved={id:"S",name:"Gespeichert",artists:[art]};
const tr=(id,album,extra={})=>({id,type:"track",album,...extra});
const range=(n,album,p="t")=>Array.from({length:n},(_,i)=>tr(`${p}${album.id}${i}`,album));

test("zählt je Playlist einzeln und gleiche Lieder einmal",()=>{
  const p1={id:"p1",name:"Auto",tracks:[...range(4,albA),tr("tA0",albA)]}; // Duplikat in derselben Playlist
  const p2={id:"p2",name:"Gym",tracks:range(3,albA)}; // dieselben 3 Lieder nochmals
  const [row]=faAlbumRows([p1,p2],new Set());
  assert.equal(row.total,4);
  assert.equal(row.max,4);
  assert.deepEqual(row.per.map(p=>[p.name,p.count]),[["Auto",4],["Gym",3]]);
});

test("gespeicherte Alben, lokale Dateien und Podcasts fallen weg",()=>{
  const p={id:"p",name:"Mix",tracks:[...range(6,albSaved),tr("loc",albA,{is_local:true}),{id:"ep",type:"episode",album:albA},null,tr("ok",albA)]};
  const rows=faAlbumRows([p],new Set(["S"]));
  assert.equal(rows.length,1);
  assert.equal(rows[0].album.id,"A");
  assert.equal(rows[0].total,1);
});

test("Schwelle gilt je Playlist, nicht über alle zusammen",()=>{
  const p1={id:"p1",name:"Eins",tracks:range(3,albA,"x")};
  const p2={id:"p2",name:"Zwei",tracks:range(3,albA,"y")};
  const p3={id:"p3",name:"Drei",tracks:range(5,albB)};
  const rows=faAlbumRows([p1,p2,p3],new Set());
  const a=rows.find(r=>r.album.id==="A");
  assert.equal(a.total,6);
  assert.equal(a.max,3);
  assert.deepEqual(faFilter(rows,5).map(r=>r.album.id),["B"]);
  assert.deepEqual(faFilter(rows,3).map(r=>r.album.id),["B","A"]);
  assert.equal(faMaxCount(rows),5);
  assert.equal(faMaxCount([]),1);
});

test("Künstler werden verbunden",()=>{
  assert.equal(faArtist(albB),"Rin, Bausa");
  assert.equal(faArtist(null),"");
});
