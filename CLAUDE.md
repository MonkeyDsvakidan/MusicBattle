# CLAUDE.md – Music Battle

Diese Datei wird in jeder Claude-Code-Sitzung geladen. Sie beschreibt das Projekt als Ganzes und die Regeln, nach denen gearbeitet wird. **Lies zu Beginn jeder Sitzung zusätzlich `ROADMAP.md`** (nur offene Aufgaben; Erledigtes bis 22.11.2026 steht in `ROADMAP-ARCHIV.md` – dort nur gezielt suchen). Für Menschen gibt es `README.md` (Spielablauf, Setup, Deployment) – bei Änderungen am Ablauf oder Setup mitpflegen.

## Was das Projekt ist

Music Battle ist ein Browser-Spiel für zwei Spieler (plus optionale menschliche Juroren):

1. **Lobby** – Spieler 1 erstellt einen Raum (Modus „1 Gerät · Pass & Play“: ein Spotify-Konto für beide; oder „2 Geräte · Realtime“: jeder verbindet sein Spotify). Pro Screen genau eine Hauptaktion, Fortschrittsanzeige Lobby → Draft → Battle → Ergebnis.
2. **Draft** – abwechselnd wird ein Künstler aus dem eigenen Spotify-Top-Pool gezogen und einer von 5 Runden zugeordnet (1 Skip pro Spieler).
3. **Battle** – pro Runde ein Thema (z. B. „Nachtfahrt durch eine Grossstadt“). Jeder wählt einen Song seines Künstlers (Pass & Play: zuerst Spieler 1, dann Spieler 2, die Wahl des anderen bleibt verdeckt), die Songs werden gleichzeitig aufgedeckt und angespielt.
4. **Abstimmung** (seit 6.3, Entscheidung G) – Abstimmung in fünf Kategorien (Thema, Vibe, Lyrics, Überraschung, Kenner-Wahl): mit Juroren im Raum stimmen nur sie, sonst die Spieler (Pass & Play nacheinander verdeckt); Mehrheit je Kategorie, Gleichstand zählt für keinen; mehr Kategorien = Rundensieg, Gleichstand → Host entscheidet (auch mit Juroren). Die automatische „Die Jury“ wurde in J.R (26.11.2026) ganz entfernt; alte Scorecards in `mb_jury_scores` bleiben in der Datenbank, werden aber nicht mehr angezeigt (Ausnahme: der eigene Entscheid des Hosts, `details.kind = self_decision`).
5. **Match** – Runde 5 zählt doppelt, bei Gleichstand Sudden Death (Runde 6), danach Endstand mit Statistiken.

Das frühere **Musik-Quiz** (Phase 7) wurde am 09.12.2026 aus der App entfernt (Q.4, Wunsch Aladin: «spielt sich nicht so cool»). Frontend, Tests, Quellcode der Quiz-Functions und (Q.4b, Migration `20261209101411_mb_drop_quiz`) alle Quiz-Räume, -Tabellen, -RPCs, -Spalten und die Rolle `quizzer` in der Datenbank sind weg. Die deployten Functions sind gelöscht (D.1, 15.12.2026). Stand vor dem Entfernen: Git-Historie bis Commit `de6905a`.

UI-Sprache ist **Deutsch (Schweiz, „ss“ statt „ß“)**. Zielgeräte: vor allem Handy, auch Desktop.

## Tech-Stack

