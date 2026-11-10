# Test-Harness

Alles aus der Projektwurzel starten. Testinstanz läuft auf Port 3241 (nur lokal), der Live-Port 3240 wird nie berührt.

## Testserver
```
PORT=3241 node scripts/test-server.js            # dev-Modus (Standard)
npm run build && NODE_ENV=production PORT=3241 node scripts/test-server.js   # Produktion
```
`server.js` bleibt unverändert; der Wrapper ersetzt beim `listen` den festen Port 3240 durch `PORT`.
Im Hintergrund: `PORT=3241 node scripts/test-server.js & echo $! > /tmp/ts.pid` … am Ende `kill $(cat /tmp/ts.pid)`.
(Die Konsolenzeile „ready on :3240" ist nur der feste Text in server.js, gelauscht wird auf PORT.)

## Bots (Socket.io, keine UI)
```
node scripts/bots.mjs --url http://127.0.0.1:3241 --players 4 --games 20     # komplette Bot-Partien
node scripts/bots.mjs --url http://127.0.0.1:3241 --code ABCDE --players 3   # bestehendem (Browser-)Spiel beitreten
```
Optionen: `--hang 10` (Sekunden ohne Fortschritt = Fehler), `--maxmoves 3000` (Endlosspiel-Erkennung), `--timeout`, `--verbose`.
Ausgabe: Partien fertig, Züge, Hänger/Fehler. Exit ≠ 0 bei Fehler. Als Modul: `createBot`, `joinBots`, `chooseMove`.

## Playwright-E2E mit Screenshots
```
node scripts/e2e.mjs [--url http://127.0.0.1:3241] [--viewport iphone-se] [--players 4]
node scripts/e2e.mjs --perf            # iPhone SE, CPU 4x gedrosselt, FPS-Messung (Median, schlechtestes 1-s-Fenster)
```
Viewports: iphone-se, iphone-15-pro, pixel-7, ipad-portrait, ipad-landscape, desktop (ohne `--viewport` alle).
Screenshots: `tests/screenshots/<viewport>/{menu,lobby,swap,game-early,game-mid,game-blind,gameover}.png`
(`FEHLER.png` bei Abbruch; Perf-Läufe in `<viewport>-perf/`). Chromium wird unter `~/.cache/ms-playwright/chromium-*` gesucht
(oder `CHROMIUM_PATH`), es wird nichts heruntergeladen. Exit ≠ 0 bei Abbruch, console.error oder pageerror;
WARN-Zeilen (z. B. horizontaler Überlauf, Screenshot nicht erreicht) lassen den Exit-Code unberührt.

## Selektor-Vertrag (data-testid)
- Menü: `name`, `create`, `join-code`, `join`
- Warteraum: `lobby-code` (Textinhalt = Code), `start`
- Tauschen: `swap-hand-card`, `swap-table-card`, `ready`
- Spiel: `game-board`; `my-turn` nur wenn ich dran bin; `hand-card` / `table-card` mit `data-playable="true|false"`; `blind-card`; `play`, `pickup`
- Ende: `gameover`, `new-game`
