const { createServer } = require('http')
const { parse } = require('url')
const next = require('next')
const { Server } = require('socket.io')

const dev = process.env.NODE_ENV !== 'production'
const port = 3240
const app = next({ dev })
const handle = app.getRequestHandler()

const games = new Map()
const playerToGame = new Map()

// Grenzen gegen Spiele-Flut und übergroße Eingaben (Sicherheits-Sweep 15.12.2026)
const MAX_GAMES = 200
const MAX_NAME_LENGTH = 24
const MAX_GAME_AGE_MS = 12 * 60 * 60 * 1000

function cleanName(value) {
  return typeof value === 'string' ? value.trim().slice(0, MAX_NAME_LENGTH) : ''
}

function cleanCode(value) {
  return typeof value === 'string' ? value.toUpperCase().trim().slice(0, 10) : ''
}

function generateId() {
  return Math.random().toString(36).substring(2, 10)
}

function generateCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code = ''
  for (let i = 0; i < 5; i++) code += chars[Math.floor(Math.random() * chars.length)]
  return code
}

const RANK_VALUES = {
  '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7,
  '8': 8, '9': 9, '10': 10, 'J': 11, 'Q': 12, 'K': 13, 'A': 14
}
const SUITS = ['hearts', 'diamonds', 'clubs', 'spades']
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A']

function createDeck() {
  const deck = []
  for (const suit of SUITS)
    for (const rank of RANKS)
      deck.push({ id: `${rank}_${suit}_${generateId()}`, suit, rank, value: RANK_VALUES[rank] })
  return deck
}

