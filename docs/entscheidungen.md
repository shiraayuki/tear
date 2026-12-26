# Entscheidungen des Users

Stand 26.12.2026. Neuere Wünsche gehen vor.

## Allgemein
- Seit 26.12.2026 gilt Mockup 2 (`mockup2/`): dunkel, ohne Glas, flache Kacheln, weiche Animationen, kräftige Schrift, kein Neon. Die alte Glas-Vorlage (`mockup/`) gilt nicht mehr fürs Aussehen.
- Seitenleiste immer schmal (nur Icons), klappt beim Draufzeigen auf und legt sich über die Seite, ohne den Inhalt zu verschieben. Oben links das Tear-Icon (Tropfen, wie das App-Icon). Kein Seitenname in der Titelleiste, die Suche sitzt dort in der Mitte. Account unten links mit Schnellmenü. Keine Statuspunkte in Überschriften, nur der Punkt neben „Game“ in der Seitenleiste, wenn ein Spiel läuft. Kein „League is running“.
- Im Leerlauf läuft keine Animation endlos (WebView2 rechnet sonst ständig neue Bilder).
- Leitmotiv „Stacken“, wie das Item Tear of the Goddess.
- Eigene Titelleiste, Fensterknöpfe ohne Extra-Box, kein Tear-Icon im Rahmen.
- Titelleiste schmal (44 px) und Seitenleiste reichen bis an den Fensterrand, ohne Hintergrundstreifen daneben. Beide wirken wie eine Fläche, auch der Lichteffekt läuft über beide. Das Account-Bild sitzt in der Ecke über der Seitenleiste.
- Seitenleiste bis ganz unten, Einstellungen dort ganz unten. Punkte: Accounts, Game, Profile, Search, Settings.
- Kein unnötiger Text, keine Beschreibungen, keine „Coming soon“-Bereiche.
- Kacheln sauber ausgerichtet, überall 10 px Abstand, keine sichtbaren Scrollleisten.
- Echte Champion- und Item-Icons, kein Riot- oder League-Logo.
- Sieg grün, Niederlage rot, Remake grau.
- Schnellsuche (Strg K) als Knopf, der sich ausklappt.
- Das Mockup zeigt auch auf dem Handy immer die Desktop-Ansicht.

## Accounts
- Links die Liste der Accounts, rechts der angesehene Account mit LP-Verlauf als Graph und „LP per game“ (Durchschnitt plus und minus). In schmalen Fenstern steht der Account unter der Liste.
- Klick auf eine Zeile zeigt den Account oben. Gewechselt wird nur über „Switch“, auch über das Tray.
- Einstellungen auf andere Accounts kopieren. Schalter „Auto login“.

## Game
- Ein Punkt für Draft und Live, schaltet nach Spielzustand um.
- Draft: Bans ganz links und rechts, in der Mitte nur die Zeit. Kein „Your turn“, kein Lock-in-Knopf, alle Plätze sehen gleich aus, Fenster ganz gefüllt.
- Counter stehen neben jedem Champion beider Teams. **Counter und Vorschläge zeigen immer Winrates in Prozent, nie Punkte oder Abstände.**
- Runen-Import auf Knopfdruck. Auto accept, Standard aus.
- Auto ban und Auto pick (je 3 Champions in Reihenfolge) gibt es seit 26.12.2026 auf Wunsch des Users, seit dem ersten Release (0.1.0) auf Wunsch des Users auch in der öffentlichen Version, wie Auto accept, Dodge und Auto login. Nur `VITE_TEAR_PERSONAL=0` schaltet sie aus. Auto accept, Auto pick und Auto ban stehen im Game-Tab unter „Find a match“ und zusätzlich in Settings. Auto accept lässt sich auch in der Warteschlange umschalten.
- Game ohne Spiel: ein zentriertes Feld „Find a match“ wie im Client (Queue, zwei Rollen als runde Icons mit Auswahlleiste, Auto pick und Auto ban als 3 Champion-Felder mit Suche, Abbrechen in der Warteschlange). In einer Gruppe ändert Tear die Queue nicht. Das Fazit des letzten Spiels hat der User am 26.12.2026 wieder gestrichen.
- Dodge-Knopf im Draft neben dem Timer, zweimal klicken. Nutzt einen inoffiziellen Weg im League-Client. Auf Wunsch des Users in allen Builds.
- Live: blaue Seite oben, rote unten, je 5 hohe schmale Karten nebeneinander, ohne Teamnamen, ohne „Average“ und ohne Mastery. Rechts daneben eine Spalte mit Live-Werten (Kills, Türme, Drachen, Grubs, eigene KDA, CS/min, Kill-Beteiligung, Gold, Vision, Vergleich mit dem Gegner auf der Lane), gleich hoch wie die Karten.
- Live-Werte kommen aus Riots offizieller Live Client Data API auf dem eigenen PC (`127.0.0.1:2999`), nicht aus dem Spielspeicher. Ohne sie zeigt Tear nur die Profilwerte.
- Klick auf eine Karte dreht sie um und zeigt Runen, KDA, Spiele und Winrate auf dem Champion. Versteckte Spieler zeigen „Hidden by Riot“.

