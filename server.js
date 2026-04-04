const { createServer } = require('http')
const { parse } = require('url')
const next = require('next')
const { Server } = require('socket.io')

const dev = process.env.NODE_ENV !== 'production'
const port = 3240
const app = next({ dev })
const handle = app.getRequestHandler()

// Import game logic (compiled by Next.js, use require with ts-node or direct JS)
// We'll use a simple in-memory approach
const games = new Map()
const playerToGame = new Map()

function generateId() {
  return Math.random().toString(36).substring(2, 10)
}

function generateCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code = ''
  for (let i = 0; i < 5; i++) {
    code += chars[Math.floor(Math.random() * chars.length)]
  }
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
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({
        id: `${rank}_${suit}_${generateId()}`,
        suit,
        rank,
        value: RANK_VALUES[rank],
      })
    }
  }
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

function getTopCard(discardPile) {
  for (let i = discardPile.length - 1; i >= 0; i--) {
    if (discardPile[i].rank !== '3') return discardPile[i]
  }
  return null
}

function canPlayCard(card, discardPile) {
  if (card.rank === '2' || card.rank === '10' || card.rank === '3') return true
  const topCard = getTopCard(discardPile)
  if (!topCard) return true
  if (topCard.rank === '7') return card.value <= 7
  return card.value >= topCard.value
}

function checkFourOfAKind(discardPile) {
  if (discardPile.length < 4) return false
  const topRank = discardPile[discardPile.length - 1].rank
  let count = 0
  for (let i = discardPile.length - 1; i >= 0; i--) {
    if (discardPile[i].rank === topRank) {
      count++
      if (count >= 4) return true
    } else if (discardPile[i].rank !== '3') {
      break
    }
  }
  return false
}

function cardName(card) {
  const symbols = { hearts: '♥', diamonds: '♦', clubs: '♣', spades: '♠' }
  return `${card.rank}${symbols[card.suit]}`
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
    })),
    myHand: player ? player.hand : [],
    myFaceUp: player ? player.faceUp : [],
    myFaceDown: player ? player.faceDown.map(c => ({ id: c.id })) : [],
    discardPile: game.discardPile.slice(-4),
    drawPileCount: game.drawPile.length,
    currentPlayerIndex: game.currentPlayerIndex,
    direction: game.direction,
    lastAction: game.lastAction,
    shithead: game.shithead,
    burnAnimation: game.burnAnimation || false,
    myIndex,
  }
}

function broadcastGameState(io, game) {
  for (const player of game.players) {
    if (player.socketId) {
      io.to(player.socketId).emit('game-state', getClientState(game, player.id))
    }
  }
}

