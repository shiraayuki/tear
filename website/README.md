# Tear website

One static page, no build step. Every path is relative, so it runs from any sub-path.

    python3 -m http.server 8000 --bind 127.0.0.1

- `index.html`, `assets/site.css` (no script)
- `assets/img`: captures of `mockup2/` with example data, AVIF at twice the display size, and the app icon
- `assets/fonts`: subsets of Archivo and IBM Plex Sans, SIL Open Font License, licence texts included

Tear isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.
