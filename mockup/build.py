"""Baut src/ und fonts/ zu einer einzigen Datei: python build.py"""
import base64
from pathlib import Path
B=Path(__file__).resolve().parent
r=lambda p:(B/'src'/p).read_text(encoding='utf8')
f=lambda p:base64.b64encode((B/'fonts'/p).read_bytes()).decode()
fav="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='6' fill='%231C2F52'/%3E%3Ctext x='16' y='23' text-anchor='middle' font-family='sans-serif' font-weight='800' font-size='20' fill='%238DB6FF'%3ET%3C/text%3E%3C/svg%3E"
css=r('app.css')
html=f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=1440">
<title>Tear</title>
<link rel="icon" id="fav" href="{fav}">
<style>
{css}</style>
<!-- Schriften, eingebettet: Archivo (OFL), IBM Plex Sans (OFL) -->
<style>
@font-face{{font-family:"Tear Title";font-weight:600 800;font-display:block;src:url(data:font/woff2;base64,{f('a.woff2')}) format("woff2")}}
@font-face{{font-family:"Tear Data";font-weight:400 700;font-display:block;src:url(data:font/woff2;base64,{f('p.woff2')}) format("woff2")}}
</style>
</head>
<body>
<div id="wall" aria-hidden="true"></div>
<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs id="lenses"></defs></svg>
<div id="app"><header id="bar" class="lens" data-tauri-drag-region></header><nav id="nav" class="lens" aria-label="Main navigation"></nav><div id="edge"></div><main id="main" tabindex="-1"></main></div>
<div id="splash" aria-hidden="true"></div>
<div id="desk"></div>
<dialog id="dlg" aria-labelledby="dh"></dialog>
<div id="toasts" role="status" aria-live="polite"></div>
<div id="live" class="sr" aria-live="polite"></div>
<div id="tip" aria-hidden="true"></div>
<script>
{r('data.js')}
{r('app1.js')}
{r('app2.js')}
{r('app3.js')}</script>
</body>
</html>
'''
(B/'tear-mockup.html').write_text(html,encoding='utf8',newline='\n')
print('tear-mockup.html',len(html))
