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
- **Auto accept, Auto pick, Auto ban and Auto login.** Auto pick and Auto ban hover first, then lock in, on request only at the last second. Auto pick only runs when you get your first role.
- **LoL, TFT and VALORANT:** switch between the installed games from the title bar, with the same account.
- **Phone control** (off by default): scan a QR code in Settings and queue, accept, pick, ban or dodge from your phone, in your home network only.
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

Download `Tear_x.y.z_x64-setup.exe` from the [latest release](https://github.com/shiraayuki/tear/releases/latest) and run it. Windows 10 or 11, 64-bit. The installer is not code-signed, so Windows may warn on the first start: **More info**, then **Run anyway**. Tear downloads updates in the background and shows **Update to x.y.z** in the title bar, one click installs it and restarts Tear.

---

## Development

**Status:** the app in `app/` (Rust, Tauri 2, Svelte, SQLite) follows the design in `mockup2/`. The public build runs without a Riot API key (accounts, switching, copy settings, queue, champion select, automation). Profiles, search, the live game and counters need the key and the own stats server in `server/`.

| Folder | Contents |
|---|---|
| `app/` | The app: `src-tauri/` is the Rust part, `src/` the interface |
| `mockup2/` | Current design reference, open `mockup2/index.html` in a browser |
| `server/` | Own server for counters and stats of all players |
| `mockup/tear-mockup.html` | The old glass mockup, open in a browser (needs internet for champion images) |
| `mockup/src/` | Sources of the old mockup |
| `mockup/tests/` | Automated checks and screenshot gallery |
| `website/` | The public website, <https://shiraayuki.github.io/tear/>. Every change on `main` goes live automatically |
| `docs/entscheidungen.md` | All decisions on structure and design (German) |
| `docs/riot.md` | Riot's rules, the API key, application text (German) |

### Set up on Windows

In PowerShell:

```powershell
winget install --id Git.Git
winget install --id GitHub.cli
winget install --id OpenJS.NodeJS.LTS
winget install --id Python.Python.3.13
winget install --id Rustlang.Rustup
```

Tauri also needs the [Microsoft C++ Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) with "Desktop development with C++". All prerequisites: <https://v2.tauri.app/start/prerequisites/>

Then open a new PowerShell:

```powershell
gh auth login
gh repo clone shiraayuki/tear
cd tear
```

Put your Riot API key into a file `.env` as `RIOT_API_KEY=...`. It is never committed.

### Run the app

```powershell
cd app
npm install
npm run tauri dev               # development, reads RIOT_API_KEY from .env
```

Only the Rust part reads the key, at runtime and only in development. A normal `npm run tauri build` neither contains nor reads it. For your own build with Riot data use `npm run tauri build -- --features dev-key --no-bundle` and never share that file. Later an own server replaces the direct access (`app/src-tauri/src/riot/`).

### Release

Push a tag like `v0.2.0` (after raising the version in `app/package.json`, `app/src-tauri/tauri.conf.json` and `app/src-tauri/Cargo.toml`). GitHub Actions builds the installer, signs the update with the `TAURI_SIGNING_PRIVATE_KEY` secret and publishes the release with `latest.json`, which installed apps check for updates.

### Old mockup

```powershell
python mockup\build.py          # builds tear-mockup.html from src/
cd mockup\tests
npm install
npm run check                   # all checks, uses Edge on Windows
npm run gallery                 # screenshots to mockup\screenshots
```

On Linux set the browser with `CHROMIUM=/usr/bin/chromium`.

## Legal

Tear isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.

Fonts: Archivo and IBM Plex Sans, SIL Open Font License (`mockup/fonts/`, `website/assets/fonts/`).
