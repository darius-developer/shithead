#!/usr/bin/env node
// Playwright-E2E für Shithead: echter Browser, N-1 Bots, Partie bis gameover über echte Klicks/Taps.
//   node scripts/e2e.mjs [--url http://127.0.0.1:3241] [--viewport iphone-se] [--players 4] [--perf] [--out tests/screenshots]
// Selektor-Vertrag: data-testid (siehe tests/README.md). Exit != 0 bei Fehler, console.error oder pageerror.
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { joinBots } from './bots.mjs'

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const VIEWPORTS = {
  'iphone-se': { viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  'iphone-15-pro': { viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  'pixel-7': { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true },
  'ipad-portrait': { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, hasTouch: true },
  'ipad-landscape': { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, hasTouch: true },
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
}

function parseArgs(argv) {
  const a = { url: 'http://127.0.0.1:3241', viewport: null, players: 4, perf: false, out: path.join(ROOT, 'tests/screenshots'), stall: 30 }
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i].replace(/^--/, ''), v = argv[i + 1]
    if (k === 'url') a.url = v, i++
    else if (k === 'viewport') a.viewport = v, i++
    else if (k === 'players') a.players = +v, i++
    else if (k === 'out') a.out = path.resolve(v), i++
    else if (k === 'stall') a.stall = +v, i++
    else if (k === 'perf') a.perf = true
  }
  return a
}

function findChromium() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH
  const base = path.join(os.homedir(), '.cache/ms-playwright')
  const dirs = fs.readdirSync(base).filter(d => /^chromium-\d+$/.test(d)).sort((x, y) => parseInt(y.split('-')[1]) - parseInt(x.split('-')[1]))
  for (const d of dirs) for (const sub of ['chrome-linux64/chrome', 'chrome-linux/chrome']) {
    const p = path.join(base, d, sub); if (fs.existsSync(p)) return p
  }
  throw new Error('Kein Chromium unter ' + base)
}