## Profile
- Zeigt den eigenen eingeloggten Account. Läuft League nicht, den zuletzt eingeloggten.
- Aufbau wie u.gg, auch für fremde Spieler. Queue- und Champion-Filter im Kopf, kein Muster-Filter.
- Zwischen den Matches nur 5 px Abstand.

## Search
- Nur eine Suchleiste in der Mitte, nicht ganz breit. Beim Anklicken die letzten 5 Suchen, beim Tippen Champions und Spieler.
- Fremde Profile öffnen sich unter Search.
- Champion-Seite: Win-, Pick- und Ban-Rate, Build, Runen mit Import, Strong und Weak against in Prozent, eigene Accounts mit dem Champion. Werte aller Spieler brauchen den eigenen Server.

## Gestrichen
Champion-Pool, Fazit nach dem Spiel, Suche als festes Feld in der Titelleiste, Tear-Icon im Rahmen, Muster-Filter, Schild „Autofilled“.

## Offen
- Auto login: ein Schalter für die ganze App, in allen Builds (Wunsch des Users zum ersten Release).
- Bann-Phase.
- Server für alle Nutzer: der Pi läuft mit dem persönlichen Schlüssel nur für den User. Für eine öffentliche App braucht es den Production-Schlüssel und einen Server im Netz.

## Technik
- Account-Wechsel: Tear speichert die „Stay signed in“-Sitzung des Riot Clients je Account, verschlüsselt mit Windows (DPAPI). Beim Wechsel Clients schließen, Sitzung zurücklegen, neu starten. Nie abmelden, das macht die gespeicherte Sitzung ungültig.
- Eigener Server (`server/`, auf dem Raspberry Pi): sammelt Solo/Duo-Spiele ab Emerald auf EUW, folgt aktiven Mitspielern, behält drei Patches. Liefert Counter, Win-, Pick- und Ban-Rate, Build und Runen. Daten von u.gg oder anderen Seiten werden nicht übernommen.
- Counter: bis zu 5 Champions mit über 50 % Winrate gegen den Champion, ab 5 Spielen. Gegnerrollen schätzt Tear aus der Hauptrolle des Champions.
- LP-Verlauf: alle 5 Minuten und nach jedem Spiel die Ränge der eigenen Accounts.
- Updates: Tag `v*` pushen, GitHub baut und signiert. Der private Signierschlüssel liegt nur außerhalb des Repos und als Secret `TAURI_SIGNING_PRIVATE_KEY`.
- Rust und Tauri 2, Oberfläche TypeScript und Svelte. Automatische Updates.
- Riot-Anfragen laufen über einen eigenen Server mit Zwischenspeicher, damit Profile sofort da sind und der Schlüssel nicht in der App steckt.
- Copy settings hat „Auto copy“: ein Main-Account wird gewählt. Solange er eingeloggt ist, merkt sich Tear seine Einstellungen, und jeder andere Account bekommt sie bei jedem Login einmal (10 s nach dem Login, damit der Client fertig geladen hat).
- Live: Karten jedes Teams von links nach rechts in der Reihenfolge Top, Jungle, Mid, Bot, Support. Riot liefert keine sicheren Rollen, Tear schätzt sie (Draft-Rolle im eigenen Team, Position aus dem Spiel, Smite, letzte Spiele des Spielers, Hauptrolle des Champions; jede Rolle genau einmal). Falsche Rollen per Ziehen (oder Alt + Pfeil) tauschen, gilt für das laufende Spiel. Der Lane-Vergleich folgt der Zuordnung.
- Seitenleiste ohne Zahlen beim Draufzeigen (die Tasten 1 bis 5 gehen trotzdem).
- Öffentliche Version (bis Riot einen Production-Schlüssel gibt): ohne Riot-Schlüssel und ohne eigenen Server. Accounts, Wechsel, Copy settings, Queue, Auto accept, Auto pick, Auto ban, Dodge, Auto login, Draft ohne Counter, Vorschläge und Runen, Settings. Rang, Bild und LP-Verlauf des eingeloggten Accounts kommen aus dem League-Client. Profile und Search sind in der Seitenleiste ausgegraut („Coming soon“), die Suche oben fehlt, im Spiel steht nur „In game“. Account-IDs ohne Schlüssel: `local-<server>-<name#tag>`. Testen in der Entwicklung mit `TEAR_NO_RIOT=1` und `TEAR_DATA_DIR`.
