export type Suit = 'hearts' | 'diamonds' | 'clubs' | 'spades'
export type Rank = '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K' | 'A'

export interface Card {
  id: string
  suit: Suit
  rank: Rank
  value: number
}

export interface Player {
  id: string
  name: string
  hand: Card[]
  faceUp: Card[]
  faceDown: Card[]
  connected: boolean
  ready: boolean
  finished: boolean
  finishOrder: number
}

export type GamePhase = 'lobby' | 'swapping' | 'playing' | 'finished'

export interface GameState {
  id: string
  code: string
  hostId: string
  phase: GamePhase
  players: Player[]
  drawPile: Card[]
  discardPile: Card[]
  currentPlayerIndex: number
  direction: number
  lastAction: string
  shithead: string | null
  burnAnimation: boolean
  maxPlayers: number
}

export interface PublicPlayer {
  id: string
  name: string
  handCount: number
  faceUp: Card[]
  faceDownCount: number
  connected: boolean
  ready: boolean
  finished: boolean
  finishOrder: number
}

export interface ClientGameState {
  code: string
  hostId: string
  phase: GamePhase
  players: PublicPlayer[]
  myHand: Card[]
  myFaceUp: Card[]
  myFaceDown: { id: string }[]
  discardPile: Card[]
  drawPileCount: number
  currentPlayerIndex: number
  direction: number
  lastAction: string
  shithead: string | null
  burnAnimation: boolean
  myIndex: number
  gameStats: Record<string, PlayerGameStats>
  sessionStats: SessionStats
}

export interface PlayerGameStats {
  pilePickups: number
  cardsPickedUp: number
  largestPickup: number
  burnsCaused: number
  failedBlindPlays: number
  successfulBlindPlays: number
  multiCardPlays: number
  totalTurns: number
  sevensPlayed: number
  twosPlayed: number
}

export interface PlayerSessionStats {
  name: string
  wins: number
  shitheadCount: number
  totalFinishPosition: number
  gamesParticipated: number
}

export interface SessionStats {
  gamesPlayed: number
  playerStats: Record<string, PlayerSessionStats>
}

export const RANK_VALUES: Record<Rank, number> = {
  '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7,
  '8': 8, '9': 9, '10': 10, 'J': 11, 'Q': 12, 'K': 13, 'A': 14
}

export const SUITS: Suit[] = ['hearts', 'diamonds', 'clubs', 'spades']
export const RANKS: Rank[] = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A']
