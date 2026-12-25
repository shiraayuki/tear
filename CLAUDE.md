# Tear: Hinweise für Claude

Mit dem User auf Deutsch sprechen, kurz und ohne Fachjargon. Oberfläche der App nur auf Englisch.

- Vor Änderungen an Aufbau oder Aussehen `docs/entscheidungen.md` lesen, vor allem zu Riot-Daten und Automatik `docs/riot.md`.
- `mockup/tear-mockup.html` ist die Designvorlage und wird aus `mockup/src/` gebaut (`python mockup/build.py`). Nie direkt bearbeiten.
- Nach Änderungen am Mockup `npm run check` in `mockup/tests` laufen lassen und Screenshots wirklich ansehen (1100, 1440, 1920 px breit).
- Funktionen, die der User nicht bestätigt hat, gelten als Nein.
- Den Riot-Schlüssel nie einchecken, ausgeben oder in die App einbauen. Er liegt in `.env`.
- Die App fragt nie nach dem Riot-Passwort.
- Es gibt nur ein Repo: `shiraayuki/tear`. App, Mockup und Website (`website/`) liegen zusammen darin.
- Das Repo kann öffentlich werden: nichts Privates einchecken.
- Commits mit der GitHub-noreply-Adresse, nicht mit einer privaten E-Mail.

## Nächster Schritt

Die App mit Rust und Tauri 2 aufsetzen. Dem User wichtig: sehr schnell, wenig Arbeitsspeicher, Spieler-Statistiken sofort da.