function shuffle(arr) {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// RULES: 2=reset, 7=play ≤7, 8=invisible/transparent, 10=burn
function getEffectiveTopCard(discardPile) {
  for (let i = discardPile.length - 1; i >= 0; i--) {
    if (discardPile[i].rank !== '8') return discardPile[i]
  }
  return null
}

function canPlayCard(card, discardPile) {
  if (card.rank === '2' || card.rank === '10' || card.rank === '8') return true
  const topCard = getEffectiveTopCard(discardPile)
  if (!topCard) return true
  if (topCard.rank === '7') return card.value <= 7
  return card.value >= topCard.value
}

function checkFourOfAKind(discardPile) {
  if (discardPile.length < 4) return false
  const topRank = discardPile[discardPile.length - 1].rank
  if (topRank === '8') return false // 8s are invisible, don't count
  let count = 0
  for (let i = discardPile.length - 1; i >= 0; i--) {
    if (discardPile[i].rank === topRank) {
      count++
      if (count >= 4) return true
    } else if (discardPile[i].rank !== '8') {
      break
    }
    // Skip 8s (transparent)
  }
  return false
}

// Check if player has 4 of same rank in hand → auto-burn
function checkHandFourOfAKind(player) {
  const counts = {}
  for (const card of player.hand) {
    counts[card.rank] = (counts[card.rank] || 0) + 1
    if (counts[card.rank] >= 4) return card.rank
  }
  return null
}

function cardName(card) {
  const symbols = { hearts: '♥', diamonds: '♦', clubs: '♣', spades: '♠' }
  return `${card.rank}${symbols[card.suit]}`
}

function initGameStats(game) {
  game.gameStats = {}
  for (const p of game.players) {
    game.gameStats[p.id] = {
      pilePickups: 0,
      cardsPickedUp: 0,
      largestPickup: 0,
      burnsCaused: 0,
      failedBlindPlays: 0,
      successfulBlindPlays: 0,
      multiCardPlays: 0,
      totalTurns: 0,
      sevensPlayed: 0,
      twosPlayed: 0,
    }
  }
}

function initSessionStats(game) {
  if (!game.sessionStats) {
    game.sessionStats = { gamesPlayed: 0, playerStats: {} }
  }
  for (const p of game.players) {
    if (!game.sessionStats.playerStats[p.id]) {
      game.sessionStats.playerStats[p.id] = {
        name: p.name,
        wins: 0,
        shitheadCount: 0,
        totalFinishPosition: 0,
        gamesParticipated: 0,
      }
    }
    game.sessionStats.playerStats[p.id].name = p.name
  }
}

function recordSessionStats(game) {
  if (game.statsRecorded) return
  game.statsRecorded = true
  game.sessionStats.gamesPlayed += 1
  for (const p of game.players) {
    const ss = game.sessionStats.playerStats[p.id]
    if (!ss) continue
    ss.gamesParticipated += 1
    ss.totalFinishPosition += p.finishOrder || game.players.length
    if (p.finishOrder === 1) ss.wins += 1
    if (p.id === game.shithead) ss.shitheadCount += 1
  }
}

function getClientState(game, playerId) {
  const player = game.players.find(p => p.id === playerId)
  const myIndex = game.players.findIndex(p => p.id === playerId)
  return {
    code: game.code,
    hostId: game.hostId,
    phase: game.phase,
    players: game.players.map(p => ({
      id: p.id,
      name: p.name,
      handCount: p.hand.length,
      faceUp: p.faceUp,
      faceDownCount: p.faceDown.length,
      connected: p.connected,
      ready: p.ready,
      finished: p.finished,
      finishOrder: p.finishOrder,
      winnerCard: p.winnerCard || null,
    })),
    myHand: player ? player.hand : [],
    myFaceUp: player ? player.faceUp : [],
    myFaceDown: player ? player.faceDown.map(c => ({ id: c.id })) : [],
    discardPile: game.discardPile.slice(-5),
    fullDiscardPile: game.discardPile,
    discardPileCount: game.discardPile.length,
    drawPileCount: game.drawPile.length,
    currentPlayerIndex: game.currentPlayerIndex,
    lastAction: game.lastAction,
    lastPlayedCard: game.lastPlayedCard || null,
    lastPlayedPickedUp: game.lastPlayedPickedUp || false,
    shithead: game.shithead,
    winnerCard: game.winnerCard || null,
    burnAnimation: game.burnAnimation || false,
    myIndex,
    gameStats: game.gameStats || {},
    sessionStats: game.sessionStats || { gamesPlayed: 0, playerStats: {} },
  }
}

function broadcastGameState(io, game) {
  for (const player of game.players) {
    if (player.socketId) {
      io.to(player.socketId).emit('game-state', getClientState(game, player.id))
    }
  }
}

function advanceTurn(game) {
  const activePlayers = game.players.filter(p => !p.finished)
  if (activePlayers.length <= 1) return
  let next = game.currentPlayerIndex
  let attempts = 0
  do {
    next = (next + 1) % game.players.length
    attempts++
    if (attempts > game.players.length) break
  } while (game.players[next].finished)
  game.currentPlayerIndex = next
}

function checkPlayerFinished(game, player) {
  if (player.hand.length === 0 && player.faceUp.length === 0 && player.faceDown.length === 0) {
    player.finished = true
    player.finishOrder = game.players.filter(p => p.finished).length
    // Track the winning card (last card played by the finishing player)
    if (game.lastPlayedCard) {
      player.winnerCard = game.lastPlayedCard
    }
    const activePlayers = game.players.filter(p => !p.finished)
    if (activePlayers.length <= 1) {
      if (activePlayers.length === 1) {
        game.shithead = activePlayers[0].id
        game.lastAction = `${activePlayers[0].name} ist der SHITHEAD!`
      }
      game.phase = 'finished'
      recordSessionStats(game)
    }
  }
}

app.prepare().then(() => {
  const server = createServer((req, res) => {
    handle(req, res, parse(req.url, true))
  })

  const io = new Server(server, {
    cors: { origin: '*' },
    maxHttpBufferSize: 1e5,
    pingTimeout: 30000,
    pingInterval: 10000,
  })

  io.on('connection', (socket) => {
    let playerId = null
    let currentGameCode = null

    // Jeder Handler bekommt ein Objekt als Payload und immer eine Rückruf-Funktion;
    // Fehler im Handler werden abgefangen statt den Prozess zu gefährden.
    const on = (event, handler) => socket.on(event, (payload, callback) => {
      if (typeof payload === 'function' && callback === undefined) { callback = payload; payload = undefined }
      const cb = typeof callback === 'function' ? callback : () => {}
      const data = payload && typeof payload === 'object' && !Array.isArray(payload) ? payload : {}
      try {
        handler(data, cb)
      } catch (err) {
        console.error(`[socket] ${event}:`, err && err.message)
        try { cb({ success: false, error: 'Ungültige Anfrage' }) } catch {}
      }
    })

    // Eine Verbindung hält höchstens ein Spiel: vor Erstellen/Beitreten das alte verlassen
    // und es löschen, wenn niemand mehr verbunden ist.
    function leaveCurrentGame() {
      if (!currentGameCode) return
      const old = games.get(currentGameCode)
      socket.leave(currentGameCode)
      if (old) {
        const p = old.players.find(p => p.id === playerId)
        if (p) { p.connected = false; p.socketId = null }
        if (old.players.every(p => !p.connected)) {
          games.delete(currentGameCode)
          old.players.forEach(p => playerToGame.delete(p.id))
        } else {
          broadcastGameState(io, old)
        }
      }
      currentGameCode = null
    }

    on('create-game', ({ playerName: rawName }, callback) => {
      const playerName = cleanName(rawName)
      if (!playerName) return callback({ success: false, error: 'Name fehlt' })
      leaveCurrentGame()
      if (games.size >= MAX_GAMES) return callback({ success: false, error: 'Gerade sind zu viele Spiele offen, bitte später erneut versuchen' })
      playerId = generateId()
      let code = generateCode()
      while (games.has(code)) code = generateCode()
      const game = {
        code, hostId: playerId, phase: 'lobby', createdAt: Date.now(),
        players: [{
          id: playerId, name: playerName, socketId: socket.id,
          hand: [], faceUp: [], faceDown: [],
          connected: true, ready: false, finished: false, finishOrder: 0,
        }],
        drawPile: [], discardPile: [], currentPlayerIndex: 0,
        lastAction: `${playerName} hat das Spiel erstellt`,
        shithead: null, maxPlayers: 6,
      }
      games.set(code, game)
      playerToGame.set(playerId, code)
      currentGameCode = code
      socket.join(code)
      callback({ success: true, code, playerId })
      broadcastGameState(io, game)
    })

    on('join-game', ({ code, playerName: rawName }, callback) => {
      const nc = cleanCode(code)
      const playerName = cleanName(rawName)
      if (!nc || !playerName) return callback({ success: false, error: 'Code und Name nötig' })
      const game = games.get(nc)
      if (!game) return callback({ success: false, error: 'Spiel nicht gefunden' })
      if (game.phase !== 'lobby') return callback({ success: false, error: 'Spiel läuft bereits' })
      if (game.players.length >= game.maxPlayers) return callback({ success: false, error: 'Spiel ist voll' })

      if (currentGameCode !== nc) leaveCurrentGame()
      playerId = generateId()
      game.players.push({
        id: playerId, name: playerName, socketId: socket.id,
        hand: [], faceUp: [], faceDown: [],
        connected: true, ready: false, finished: false, finishOrder: 0,
      })
      game.lastAction = `${playerName} ist beigetreten`
      playerToGame.set(playerId, nc)
      currentGameCode = nc
      socket.join(nc)
      callback({ success: true, code: nc, playerId })
      broadcastGameState(io, game)
    })

    on('rejoin-game', ({ code, savedPlayerId }, callback) => {
      const nc = cleanCode(code)
      const game = games.get(nc)
      if (!game) return callback({ success: false, error: 'Spiel nicht gefunden' })
      const p = typeof savedPlayerId === 'string' ? game.players.find(p => p.id === savedPlayerId) : null
      if (!p) return callback({ success: false, error: 'Spieler nicht gefunden' })
      if (currentGameCode !== nc) leaveCurrentGame()
      p.connected = true
      p.socketId = socket.id
      playerId = savedPlayerId
      currentGameCode = nc
      playerToGame.set(playerId, nc)
      socket.join(nc)
      game.lastAction = `${p.name} ist zurück`
      callback({ success: true, code: nc, playerId })
      broadcastGameState(io, game)
    })

    on('start-game', (_, callback) => {
      if (!currentGameCode || !playerId) return callback?.({ success: false })
      const game = games.get(currentGameCode)
      if (!game || game.hostId !== playerId) return callback?.({ success: false, error: 'Nur der Host kann starten' })
      if (game.players.length < 2) return callback?.({ success: false, error: 'Min. 2 Spieler' })

      const deck = shuffle(createDeck())

      // Separate special cards (2, 8, 10) - these must not be face-down
      const specialRanks = ['2', '8', '10']
      const normalCards = deck.filter(c => !specialRanks.includes(c.rank))
      const specialCards = deck.filter(c => specialRanks.includes(c.rank))

      // Deal face-down cards only from normal cards
      let ni = 0
      for (const p of game.players) {
        p.faceDown = normalCards.slice(ni, ni + 3); ni += 3
        p.ready = false; p.finished = false; p.finishOrder = 0; p.winnerCard = null
      }

      // Remaining normal + all special cards, shuffled, for faceUp/hand/drawPile
      const remaining = shuffle([...normalCards.slice(ni), ...specialCards])
      let ri = 0
      for (const p of game.players) {
        p.faceUp = remaining.slice(ri, ri + 3); ri += 3
        p.hand = remaining.slice(ri, ri + 3); ri += 3
      }
      game.drawPile = remaining.slice(ri)
      game.discardPile = []
      game.lastPlayedCard = null; game.lastPlayedPickedUp = false
      game.phase = 'swapping'
      game.shithead = null
      game.lastAction = 'Tauscht eure Karten!'
      initGameStats(game)
      initSessionStats(game)
      game.statsRecorded = false
      callback?.({ success: true })
      broadcastGameState(io, game)
    })

    on('swap-cards', ({ handIndex, faceUpIndex }, callback) => {
      if (!currentGameCode || !playerId) return
      const game = games.get(currentGameCode)
      if (!game || game.phase !== 'swapping') return
      const player = game.players.find(p => p.id === playerId)
      if (!player || player.ready) return
      if (!Number.isInteger(handIndex) || !Number.isInteger(faceUpIndex)) return
      if (handIndex < 0 || handIndex >= player.hand.length) return
      if (faceUpIndex < 0 || faceUpIndex >= player.faceUp.length) return

      const tmp = player.hand[handIndex]
      player.hand[handIndex] = player.faceUp[faceUpIndex]
      player.faceUp[faceUpIndex] = tmp
      callback?.({ success: true })
      broadcastGameState(io, game)
    })

    on('player-ready', (_, callback) => {
      if (!currentGameCode || !playerId) return
      const game = games.get(currentGameCode)
      if (!game || game.phase !== 'swapping') return
      const player = game.players.find(p => p.id === playerId)
      if (!player) return
      player.ready = true

      if (game.players.every(p => p.ready)) {
        game.phase = 'playing'
        let lowest = 15, idx = 0
        for (let i = 0; i < game.players.length; i++) {
          for (const c of game.players[i].hand) {
            if (c.rank !== '2' && c.rank !== '8' && c.value < lowest) {
              lowest = c.value; idx = i
            }
          }
        }
        game.currentPlayerIndex = idx
        game.lastAction = `${game.players[idx].name} beginnt!`
      }
      callback?.({ success: true })
      broadcastGameState(io, game)
    })

    on('play-cards', ({ cardIds, source }, callback) => {
      if (!currentGameCode || !playerId) return
      const game = games.get(currentGameCode)
      if (!game || game.phase !== 'playing') return callback?.({ success: false, error: 'Spiel nicht aktiv' })

      const playerIndex = game.players.findIndex(p => p.id === playerId)
      if (playerIndex !== game.currentPlayerIndex) return callback?.({ success: false, error: 'Nicht dein Zug' })

      const player = game.players[playerIndex]
      if (player.finished) return callback?.({ success: false, error: 'Schon fertig' })
      if (!Array.isArray(cardIds) || cardIds.length === 0 || cardIds.length > 52 || !cardIds.every(id => typeof id === 'string')) return callback?.({ success: false, error: 'Ungültig' })

      // Source priority
      if (source === 'faceUp' && player.hand.length > 0) return callback?.({ success: false, error: 'Erst Handkarten spielen' })
      if (source === 'faceDown' && (player.hand.length > 0 || player.faceUp.length > 0)) return callback?.({ success: false, error: 'Erst andere Karten spielen' })

      let cards = []
      if (source === 'hand') cards = player.hand.filter(c => cardIds.includes(c.id))
      else if (source === 'faceUp') cards = player.faceUp.filter(c => cardIds.includes(c.id))
      else if (source === 'faceDown') {
        if (cardIds.length !== 1) return callback?.({ success: false, error: 'Nur 1 verdeckte Karte' })
        cards = player.faceDown.filter(c => cardIds.includes(c.id))
      }

      if (cards.length === 0 || cards.length !== cardIds.length) return callback?.({ success: false, error: 'Ungültig' })
      if (!cards.every(c => c.rank === cards[0].rank)) return callback?.({ success: false, error: 'Gleicher Wert nötig' })

      // FACE-DOWN BLIND PLAY
      if (source === 'faceDown') {
        const card = cards[0]
        player.faceDown = player.faceDown.filter(c => c.id !== card.id)
        game.discardPile.push(card)

        // Check playability against pile before this card
        const pileWithout = game.discardPile.slice(0, -1)
        let isPlayable = card.rank === '2' || card.rank === '10' || card.rank === '8'
        if (!isPlayable) {
          const top = getEffectiveTopCard(pileWithout)
          if (!top) isPlayable = true
          else if (top.rank === '7') isPlayable = card.value <= 7
          else isPlayable = card.value >= top.value
        }

        if (!isPlayable) {
          const stats = game.gameStats[playerId]
          if (stats) {
            stats.failedBlindPlays += 1
            stats.pilePickups += 1
            stats.cardsPickedUp += game.discardPile.length
            stats.largestPickup = Math.max(stats.largestPickup, game.discardPile.length)
            stats.totalTurns += 1
          }
          game.lastPlayedCard = card
          game.lastPlayedPickedUp = true
          player.hand = [...player.hand, ...game.discardPile]
          game.discardPile = []
          game.lastAction = `${player.name} deckt ${cardName(card)} auf — nimmt Stapel!`
          advanceTurn(game)
          callback?.({ success: true })
          broadcastGameState(io, game)
          return
        }

        // Successful blind play
        const blindStats = game.gameStats[playerId]
        if (blindStats) {
          blindStats.successfulBlindPlays += 1
          blindStats.totalTurns += 1
          if (card.rank === '2') blindStats.twosPlayed += 1
          if (card.rank === '7') blindStats.sevensPlayed += 1
        }

        game.lastPlayedCard = card
        game.lastPlayedPickedUp = false
        let burned = card.rank === '10' || checkFourOfAKind(game.discardPile)
        if (burned) {
          if (blindStats) blindStats.burnsCaused += 1
          game.burnAnimation = true
          game.discardPile = []
          game.lastAction = `${player.name} deckt ${cardName(card)} auf — BURN!`
        } else {
          game.lastAction = `${player.name} deckt ${cardName(card)} auf`
        }

        checkPlayerFinished(game, player)
        if (!burned || player.finished) advanceTurn(game)

        callback?.({ success: true, burned })
        broadcastGameState(io, game)
        if (burned) setTimeout(() => { game.burnAnimation = false; broadcastGameState(io, game) }, 700)
        return
      }

      // NORMAL PLAY
      if (!canPlayCard(cards[0], game.discardPile)) return callback?.({ success: false, error: 'Kann nicht gespielt werden' })

      // Track stats
      const playStats = game.gameStats[playerId]
      if (playStats) {
        playStats.totalTurns += 1
        if (cards.length >= 2) playStats.multiCardPlays += 1
        if (cards[0].rank === '2') playStats.twosPlayed += cards.length
        if (cards[0].rank === '7') playStats.sevensPlayed += cards.length
      }

      // Remove from source
      const idSet = new Set(cardIds)
      if (source === 'hand') player.hand = player.hand.filter(c => !idSet.has(c.id))
      else if (source === 'faceUp') player.faceUp = player.faceUp.filter(c => !idSet.has(c.id))

      game.discardPile.push(...cards)

      // Draw cards
      while (player.hand.length < 3 && game.drawPile.length > 0) player.hand.push(game.drawPile.pop())

      // Check for 4-of-a-kind in hand after drawing → auto-burn them
      let handBurnRank = source === 'hand' ? checkHandFourOfAKind(player) : null
      let handBurnMsg = ''
      if (handBurnRank) {
        const burnCards = player.hand.filter(c => c.rank === handBurnRank)
        player.hand = player.hand.filter(c => c.rank !== handBurnRank)
        handBurnMsg = ` + 4x ${handBurnRank} aus der Hand verbrannt!`
        // Draw replacement cards
        while (player.hand.length < 3 && game.drawPile.length > 0) player.hand.push(game.drawPile.pop())
      }

      game.lastPlayedCard = cards[0]
      game.lastPlayedPickedUp = false
      const label = cards.length > 1 ? `${cards.length}x ${cardName(cards[0])}` : cardName(cards[0])
      let burned = cards[0].rank === '10' || checkFourOfAKind(game.discardPile)

      if (burned) {
        if (playStats) playStats.burnsCaused += 1
        game.burnAnimation = true
        game.discardPile = []
        game.lastAction = `${player.name} spielt ${label} — BURN!${handBurnMsg}`
      } else {
        game.lastAction = `${player.name} spielt ${label}${handBurnMsg}`
      }

      checkPlayerFinished(game, player)
      if (!burned || player.finished) advanceTurn(game)

      callback?.({ success: true, burned })
      broadcastGameState(io, game)
      if (burned) setTimeout(() => { game.burnAnimation = false; broadcastGameState(io, game) }, 700)
    })

    on('pick-up-pile', (_, callback) => {
      if (!currentGameCode || !playerId) return
      const game = games.get(currentGameCode)
      if (!game || game.phase !== 'playing') return

      const pi = game.players.findIndex(p => p.id === playerId)
      if (pi !== game.currentPlayerIndex) return callback?.({ success: false, error: 'Nicht dein Zug' })
      if (game.discardPile.length === 0) return callback?.({ success: false, error: 'Stapel ist leer' })

      const player = game.players[pi]
      const pickupStats = game.gameStats?.[playerId]
      if (pickupStats) {
        pickupStats.pilePickups += 1
        pickupStats.cardsPickedUp += game.discardPile.length
        pickupStats.largestPickup = Math.max(pickupStats.largestPickup, game.discardPile.length)
        pickupStats.totalTurns += 1
      }
      player.hand = [...player.hand, ...game.discardPile]
      game.discardPile = []
      game.lastPlayedCard = null
      game.lastPlayedPickedUp = false
      game.lastAction = `${player.name} nimmt den Stapel auf`
      advanceTurn(game)
      callback?.({ success: true })
      broadcastGameState(io, game)
    })

    on('new-game', (_, callback) => {
      if (!currentGameCode || !playerId) return
      const game = games.get(currentGameCode)
      if (!game) return
      game.phase = 'lobby'
      game.drawPile = []; game.discardPile = []
      game.currentPlayerIndex = 0; game.shithead = null
      game.lastPlayedCard = null; game.lastPlayedPickedUp = false; game.winnerCard = null
      game.lastAction = 'Neues Spiel!'
      game.gameStats = {}
      game.statsRecorded = false
      game.players = game.players.filter(p => p.connected)
      for (const p of game.players) {
        p.hand = []; p.faceUp = []; p.faceDown = []
        p.ready = false; p.finished = false; p.finishOrder = 0; p.winnerCard = null
      }
      if (game.players.length > 0) game.hostId = game.players[0].id
      callback?.({ success: true })
      broadcastGameState(io, game)
    })

    on('kick-player', ({ targetId }, callback) => {
      if (!currentGameCode || !playerId) return
      const game = games.get(currentGameCode)
      if (!game || game.hostId !== playerId || game.phase !== 'lobby') return
      const kicked = game.players.find(p => p.id === targetId)
      game.players = game.players.filter(p => p.id !== targetId)
      playerToGame.delete(targetId)
      if (kicked?.socketId) io.to(kicked.socketId).emit('kicked')
      callback?.({ success: true })
      broadcastGameState(io, game)
    })

    socket.on('disconnect', () => {
      if (!currentGameCode || !playerId) return
      const game = games.get(currentGameCode)
      if (!game) return
      const p = game.players.find(p => p.id === playerId)
      if (p) { p.connected = false; game.lastAction = `${p.name} hat die Verbindung verloren` }
      broadcastGameState(io, game)
      const gc = currentGameCode
      setTimeout(() => {
        const g = games.get(gc)
        if (g && g.players.every(p => !p.connected)) {
          games.delete(gc)
          g.players.forEach(p => playerToGame.delete(p.id))
        }
      }, 300000)
    })
  })

  setInterval(() => {
    for (const [code, game] of games) {
      if (game.players.every(p => !p.connected) || Date.now() - (game.createdAt || 0) > MAX_GAME_AGE_MS) {
        games.delete(code)
        game.players.forEach(p => playerToGame.delete(p.id))
      }
    }
  }, 600000)

  server.listen(port, () => console.log(`> Shithead ready on http://localhost:${port}`))
})
