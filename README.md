<p align="center"><img src="app/src-tauri/icons/128x128.png" width="96" alt=""></p>

<h1 align="center">Tear</h1>

<p align="center">All your League accounts, one click apart.<br>A Windows desktop companion for League of Legends players with more than one account.</p>

<p align="center"><a href="https://github.com/shiraayuki/tear/releases/latest"><b>Download for Windows</b></a> · <a href="https://shiraayuki.github.io/tear/">Website</a></p>

![Accounts: all your accounts with rank and LP, the selected one with its LP history](website/assets/img/accounts-1440.avif)

## What it does

- **Accounts:** all your accounts in one list. Switch with one click: Tear closes the client, swaps the account and starts it again. You log in once per account in the Riot Client with "Stay signed in". Tear never asks for your password.
- **Rank and LP history**, recorded from the League client while you play.
- **Copy settings** (keybinds, game, interface, sound) to your other accounts. **Auto copy** sends your main account's settings to the others on every switch.
- **Game:** pick queue and roles and start matchmaking from Tear, accept the match there, see both teams in champion select with a team check, dodge with two clicks.
- **Auto accept, Auto pick, Auto ban and Auto login.**
- Tray, notifications with your LP change after a game, automatic updates.

<table>
<tr>
<td><img src="website/assets/img/find-1080.avif" alt="Find a match with roles, Auto accept, Auto pick and Auto ban"></td>
<td><img src="website/assets/img/queue-1080.avif" alt="In queue with the timer and the Auto accept switch"></td>
<td><img src="website/assets/img/found-1080.avif" alt="Match found with the Accept button"></td>
</tr>
</table>

![Champion select: both teams, timer with Dodge, team check](website/assets/img/draft-1440.avif)

<p align="center"><img src="website/assets/img/copy-920.avif" width="460" alt="Copy settings dialog with Auto copy"></p>

**Coming later**, once Riot approves the app: profiles and match history, player search, the live game with all ten players, counters, suggestions and rune import.

### Install

Download `Tear_x.y.z_x64-setup.exe` from the [latest release](https://github.com/shiraayuki/tear/releases/latest) and run it. Windows 10 or 11, 64-bit. The installer is not code-signed, so Windows may warn on the first start: **More info**, then **Run anyway**. Tear updates itself after that.

---

## Entwicklung

**Stand:** Die App in `app/` (Rust, Tauri 2, Svelte, SQLite) hat das Aussehen von `mockup2/`. Die öffentliche Version läuft ohne Riot-Schlüssel (Accounts, Wechsel, Copy settings, Queue, Draft, Automatik). Profile, Search, Live und Counter brauchen den Schlüssel und den eigenen Server in `server/`.

| Ordner | Inhalt |
|---|---|
| `app/` | Die App: `src-tauri/` ist der Rust-Teil, `src/` die Oberfläche |
| `mockup2/` | Gültige Designvorlage, `mockup2/index.html` im Browser öffnen |
| `server/` | Eigener Server für Counter und Werte aller Spieler |
| `mockup/tear-mockup.html` | Das alte Glas-Mockup, im Browser öffnen (braucht Internet für die Champion-Bilder) |
| `mockup/src/` | Quellen des Mockups |
| `mockup/tests/` | Automatische Prüfung und Screenshot-Galerie |
| `website/` | Die öffentliche Website, <https://shiraayuki.github.io/tear/>. Jede Änderung auf `main` geht automatisch online |
| `docs/entscheidungen.md` | Alle Vorgaben zu Aufbau und Aussehen |
| `docs/riot.md` | Riots Regeln, Schlüssel, Antragstext |

### Auf Windows einrichten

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

### App starten

```powershell
cd app
npm install
npm run tauri dev               # Entwicklung, liest RIOT_API_KEY aus .env
```

Nur der Rust-Teil liest den Schlüssel, zur Laufzeit und nur in der Entwicklung. Ein normaler `npm run tauri build` enthält ihn nicht und liest ihn auch nicht. Für die eigene Version mit Riot-Daten gibt es `npm run tauri build -- --features dev-key --no-bundle`, diese Datei nie weitergeben. Später ersetzt ein eigener Server den direkten Zugriff (`app/src-tauri/src/riot/`).

### Mockup ändern

```powershell
python mockup\build.py          # baut tear-mockup.html aus src/
cd mockup\tests
npm install
npm run check                   # alle Prüfungen, nutzt unter Windows Edge
npm run gallery                 # Screenshots nach mockup\screenshots
```

Unter Linux den Browser über `CHROMIUM=/usr/bin/chromium` angeben.

## Legal

Tear isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.

Fonts: Archivo and IBM Plex Sans, SIL Open Font License (`mockup/fonts/`, `website/assets/fonts/`).
