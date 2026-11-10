#!/usr/bin/env node
// Bot-Spieler für Shithead über socket.io-client. Modul + CLI.
//   node scripts/bots.mjs --url http://127.0.0.1:3241 --players 4 --games 20
//   node scripts/bots.mjs --url ... --code ABCDE --players 3 [--games 1] [--timeout 600]
// Exit-Code != 0 bei Fehler (Hänger > --hang Sekunden ohne Fortschritt, Server-Fehler, Verbindungsproblem).
import { io } from 'socket.io-client'
import { pathToFileURL } from 'node:url'

const sleep = ms => new Promise(r => setTimeout(r, ms))

export function canPlay(card, pile) {
  if (['2', '8', '10'].includes(card.rank)) return true
  let top = null
  for (let i = pile.length - 1; i >= 0; i--) if (pile[i].rank !== '8') { top = pile[i]; break }
  if (!top) return true
  if (top.rank === '7') return card.value <= 7
  return card.value >= top.value
}

// Strategie: liefert { type:'play', source, cardIds } oder { type:'pickup' }
export function chooseMove(s) {
  const pile = s.fullDiscardPile || []
  let source, cards
  if (s.myHand.length > 0) { source = 'hand'; cards = s.myHand }
  else if (s.myFaceUp.length > 0) { source = 'faceUp'; cards = s.myFaceUp }
  else if (s.myFaceDown.length > 0) return { type: 'play', source: 'faceDown', cardIds: [s.myFaceDown[0].id] }
  else return null
  const playable = cards.filter(c => canPlay(c, pile))
  if (!playable.length) return pile.length ? { type: 'pickup' } : null
  // niedrigste spielbare Karte; mit 15 % Zufall, sonst entstehen bei 6 Spielern deterministische Endlosschleifen
  const best = Math.random() < 0.15 ? playable[Math.floor(Math.random() * playable.length)]
    : playable.reduce((a, b) => (b.value < a.value ? b : a))
  return { type: 'play', source, cardIds: cards.filter(c => c.rank === best.rank).map(c => c.id) }
}

export class Bot {
  constructor(url, name, { autoReady = true, autoPlay = true, log = false } = {}) {
    this.url = url; this.name = name; this.autoReady = autoReady; this.autoPlay = autoPlay; this.log = log
    this.state = null; this.moves = 0; this.errors = []; this.lastProgress = Date.now()
    this.listeners = new Set(); this.sig = null; this.actedSig = null; this.readySent = false
  }
  connect() {
    return new Promise((resolve, reject) => {
      this.socket = io(this.url, { transports: ['websocket'], reconnection: false })
      this.socket.once('connect', resolve)
      this.socket.once('connect_error', e => reject(new Error(`${this.name}: connect_error ${e.message}`)))
      this.socket.on('disconnect', r => { this.disconnected = r })
      this.socket.on('game-state', s => this.onState(s))
    })
  }
  emit(ev, payload) {
    return new Promise(resolve => {
      const t = setTimeout(() => resolve({ success: false, error: 'timeout ' + ev }), 8000)
      this.socket.emit(ev, payload, res => { clearTimeout(t); resolve(res || { success: true }) })
    })
  }
  async create() {
    const r = await this.emit('create-game', { playerName: this.name })
    if (!r.success) throw new Error(`${this.name}: create fehlgeschlagen ${r.error}`)
    this.code = r.code; this.playerId = r.playerId; return r.code
  }
  async join(code) {
    const r = await this.emit('join-game', { code, playerName: this.name })
    if (!r.success) throw new Error(`${this.name}: join fehlgeschlagen ${r.error}`)
    this.code = r.code; this.playerId = r.playerId; return r.code
  }
  start() { return this.emit('start-game', {}) }
  newGame() { return this.emit('new-game', {}) }
  ready() { return this.emit('player-ready', {}) }
  waitFor(pred, timeoutMs = 30000) {
    return new Promise((resolve, reject) => {
      if (this.state && pred(this.state)) return resolve(this.state)
      const t = setTimeout(() => { this.listeners.delete(fn); reject(new Error(`${this.name}: waitFor Timeout`)) }, timeoutMs)
      const fn = s => { if (pred(s)) { clearTimeout(t); this.listeners.delete(fn); resolve(s) } }
      this.listeners.add(fn)
    })
  }
  signature(s) {
    return JSON.stringify([s.phase, s.currentPlayerIndex, s.myHand.map(c => c.id), s.myFaceUp.map(c => c.id),
      s.myFaceDown.length, s.discardPileCount, s.drawPileCount, s.players.map(p => p.ready)])
  }
  onState(s) {
    this.state = s
    const sig = this.signature(s)
    if (sig !== this.sig) { this.sig = sig; this.lastProgress = Date.now() }
    for (const l of [...this.listeners]) l(s)
    if (s.phase !== 'swapping') this.readySent = false
    if (this.autoReady && s.phase === 'swapping' && !this.readySent) {
      const me = s.players[s.myIndex]
      if (me && !me.ready) { this.readySent = true; this.ready() }
    }
    if (this.autoPlay && s.phase === 'playing' && s.currentPlayerIndex === s.myIndex && this.actedSig !== sig) {
      this.actedSig = sig
      this.act(s)
    }
  }
  async act(s) {
    const mv = chooseMove(s)
    if (!mv) { this.errors.push(`${this.name}: kein Zug möglich`); return }
    let r = await this.doMove(mv)
    if (!r.success) {
      // nach Fehler: Stapel aufnehmen
      r = await this.emit('pick-up-pile', {})
      if (!r.success) this.errors.push(`${this.name}: Zug und Aufnehmen fehlgeschlagen: ${r.error} (${JSON.stringify(mv)})`)
    }
  }
  async doMove(mv) {
    this.moves++
    if (mv.type === 'pickup') return this.emit('pick-up-pile', {})
    return this.emit('play-cards', { cardIds: mv.cardIds, source: mv.source })
  }
  close() { this.socket?.close() }
}

