# Riot: Regeln, Schlüssel, Antrag

Geprüft am 25.12.2026. Riot überarbeitet die Regelseiten, vor dem Bau erneut prüfen.

## Regeln, die Tear betreffen
- Keine gegnerischen Ult-Timer und nichts, was das Spiel verbirgt. Keine MMR- oder ELO-Rechner. Versteckte Spieler bleiben versteckt.
- Entscheidungen nicht abnehmen, sondern mehrere Möglichkeiten zeigen.
- „Taking actions on your behalf“ nennt Riot als Problem. Das trifft auch Auto accept und Auto login: erst mit Riots Zustimmung veröffentlichen.
- Kein Auslesen des Spielspeichers, seit 6. Oktober 2026 für unbekannte Apps blockiert.
- Die League-Client-Schnittstelle ist nicht offiziell unterstützt, ihre Nutzung muss angemeldet werden.
- Der rechtliche Hinweis muss gut sichtbar sein (in Settings).
- Mehrere Accounts sind erlaubt, wenn sie selbst erstellt, selbst hochgelevelt und nicht geteilt sind. Tear immer als App für „your own accounts“ beschreiben.

Quellen: <https://developer.riotgames.com/docs/lol>, <https://developer.riotgames.com/policies/general>, <https://support.riotgames.com/en-us/riot/events/third-party-applications>, <https://www.riotgames.com/en/terms-of-service>, <https://www.leagueoflegends.com/en-us/news/dev/account-penalties-and-enforcement-faq/>

## Schlüssel
Beantragen: <https://developer.riotgames.com/app-type>

| | Development | Persönlich | Production |
|---|---|---|---|
| Wofür | Ausprobieren, läuft nach 24 h ab | du oder kleine private Gruppe | alle Spieler |
| Nötig | Anmeldung | genaue Beschreibung | laufender Prototyp, verifizierte Website |
| Anfragen | 20/s, 100 in 2 min | 20/s, 100 in 2 min | 500 in 10 s, 30.000 in 10 min |

Laut Riot gibt es beim Production-Schlüssel einen großen Rückstau, teils über 12 Monate.

## Antragstext (persönlicher Schlüssel)
Name: Tear. Spiel: League of Legends. Turniere: No. URL: https://shiraayuki.github.io/tear/ (sobald die Website öffentlich ist).

```
Tear is a Windows desktop companion app for League of Legends players who own more than one account. It is currently in development. With this personal key it will only be used by me for development and testing, not by the public.

What it does:
- Accounts: shows my own accounts side by side with server, rank, win rate, last 20 games and LP history recorded by the app over time.
- Profile: shows ranked stats, champion stats, match history and match details for a Riot ID.
- Champion select: shows several champion suggestions with matchup and team composition win rates, plus rune pages. The player always sees multiple options and makes the decision.
- Loading screen and live game: shows public profile information for the players in the game, such as rank, win rate, most played roles, champion mastery and runes.

APIs we plan to use:
- ACCOUNT-V1: resolve Riot ID to PUUID
- SUMMONER-V4: profile icon and level
- LEAGUE-V4: ranked tier, LP, wins and losses
- MATCH-V5: match history, match details and aggregated champion statistics
- CHAMPION-MASTERY-V4: mastery level and points
- SPECTATOR-V5: players, champions and runes in the current game
- Data Dragon: champion, item, rune and profile icon images

We also plan to use the League Client API locally on the player's PC, to read the client state, champion select and the player's own data, and to import a rune page or copy game settings when the player clicks a button. We understand that this API is not officially supported.

Account switching uses the Riot Client's own "Stay signed in" session. Tear never asks for or stores passwords, and session data never leaves the PC.

Data handling: API requests go through our own backend, so the key is never included in the app. Responses are cached to keep the number of requests low, and rate limits are respected.

Tear does not show enemy cooldowns or other information hidden by the game, does not calculate MMR or ELO, does not identify hidden players, and does not read game memory. It does not pick, ban or lock in champions.

Question for the review: we are considering two optional helpers that are off by default: automatic log in to the last account and accepting the ready check. We will not release them without your approval. Please let us know if either of these is not allowed.
```