- **Frontend:** statisches HTML/CSS/Vanilla-JS, kein Build-Step, kein Framework. Deployment über GitHub Pages (`.github/workflows/pages.yml`, Push auf `main` = live).
- **Backend:** Supabase-Projekt „MusicVote“ (`swgraidbdxpjqnvxacpq`): Postgres mit RLS, RPC-Funktionen `mb_*`, Realtime auf allen `mb_*`-Tabellen, anonyme Auth.
- **Edge Functions:** `mb-track-profile` (3.3, Song-Profile) wurde in Q.5 (09.12.2026) mit der Tabelle `mb_track_profiles` entfernt – nur Jury und Quiz lasen sie. `mb-jury` (3.8) und `mb-ai-jury` (alt) sind aus dem Repo entfernt (J.R); deployt ist nur noch `mb-rad` (alles andere gelöscht, D.1, 15.12.2026; der MCP kann keine Functions löschen). `mb-rad` (W.5/W.7/W.8/W.9, Albumrad) speichert und liefert das Protokoll gehört/abgelehnt/behalten (Zähler über `mb_rad_stats`), Aktion `auto` (`mb_rad_add_auto_listens`) seit W.16 vom Frontend nicht mehr genutzt und die von Hand gewählten Farb-Räder, Aktion `forget` (S.4) löscht beides für das Konto; **`verify_jwt = false`**, weil sie sich nicht auf einen Supabase-Login stützt, sondern das mitgeschickte Spotify-Token bei Spotify (`GET /me`) prüft und nur für dieses Spotify-Konto liest/schreibt. Gemeinsame Daten in `supabase/functions/_shared/themes.json`. Beim Deploy über den Supabase-MCP alle importierten `_shared`-Dateien als `../_shared/…` mitgeben. Secrets: keine (alte gelöscht, D.1).
- **Spotify:** OAuth PKCE im Browser, Web API für Top-Artists/Suche, Web Playback SDK zum Abspielen (Premium nötig).

### Datenmodell (public)

| Tabelle | Inhalt |
|---|---|
| `mb_rooms` | Raum, Code, Host; **wird 5 Tage nach der letzten Änderung samt allem darin gelöscht** (S.3, Trigger `mb_rooms_cleanup_old` beim Erstellen eines Raums); `game` (nur noch `battle`), `status` (lobby → draft → battle → tiebreak → sudden_draft → finished), `current_round`, `device_mode`, `rematch_room_id` (6.6, RPC `mb_rematch`: neuer Raum mit denselben Mitgliedern direkt im Draft); gemeinsamer Skip (6.7): `draft_skip_proposal` (offener Vorschlag), `draft_shared_skips` – nur über `mb_propose_shared_skip`/`mb_answer_shared_skip` |
| `mb_members` | Spieler/Juroren pro Raum, `player_slot`, Spotify-Status, Draft-Skip |
| `mb_draft_picks` | gezogene Künstler pro Runde/Slot inkl. `artist_draft_weight` |
| `mb_rounds` | Thema, Kategorie, Status, `winner_slot` |
| `mb_submissions` | eingereichte Songs inkl. Spotify-Metadaten (ISRC, Release, Dauer …), `start_ms` |
| `mb_jury_scores` | Scorecards (alt); heute nur noch der eigene Entscheid des Hosts bei Gleichstand (`source = human`, `details.kind = self_decision`); `ai`-Zeilen alter Runden bleiben liegen |
| `mb_category_votes` | Kategorie-Stimmen je Runde (6.3): Mitglied/Platz, Rolle, Kategorie (`theme`, `vibe`, `lyrics`, `surprise`, `connoisseur`), Wahl 1/2; schreiben nur über RPC `mb_cast_category_votes(round, member, votes)` – mit Juroren im Raum nur Juroren, sonst Spieler; bis zur Wertung änderbar |
| `mb_rad_events` | Albumrad (W.5): Protokoll je Spotify-Konto und Album (`kind` `listen`/`reject`/`keep`, `source` `tap`/`auto`); RLS ohne Policies, keine Rechte für Clients – nur über die Edge Function `mb-rad` (Service-Rolle); Zähler über `mb_rad_stats(p_user)` inkl. `rejects_since` (W.8) |
| `mb_rad_moves` | Albumrad (W.7): von Hand gewähltes Farb-Rad je Spotify-Konto und Album (`wheel`: `auto`, `warm`, `cold`, `dark`, `light`; `pink` seit W.12 nicht mehr vergeben); Zugriff wie `mb_rad_events` nur über `mb-rad` |

## Code-Aufbau (seit Roadmap 2.2)

`index.html` lädt `app.js`. Der Loader lädt der Reihe nach die klassischen Skripte aus `js/` (globale Namen, kein `import`/`export`, kein Build-Step). **Jede Funktion existiert genau einmal** – es gibt keine Überschreibungen mehr.

