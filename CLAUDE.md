# Tear: Hinweise für Claude

Mit dem User auf Deutsch sprechen, kurz und ohne Fachjargon. Oberfläche der App nur auf Englisch.

- Vor Änderungen an Aufbau oder Aussehen `docs/entscheidungen.md` lesen, vor allem zu Riot-Daten und Automatik `docs/riot.md`.
- `mockup2/` ist die gültige Designvorlage (seit 26.12.2026, ohne Glas). Direkt `mockup2/index.html` öffnen, Testdaten in `data.js`. Nach Änderungen Screenshots wirklich ansehen, vor allem in 1360 × 800 (Startgröße, etwas größer als der League-Client), dazu 1100 × 700 und 1920 × 1080. Tear ist nicht für Vollbild gedacht.
- `mockup/` ist die alte Glas-Vorlage und gilt nicht mehr fürs Aussehen. `mockup/tear-mockup.html` wird aus `mockup/src/` gebaut (`python mockup/build.py`), nie direkt bearbeiten.
- Funktionen, die der User nicht bestätigt hat, gelten als Nein.
- Den Riot-Schlüssel nie einchecken, ausgeben oder in die App einbauen. Er liegt in `.env`.
- Die App fragt nie nach dem Riot-Passwort.
- Es gibt nur ein Repo: `shiraayuki/tear`. App, Mockup und Website (`website/`) liegen zusammen darin.
- Das Repo ist öffentlich: vor jedem Push auf Schlüssel, E-Mails und private Pfade prüfen.
- Jeder Push auf `main`, der `website/` ändert, geht sofort online (<https://shiraayuki.github.io/tear/>). `website/riot.txt` ist Riots Prüfdatei, erst nach Rückfrage entfernen.
- Commits mit der GitHub-noreply-Adresse, nicht mit einer privaten E-Mail.

## Stand 26.12.2026

- Mockup, Mockup 2 und Website sind fertig. Die App hat seit 26.12.2026 das Aussehen von Mockup 2. Die App in `app/` (Rust, Tauri 2, Svelte, SQLite) hat alle fünf Schritte gebaut. Wechsel, Hinzufügen und Live-Spiel sind noch nicht mit echtem Login und Spiel getestet.
- CSS der App: `m2.css` ist eine Kopie des `<style>`-Blocks aus `mockup2/index.html` (bei Änderungen mitziehen). `legacy.css` enthält die alten Regeln für Profile, Match-Details, Gold und Search, alle unter `.lg`, weil diese Seiten ihr altes Markup behalten haben. Eigene Ergänzungen nur in `app.css`. `mockup.css` wird nicht mehr geladen.
- Live-Spiel ohne League ansehen: in `app/` `npm run dev`, dann `http://localhost:1420/?sim=live#game` (auch `closed`, `idle`, `queue`, `found`, `pick`, `draft`, mit `&public` ohne Riot-Schlüssel, `&val` VALORANT läuft, `&off` Auto pick setzt aus). Testdaten in `app/src/dev/sim.ts`, nicht im fertigen Build.
- Handy-Steuerung: `app/src-tauri/src/phone.rs` und `phone.html`. In der Entwicklung mit `TEAR_PHONE_LOCAL=1` nur auf diesem PC (keine Firewall-Frage). Noch nicht mit echtem Handy und Draft getestet.
- `server/` ist der eigene Server für Counter und Werte aller Spieler (läuft auf dem Raspberry Pi des Users). Die App findet ihn über `TEAR_SERVER` in `.env`.
- Riot-Zugriffe nur über das `DataSource`-Trait in `app/src-tauri/src/riot/`, damit später ein eigener Server dazwischen passt.
- Der persönliche Riot-Schlüssel ist da (20 Anfragen pro Sekunde, 100 in 2 Minuten). Er gilt nur für den User und Tests, nicht für eine öffentliche App.
- Auto login, Auto accept, Auto pick, Auto ban und Dodge sind seit 26.12.2026 auf Wunsch des Users auch in der öffentlichen Version (ausschalten nur mit `VITE_TEAR_PERSONAL=0`). Die öffentliche Version läuft ohne Riot-Schlüssel, siehe `docs/entscheidungen.md`.

## Reihenfolge

1. Tauri 2 aufsetzen: Rahmen, eigene Titelleiste, Seitenleiste, Design aus dem Mockup.
2. Profile mit echten Riot-Daten und lokalem Zwischenspeicher.
3. Accounts mit LP-Verlauf, den die App selbst aufzeichnet.
4. Game: Draft und Live über den League-Client.
5. Account-Wechsel, Tray, Einstellungen kopieren, Updates.

Dem User wichtig: sehr schnell, wenig Arbeitsspeicher, Spieler-Statistiken sofort da.