export async function createBot(url, name, opts) {
  const b = new Bot(url, name, opts); await b.connect(); return b
}

// Bots mit --code einem bestehenden Spiel beitreten lassen (z. B. vom Browser erstellt)
export async function joinBots(url, code, n, prefix = 'Bot') {
  const bots = []
  for (let i = 1; i <= n; i++) {
    const b = await createBot(url, `${prefix}${i}`)
    await b.join(code)
    bots.push(b)
  }
  return bots
}

function parseArgs(argv) {
  const a = { url: 'http://127.0.0.1:3241', players: 4, games: null, code: null, hang: 10, timeout: 900, maxMoves: 3000 }
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i].replace(/^--/, ''), v = argv[i + 1]
    if (k === 'url') a.url = v, i++
    else if (k === 'players') a.players = +v, i++
    else if (k === 'games') a.games = +v, i++
    else if (k === 'code') a.code = v, i++
    else if (k === 'hang') a.hang = +v, i++
    else if (k === 'maxmoves') a.maxMoves = +v, i++
    else if (k === 'timeout') a.timeout = +v, i++
    else if (k === 'verbose') a.verbose = true
  }
  return a
}

async function main() {
  const a = parseArgs(process.argv.slice(2))
  const hosted = !a.code
  const games = a.games ?? (hosted ? 1 : 1)
  const bots = []
  let finished = 0, totalTurns = 0, failure = null
  const t0 = Date.now()
  let gameStartMoves = 0
  const fail = msg => { if (!failure) failure = msg }
  try {
    if (hosted) {
      const host = await createBot(a.url, 'Bot1'); bots.push(host)
      const code = await host.create()
      for (let i = 2; i <= a.players; i++) { const b = await createBot(a.url, `Bot${i}`); await b.join(code); bots.push(b) }
      console.log(`Spiel ${code} mit ${a.players} Bots`)
    } else {
      for (let i = 1; i <= a.players; i++) { const b = await createBot(a.url, `Bot${i}`); await b.join(a.code); bots.push(b) }
      console.log(`Spiel ${a.code} beigetreten mit ${a.players} Bots (Host extern)`)
    }
    const host = bots[0]
    const watch = setInterval(() => {
      const inGame = bots[0].state && ['swapping', 'playing'].includes(bots[0].state.phase)
      const idle = (Date.now() - Math.max(...bots.map(b => b.lastProgress))) / 1000
      if (hosted && inGame && idle > a.hang) fail(`Hänger: ${idle.toFixed(1)}s ohne Fortschritt (Phase ${bots[0].state.phase}, dran: ${bots[0].state.players[bots[0].state.currentPlayerIndex]?.name}, ${bots[0].state.lastAction})`)
      for (const b of bots) if (b.errors.length) fail(b.errors[0])
      if (bots.some(b => b.disconnected)) fail('Verbindung getrennt: ' + bots.find(b => b.disconnected).disconnected)
      if ((Date.now() - t0) / 1000 > a.timeout) fail('Gesamt-Timeout')
      const gm = bots.reduce((n, b) => n + b.moves, 0) - gameStartMoves
      if (inGame && gm > a.maxMoves) fail(`Endlosspiel? ${gm} Züge in einer Partie (Stapel ${bots[0].state.discardPileCount}, Nachziehstapel ${bots[0].state.drawPileCount}, Handkarten ${bots[0].state.players.map(p => p.handCount)}, ${bots[0].state.lastAction})`)
    }, 500)
    const lastTurns = () => bots.reduce((n, b) => n + b.moves, 0)
    for (let g = 1; g <= games && !failure; g++) {
      gameStartMoves = bots.reduce((n, b) => n + b.moves, 0)
      if (hosted) {
        if (g > 1) { await host.newGame(); await host.waitFor(s => s.phase === 'lobby', 5000) }
        const r = await host.start()
        if (!r.success) { fail('start-game: ' + r.error); break }
      }
      await Promise.race([
        host.waitFor(s => s.phase === 'finished', a.timeout * 1000),
        new Promise(res => { const iv = setInterval(() => { if (failure) { clearInterval(iv); res() } }, 200) }),
      ]).catch(e => fail(e.message))
      if (failure) break
      finished++
      const s = host.state
      if (a.verbose) console.log(`Partie ${g} fertig, Shithead: ${s.players.find(p => p.id === s.shithead)?.name}, Züge gesamt ${lastTurns()}`)
      if (!hosted) {
        // extern gehostet: auf die nächste Partie warten (new-game durch Browser), sofern weitere erwartet
        if (g < games) await host.waitFor(s => s.phase === 'playing' || s.phase === 'swapping', a.timeout * 1000).catch(e => fail(e.message))
      }
    }
    clearInterval(watch)
    totalTurns = lastTurns()
  } catch (e) { fail(e.message) }
  bots.forEach(b => b.close())
  const secs = ((Date.now() - t0) / 1000).toFixed(1)
  console.log(`Partien fertig: ${finished}/${games} | Spieler: ${a.players} | Züge: ${totalTurns} | Hänger/Fehler: ${failure ? 1 : 0} | ${secs}s`)
  if (failure) { console.error('FEHLER: ' + failure); process.exit(1) }
  process.exit(0)
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main()