| Datei | Inhalt |
|---|---|
| `js/config.js` | Supabase-/Spotify-Konfiguration; `THEMES`, `SUDDEN_THEMES` aus der Themen-Datei |
| `js/state.js` | Zustand `S`, `$`/`esc`, Raum-/Mitglieder-/Runden-Abfragen, `resetLocalRoomState` |
| `js/errors.js` | Fehlertexte (Q.1): `errorText()` übersetzt Backend-Meldungen (Tabelle `BACKEND_ERRORS` – **neue `raise exception`-Texte hier ergänzen**, sonst schlägt `tests/errors.test.js` fehl), Spotify-Fehler (Rat je Status + Details) und Verbindungsfehler; eigene deutsche Texte bleiben unverändert. Reine Funktion, auch für `node --test` exportiert |
| `js/group.js` | Mehrspieler/Gruppe (M.2): reine Lobby-Logik `groupLobbyStatus` (wer spielt, Teams, was fehlt bis «Draft starten» – gleiche Regeln wie `mb_start_draft`), `shuffledTeams` («Teams mischen»), Draft (M.3) `draftTurnCorner`, `cornerMembers`, `draftCaptain` (im Team zieht reihum, wer dran ist), `cornerLabel`, Battle (M.4) `cornersInPlay`, `songChooser` (wählt, wer den Künstler gezogen hat), Entscheidung (M.6) `suddenTurnCorner`, Grenzen `GROUP_MIN_PLAYERS`/`GROUP_MAX_PLAYERS`/`GROUP_MAX_TEAMS`; auch für `node --test` exportiert. Gruppenmodus bis M.8 nur mit Beta-Schalter `?gruppe=1` (`groupEnabled()` in `room.js`, `localStorage` `mb_group_beta`); im Gruppenraum liegt die eigene Spotify-Anmeldung immer im Speicherplatz 1 (`storageSeat()` in `spotify.js`), an den Server geht der echte Platz |
| `js/ui-common.js` | `mbConfirm`, `mbConfirmLeave`, `errorNotice()` (Fehlerbox über `errorText`), `render()`-Verteiler (setzt die Fortschrittsanzeige `flowSteps()` darüber), Closed-Screen, gemeinsame Bausteine (`turnBanner`, `isPassAndPlay`, `passPlayTurn`, `cornerName`, `animAttr`, Ausgangsleiste), Abend-Rangliste (`abendRecord`, `abendNames`, `abendNameList` → `/abend.js` aus dem Repo `monkeydsvakidan.github.io`, nur Host-Gerät trägt ein), Kopfzeile GameMaster (8.3: `bindBrandHome` setzt Spielname + Tab-Titel, `goToOverview` → `/` mit Rückfrage im laufenden Spiel), Leiste unten (8.3: `bindGameBar`; Markup `#gmBar` in `index.html`, auf Tools-Seiten setzt `app.js` den aktiven Eintrag) |
| `js/artist-filter.js` | Draft-Pool (6.4/6.5): Kapitel-Titel/Hörbuch-Autoren erkennen (`looksLikeChapterTitle`, `chapterArtistIds`), Hip-Hop-Gewicht (`genreGroup`, `effectiveDraftWeight`); reine Funktionen, auch für `node --test` exportiert |
| `js/spotify.js` | Spotify-Login (PKCE), Token, Künstler-Pool (ohne Hörbuch-Autoren), Web Playback |
| `js/room.js` | Anmeldung, Raum laden/beitreten/erstellen/verlassen, Sync (Realtime + Poll mit Fingerabdruck), `init`, Einladungslink `?join=CODE&m=…` (`readInviteFromUrl`, `joinErrorText`, letzter Name), Rematch (`startRematch`, `followRematch`: alle Geräte folgen `mb_rooms.rematch_room_id`) |
| `js/draft.js` | Draft (Ziehen gewichtet nach Hörverhalten + Genre, Hörbuch-Prüfung per Suche), Skip, gemeinsamer Skip (`proposeSharedSkip`, `answerSharedSkip`, `applySharedSkipState`), Sudden-Death-Draft |
| `js/battle.js` | Songsuche, Song-Vorschläge (6.8: `rankSuggestions` rein, für `node --test` exportiert; `loadSuggestions`), Einreichen, Startpunkt |
| `js/votes.js` | Kategorie-Abstimmung (6.3): `VOTE_CATEGORIES` (Schlüssel, Name, Frage), reine Auswertung `categoryResult`, `voteProgress`, `eligibleVoters`; Gruppe (M.5): `groupEligibleVoters`, `groupChoices` (ab 3 Ecken nicht die eigene), `groupRoundPoints` (Stimmen = Punkte), `groupStandings` (Zwischenstand, letzte Runde doppelt), `groupFinalStandings` (Endstand, M.6: Sieger der Entscheidung Platz 1); auch für `node --test` exportiert |
| `js/jury.js` | Kategorie-Stimmen speichern (`ballotChoices`), eigener Entscheid des Hosts bei Gleichstand, `roundDecision`, `finalizeRound`; Gruppe: `finalizeGroupRound` (Punkte rechnet `mb_advance_round`) |
| `js/ui-screens.js` | Bildschirme: Start, Lobby, Draft, Battle, Abstimmung (Punktezettel `scorecardTable`, Gürtel `beltBanner`), Tiebreak, Endstand |
| `js/main.js` | Start: genau ein `init()` + `render()`, nachdem alles geladen ist |
| `tools/` | Werkzeuge ausserhalb des Spiels (Roadmap „Werkzeuge“): `alben-logic.js` (reine Funktionen, `node --test`), `alben.js`, `alben.css` = Alben-Fix (W.1) und Doppelte entfernen (W.2) unter `?tool=alben`. `app.js` lädt sie statt der Spiel-Skripte; sie nutzen nur die Spotify-App (eigene Anmeldung `mb_alben_*`), keine Supabase und keine Funktionen aus `js/` |
| `tools/rad*` | Albumrad (W.4, `?tool=rad`): `rad-logic.js` (reine Funktionen, `node --test`), `rad.js`, `rad.css`. Gespeicherte Alben als Jukebox-Kreis (W.13: Cover stehen wie Speichen in 3D, `radSpokeRing`/`radLayout`; W.14: `radSpokeRing` kennt hochkant/quer/Computer (`mode` `tall`/`wide`/`desk`), Masse als CSS-Variablen am `#app`; Würfel = Glücksrad `radLuckySpin`; «Hören» = Platte `radDisc` rutscht aus der Hülle – flach über dem Rad, nicht in der 3D-Ansicht; Skala am Boden `radMarks` (Jahre höchstens alle 3 Alben); Hüllen mit Kanten (W.15, `--rad-thick`, `--cover`); W.15: Zufall nur aus den am wenigsten gehörten (`radSuggest`), «✓ Gehört» von Hand, Rückfrage beim 3. Ablehnen (`radAsk`); Schalter «Alle | Farbe» in der Mitte `radControls`), Zufallsvorschlag mit „Hören“/„Ablehnen“ und Protokoll (W.5), gewichtet nach Zählern mit Liste „Oft abgelehnt“ (W.8), «gehört» nur von Hand (W.16; automatisches Erkennen W.9 entfernt), Farb-Räder aus der Coverfarbe mit Verschieben von Hand (W.7; Farbe im Browser berechnet, `localStorage` `mb_rad_colors_v2`), Sortierung als Knopf oben (W.10/W.13, `mb_rad_sort`) (über die Edge Function `mb-rad` – einzige Verbindung zu Supabase, ohne `supabase-js`); eigene Anmeldung `mb_rad_*`, eigene helle Optik mit `--rad-`Tokens (gilt nur unter `html.rad`, nicht die Spiel-Tokens). Neue Werkzeuge in `TOOLS` in `app.js` eintragen |
| `tools/fehlend*` | Fehlende Alben (W.17, `?tool=fehlend`): `fehlend-logic.js` (reine Funktionen `faAlbumRows`/`faFilter`, `node --test`), `fehlend.js`, `fehlend.css`. Nur lesen: gewählte Playlists (`/playlists/{id}/items`) und gespeicherte Alben (`/me/albums`), zeigt nicht gespeicherte Alben mit mindestens N Liedern in einer Playlist (Regler). Eigene Anmeldung `mb_fehlend_*`, gewählte Playlists in `localStorage` `mb_fehlend_sel`; lädt `alben-logic.js` mit (nur für `albBackoffSeconds`). Kein Supabase |

