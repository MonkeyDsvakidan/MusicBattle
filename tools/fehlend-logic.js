/* fehlend-logic.js – Werkzeug «Fehlende Alben» (Roadmap W.17), kein Teil des Spiels.
   Reine Funktionen; klassisches Skript (globale Namen), für node --test zusätzlich exportiert. */

const FA_DEFAULT_MIN=5;

// Alben, die nicht gespeichert sind, mit Liedern je Playlist.
// playlists: [{id,name,tracks:[Spotify-Track]}], savedIds: Set der gespeicherten Album-IDs.
// Dasselbe Lied zählt einmal – innerhalb einer Playlist und im Total über alle Playlists.
function faAlbumRows(playlists,savedIds){
  const byAlbum=new Map();
  for(const pl of playlists||[]){
    for(const t of pl.tracks||[]){
      const album=t?.album;
      if(!t||t.type!=="track"||t.is_local||!t.id||!album?.id||savedIds.has(album.id))continue;
      let row=byAlbum.get(album.id);
      if(!row){row={album,songs:new Set(),per:new Map()};byAlbum.set(album.id,row)}
      row.songs.add(t.id);
      if(!row.per.has(pl.id))row.per.set(pl.id,{id:pl.id,name:pl.name,songs:new Set()});
      row.per.get(pl.id).songs.add(t.id);
    }
  }
  return [...byAlbum.values()].map(r=>{
    const per=[...r.per.values()].map(p=>({id:p.id,name:p.name,count:p.songs.size})).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,"de"));
    return {album:r.album,total:r.songs.size,max:per[0]?.count||0,per};
  });
}

// Anzeige: nur Alben mit mindestens min Liedern in einer einzelnen Playlist; grösste zuerst
function faFilter(rows,min){
  return rows.filter(r=>r.max>=min).sort((a,b)=>b.max-a.max||b.total-a.total||faArtist(a.album).localeCompare(faArtist(b.album),"de")||String(a.album.name).localeCompare(String(b.album.name),"de"));
}

// Grösster sinnvoller Reglerwert
function faMaxCount(rows){return rows.reduce((m,r)=>Math.max(m,r.max),1)}

function faArtist(album){return (album?.artists||[]).map(a=>a.name).filter(Boolean).join(", ")}

if(typeof module!=="undefined")module.exports={FA_DEFAULT_MIN,faAlbumRows,faFilter,faMaxCount,faArtist};
