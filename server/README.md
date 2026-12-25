# Tear-Server

Sammelt Ranglistenspiele (Solo/Duo) und liefert Tear die Werte aller Spieler: Win-, Pick- und Ban-Rate, Counter, Build und Runen.

- Liest `RIOT_API_KEY` aus der Umgebung oder aus `.env` im Arbeitsordner. Der Schlüssel gehört nie ins Repo.
- Weitere Einstellungen (alle optional): `TEAR_PLATFORM` (euw1), `TEAR_REGION` (europe), `TEAR_TIERS` (EMERALD,DIAMOND,MASTER,GRANDMASTER,CHALLENGER), `TEAR_RATE` (0.6 Anfragen pro Sekunde, Platz für die App daneben), `TEAR_PORT` (8484), `TEAR_DB` (tear-server.db).
- Behält die letzten drei Patches, ältere Spiele werden gelöscht.

## Schnittstelle

- `GET /v1/status`: Spieler, Spiele, Patches
- `GET /v1/champ/{id}?pos=MIDDLE`: Werte eines Champions, ohne `pos` seine Hauptrolle
- `GET /v1/counters?c=103:MIDDLE,64:`: Gegner je Champion und Rolle

In Tear steht die Adresse in `.env` als `TEAR_SERVER=http://pi:8484`.

## Raspberry Pi

```sh
curl https://sh.rustup.rs -sSf | sh -s -- -y
git clone https://github.com/shiraayuki/tear && cd tear/server
cargo build --release
mkdir -p ~/tear-server && cp target/release/tear-server ~/tear-server/
echo "RIOT_API_KEY=..." > ~/tear-server/.env && chmod 600 ~/tear-server/.env
sudo cp tear-server@.service /etc/systemd/system/ && sudo systemctl enable --now tear-server@$USER
```