Datenschutz (S.5): `datenschutz.html` gilt für Spiel und Werkzeuge, verlinkt unten in `index.html` (`.legal`) und im Albumrad – bei Änderungen an gespeicherten Daten, Diensten oder Löschfristen mitpflegen.

Gemeinsame Daten: `supabase/functions/_shared/themes.json` enthält alle Themen mit Profil (Schlüsselwörter DE/EN, Tags, Energie, Ära). Das Frontend lädt sie über `app.js` (GitHub Pages liefert das ganze Repo aus). Themen nur dort ändern.

Regeln:
- Neue Funktionen in die thematisch passende Datei; eine Funktion nie in einer zweiten Datei neu definieren.
- Top-Level-Code (Listener, Observer) läuft beim Laden – nur Funktionen aus derselben oder früheren Dateien direkt aufrufen.
- Cache-Busting: `BUILD` in `app.js` und `?v=` in `index.html` erhöhen.
- Home-Bildschirm (seit 8.3): `index.html` verweist auf Manifest, Symbol und Namen der GameMaster-App an der Domain-Wurzel (`/manifest.webmanifest`, `/icon-180.png`, `/icon.svg`, Repo `monkeydsvakidan.github.io`) – Symbol dort ändern. Das alte Music-Battle-Manifest, `assets/icons/` und die Vorlage `design/app-icon.html` (6.1) wurden in 8.7 entfernt. Spotify (5.6/5.7): Anmeldung bleibt als `mb_sp_saved` auf dem Gerät; startet der Web-Player nicht (iPhone, kein DRM), spielt `playSubmission` über Spotify Connect auf der Spotify-App.
- Animationen (4.6) nur über `animAttr(key,ms)` + CSS unter `@media (prefers-reduced-motion:no-preference)`; nie direkt beim Rendern starten, sonst beginnen sie bei jedem Realtime-Update neu.
- Design (seit 4.2, Entscheidung E): Farben, Schriften, Abstände, Radien nur über die Tokens oben in `styles.css` (`--a` Pink = Spieler A, `--b` Cyan = Spieler B, `--gold` nur für Thema/Sieg; Gruppe: Ecke 3–6 `--c3`…`--c6` «Neon-Club», Klassen `.c1`…`.c6` setzen `--corner`). Sedgwick Ave (`--f-title`) für Themen, Songtitel, Überschriften – nie für Zahlen; Bungee (`--f-num`) für Punkte und Buttons; Barlow (`--f-text`) für Text. Vorlage: `design/mockup-4.1.html`.
- Die früheren `app-1.js … app-6d.js` wurden in Roadmap 2.5 gelöscht (Stand davor: Git-Historie bis Commit `3715bcc`).