const T = id => `[data-testid=${id}]:visible`
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function runViewport(browser, name, cfg, args) {
  const result = { name, errors: [], warnings: [], shots: [], moves: 0, ok: false }
  const dir = path.join(args.out, args.perf ? `${name}-perf` : name)
  fs.mkdirSync(dir, { recursive: true })
  const ctx = await browser.newContext({ ...cfg, locale: 'de-DE' })
  const page = await ctx.newPage()
  page.setDefaultTimeout(15000)
  page.on('console', m => { if (m.type() === 'error') result.errors.push(`console.error: ${m.text()}`) })
  page.on('pageerror', e => result.errors.push(`pageerror: ${e.message}`))
  const touch = !!cfg.hasTouch
  const tap = async (loc, timeout = 15000) => { await loc.scrollIntoViewIfNeeded({ timeout }).catch(() => {}); return touch ? loc.tap({ timeout }) : loc.click({ timeout }) }
  // Karten im Fächer überlappen: an der sichtbaren linken Kante antippen
  const tapCard = async (loc, timeout = 3000) => {
    const bb = await loc.boundingBox({ timeout })
    if (!bb) throw new Error('Karte ohne boundingBox')
    const position = { x: Math.min(14, bb.width * 0.18), y: bb.height * 0.3 }
    return touch ? loc.tap({ timeout, position }) : loc.click({ timeout, position })
  }
  let bots = []
  let cdp
  if (args.perf) {
    cdp = await ctx.newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
    await page.addInitScript(() => {
      window.__raf = []
      const loop = t => { window.__raf.push(t); if (window.__raf.length > 200000) window.__raf.shift(); requestAnimationFrame(loop) }
      requestAnimationFrame(loop)
    })
  }
  const marks = []
  const mark = async () => { if (args.perf) marks.push(await page.evaluate(() => performance.now())) }
  const shot = async phase => {
    await page.waitForTimeout(400) // Einblend-Animationen ausklingen lassen
    const file = path.join(dir, `${phase}.png`)
    await page.screenshot({ path: file })
    result.shots.push(phase)
    const ov = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    if (ov > 1) result.warnings.push(`${phase}: horizontaler Überlauf ${ov}px`)
  }
  try {
    await page.goto(args.url, { waitUntil: 'load' })
    await page.waitForSelector(T('name'))
    await shot('menu')
    await page.fill(T('name'), 'Tester')
    await tap(page.locator(T('create')))
    await page.waitForSelector(T('lobby-code'))
    const raw = (await page.locator(T('lobby-code')).first().textContent()).replace(/\s+/g, '')
    const code = raw.slice(-5)
    if (!/^[A-Z2-9]{5}$/.test(code)) throw new Error(`Lobby-Code nicht lesbar: "${raw}"`)
    bots = await joinBots(args.url, code, args.players - 1)
    await page.waitForFunction(n => !document.querySelector('[data-testid=start]')?.disabled, null, { timeout: 10000 })
    await shot('lobby')
    await tap(page.locator(T('start')))
    await page.waitForSelector(T('swap-hand-card'))
    await shot('swap')
    // Testweise eine Karte tauschen: Handkarte, dann Tischkarte antippen
    await tap(page.locator(T('swap-hand-card')).first())
    await tap(page.locator(T('swap-table-card')).first())
    await page.waitForTimeout(400)
    await tap(page.locator(T('ready')))
    await page.waitForSelector(T('game-board'))

    // Spielschleife
    let myMoves = 0, early = false, mid = false, blindShot = false
    let lastProgress = Date.now(), lastSig = ''
    const sigOf = () => page.locator('[data-testid=game-board]').first().innerText().catch(() => '')
    while (true) {
      if (await page.locator(T('gameover')).count()) break
      if (Date.now() - lastProgress > args.stall * 1000) throw new Error(`Hänger: ${args.stall}s ohne Änderung am Spielfeld (Zug ${myMoves})`)
      const sig = await sigOf()
      if (sig !== lastSig) { lastSig = sig; lastProgress = Date.now(); await mark() }
      if (!early) { early = true; await shot('game-early') }
      if (!(await page.locator(T('my-turn')).count())) { await sleep(150); continue }
      // ich bin dran
      const hand = page.locator(`${T('hand-card')}[data-playable=true]`)
      const handAll = await page.locator(T('hand-card')).count()
      const table = page.locator(`${T('table-card')}[data-playable=true]`)
      const blind = page.locator(T('blind-card'))
      let acted = false
      try {
        const sel = page.locator(`${T('hand-card')}.is-selected, ${T('table-card')}.is-selected, ${T('blind-card')}.is-selected`)
        const playBtn = page.locator(T('play'))
        const confirmPlay = async () => { // Spielen-Knopf erst nach Auswahl aktiv
          await page.waitForFunction(() => { const b = [...document.querySelectorAll('[data-testid=play]')].find(x => x.offsetParent); return b && !b.disabled }, null, { timeout: 3000 })
          await tap(playBtn, 3000)
        }
        if (handAll > 0) {
          if (await hand.count()) { if (!(await sel.count())) await tapCard(hand.first()); await confirmPlay(); acted = true }
        } else if (await table.count()) {
          if (!(await sel.count())) await tapCard(table.first()); await confirmPlay(); acted = true
        } else if ((await page.locator(T('table-card')).count()) === 0 && (await blind.count())) {
          if (!blindShot) { blindShot = true; await shot('game-blind') }
          if (!(await sel.count())) await tap(blind.first(), 3000)
          await sleep(150)
          if (await playBtn.count()) await confirmPlay().catch(() => {}) // falls die UI nach dem Antippen noch bestätigen lässt
          acted = true
        }
        if (!acted) {
          if (await page.locator(T('pickup')).count()) { await tap(page.locator(T('pickup')), 3000); acted = true }
          else { await sleep(200); continue }
        }
      } catch (e) { result.warnings.push(`Zug-Aktion fehlgeschlagen: ${e.message.split('\n').slice(0,12).join(' | ')}`); await sleep(300); continue }
      myMoves++
      await mark()
      if (!mid && myMoves >= 10) { mid = true; await shot('game-mid') }
      // auf Zustandswechsel warten statt starr zu schlafen
      await page.waitForFunction(s => (document.querySelector('[data-testid=game-board]')?.innerText || '') !== s || !!document.querySelector('[data-testid=gameover]'), sig, { timeout: 8000 }).catch(() => {
        result.warnings.push(`Zug ${myMoves}: Spielfeld hat sich 8 s nach der Aktion nicht verändert`)
      })
    }
    result.moves = myMoves
    await shot('gameover')
    await page.waitForSelector(T('new-game'))
    if (!mid) result.warnings.push(`game-mid nicht erreicht (nur ${myMoves} eigene Züge)`)
    if (!blindShot) result.warnings.push('game-blind nicht erreicht')
    if (args.perf) result.perf = await perfReport(page, marks)
    result.ok = true
  } catch (e) {
    result.errors.push(`Abbruch: ${e.message}`)
    await page.screenshot({ path: path.join(dir, 'FEHLER.png') }).catch(() => {})
  }
  bots.forEach(b => b.close())
  await ctx.close()
  if (result.errors.length) result.ok = false
  return result
}

