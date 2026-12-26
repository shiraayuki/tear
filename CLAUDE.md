# Tear: Hinweise für Claude

Mit dem User auf Deutsch sprechen, kurz und ohne Fachjargon. Oberfläche der App nur auf Englisch.

- Vor Änderungen an Aufbau oder Aussehen `docs/entscheidungen.md` lesen, vor allem zu Riot-Daten und Automatik `docs/riot.md`.
- `mockup2/` ist ein zweiter Designvorschlag ohne Glas (direkt `mockup2/index.html` öffnen, Testdaten in `data.js`). Noch nicht entschieden, welche Vorlage gilt.
- `mockup/tear-mockup.html` ist die Designvorlage und wird aus `mockup/src/` gebaut (`python mockup/build.py`). Nie direkt bearbeiten.
- Nach Änderungen am Mockup `npm run check` in `mockup/tests` laufen lassen und Screenshots wirklich ansehen (1100, 1440, 1920 px breit).
- Funktionen, die der User nicht bestätigt hat, gelten als Nein.
- Den Riot-Schlüssel nie einchecken, ausgeben oder in die App einbauen. Er liegt in `.env`.
- Die App fragt nie nach dem Riot-Passwort.
- Es gibt nur ein Repo: `shiraayuki/tear`. App, Mockup und Website (`website/`) liegen zusammen darin.
- Das Repo ist öffentlich: vor jedem Push auf Schlüssel, E-Mails und private Pfade prüfen.
- Jeder Push auf `main`, der `website/` ändert, geht sofort online (<https://shiraayuki.github.io/tear/>). `website/riot.txt` ist Riots Prüfdatei, erst nach Rückfrage entfernen.
- Commits mit der GitHub-noreply-Adresse, nicht mit einer privaten E-Mail.

## Stand 25.12.2026

- Mockup und Website sind fertig. Die App in `app/` (Rust, Tauri 2, Svelte, SQLite) hat alle fünf Schritte gebaut. Wechsel, Hinzufügen und Live-Spiel sind noch nicht mit echtem Login und Spiel getestet.
- `app/src/styles/mockup.css` ist eine Kopie von `mockup/src/app.css`. Bei Änderungen am Mockup-CSS mitziehen, eigene Ergänzungen nur in `app/src/styles/app.css`.
- `server/` ist der eigene Server für Counter und Werte aller Spieler (läuft auf dem Raspberry Pi des Users). Die App findet ihn über `TEAR_SERVER` in `.env`.
- Riot-Zugriffe nur über das `DataSource`-Trait in `app/src-tauri/src/riot/`, damit später ein eigener Server dazwischen passt.
- Der persönliche Riot-Schlüssel ist da (20 Anfragen pro Sekunde, 100 in 2 Minuten). Er gilt nur für den User und Tests, nicht für eine öffentliche App.
- Auto login, Auto accept, Auto pick und Auto ban nur in eigenen Builds (`VITE_TEAR_PERSONAL=1` in `app/.env.local`), erst veröffentlichen, wenn Riot zustimmt.

## Reihenfolge

1. Tauri 2 aufsetzen: Rahmen, eigene Titelleiste, Seitenleiste, Design aus dem Mockup.
2. Profile mit echten Riot-Daten und lokalem Zwischenspeicher.
3. Accounts mit LP-Verlauf, den die App selbst aufzeichnet.
4. Game: Draft und Live über den League-Client.
5. Account-Wechsel, Tray, Einstellungen kopieren, Updates.

Dem User wichtig: sehr schnell, wenig Arbeitsspeicher, Spieler-Statistiken sofort da.