## Arbeitsregeln

### Das Projekt als Ganzes betrachten
1. **Sitzungsstart:** `CLAUDE.md` und `ROADMAP.md` lesen. Die nächste offene Aufgabe nehmen (oder die vom Nutzer genannte). Keine Aufgabe ausserhalb der Roadmap beginnen, ohne sie vorher dort einzutragen.
2. **Vor dem Ändern verstehen:** Für jede Änderung alle Stellen suchen, die betroffen sind – Frontend, RPC-Funktionen, RLS-Policies, Edge Function, Realtime. Ein Feature gilt erst als fertig, wenn alle Ebenen zusammenpassen.
3. **Keine Nebenbaustellen:** Nur das ändern, was die aktuelle Aufgabe verlangt. Auffälligkeiten nicht nebenbei „mitfixen“, sondern als neue Aufgabe in `ROADMAP.md` eintragen.
4. **Keine stillen Verhaltensänderungen:** Wenn sich Spielregeln, Abläufe oder Texte ändern, im Entscheidungslog der Roadmap festhalten.
5. **Bei echten Produktentscheidungen fragen** (Spielregeln, was gewertet wird, Design-Richtung) statt raten. Technische Details selbst entscheiden und kurz begründen.

### Sitzungsende
- Erledigte Aufgaben in `ROADMAP.md` abhaken, neue Erkenntnisse und Folgeaufgaben eintragen, Entscheidungen ins Entscheidungslog.
- Kurze Zusammenfassung: was geändert wurde, was getestet wurde, was als Nächstes kommt.
- Kleine, thematische Commits mit deutscher Commit-Message (`fix: …`, `feat: …`, `refactor: …`, `style: …`, `docs: …`).