async function perfReport(page, marks) {
  const raf = await page.evaluate(() => window.__raf)
  const wins = []
  let last = -1e9
  for (const m of marks) {
    if (m - last < 500) continue
    last = m
    const frames = raf.filter(t => t >= m && t < m + 1000)
    if (!frames.length || raf[raf.length - 1] < m + 1000) continue
    const dur = frames[frames.length - 1] - frames[0]
    wins.push(dur > 0 ? ((frames.length - 1) / dur) * 1000 : 0)
  }
  wins.sort((a, b) => a - b)
  const med = wins.length ? wins[Math.floor(wins.length / 2)] : NaN
  let worstFrame = 0
  for (let i = 1; i < raf.length; i++) worstFrame = Math.max(worstFrame, raf[i] - raf[i - 1])
  return { windows: wins.length, medianFps: +med.toFixed(1), worstFps: +(wins[0] ?? NaN).toFixed(1), p10Fps: +(wins[Math.floor(wins.length * 0.1)] ?? NaN).toFixed(1), longestFrameMs: +worstFrame.toFixed(0) }
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  let names = args.viewport ? [args.viewport] : Object.keys(VIEWPORTS)
  if (args.perf && !args.viewport) names = ['iphone-se']
  for (const n of names) if (!VIEWPORTS[n]) { console.error(`Unbekannter Viewport ${n}. Möglich: ${Object.keys(VIEWPORTS).join(', ')}`); process.exit(2) }
  const browser = await chromium.launch({ executablePath: findChromium(), args: ['--no-sandbox'] })
  const results = []
  for (const n of names) {
    const t0 = Date.now()
    const r = await runViewport(browser, n, VIEWPORTS[n], args)
    results.push(r)
    console.log(`${r.ok ? 'OK  ' : 'FAIL'} ${n} | eigene Züge ${r.moves} | Screenshots: ${r.shots.join(', ')} | ${((Date.now() - t0) / 1000).toFixed(0)}s`)
    for (const w of r.warnings) console.log(`  WARN ${w}`)
    for (const e of r.errors) console.log(`  ERR  ${e}`)
    if (r.perf) console.log(`  PERF (iphone-se, CPU 4x gedrosselt): Median ${r.perf.medianFps} fps, schlechtestes 1-s-Fenster ${r.perf.worstFps} fps, 10%-Quantil ${r.perf.p10Fps} fps, längster Frame ${r.perf.longestFrameMs} ms, ${r.perf.windows} Fenster`)
  }
  await browser.close()
  const bad = results.filter(r => !r.ok).length
  console.log(`${results.length - bad}/${results.length} Viewports bestanden`)
  process.exit(bad ? 1 : 0)
}
main()
