# Tear

Windows-Desktop-App für League-of-Legends-Spieler mit mehreren eigenen Accounts.

**Stand:** Die App in `app/` (Rust, Tauri 2, Svelte, SQLite) hat Fenster, Seitenleiste und Profile mit echten Riot-Daten und Zwischenspeicher. Accounts, Game und Tray folgen. Das klickbare Mockup in `mockup/` bleibt die Vorlage.

| Ordner | Inhalt |
|---|---|
| `app/` | Die App: `src-tauri/` ist der Rust-Teil, `src/` die Oberfläche |
| `mockup/tear-mockup.html` | Das fertige Mockup, im Browser öffnen (braucht Internet für die Champion-Bilder) |
| `mockup/src/` | Quellen des Mockups |
| `mockup/tests/` | Automatische Prüfung und Screenshot-Galerie |
| `website/` | Die öffentliche Website, <https://shiraayuki.github.io/tear/>. Jede Änderung auf `main` geht automatisch online |
| `docs/entscheidungen.md` | Alle Vorgaben zu Aufbau und Aussehen |
| `docs/riot.md` | Riots Regeln, Schlüssel, Antragstext |

## Auf Windows einrichten

In der PowerShell:

```powershell
winget install --id Git.Git
winget install --id GitHub.cli
winget install --id OpenJS.NodeJS.LTS
winget install --id Python.Python.3.13
winget install --id Rustlang.Rustup
```

Für Tauri zusätzlich die [Microsoft C++ Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) mit der Option „Desktop development with C++“ installieren. Alle Voraussetzungen: <https://v2.tauri.app/start/prerequisites/>

Danach eine neue PowerShell öffnen:

```powershell
gh auth login
gh repo clone shiraayuki/tear
cd tear
start mockup\tear-mockup.html
```

Claude Code: `irm https://claude.ai/install.ps1 | iex`, danach im Ordner `claude` starten. Es liest `CLAUDE.md` von selbst.

Den Riot-Schlüssel in eine Datei `.env` eintragen (Vorlage: `.env.example`). Sie wird nicht eingecheckt.

## App starten

```powershell
cd app
npm install
npm run tauri dev               # Entwicklung, liest RIOT_API_KEY aus .env
```

Nur der Rust-Teil liest den Schlüssel, zur Laufzeit und nur in der Entwicklung. Ein normaler `npm run tauri build` enthält ihn nicht und liest ihn auch nicht. Zum Messen auf dem eigenen PC gibt es `npm run tauri build -- --features dev-key --no-bundle`, diese Datei nie weitergeben. Später ersetzt ein eigener Server den direkten Zugriff (`app/src-tauri/src/riot/`).

## Mockup ändern

```powershell
python mockup\build.py          # baut tear-mockup.html aus src/
cd mockup\tests
npm install
npm run check                   # alle Prüfungen, nutzt unter Windows Edge
npm run gallery                 # Screenshots nach mockup\screenshots
```

Unter Linux den Browser über `CHROMIUM=/usr/bin/chromium` angeben.

## Rechtliches

Tear isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.

Schriften im Mockup: Archivo und IBM Plex Sans, SIL Open Font License (`mockup/fonts/`).