### Datenbank und Supabase
- **Schema-Änderungen nur als Migration** (`supabase/migrations/…sql`) im Repo, nie direkt im Dashboard. Edge Functions liegen unter `supabase/functions/` und werden aus dem Repo deployed.
- **Keine destruktiven Operationen** (`DROP`, `DELETE`, `TRUNCATE`, Spalten entfernen) ohne ausdrückliche Bestätigung des Nutzers.
- Jede neue Tabelle bekommt RLS. Clients dürfen keine `source = 'ai'`-Scores schreiben; das passiert nur serverseitig.
- **Rechte explizit setzen:** Supabase vergibt per Default-Privileges `ALL` auf neue Tabellen und `EXECUTE` auf neue Funktionen an `anon` und `authenticated`. Jede Migration, die eine Tabelle oder Funktion anlegt, entzieht diese Rechte (`revoke all … from anon, authenticated` bzw. `revoke execute … from public, anon`) und vergibt nur, was die App braucht (Muster: `…_harden_table_grants.sql`).
- Migrationen über den Supabase-MCP mit `apply_migration` anwenden; die dabei vergebene Version danach als Dateinamen in `supabase/migrations/` übernehmen, damit Repo und Remote-Historie deckungsgleich bleiben.
- **Was ohne Rückfrage geht (Entscheid Aladin, 26.11.2026):** nur Lesendes – Projekt-Status, Tabellen, Migrationsliste, Functions ansehen, Logs, Sicherheits-/Performance-Prüfung, Doku (in `.claude/settings.json` freigegeben). Vor Migrationen und Deploys prüft Claude lesend den Live-Stand. Alles, was die Live-Datenbank oder Functions ändert (`apply_migration`, `deploy_edge_function`, Secrets, Branches, Pausieren/Wiederherstellen), braucht weiterhin Aladins ausdrückliches OK. `execute_sql` fragt weiterhin über das Bestätigungsfenster nach, weil es auch schreiben kann; für reine `select`-Abfragen genügt dieses Fenster, ein OK im Chat braucht es dafür nicht.
- Secrets (API-Keys) nur als Supabase-Secrets, nie im Frontend-Code. Der Publishable Key und die Spotify Client-ID im Frontend sind öffentlich und erlaubt.

### Frontend
- Kein Build-Step einführen, ohne es vorher mit dem Nutzer abzusprechen (GitHub Pages muss weiter direkt funktionieren).
- Nutzereingaben immer über `esc()` ausgeben.
- Nach Änderungen an JS/CSS die `BUILD`-Version in `app.js` und die `?v=`-Parameter in `index.html` erhöhen, sonst sehen Nutzer den alten Stand.
- Mobile-first: alles muss bei 375 px Breite ohne horizontales Scrollen bedienbar sein, Touch-Ziele mindestens 44 px.

### Testen
Es gibt keine automatischen Tests für das Frontend. Nach jeder Änderung den betroffenen Teil dieses Smoke-Tests durchgehen und im Abschluss nennen, was geprüft wurde:

> Ohne Handy testbar (seit 2.5): Im eingebauten Browser ist die Live-Seite der Host; Spieler 2 und Juror laufen als unsichtbare same-origin-iframes (srcdoc) mit eigenem In-Memory-`localStorage`/`sessionStorage` und `BroadcastChannel = undefined` → jeweils eigene anonyme Anmeldung, echte App-Oberfläche, Realtime zwischen allen. Spotify-Token für Spieler 2 aus `mb_sp_*_1` nach `mb_sp_*_2` kopieren. Nur **Abspielen** braucht einen Browser mit DRM (Chrome/Handy).