app.prepare().then(() => {
  const server = createServer((req, res) => {
    const parsedUrl = parse(req.url, true)
    handle(req, res, parsedUrl)
  })

  const io = new Server(server, {
    cors: { origin: '*' },
    pingTimeout: 30000,
    pingInterval: 10000,
  })

  io.on('connection', (socket) => {
    let playerId = null
    let currentGameCode = null

    socket.on('create-game', ({ playerName }, callback) => {
      playerId = generateId()
      const code = generateCode()
      const game = {
        code,
        hostId: playerId,
        phase: 'lobby',
        players: [{
          id: playerId,
          name: playerName,
          socketId: socket.id,
          hand: [],
          faceUp: [],
          faceDown: [],
          connected: true,
          ready: false,
          finished: false,
          finishOrder: 0,
        }],
        drawPile: [],
        discardPile: [],
        currentPlayerIndex: 0,
        direction: 1,
        lastAction: `${playerName} hat das Spiel erstellt`,
        shithead: null,
        maxPlayers: 6,
      }
      games.set(code, game)
      playerToGame.set(playerId, code)
      currentGameCode = code
      socket.join(code)
      callback({ success: true, code, playerId })
      broadcastGameState(io, game)
    })

    socket.on('join-game', ({ code, playerName }, callback) => {
      const normalizedCode = code.toUpperCase().trim()
      const game = games.get(normalizedCode)

      if (!game) {
        callback({ success: false, error: 'Spiel nicht gefunden' })
        return
      }
      if (game.phase !== 'lobby') {
        callback({ success: false, error: 'Spiel läuft bereits' })
        return
      }
      if (game.players.length >= game.maxPlayers) {
        callback({ success: false, error: 'Spiel ist voll' })
        return
      }

      playerId = generateId()
      game.players.push({
        id: playerId,
        name: playerName,
        socketId: socket.id,
        hand: [],
        faceUp: [],
        faceDown: [],
        connected: true,
        ready: false,
        finished: false,
        finishOrder: 0,
      })
      game.lastAction = `${playerName} ist beigetreten`
      playerToGame.set(playerId, normalizedCode)
      currentGameCode = normalizedCode
      socket.join(normalizedCode)
      callback({ success: true, code: normalizedCode, playerId })
      broadcastGameState(io, game)
    })

    socket.on('rejoin-game', ({ code, savedPlayerId, playerName }, callback) => {
      const normalizedCode = code.toUpperCase().trim()
      const game = games.get(normalizedCode)

      if (!game) {
        callback({ success: false, error: 'Spiel nicht gefunden' })
        return
      }

      const existingPlayer = game.players.find(p => p.id === savedPlayerId)
      if (existingPlayer) {
        existingPlayer.connected = true
        existingPlayer.socketId = socket.id
        playerId = savedPlayerId
        currentGameCode = normalizedCode
        playerToGame.set(playerId, normalizedCode)
        socket.join(normalizedCode)
        game.lastAction = `${existingPlayer.name} ist zurück`
        callback({ success: true, code: normalizedCode, playerId })
        broadcastGameState(io, game)
        return
      }

      callback({ success: false, error: 'Spieler nicht gefunden' })
    })

    socket.on('start-game', (_, callback) => {
      if (!currentGameCode || !playerId) {
        callback?.({ success: false, error: 'Nicht im Spiel' })
        return
      }
      const game = games.get(currentGameCode)
      if (!game || game.hostId !== playerId) {
        callback?.({ success: false, error: 'Nur der Host kann starten' })
        return
      }
      if (game.players.length < 2) {
        callback?.({ success: false, error: 'Mindestens 2 Spieler benötigt' })
        return
      }

      const deck = shuffle(createDeck())
      let cardIndex = 0
      for (const player of game.players) {
        player.faceDown = deck.slice(cardIndex, cardIndex + 3)
        cardIndex += 3
        player.faceUp = deck.slice(cardIndex, cardIndex + 3)
        cardIndex += 3
        player.hand = deck.slice(cardIndex, cardIndex + 3)
        cardIndex += 3
        player.ready = false
      }
      game.drawPile = deck.slice(cardIndex)
      game.discardPile = []
      game.phase = 'swapping'
      game.lastAction = 'Tauscht eure Karten! (Hand ↔ Offene)'
      callback?.({ success: true })
      broadcastGameState(io, game)
    })

    socket.on('swap-cards', ({ handIndex, faceUpIndex }, callback) => {
      if (!currentGameCode || !playerId) return
      const game = games.get(currentGameCode)
      if (!game || game.phase !== 'swapping') return

      const player = game.players.find(p => p.id === playerId)
      if (!player) return
      if (handIndex < 0 || handIndex >= player.hand.length) return
      if (faceUpIndex < 0 || faceUpIndex >= player.faceUp.length) return

      const temp = player.hand[handIndex]
      player.hand[handIndex] = player.faceUp[faceUpIndex]
      player.faceUp[faceUpIndex] = temp
      callback?.({ success: true })
      broadcastGameState(io, game)
    })

    socket.on('player-ready', (_, callback) => {
      if (!currentGameCode || !playerId) return
      const game = games.get(currentGameCode)
      if (!game || game.phase !== 'swapping') return

      const player = game.players.find(p => p.id === playerId)
      if (!player) return
      player.ready = true

      if (game.players.every(p => p.ready)) {
        game.phase = 'playing'
        // Find starting player (lowest non-special card)
        let lowestValue = 15
        let lowestIdx = 0
        for (let i = 0; i < game.players.length; i++) {
          for (const card of game.players[i].hand) {
            if (card.value < lowestValue && card.rank !== '2' && card.rank !== '3') {
              lowestValue = card.value
              lowestIdx = i
            }
          }
        }
        game.currentPlayerIndex = lowestIdx
        game.lastAction = `${game.players[lowestIdx].name} beginnt!`
      }

      callback?.({ success: true })
      broadcastGameState(io, game)
    })

    socket.on('play-cards', ({ cardIds, source }, callback) => {
      if (!currentGameCode || !playerId) return
      const game = games.get(currentGameCode)
      if (!game || game.phase !== 'playing') {
        callback?.({ success: false, error: 'Spiel nicht aktiv' })
        return
      }

      const playerIndex = game.players.findIndex(p => p.id === playerId)
      if (playerIndex !== game.currentPlayerIndex) {
        callback?.({ success: false, error: 'Nicht dein Zug' })
        return
      }

      const player = game.players[playerIndex]
      if (player.finished) {
        callback?.({ success: false, error: 'Du bist schon fertig' })
        return
      }

      // Validate source priority
      if (source === 'faceUp' && player.hand.length > 0) {
        callback?.({ success: false, error: 'Du musst zuerst Handkarten spielen' })
        return
      }
      if (source === 'faceDown' && (player.hand.length > 0 || player.faceUp.length > 0)) {
        callback?.({ success: false, error: 'Du musst zuerst andere Karten spielen' })
        return
      }

      let cards = []
      if (source === 'hand') {
        cards = player.hand.filter(c => cardIds.includes(c.id))
      } else if (source === 'faceUp') {
        cards = player.faceUp.filter(c => cardIds.includes(c.id))
      } else if (source === 'faceDown') {
        if (cardIds.length !== 1) {
          callback?.({ success: false, error: 'Nur eine verdeckte Karte' })
          return
        }
        cards = player.faceDown.filter(c => cardIds.includes(c.id))
      }

      if (cards.length === 0 || cards.length !== cardIds.length) {
        callback?.({ success: false, error: 'Ungültige Karten' })
        return
      }

      // All same rank
      if (!cards.every(c => c.rank === cards[0].rank)) {
        callback?.({ success: false, error: 'Alle Karten müssen gleichen Wert haben' })
        return
      }

      // Face-down blind play
      if (source === 'faceDown') {
        const card = cards[0]
        player.faceDown = player.faceDown.filter(c => c.id !== card.id)
        game.discardPile.push(card)

        // Check if card is playable against previous pile
        const pileWithout = game.discardPile.slice(0, -1)
        let isPlayable = true
        if (card.rank !== '2' && card.rank !== '10' && card.rank !== '3') {
          const top = getTopCard(pileWithout)
          if (top) {
            if (top.rank === '7') {
              isPlayable = card.value <= 7
            } else {
              isPlayable = card.value >= top.value
            }
          }
        }

        if (!isPlayable) {
          player.hand = [...player.hand, ...game.discardPile]
          game.discardPile = []
          game.lastAction = `${player.name} deckt ${cardName(card)} auf — muss Stapel nehmen! 😬`
          advanceTurn(game)
          callback?.({ success: true })
          broadcastGameState(io, game)
          return
        }

        let burned = false
        if (card.rank === '10' || checkFourOfAKind(game.discardPile)) {
          burned = true
          game.discardPile = []
          game.lastAction = `${player.name} deckt ${cardName(card)} auf — BURN! 🔥`
        } else {
          game.lastAction = `${player.name} deckt ${cardName(card)} auf — passt!`
        }

        checkPlayerFinished(game, player)

        if (!burned || player.finished) {
          advanceTurn(game)
        }

        callback?.({ success: true })
        broadcastGameState(io, game)
        return
      }

      // Normal play - check if playable
      if (!canPlayCard(cards[0], game.discardPile)) {
        callback?.({ success: false, error: 'Karte kann nicht gespielt werden' })
        return
      }

      // Remove from source
      if (source === 'hand') {
        player.hand = player.hand.filter(c => !cardIds.includes(c.id))
      } else if (source === 'faceUp') {
        player.faceUp = player.faceUp.filter(c => !cardIds.includes(c.id))
      }

      game.discardPile.push(...cards)

      // Draw cards
      while (player.hand.length < 3 && game.drawPile.length > 0) {
        player.hand.push(game.drawPile.pop())
      }

      const label = cards.length > 1 ? `${cards.length}x ${cardName(cards[0])}` : cardName(cards[0])
      let burned = false

      if (cards[0].rank === '10' || checkFourOfAKind(game.discardPile)) {
        burned = true
        game.burnAnimation = true
        game.discardPile = []
        game.lastAction = `${player.name} spielt ${label} — BURN! 🔥`
      } else {
        game.lastAction = `${player.name} spielt ${label}`
      }

      checkPlayerFinished(game, player)

      if (!burned || player.finished) {
        advanceTurn(game)
      }

      callback?.({ success: true, burned })

      broadcastGameState(io, game)

      // Reset burn animation after a delay
      if (burned) {
        setTimeout(() => {
          game.burnAnimation = false
          broadcastGameState(io, game)
        }, 600)
      }
    })

    socket.on('pick-up-pile', (_, callback) => {
      if (!currentGameCode || !playerId) return
      const game = games.get(currentGameCode)
      if (!game || game.phase !== 'playing') return

      const playerIndex = game.players.findIndex(p => p.id === playerId)
      if (playerIndex !== game.currentPlayerIndex) {
        callback?.({ success: false, error: 'Nicht dein Zug' })
        return
      }

      const player = game.players[playerIndex]
      if (game.discardPile.length === 0) {
        callback?.({ success: false, error: 'Kein Stapel zum Aufnehmen' })
        return
      }

      player.hand = [...player.hand, ...game.discardPile]
      game.discardPile = []
      game.lastAction = `${player.name} nimmt den Stapel auf 😬`
      advanceTurn(game)
      callback?.({ success: true })
      broadcastGameState(io, game)
    })

    socket.on('new-game', (_, callback) => {
      if (!currentGameCode || !playerId) return
      const game = games.get(currentGameCode)
      if (!game) return

      // Reset the game
      game.phase = 'lobby'
      game.drawPile = []
      game.discardPile = []
      game.currentPlayerIndex = 0
      game.shithead = null
      game.lastAction = 'Neues Spiel! Warte auf Spieler...'
      for (const p of game.players) {
        p.hand = []
        p.faceUp = []
        p.faceDown = []
        p.ready = false
        p.finished = false
        p.finishOrder = 0
      }
      // Remove disconnected players
      game.players = game.players.filter(p => p.connected)
      if (game.players.length > 0) {
        game.hostId = game.players[0].id
      }

      callback?.({ success: true })
      broadcastGameState(io, game)
    })

    socket.on('kick-player', ({ targetId }, callback) => {
      if (!currentGameCode || !playerId) return
      const game = games.get(currentGameCode)
      if (!game || game.hostId !== playerId || game.phase !== 'lobby') return

      game.players = game.players.filter(p => p.id !== targetId)
      playerToGame.delete(targetId)

      // Notify kicked player
      const kickedPlayer = game.players.find(p => p.id === targetId)
      if (kickedPlayer && kickedPlayer.socketId) {
        io.to(kickedPlayer.socketId).emit('kicked')
      }

      callback?.({ success: true })
      broadcastGameState(io, game)
    })

    socket.on('disconnect', () => {
      if (!currentGameCode || !playerId) return
      const game = games.get(currentGameCode)
      if (!game) return

      const player = game.players.find(p => p.id === playerId)
      if (player) {
        player.connected = false
        game.lastAction = `${player.name} hat die Verbindung verloren`
      }

      broadcastGameState(io, game)

      // Clean up empty games after timeout
      setTimeout(() => {
        const g = games.get(currentGameCode)
        if (g && g.players.every(p => !p.connected)) {
          games.delete(currentGameCode)
          for (const p of g.players) {
            playerToGame.delete(p.id)
          }
        }
      }, 300000) // 5 min
    })
  })

  function advanceTurn(game) {
    const activePlayers = game.players.filter(p => !p.finished)
    if (activePlayers.length <= 1) return

    let next = game.currentPlayerIndex
    let attempts = 0
    do {
      next = (next + game.direction + game.players.length) % game.players.length
      attempts++
      if (attempts > game.players.length) break
    } while (game.players[next].finished)

    game.currentPlayerIndex = next
  }

  function checkPlayerFinished(game, player) {
    if (player.hand.length === 0 && player.faceUp.length === 0 && player.faceDown.length === 0) {
      player.finished = true
      const finishedCount = game.players.filter(p => p.finished).length
      player.finishOrder = finishedCount

      const activePlayers = game.players.filter(p => !p.finished)
      if (activePlayers.length <= 1) {
        if (activePlayers.length === 1) {
          game.shithead = activePlayers[0].id
          game.lastAction = `${activePlayers[0].name} ist der SHITHEAD! 💩`
        }
        game.phase = 'finished'
      }
    }
  }

  // Cleanup stale games every 10 min
  setInterval(() => {
    for (const [code, game] of games) {
      if (game.players.every(p => !p.connected)) {
        games.delete(code)
        for (const p of game.players) {
          playerToGame.delete(p.id)
        }
      }
    }
  }, 600000)

  server.listen(port, () => {
    console.log(`> Shithead ready on http://localhost:${port}`)
  })
})
