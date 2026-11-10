import {
  Card, Player, GameState, GamePhase, ClientGameState, PublicPlayer,
  Suit, Rank, SUITS, RANKS, RANK_VALUES
} from './types'

function generateId(): string {
  return Math.random().toString(36).substring(2, 10)
}

function generateCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code = ''
  for (let i = 0; i < 5; i++) {
    code += chars[Math.floor(Math.random() * chars.length)]
  }
  return code
}

function createDeck(): Card[] {
  const deck: Card[] = []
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

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export class GameEngine {
  state: GameState

  constructor(hostId: string, hostName: string) {
    this.state = {
      id: generateId(),
      code: generateCode(),
      hostId,
      phase: 'lobby',
      players: [{
        id: hostId,
        name: hostName,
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
      lastAction: `${hostName} hat das Spiel erstellt`,
      shithead: null,
      burnAnimation: false,
      maxPlayers: 6,
    }
  }

  addPlayer(playerId: string, playerName: string): boolean {
    if (this.state.phase !== 'lobby') return false
    if (this.state.players.length >= this.state.maxPlayers) return false
    if (this.state.players.find(p => p.id === playerId)) return false

    this.state.players.push({
      id: playerId,
      name: playerName,
      hand: [],
      faceUp: [],
      faceDown: [],
      connected: true,
      ready: false,
      finished: false,
      finishOrder: 0,
    })
    this.state.lastAction = `${playerName} ist beigetreten`
    return true
  }

  removePlayer(playerId: string): boolean {
    if (this.state.phase === 'lobby') {
      this.state.players = this.state.players.filter(p => p.id !== playerId)
      return true
    }
    const player = this.state.players.find(p => p.id === playerId)
    if (player) {
      player.connected = false
    }
    return true
  }

  startGame(): boolean {
    if (this.state.players.length < 2) return false
    if (this.state.phase !== 'lobby') return false

    const deck = shuffle(createDeck())

    // Separate special cards (2, 8, 10) from normal cards
    const specialRanks = ['2', '8', '10']
    const normalCards = deck.filter(c => !specialRanks.includes(c.rank))
    const specialCards = deck.filter(c => specialRanks.includes(c.rank))

    // Deal face-down cards only from normal cards
    let normalIndex = 0
    for (const player of this.state.players) {
      player.faceDown = normalCards.slice(normalIndex, normalIndex + 3)
      normalIndex += 3
      player.ready = false
    }

    // Remaining normal cards + all special cards, shuffled, for faceUp/hand/drawPile
    const remaining = shuffle([...normalCards.slice(normalIndex), ...specialCards])
    let remIndex = 0
    for (const player of this.state.players) {
      player.faceUp = remaining.slice(remIndex, remIndex + 3)
      remIndex += 3
      player.hand = remaining.slice(remIndex, remIndex + 3)
      remIndex += 3
    }

    this.state.drawPile = remaining.slice(remIndex)
    this.state.discardPile = []
    this.state.phase = 'swapping'
    this.state.lastAction = 'Tauscht eure Karten! (Hand ↔ Offene)'
    return true
  }

  swapCards(playerId: string, handIndex: number, faceUpIndex: number): boolean {
    if (this.state.phase !== 'swapping') return false
    const player = this.state.players.find(p => p.id === playerId)
    if (!player) return false
    if (handIndex < 0 || handIndex >= player.hand.length) return false
    if (faceUpIndex < 0 || faceUpIndex >= player.faceUp.length) return false

    const temp = player.hand[handIndex]
    player.hand[handIndex] = player.faceUp[faceUpIndex]
    player.faceUp[faceUpIndex] = temp
    return true
  }

  playerReady(playerId: string): boolean {
    if (this.state.phase !== 'swapping') return false
    const player = this.state.players.find(p => p.id === playerId)
    if (!player) return false
    player.ready = true

    if (this.state.players.every(p => p.ready)) {
      this.state.phase = 'playing'
      this.state.currentPlayerIndex = this.findStartingPlayer()
      const starter = this.state.players[this.state.currentPlayerIndex]
      this.state.lastAction = `${starter.name} beginnt!`
    }
    return true
  }

  private findStartingPlayer(): number {
    let lowestValue = 15
    let lowestPlayerIndex = 0

    for (let i = 0; i < this.state.players.length; i++) {
      const player = this.state.players[i]
      for (const card of player.hand) {
        if (card.value < lowestValue && card.rank !== '2' && card.rank !== '3') {
          lowestValue = card.value
          lowestPlayerIndex = i
        }
      }
    }
    return lowestPlayerIndex
  }

  getTopCard(): Card | null {
    // Find top non-transparent card (skip 3s)
    for (let i = this.state.discardPile.length - 1; i >= 0; i--) {
      if (this.state.discardPile[i].rank !== '3') {
        return this.state.discardPile[i]
      }
    }
    return null
  }

  canPlayCard(card: Card): boolean {
    if (card.rank === '2' || card.rank === '10') return true
    if (card.rank === '3') return true // 3 is transparent, always playable

    const topCard = this.getTopCard()
    if (!topCard) return true

    if (topCard.rank === '7') {
      return card.value <= 7
    }

    return card.value >= topCard.value
  }

  playCards(playerId: string, cardIds: string[], source: 'hand' | 'faceUp' | 'faceDown'): {
    success: boolean
    action: string
    burned: boolean
    extraTurn: boolean
  } {
    const result = { success: false, action: '', burned: false, extraTurn: false }

    if (this.state.phase !== 'playing') return result
    const playerIndex = this.state.players.findIndex(p => p.id === playerId)
    if (playerIndex !== this.state.currentPlayerIndex) return result

    const player = this.state.players[playerIndex]
    if (player.finished) return result

    // Validate source priority: hand > faceUp > faceDown
    if (source === 'faceUp' && player.hand.length > 0) return result
    if (source === 'faceDown' && (player.hand.length > 0 || player.faceUp.length > 0)) return result

    let cards: Card[] = []

    if (source === 'hand') {
      cards = player.hand.filter(c => cardIds.includes(c.id))
      if (cards.length !== cardIds.length) return result
    } else if (source === 'faceUp') {
      cards = player.faceUp.filter(c => cardIds.includes(c.id))
      if (cards.length !== cardIds.length) return result
    } else if (source === 'faceDown') {
      if (cardIds.length !== 1) return result
      cards = player.faceDown.filter(c => cardIds.includes(c.id))
      if (cards.length !== 1) return result
    }

    if (cards.length === 0) return result

    // All cards must be same rank
    const rank = cards[0].rank
    if (!cards.every(c => c.rank === rank)) return result

    // For face-down cards, play blind - check after
    if (source === 'faceDown') {
      const card = cards[0]
      player.faceDown = player.faceDown.filter(c => c.id !== card.id)
      this.state.discardPile.push(card)

      if (!this.canPlayCardValue(card)) {
        // Failed blind play - pick up pile
        player.hand = [...player.hand, ...this.state.discardPile]
        this.state.discardPile = []
        result.success = true
        result.action = `${player.name} deckt ${this.cardName(card)} auf - muss den Stapel nehmen!`
        this.state.lastAction = result.action
        this.advanceTurn()
        return result
      }

      result.success = true
      result.action = `${player.name} deckt ${this.cardName(card)} auf - passt!`

      // Check for burn
      if (card.rank === '10' || this.checkFourOfAKind()) {
        result.burned = true
        result.extraTurn = true
        this.state.discardPile = []
        result.action = `${player.name} deckt ${this.cardName(card)} auf - BURN! 🔥`
      }

      this.state.lastAction = result.action
      this.checkPlayerFinished(player)

      if (!result.extraTurn) {
        this.advanceTurn()
      }
      return result
    }

    // Check if cards can be played
    if (!this.canPlayCard(cards[0])) return result

    // Remove cards from source
    if (source === 'hand') {
      player.hand = player.hand.filter(c => !cardIds.includes(c.id))
    } else if (source === 'faceUp') {
      player.faceUp = player.faceUp.filter(c => !cardIds.includes(c.id))
    }

    // Add to discard
    this.state.discardPile.push(...cards)

    // Draw cards if needed
    while (player.hand.length < 3 && this.state.drawPile.length > 0) {
      player.hand.push(this.state.drawPile.pop()!)
    }

    const cardLabel = cards.length > 1
      ? `${cards.length}x ${this.cardName(cards[0])}`
      : this.cardName(cards[0])

    result.success = true
    result.action = `${player.name} spielt ${cardLabel}`

    // Check for burn (10 or four of a kind)
    if (rank === '10' || this.checkFourOfAKind()) {
      result.burned = true
      result.extraTurn = true
      this.state.discardPile = []
      result.action += ' - BURN! 🔥'
    }

    this.state.lastAction = result.action
    this.checkPlayerFinished(player)

    if (!result.extraTurn) {
      this.advanceTurn()
    } else if (player.finished) {
      this.advanceTurn()
    }

    return result
  }

  private canPlayCardValue(card: Card): boolean {
    if (card.rank === '2' || card.rank === '10' || card.rank === '3') return true
    // Need to check against pile BEFORE this card was added
    const pileWithout = this.state.discardPile.slice(0, -1)
    let topCard: Card | null = null
    for (let i = pileWithout.length - 1; i >= 0; i--) {
      if (pileWithout[i].rank !== '3') {
        topCard = pileWithout[i]
        break
      }
    }
    if (!topCard) return true
    if (topCard.rank === '7') return card.value <= 7
    return card.value >= topCard.value
  }

  pickUpPile(playerId: string): boolean {
    if (this.state.phase !== 'playing') return false
    const playerIndex = this.state.players.findIndex(p => p.id === playerId)
    if (playerIndex !== this.state.currentPlayerIndex) return false

    const player = this.state.players[playerIndex]
    if (player.finished) return false

    player.hand = [...player.hand, ...this.state.discardPile]
    this.state.discardPile = []
    this.state.lastAction = `${player.name} nimmt den Stapel auf 😬`
    this.advanceTurn()
    return true
  }

  private checkFourOfAKind(): boolean {
    const pile = this.state.discardPile
    if (pile.length < 4) return false

    const topRank = pile[pile.length - 1].rank
    let count = 0
    for (let i = pile.length - 1; i >= 0; i--) {
      if (pile[i].rank === topRank) {
        count++
        if (count >= 4) return true
      } else if (pile[i].rank !== '3') {
        break
      }
      // Skip 3s (transparent)
    }
    return false
  }

  private checkPlayerFinished(player: Player): void {
    if (player.hand.length === 0 && player.faceUp.length === 0 && player.faceDown.length === 0) {
      player.finished = true
      const finishedCount = this.state.players.filter(p => p.finished).length
      player.finishOrder = finishedCount

      // Check if game is over (only 1 player left)
      const activePlayers = this.state.players.filter(p => !p.finished)
      if (activePlayers.length <= 1) {
        if (activePlayers.length === 1) {
          this.state.shithead = activePlayers[0].id
          this.state.lastAction = `${activePlayers[0].name} ist der SHITHEAD! 💩`
        }
        this.state.phase = 'finished'
      }
    }
  }

  private advanceTurn(): void {
    const activePlayers = this.state.players.filter(p => !p.finished)
    if (activePlayers.length <= 1) return

    let next = this.state.currentPlayerIndex
    let attempts = 0
    do {
      next = (next + this.state.direction + this.state.players.length) % this.state.players.length
      attempts++
      if (attempts > this.state.players.length) break
    } while (this.state.players[next].finished)

    this.state.currentPlayerIndex = next
  }

  hasPlayableCard(playerId: string): boolean {
    const player = this.state.players.find(p => p.id === playerId)
    if (!player) return false

    let source: Card[]
    if (player.hand.length > 0) source = player.hand
    else if (player.faceUp.length > 0) source = player.faceUp
    else return true // face-down is always blind playable

    return source.some(card => this.canPlayCard(card))
  }

  cardName(card: Card): string {
    const suitSymbols: Record<string, string> = {
      hearts: '♥', diamonds: '♦', clubs: '♣', spades: '♠'
    }
    return `${card.rank}${suitSymbols[card.suit]}`
  }

  getClientState(playerId: string): ClientGameState {
    const player = this.state.players.find(p => p.id === playerId)
    const myIndex = this.state.players.findIndex(p => p.id === playerId)

    const publicPlayers: PublicPlayer[] = this.state.players.map(p => ({
      id: p.id,
      name: p.name,
      handCount: p.hand.length,
      faceUp: p.faceUp,
      faceDownCount: p.faceDown.length,
      connected: p.connected,
      ready: p.ready,
      finished: p.finished,
      finishOrder: p.finishOrder,
    }))

    return {
      code: this.state.code,
      hostId: this.state.hostId,
      phase: this.state.phase,
      players: publicPlayers,
      myHand: player?.hand || [],
      myFaceUp: player?.faceUp || [],
      myFaceDown: player?.faceDown.map(c => ({ id: c.id })) || [],
      discardPile: this.state.discardPile.slice(-4), // only show top 4
      drawPileCount: this.state.drawPile.length,
      currentPlayerIndex: this.state.currentPlayerIndex,
      direction: this.state.direction,
      lastAction: this.state.lastAction,
      shithead: this.state.shithead,
      burnAnimation: this.state.burnAnimation,
      myIndex,
      gameStats: {},
      sessionStats: { gamesPlayed: 0, playerStats: {} },
    }
  }
}