1. Raum erstellen (1 Gerät) → Spieler 2 hinzufügen → Spotify verbinden → Draft starten
2. Draft: Künstler ziehen, Skip nutzen, alle 10 Picks setzen → Themen erscheinen
3. Battle: Song suchen, einreichen, gleichzeitiges Aufdecken, Abspielen/Pause, Startpunkt
4. Abstimmung: Pass & Play nacheinander verdeckt · 2 Geräte · mit Juroren (eigene Geräte) · Gleichstand → Host · Runde übernehmen
5. Runde 5 doppelt, Unentschieden → Sudden Death → Endstand → Rematch (alle Geräte wechseln)
6. 2-Geräte-Modus: Beitritt mit Code, Realtime-Sync auf beiden Geräten
7. Raum verlassen / Modus wechseln / Seite neu laden mitten im Match

Bildschirm-Zustände lassen sich auch ohne Datenbank prüfen (seit 4.2): neuen Code auf einen temporären Branch pushen, CSS/JS per `raw.githubusercontent.com` in die Live-Seite einspielen (`(0,eval)` für `js/`-Dateien, `<style>` für CSS), `mbSafeSync`/`reloadRoomNow` stilllegen, `S` mit Testdaten füllen und `render()` aufrufen – bei 375 px (`resize_window` mobile) und 1280 px. Danach Branch per Squash nach `main` übernehmen und löschen. Keine Testvariablen nach App-Funktionen benennen (z. B. nicht `juryScores`). `state.js` nicht neu einspielen (sonst zwei Zustände `S`); `const`-Werte einer per `(0,eval)` eingespielten Datei sind nicht global – bei Bedarf für den Test von Hand auf `window` setzen.

Reine Logik (z. B. Abstimmung, Gruppen-Logik) wird als reine Funktion geschrieben und mit `node --test` getestet. Tests liegen in `tests/*.test.js` und `tests/*.test.mjs`; ausführen im Repo-Root mit `node --test` (ohne Pfad).

Datenbank-Regeln (RPCs, RLS) lokal testen (seit M.1): `bash supabase/tests/run.sh` baut eine frische Postgres-Datenbank mit Supabase-Platzhaltern (`stub.sql`) und allen Migrationen und vergleicht jedes `supabase/tests/*.sql` mit seiner `*.expected`-Datei (`--update` schreibt sie neu – nur bewusst, Änderungen im Diff begründen). `duel_regression.sql` sichert den 1v1-Ablauf ab: bei jeder Migration, die 1v1-Funktionen anfasst, laufen lassen.

## Glossar
- **Slot** – Spielerplatz 1 oder 2 (A = Slot 1, B = Slot 2)
- **Host** – Ersteller des Raums (Spieler 1), steuert Rundenwechsel und entscheidet bei Gleichstand
- **Draft-Weight** – Gewicht eines Künstlers aus dem Spotify-Hörverhalten des Spielers
- **Themen-Profil** – maschinenlesbare Beschreibung eines Rundenthemas
- **Ecke** – Spielerseite im Battle: Pinke Ecke = Spieler A, Cyan Ecke = Spieler B
- **Punktezettel / Gürtel** – Tabelle der Kategorien mit Total / Banner für den Runden- bzw. Matchsieg
- **Kategorie-Abstimmung** – Normalfall der Rundenwertung seit 6.3 (`mb_category_votes`, `js/votes.js`); Kategorien `theme`, `vibe`, `lyrics`, `surprise`, `connoisseur`

## Allgemeine Regeln (zusätzlich)

Zusätzlich zu dieser Datei gelten die Skills aus Aladins Konto: **webseiten-check** (hier Teil A Design und Teil C Sicherheit – privates Projekt), beim Programmieren **ponytail**, bei Design-Arbeiten **unslop** (unter `.claude/skills/`, falls vorhanden). Bei einem Widerspruch geht diese Datei vor. Ist unklar, welche Regel gilt, zuerst bei Aladin nachfragen.
